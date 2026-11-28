import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Card 182's oracle on its own server. 1920x1200 at device pixel ratio 1 is the
// desktop tier; the larger screen keeps the standalone page out of immersive mode.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /nca-gpu-182\.contract\.spec\.ts/,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5282",
    viewport: { width: 1920, height: 1200 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 2560, height: 1600 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5282 --strictPort",
    url: "http://127.0.0.1:5282",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
