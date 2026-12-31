import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// 1440x900 at device pixel ratio 1; the screen is larger than the viewport so
// the standalone page does not enter immersive mode (as card 174).
const port = 5237;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /sim-loading-spinner-237\.contract\.spec\.ts/,
  outputDir: "../test-results/sim-loading-spinner-237",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: url,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  projects: [
    { name: "chromium" },
    // The operator reviews in Safari; launch flags are Chromium's.
    { name: "webkit", grep: /c1:|c3:/, use: { browserName: "webkit", launchOptions: {} } },
  ],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
