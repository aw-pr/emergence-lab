import { defineConfig } from "@playwright/test";
import base from "./hybrid-roots-219.config.ts";
const port = 5424;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  ...base, testMatch: /opens-cascade-224\.contract\.spec\.ts/,
  outputDir: "../test-results/opens-cascade-224",
  use: { ...base.use, baseURL: url },
  webServer: { command: "npm run dev -- --host 127.0.0.1 --port " + port + " --strictPort",
    url, reuseExistingServer: false, timeout: 60_000 },
});
