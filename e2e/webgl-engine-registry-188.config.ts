import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Card 188's oracle on its own server. A screen larger than the viewport keeps
// the standalone page out of immersive mode; 1920x1200 is the desktop tier, so
// the Boids engine exists.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /webgl-engine-registry-188\.contract\.spec\.ts/,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5288",
    viewport: { width: 1920, height: 1200 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 2560, height: 1600 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5288 --strictPort",
    url: "http://127.0.0.1:5288",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
