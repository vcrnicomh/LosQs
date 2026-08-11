/**
 * Integration tests for the DB-backed login rate-limit middleware.
 *
 * These tests hit a real PostgreSQL database (the same one the dev server uses)
 * so DATABASE_URL must be set before running.  Each test cleans up its own rows
 * so tests are idempotent and can run alongside a live server.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, loginAttemptsTable } from "@workspace/db";
import {
  checkAndIncrementAttempt,
  clearFailedAttempts,
  normalizeKey,
  MAX_ATTEMPTS,
} from "../loginRateLimit";
import supertest from "supertest";
import app from "../../app";

const TEST_USERNAME = `__test_lockout_${Date.now()}__`;
const TEST_IP = "127.0.0.1";

/** 15 minutes + 1 second in milliseconds — enough to expire the lockout window. */
const WINDOW_MS = 15 * 60 * 1000;

/** Remove any leftover rows for the test username. */
async function cleanup(username = TEST_USERNAME): Promise<void> {
  await db
    .delete(loginAttemptsTable)
    .where(eq(loginAttemptsTable.username, normalizeKey(username)));
}

describe("checkAndIncrementAttempt", () => {
  beforeEach(() => cleanup());
  afterEach(() => cleanup());

  it("counts the first attempt and is not locked", async () => {
    const result = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(result.wasAlreadyLocked).toBe(false);
    expect(result.newCount).toBe(1);
  });

  it("increments on subsequent attempts within the same window", async () => {
    await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    const result = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(result.wasAlreadyLocked).toBe(false);
    expect(result.newCount).toBe(2);
  });

  it(`locks out after ${MAX_ATTEMPTS} attempts`, async () => {
    let last = { wasAlreadyLocked: false, newCount: 0 };
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      last = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    }
    // The final attempt should hit the limit.
    expect(last.newCount).toBe(MAX_ATTEMPTS);
    // The *next* attempt should see wasAlreadyLocked = true.
    const extra = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(extra.wasAlreadyLocked).toBe(true);
  });

  it("persists across function module re-use (simulates restart)", async () => {
    // Lock the account.
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    }
    // After a restart the in-memory Maps would have been wiped.
    // The DB-backed version must still report the account as locked.
    // We verify by querying the DB directly — the source of truth.
    const [row] = await db
      .select()
      .from(loginAttemptsTable)
      .where(eq(loginAttemptsTable.username, normalizeKey(TEST_USERNAME)));

    expect(row).toBeDefined();
    expect(row!.lockedOut).toBe(true);
    expect(row!.attemptCount).toBe(MAX_ATTEMPTS);

    // A fresh call (simulating a process restart where memory is cleared but
    // the DB is intact) should still honour the lockout.
    const result = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(result.wasAlreadyLocked).toBe(true);
  });

  it("clears the lockout after a successful login", async () => {
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    }
    await clearFailedAttempts(TEST_USERNAME);

    const [row] = await db
      .select()
      .from(loginAttemptsTable)
      .where(eq(loginAttemptsTable.username, normalizeKey(TEST_USERNAME)));

    expect(row).toBeUndefined();

    // Next attempt should start fresh, not be locked.
    const result = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(result.wasAlreadyLocked).toBe(false);
    expect(result.newCount).toBe(1);
  });

  it("resets the counter once the lockout window expires", async () => {
    // Lock the account.
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    }

    // Confirm it is locked.
    const lockedResult = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
    expect(lockedResult.wasAlreadyLocked).toBe(true);

    // Advance Date.now() past the 15-minute window.
    const realNow = Date.now();
    const spy = vi.spyOn(Date, "now").mockReturnValue(realNow + WINDOW_MS + 1_000);

    try {
      // After the window expires the next failure should restart the counter.
      const afterExpiry = await checkAndIncrementAttempt(TEST_USERNAME, TEST_IP);
      expect(afterExpiry.wasAlreadyLocked).toBe(false);
      expect(afterExpiry.newCount).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("handles concurrent first attempts without returning 500", async () => {
    // Fire many parallel first-attempt requests for the same username.
    // Without the INSERT-before-lock pattern this would expose a race where
    // SELECT FOR UPDATE found no row to lock, causing serialization errors or
    // incorrect counts.
    const concurrency = 20;
    const results = await Promise.all(
      Array.from({ length: concurrency }, () =>
        checkAndIncrementAttempt(TEST_USERNAME, TEST_IP),
      ),
    );

    // Every call must succeed (no errors thrown / no 500s).
    // Exactly MAX_ATTEMPTS requests should have been counted (not already locked).
    const countedResults = results.filter((r) => !r.wasAlreadyLocked);
    expect(countedResults.length).toBe(MAX_ATTEMPTS);

    // Their new counts should be 1..MAX_ATTEMPTS with no duplicates.
    const countedValues = countedResults
      .map((r) => r.newCount)
      .sort((a, b) => a - b);
    expect(countedValues).toEqual(
      Array.from({ length: MAX_ATTEMPTS }, (_, i) => i + 1),
    );

    // The remaining calls all saw wasAlreadyLocked = true.
    const alreadyLocked = results.filter((r) => r.wasAlreadyLocked);
    expect(alreadyLocked.length).toBe(concurrency - MAX_ATTEMPTS);
    for (const r of alreadyLocked) {
      expect(r.wasAlreadyLocked).toBe(true);
    }
  });
});

