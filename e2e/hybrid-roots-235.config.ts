import { defineConfig } from "@playwright/test";
import base from "./hybrid-roots-219.config.ts";
const port = 5435;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /hybrid-roots-235\.spec\.ts/,
  outputDir: "../test-results/hybrid-roots-235",
  timeout: 900_000,
  use: { ...base.use, baseURL: url },
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
