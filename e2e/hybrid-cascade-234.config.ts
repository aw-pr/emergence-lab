import { defineConfig } from "@playwright/test";
import base from "./hybrid-roots-219.config.ts";
const port = 5434;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /hybrid-cascade-234\.contract\.spec\.ts/,
  outputDir: "../test-results/hybrid-cascade-234",
  timeout: 900_000,
  use: { ...base.use, baseURL: url },
  projects: [
    { name: "chromium" },
    // Safari's engine draws the operator's view too; launch flags are Chromium's.
    { name: "webkit", grep: /sheets desktop/, use: { browserName: "webkit", launchOptions: {} } },
  ],
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
