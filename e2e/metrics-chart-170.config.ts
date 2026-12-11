import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// The screen is larger than the viewport so the standalone page does not enter
// immersive mode; the immersive and phone tests make their own contexts.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /metrics-chart-170\.contract\.spec\.ts/,
  workers: 1,
  timeout: 420_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5270",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    actionTimeout: 30_000,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5270 --strictPort",
    url: "http://127.0.0.1:5270",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
