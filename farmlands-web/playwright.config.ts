import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 100000,
  expect: { timeout: 12000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.BROWSER_PATH,
      args: ["--disable-dev-shm-usage"],
    },
  },
  webServer: [
    {
      command: "node scripts/demo.mjs",
      cwd: "../farmlands-api",
      url: "http://127.0.0.1:4000/api/v1/health",
      timeout: 120000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 8000 },
    },
    {
      command: "npm run start -- --hostname 127.0.0.1",
      url: "http://127.0.0.1:3000",
      timeout: 90000,
    },
  ],
});
