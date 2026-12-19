import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// 1440x900 at device pixel ratio 1; the screen is larger than the viewport so
// the standalone page does not enter immersive mode (as card 167's config).
// The automaton steps once or more a frame, so a loaded machine slows the page
// without failing it: every wait polls for an update count, never a frame rate.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /nca-butterfly-204\.contract\.spec\.ts/,
  workers: 1,
  timeout: 480_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5316",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5316 --strictPort",
    url: "http://127.0.0.1:5316",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
