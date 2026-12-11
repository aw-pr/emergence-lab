import { defineConfig } from "@playwright/test";

// Deliberately does not spread the base config: this oracle starts no server
// of its own. It runs the smoke suite as a child process, and that child's
// config (e2e/smoke.config.ts) is what is under test.
export default defineConfig({
  testDir: ".",
  testMatch: /smoke-server-191\.contract\.spec\.ts/,
  workers: 1,
  fullyParallel: false,
  timeout: 420_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
});
