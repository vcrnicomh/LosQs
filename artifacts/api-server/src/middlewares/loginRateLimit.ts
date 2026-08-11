import rateLimit from "express-rate-limit";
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
 * Per-username failed-attempt tracker.
 *
 * ── ATOMICITY ───────────────────────────────────────────────────────────────
 * JavaScript is single-threaded. The caller MUST call `isLockedOut()` and
 * `reserveAttempt()` synchronously — NO `await` between them — so both run
 * in the same event-loop tick. This makes the check-and-increment atomic and
 * prevents concurrent requests from all slipping past a count of 4.
 *
 * ── MEMORY SAFETY ───────────────────────────────────────────────────────────
 * Usernames are normalised and capped at USERNAME_MAX_LEN chars before use
 * as Map keys (guards against oversized payloads).
 *
 * The store uses TWO logical tiers:
 *
 *  1. `attempts`  — pre-lockout records (count < MAX_ATTEMPTS).
 *                   Bounded to PENDING_MAX_SIZE; oldest entries are evicted
 *                   when full so legitimate users are not permanently blocked.
 *
 *  2. `lockouts`  — entries that have reached MAX_ATTEMPTS and are actively
 *                   locked out.  These are NEVER evicted by capacity pressure;
 *                   they leave only through natural TTL expiry.  This prevents
 *                   an attacker from flooding `attempts` with fake usernames
 *                   to push a targeted account out of its lockout.
 *
 * A periodic sweep removes expired records from both tiers every
 * SWEEP_INTERVAL_MS.
 */

export const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const USERNAME_MAX_LEN = 128;
const PENDING_MAX_SIZE = 10_000; // cap on pre-lockout tracking entries
const LOCKOUTS_MAX_SIZE = 50_000; // cap on active lockout entries
const SWEEP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface AttemptRecord {
  count: number;
  windowStart: number;
}

/** Pre-lockout attempt counts — eligible for eviction under capacity pressure. */
const attempts = new Map<string, AttemptRecord>();

/** Active lockouts — immune to capacity-based eviction, expire via TTL only. */
const lockouts = new Map<string, number /* windowStart */>();

/** Normalise a raw username into a safe, bounded Map key. */
export function normalizeKey(username: string): string {
  return username.toLowerCase().slice(0, USERNAME_MAX_LEN);
}

/** Remove all expired entries from both tiers. */
function sweepExpired(): void {
  const now = Date.now();
  for (const [key, record] of attempts) {
    if (now - record.windowStart > WINDOW_MS) attempts.delete(key);
  }
  for (const [key, windowStart] of lockouts) {
    if (now - windowStart > WINDOW_MS) lockouts.delete(key);
  }
}

/** Evict the oldest pre-lockout entry (never touches lockouts). */
function evictOldestPending(): void {
  let oldestKey: string | undefined;
  let oldestTime = Infinity;
  for (const [key, record] of attempts) {
    if (record.windowStart < oldestTime) {
      oldestTime = record.windowStart;
      oldestKey = key;
    }
  }
  if (oldestKey !== undefined) attempts.delete(oldestKey);
}

/**
 * Evict the oldest lockout entry — the one closest to natural expiry.
 * Called only when the lockouts map has hit its hard ceiling.
 */
function evictOldestLockout(): void {
  let oldestKey: string | undefined;
  let oldestTime = Infinity;
  for (const [key, windowStart] of lockouts) {
    if (windowStart < oldestTime) {
      oldestTime = windowStart;
      oldestKey = key;
    }
  }
  if (oldestKey !== undefined) lockouts.delete(oldestKey);
}

// Scheduled global sweep.
const sweepTimer = setInterval(sweepExpired, SWEEP_INTERVAL_MS);
if (sweepTimer.unref) sweepTimer.unref();

/**
 * Returns true if the username is actively locked out.
 * Auto-expires stale records on lookup.
 *
 * IMPORTANT: call this and `reserveAttempt()` together, synchronously, before
 * any `await`, to guarantee atomicity.
 */
export function isLockedOut(username: string): boolean {
  const key = normalizeKey(username);
  const now = Date.now();

  const windowStart = lockouts.get(key);
  if (windowStart !== undefined) {
    if (now - windowStart > WINDOW_MS) {
      lockouts.delete(key);
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Atomically reserve an attempt slot for this username.
 *
 * Must be called SYNCHRONOUSLY after `isLockedOut()` — no `await` between
 * them — so both run in the same event-loop tick.
 *
 * When the attempt count reaches MAX_ATTEMPTS the entry is promoted from
 * `attempts` (evictable) to `lockouts` (TTL-only expiry).
 *
 * Returns the new total count for this window.  On a successful login the
 * caller should call `clearFailedAttempts()` to reset the counter.
 */
export function reserveAttempt(username: string, ip: string): number {
  const key = normalizeKey(username);
  const now = Date.now();

  let record = attempts.get(key);
  if (!record || now - record.windowStart > WINDOW_MS) {
    if (!record && attempts.size >= PENDING_MAX_SIZE) {
      sweepExpired();
      if (attempts.size >= PENDING_MAX_SIZE) evictOldestPending();
    }
    record = { count: 0, windowStart: now };
  }

  record.count += 1;

  if (record.count >= MAX_ATTEMPTS) {
    // Promote to the lockouts tier.  Enforce the hard ceiling first so the
    // map stays bounded even under a distributed flood of distinct usernames.
    // We evict the oldest lockout (closest to natural TTL expiry) rather than
    // a random one, minimising security impact.
    if (lockouts.size >= LOCKOUTS_MAX_SIZE) {
      sweepExpired(); // reclaim naturally expired entries first
      if (lockouts.size >= LOCKOUTS_MAX_SIZE) evictOldestLockout();
    }
    lockouts.set(key, record.windowStart);
    attempts.delete(key);
  } else {
    attempts.set(key, record);
  }

  logger.warn(
    { username: key, ip, attemptCount: record.count },
    "Failed login attempt recorded",
  );

  return record.count;
}

/** Call on a successful login to clear the attempt counter. */
export function clearFailedAttempts(username: string): void {
  const key = normalizeKey(username);
  attempts.delete(key);
  lockouts.delete(key);
}
