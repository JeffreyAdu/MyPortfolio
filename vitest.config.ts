import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests run plain TS (engine, contracts, content schema) without the Worker/RSC plugins.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: resolve(import.meta.dirname, "src/$1") },
      { find: /^server-only$/, replacement: resolve(import.meta.dirname, "tests/server-only-stub.ts") },
    ],
  },
  test: { include: ["tests/**/*.test.ts", "src/**/*.test.ts"] },
});
