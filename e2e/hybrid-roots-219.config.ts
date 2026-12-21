import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Card 219 (hybrid roots) shares the hybrid-lever cards' shape: frames at
// 1440 by 900 and 1366 by 1024, device pixel ratio 2, one worker. Its own
// server is on port 5319 (the earlier hybrid suites use 5310 to 5312 and 5316);
// HYBRID_LEVERS_PORT points it at a server already running.
const port = process.env.HYBRID_LEVERS_PORT ?? "5319";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /hybrid-roots-219\.contract\.spec\.ts/,
  workers: 1,
  outputDir: "../test-results/hybrid-roots-219",
  timeout: 600_000,
  expect: { timeout: 30_000 },
  use: {
    ...base.use,
    baseURL,
    launchOptions:
      process.platform === "darwin"
        ? { args: ["--use-angle=metal", "--enable-gpu", "--disable-gpu-vsync", "--disable-frame-rate-limit"] }
        : {},
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: Boolean(process.env.HYBRID_LEVERS_PORT),
    timeout: 60_000,
  },
});
