import { defineConfig } from "@playwright/test";
import base from "./hybrid-roots-219.config.ts";
const port = 5425;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /eased-opening-225\.contract\.spec\.ts/,
  outputDir: "../test-results/eased-opening-225",
  use: { ...base.use, baseURL: url },
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
