import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const setupFile = fileURLToPath(
  new URL("./src/test/setup.ts", import.meta.url),
);

export default defineConfig({
  test: {
    maxWorkers: 2,
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: [setupFile],
    testTimeout: 30000,
    hookTimeout: 180000,
    restoreMocks: true,
    clearMocks: true,
  },
});
