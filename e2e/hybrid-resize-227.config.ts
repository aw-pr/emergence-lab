import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";
const port = 5427;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testDir: ".", testMatch: /hybrid-resize-227\.contract\.spec\.ts/,
  outputDir: "../test-results/hybrid-resize-227",
  timeout: 180_000, expect: { timeout: 30_000 },
  use: { ...base.use, baseURL: url },
  projects: [
    { name: "chromium" },
    // Safari's engine runs the plain resize; launch flags are Chromium's.
    { name: "webkit", grep: /window:/, use: { browserName: "webkit", launchOptions: {} } },
  ],
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
