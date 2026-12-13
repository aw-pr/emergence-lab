import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// 1280x800 at device pixel ratio 1 (the tablet test makes its own context);
// the larger screen keeps the standalone page out of immersive mode.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /mandelbrot-deep-zoom-195\.contract\.spec\.ts/,
  workers: 1,
  timeout: 300_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5295",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5295 --strictPort",
    url: "http://127.0.0.1:5295",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
