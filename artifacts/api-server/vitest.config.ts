import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Run tests in a single worker so the DB transaction ordering is
    // predictable and we don't fight with parallel test files.
    pool: "forks",
    singleFork: true,
    // Give each test plenty of time — DB round-trips + bcrypt under load.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Provision the DB schema once before any test file is loaded.
    globalSetup: ["./src/test-setup.ts"],
  },
});
