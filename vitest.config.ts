import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { configureTestDatabaseEnvironment } from "./scripts/test-database-safety.mjs";

configureTestDatabaseEnvironment(process.env);

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // Integration tests share one local PostgreSQL database; keep queue claims deterministic.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": root,
    },
  },
});
