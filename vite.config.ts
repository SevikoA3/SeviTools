import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { copyPublicDir: false },
  server: {
    watch: {
      // Editors and formatting tools may truncate then rewrite a module.
      awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 10 },
    },
  },
  test: { include: ["tests/**/*.test.ts"] },
  worker: { format: "es" },
});
