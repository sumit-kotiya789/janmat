import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    // Loads .env (or .env.example): secrets for token tests, DATABASE_URL for integration tests.
    setupFiles: ["./scripts/load-env.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
