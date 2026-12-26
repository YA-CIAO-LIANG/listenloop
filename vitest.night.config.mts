import { defineConfig } from "vitest/config";

/**
 * Runs scripts/official-night.record.ts (D307), which calls the paid
 * APIs: only through `npm run official:night`, never with the test
 * suite, and without tests/setup-network.ts.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["scripts/official-night.record.ts"],
    environment: "node",
    testTimeout: 3_600_000,
  },
});
