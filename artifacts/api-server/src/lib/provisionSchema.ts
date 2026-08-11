import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

/**
 * Idempotent schema-provisioning step run at server startup.
 *
 * Creates tables that must exist before the application handles any requests.
 * Using CREATE TABLE IF NOT EXISTS means:
 *  - No-op on a database that already has the table (safe to run every boot).
 *  - Creates it automatically on a fresh database or after a deploy, so
 *    operators never need to run a manual `drizzle-kit push`.
 *
 * Add new tables here (in dependency order) rather than relying on out-of-band
 * migration commands.
 */
export async function provisionSchema(): Promise<void> {
  try {
    // login_attempts — persists per-username failed-login counters so that
    // server restarts do not reset active brute-force lockout windows.
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS login_attempts (
        username     TEXT        PRIMARY KEY,
        attempt_count INTEGER    NOT NULL DEFAULT 0,
        window_start  BIGINT     NOT NULL DEFAULT 0,
        locked_out    BOOLEAN    NOT NULL DEFAULT FALSE,
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    logger.info("Schema provisioning complete");
  } catch (err) {
    logger.error({ err }, "Schema provisioning failed — server cannot start safely");
    throw err;
  }
}
