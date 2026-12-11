import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// 1440x900 at device pixel ratio 1; the screen is larger than the viewport so
// the standalone page does not enter immersive mode (as card 167's config).
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /neural-cellular-automaton-180\.contract\.spec\.ts/,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5280",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    contextOptions: { screen: { width: 1920, height: 1200 } },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5280 --strictPort",
    url: "http://127.0.0.1:5280",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
