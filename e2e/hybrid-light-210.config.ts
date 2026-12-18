import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Hybrid-lever cards 210 to 212 share this shape. The frame-time case needs
// vsync and the frame-rate limit off; frames are captured at 1440 by 900,
// device pixel ratio 2, the viewport of the 2026-12-18 spike evidence.
const port = process.env.HYBRID_LEVERS_PORT ?? "5310";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /hybrid-light-210\.contract\.spec\.ts/,
  workers: 1,
  outputDir: "../test-results/hybrid-light-210",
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
