import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Card 215 (hybrid drop) shares the hybrid-lever cards' shape. It has no
// frame-time case, so the vsync flags are harmless; frames are captured at
// 1440 by 900 and 1366 by 1024, device pixel ratio 2.
const port = process.env.HYBRID_LEVERS_PORT ?? "5312";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /hybrid-drop-215\.contract\.spec\.ts/,
  workers: 1,
  outputDir: "../test-results/hybrid-drop-215",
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
