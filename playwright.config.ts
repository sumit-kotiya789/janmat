import "./scripts/load-env"; // ADMIN_* for the test's cleanup step
import { defineConfig, devices } from "@playwright/test";

// Smoke test against a running app with seeded data (npm run seed). Reuses `npm run dev` if it is up.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 600_000, // a cold `next dev` compiles each page on first hit; that can take minutes on slow disks
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 180_000 },
});
