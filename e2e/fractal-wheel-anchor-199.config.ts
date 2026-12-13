import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// 1280x800 at device pixel ratio 1; the larger screen keeps the standalone page
// out of immersive mode, as in panel-minimised-167.config.ts.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /fractal-wheel-anchor-199\.contract\.spec\.ts/,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5299",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5299 --strictPort",
    url: "http://127.0.0.1:5299",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
