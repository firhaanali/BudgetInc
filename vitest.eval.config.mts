import { defineConfig } from "vitest/config";
import path from "node:path";

// Runs the AI evals against the real model with the key from .env.local
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "test/server-only.ts"),
    },
  },
  test: {
    include: ["evals/**/*.eval.ts"],
    testTimeout: 60_000,
    env: { TZ: "UTC" },
  },
});
