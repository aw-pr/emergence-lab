import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Card 216 (hybrid seams) shares the hybrid-lever cards' shape: frames at
// 1440 by 900 and 1366 by 1024, device pixel ratio 2, one worker. Its own
// server defaults to port 5316 (not 5312, which other cards' seats use);
// HYBRID_LEVERS_PORT points it at a server already running.
const port = process.env.HYBRID_LEVERS_PORT ?? "5316";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /hybrid-seams-216\.contract\.spec\.ts/,
  workers: 1,
  outputDir: "../test-results/hybrid-seams-216",
  timeout: 1_200_000,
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
