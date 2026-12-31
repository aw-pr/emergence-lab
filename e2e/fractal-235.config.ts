import { defineConfig } from "@playwright/test";
import base from "./fractal-lit-198.config.ts";
const port = 5436;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /fractal-235\.spec\.ts/,
  outputDir: "../test-results/fractal-235",
  use: { ...base.use, baseURL: url },
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
