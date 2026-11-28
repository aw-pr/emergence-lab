import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// The screen is larger than the viewport so the standalone page does not enter
// immersive mode, as in panel-minimised-167.config.ts. Training runs one or more
// steps a frame, so a loaded machine slows the page down without failing it:
// every wait polls for a picture, never for a frame rate.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /weights-as-tissue-177\.contract\.spec\.ts/,
  workers: 1,
  timeout: 480_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5277",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5277 --strictPort",
    url: "http://127.0.0.1:5277",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
