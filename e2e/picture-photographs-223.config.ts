import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// The screen is larger than the viewport so the standalone page does not enter
// immersive mode, as in picture-exhibits-203.config.ts. Two device pixels a CSS
// pixel give each of a picture's 256 samples three or more screen pixels on
// the desktop grid. Every wait polls for a picture, never for a frame rate.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /picture-photographs-223\.contract\.spec\.ts/,
  workers: 1,
  timeout: 480_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5323",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5323 --strictPort",
    url: "http://127.0.0.1:5323",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
