import rateLimit from "express-rate-limit";
import { eq, sql } from "drizzle-orm";
import { db, loginAttemptsTable } from "@workspace/db";
import { logger } from "../lib/logger";

/**
 * IP-based rate limiter: max 20 login attempts per 15 minutes per IP.
 * This is a broad guard against distributed brute-force.
 */
export const ipLoginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler(req, res) {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    logger.warn({ ip, url: req.url }, "IP rate limit exceeded on login");
    res.status(429).json({
      error: "Demasiados intentos. Intente de nuevo en 15 minutos.",
    });
  },
});

/**
 * Per-username failed-attempt tracker backed by PostgreSQL.
 *
 * Persisting state in the database means server restarts, deploys, and crashes
 * no longer reset lockout windows — an attacker cannot clear a lockout by
 * triggering a restart.
 *
 * ── CONCURRENCY SAFETY ──────────────────────────────────────────────────────
 * Race-free design for concurrent first attempts (no existing row):
 *
 *   1. INSERT … ON CONFLICT DO NOTHING — ensures the row exists before we try
 *      to lock it.  If two requests race here, exactly one insert wins; the
 *      other becomes a no-op.  Both proceed to step 2 with a row present.
 *
 *   2. SELECT … FOR UPDATE — locks the (now-guaranteed-existent) row so that
 *      the read-modify-write in step 3 is serialised.  If two transactions
 *      race past step 1, the second blocks here until the first commits.
 *
 *   3. UPDATE — applies the window-expiry / increment / lockout logic on the
 *      locked snapshot, then commits.
 *
 * This eliminates the "absent-row gap" that made SELECT FOR UPDATE unsafe on
 * its own.  We use READ COMMITTED isolation (PostgreSQL default) rather than
 * SERIALIZABLE, so no serialization-error retries are ever needed.
 *
 * ── TTL / CLEANUP ───────────────────────────────────────────────────────────
 * Expired records (window_start older than WINDOW_MS) are pruned lazily on
 * lookup and eagerly by a periodic sweep running every SWEEP_INTERVAL_MS.
 *
 * ── MEMORY SAFETY ───────────────────────────────────────────────────────────
 * Usernames are normalised and capped at USERNAME_MAX_LEN chars before use
 * as DB keys (guards against oversized payloads).
 */

export const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const USERNAME_MAX_LEN = 128;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/** Normalise a raw username into a safe, bounded DB key. */
export function normalizeKey(username: string): string {
  return username.toLowerCase().slice(0, USERNAME_MAX_LEN);
}

/**
 * Combined check-and-increment, executed atomically inside a transaction.
 *
 * Returns:
 *  - `wasAlreadyLocked = true`  → the account was locked BEFORE this call;
 *                                  the caller should reject without decrementing
 *                                  the remaining-attempts counter shown to the user.
 *  - `wasAlreadyLocked = false` → not locked prior to this call;
 *                                  `newCount` is the total failures so far
 *                                  (including this one).
 *
 * If `newCount >= MAX_ATTEMPTS` the row is marked locked_out = true in the DB
 * so subsequent requests are rejected even across server restarts.
 */
export async function checkAndIncrementAttempt(
  username: string,
  ip: string,
): Promise<{ wasAlreadyLocked: boolean; newCount: number }> {
  const key = normalizeKey(username);
  const now = Date.now();

  // READ COMMITTED (PostgreSQL default) — no risk of serialization errors.
  return db.transaction(async (tx) => {
    // ── STEP 1: Guarantee the row exists before we try to lock it ────────────
    //
    // INSERT … ON CONFLICT DO NOTHING atomically creates a placeholder row
    // (windowStart = 0 so it is always treated as expired/fresh on first read).
    // Concurrent first-attempt requests both reach this point; exactly one
    // insert succeeds and the other becomes a safe no-op.  Both then proceed
    // to SELECT FOR UPDATE with a row present.
    await tx
      .insert(loginAttemptsTable)
      .values({
        username: key,
        attemptCount: 0,
        windowStart: 0, // sentinel — treated as expired by the logic below
        lockedOut: false,
        updatedAt: new Date(),
      })
      .onConflictDoNothing();

    // ── STEP 2: Lock the (now-guaranteed-existent) row ───────────────────────
    //
    // FOR UPDATE serialises concurrent requests for the same username so the
    // read-modify-write below is atomic.
    const [row] = await tx
      .select()
      .from(loginAttemptsTable)
      .where(eq(loginAttemptsTable.username, key))
      .for("update");

    // row is always present after step 1.
    if (!row) {
      // Should be unreachable, but guard defensively.
      throw new Error(`login_attempts row missing after upsert for ${key}`);
    }

    // ── STEP 3: Apply window-expiry / locked / increment logic ───────────────

    // Window has expired (or placeholder row just inserted) → fresh start.
    if (now - row.windowStart > WINDOW_MS) {
      const newCount = 1;
      const lockedOut = newCount >= MAX_ATTEMPTS;
      await tx
        .update(loginAttemptsTable)
        .set({ attemptCount: newCount, windowStart: now, lockedOut, updatedAt: new Date() })
        .where(eq(loginAttemptsTable.username, key));

      logger.warn(
        { username: key, ip, attemptCount: newCount },
        "Failed login attempt recorded",
      );
      return { wasAlreadyLocked: false, newCount };
    }

    // Account is already locked — do not increment; just reject.
    if (row.lockedOut) {
      logger.warn(
        { username: key, ip },
        "Login attempt on locked-out account",
      );
      return { wasAlreadyLocked: true, newCount: row.attemptCount };
    }

    // Normal increment within the current window.
    const newCount = row.attemptCount + 1;
    const lockedOut = newCount >= MAX_ATTEMPTS;

    await tx
      .update(loginAttemptsTable)
      .set({ attemptCount: newCount, lockedOut, updatedAt: new Date() })
      .where(eq(loginAttemptsTable.username, key));

    logger.warn(
      { username: key, ip, attemptCount: newCount, lockedOut },
      "Failed login attempt recorded",
    );
    return { wasAlreadyLocked: false, newCount };
  });
}

/** Call on a successful login to clear the attempt counter. */
export async function clearFailedAttempts(username: string): Promise<void> {
  const key = normalizeKey(username);
  await db
    .delete(loginAttemptsTable)
    .where(eq(loginAttemptsTable.username, key));
}

/**
 * Periodic sweep: delete rows whose lockout window has expired.
 *
 * window_start is stored as epoch milliseconds (bigint).  We compare the
 * cutoff in the same unit.
 */
async function sweepExpired(): Promise<void> {
  const cutoff = Date.now() - WINDOW_MS;
  try {
    const result = await db
      .delete(loginAttemptsTable)
      .where(sql`${loginAttemptsTable.windowStart} < ${cutoff}`);
    if ((result.rowCount ?? 0) > 0) {
      logger.info(
        { deleted: result.rowCount },
        "Swept expired login-attempt records",
      );
    }
  } catch (err) {
    logger.error({ err }, "Failed to sweep expired login-attempt records");
  }
}

// Scheduled global sweep — unref'd so it doesn't keep the process alive.
const sweepTimer = setInterval(() => {
  void sweepExpired();
}, SWEEP_INTERVAL_MS);
if (sweepTimer.unref) sweepTimer.unref();
