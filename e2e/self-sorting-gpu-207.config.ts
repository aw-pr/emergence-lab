import { defineConfig } from "@playwright/test";
import base from "./self-sorting-gpu-206.config.ts";

const baseURL = "http://127.0.0.1:5307";
export default defineConfig({
  ...base,
  testMatch: /self-sorting-gpu-207\.contract\.spec\.ts/,
  use: { ...base.use, baseURL },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5307 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
  },
});
