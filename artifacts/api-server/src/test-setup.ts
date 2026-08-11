/**
 * Vitest global setup — runs once before any test file is loaded.
 *
 * Provisions the database schema so tests that hit the real DB (login_attempts,
 * user_sessions, etc.) don't fail with "relation does not exist".
 */
import { provisionSchema } from "./lib/provisionSchema";

export async function setup(): Promise<void> {
  await provisionSchema();
}
