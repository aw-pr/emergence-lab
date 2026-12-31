import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// The default config reuses whatever is listening on port 5173, which may be a
// build other than the one under test. This runs the inside-out cycling
// contract on its own server instead; INSIDE_OUT_PORT points it at a server
// already running.
const port = process.env.INSIDE_OUT_PORT ?? "5320";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /inside-out-cycling\.contract\.spec\.ts/,
  outputDir: "../test-results/inside-out-cycling-98",
  use: { ...base.use, baseURL },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: Boolean(process.env.INSIDE_OUT_PORT),
    timeout: 60_000,
  },
});
