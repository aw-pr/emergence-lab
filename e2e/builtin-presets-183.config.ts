import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// A screen larger than the viewport keeps simView out of immersive mode, so
// the sidebar controls are laid out as on a desktop page.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /builtin-presets-183\.contract\.spec\.ts/,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5283",
    viewport: { width: 1440, height: 900 },
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5283 --strictPort",
    url: "http://127.0.0.1:5283",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
