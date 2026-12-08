import { defineConfig, devices } from "@playwright/test";

// Playwright enables FORCE_COLOR on workers; drop NO_COLOR so Node does not warn.
delete process.env.NO_COLOR;

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:4360";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "e2e-results.json" }]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: "node .output/server/index.mjs",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 30_000,
      },
});
