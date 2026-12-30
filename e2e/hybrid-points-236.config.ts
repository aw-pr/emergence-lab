import { defineConfig } from "@playwright/test";
import base from "./hybrid-roots-219.config.ts";
const port = 5446;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /hybrid-points-236\.contract\.spec\.ts/,
  outputDir: "../test-results/hybrid-points-236",
  timeout: 300_000,
  use: { ...base.use, baseURL: url },
  projects: [{ name: "chromium" }],
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
