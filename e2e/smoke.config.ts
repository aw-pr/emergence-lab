import { defineConfig } from "@playwright/test";
import base from "../playwright.config.ts";

// Reuse is off so a smoke result always comes from the Vite server this checkout started.
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /(^|\/)smoke\.spec\.ts$/,
  testIgnore: [],
  use: { ...base.use, baseURL: "http://127.0.0.1:5291" },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5291 --strictPort",
    url: "http://127.0.0.1:5291",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