describe("POST /api/auth/login — lockout behaviour", () => {
  const LOCK_USER = `__http_test_${Date.now()}__`;
  const request = supertest(app);

  beforeEach(() => cleanup(LOCK_USER));
  afterEach(() => cleanup(LOCK_USER));

  it("returns 401 (not 500) for each of the first N failed attempts", async () => {
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) {
      const res = await request
        .post("/api/auth/login")
        .send({ username: LOCK_USER, password: "wrong" });
      expect(res.status).toBe(401);
    }
  });

  it("returns 429 with the correct lockout message once the account is locked", async () => {
    // Exhaust all allowed attempts.
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await request
        .post("/api/auth/login")
        .send({ username: LOCK_USER, password: "wrong" });
    }

    // The next attempt must be rejected with 429.
    const res = await request
      .post("/api/auth/login")
      .send({ username: LOCK_USER, password: "wrong" });

    expect(res.status).toBe(429);
    expect(res.body).toHaveProperty("error");
    // The error message should mention the 15-minute lockout.
    expect(res.body.error).toMatch(/15 minutos/i);
  });

  it("returns remaining-attempts hint in 401 error messages before lockout", async () => {
    // First failure: 4 attempts remaining.
    const res = await request
      .post("/api/auth/login")
      .send({ username: LOCK_USER, password: "wrong" });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error");
    // The message should name how many attempts are left.
    expect(res.body.error).toMatch(/intento/i);
  });

  it("handles concurrent first HTTP attempts without 500s", async () => {
    // Parallel HTTP requests for the same never-seen username.
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request
          .post("/api/auth/login")
          .send({ username: LOCK_USER, password: "wrong" }),
      ),
    );

    const statuses = responses.map((r) => r.status);
    // Every response must be 401 or 429; never 500.
    for (const status of statuses) {
      expect([401, 429]).toContain(status);
    }
  });
});

describe("POST /api/auth/login — IP-level rate limit", () => {
  // Use a dedicated fake IP so this suite doesn't interfere with any other
  // test that also uses the shared in-memory express-rate-limit store.
  // With `trust proxy 1`, the first value of X-Forwarded-For is used as req.ip.
  const FAKE_IP = "10.99.99.99";
  const IP_LIMIT = 20;
  const request = supertest(app);

  it(`returns 429 after ${IP_LIMIT} requests from the same IP within 15 minutes`, async () => {
    // Use a unique username per request so per-username lockout doesn't
    // interfere — we are testing the IP bucket, not the username bucket.
    const responses = await Promise.all(
      Array.from({ length: IP_LIMIT + 1 }, (_, i) =>
        request
          .post("/api/auth/login")
          .set("X-Forwarded-For", FAKE_IP)
          .send({ username: `__ip_test_user_${i}_${Date.now()}__`, password: "x" }),
      ),
    );

    const statuses = responses.map((r) => r.status);

    // At least one response must be 429 (the IP bucket was exhausted).
    expect(statuses).toContain(429);

    // Find the 429 and verify the error message.
    const limited = responses.find((r) => r.status === 429);
    expect(limited).toBeDefined();
    expect(limited!.body).toHaveProperty("error");
    expect(limited!.body.error).toMatch(/15 minutos/i);

    // All responses must be 400, 401, or 429; never 500.
    for (const status of statuses) {
      expect([400, 401, 429]).toContain(status);
    }
  });
});
