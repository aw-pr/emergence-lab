import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";
// Vsync stays on, unlike the other hybrid suites: this contract times presented frames.
const port = 5426;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testDir: ".", testMatch: /hybrid-smooth-226\.contract\.spec\.ts/,
  outputDir: "../test-results/hybrid-smooth-226",
  timeout: 300_000, expect: { timeout: 30_000 },
  use: { ...base.use, baseURL: url },
  projects: [
    { name: "chromium" },
    // Safari's engine runs the frame cases and one light case; launch flags are Chromium's.
    { name: "webkit", grep: /frames (desktop|tablet)|light tablet/, use: { browserName: "webkit", launchOptions: {} } },
  ],
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
