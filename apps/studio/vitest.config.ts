import { defineConfig } from "vitest/config";

// Playwright specs live in e2e/ and run via `pnpm e2e`, not Vitest.
export default defineConfig({
  test: { include: ["lib/**/*.test.ts", "components/**/*.test.{ts,tsx}"], exclude: ["e2e/**", "node_modules/**"] },
});
