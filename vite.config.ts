import { defineConfig } from "vite";

// A production build leaves out the sims in registry.ts's UNRELEASED_SLUGS.
export default defineConfig(({ mode }) => ({
  define: { __LAB_HIDE_UNRELEASED__: JSON.stringify(mode === "production") },
}));
