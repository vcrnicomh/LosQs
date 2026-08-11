import {
  pgTable,
  text,
  integer,
  boolean,
  bigint,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Persisted login-attempt tracker.
 *
 * Replaces the in-memory Maps so that failed-attempt counters and active
 * lockouts survive server restarts, deploys, and crashes.
 *
 * One row per normalised username.  The row is deleted on a successful login
 * (`clearFailedAttempts`) and on the periodic cleanup sweep.
 *
 * window_start  – epoch milliseconds; used to detect when a 15-minute window
 *                 has expired and should be reset.
 * attempt_count – how many failures have been recorded in the current window.
 * locked_out    – true once attempt_count reaches MAX_ATTEMPTS.
 * updated_at    – wall-clock timestamp, used by the cleanup sweep to prune old
 *                 rows (belt-and-suspenders; window_start is the canonical TTL).
 */
export const loginAttemptsTable = pgTable("login_attempts", {
  username: text("username").primaryKey(),
  attemptCount: integer("attempt_count").notNull().default(0),
  /** Epoch ms — stored as bigint to avoid JS precision issues. */
  windowStart: bigint("window_start", { mode: "number" }).notNull(),
  lockedOut: boolean("locked_out").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
