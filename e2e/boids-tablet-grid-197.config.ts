import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Each test builds its own context for the desktop, tablet or phone profile;
// the default use block is the desktop one, as in card 169's config.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /boids-tablet-grid-197\.contract\.spec\.ts/,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5297",
    viewport: { width: 2560, height: 1440 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 3200, height: 1800 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5297 --strictPort",
    url: "http://127.0.0.1:5297",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
