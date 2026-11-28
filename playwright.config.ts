import { defineConfig, devices } from "@playwright/test";

// Requires the local stack (scripts/dev-stack/start.sh --reset) and a built app.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://localhost:3000", locale: "he-IL", trace: "off", ...devices["iPhone 13"], defaultBrowserType: "chromium" },
  webServer: { command: "npm run start", url: "http://localhost:3000", reuseExistingServer: true, timeout: 60_000 },
});
