import { defineConfig, devices } from "@playwright/test";

const disabledRecovery = process.env.TEST_PASSWORD_RECOVERY_DISABLED === "true";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: disabledRecovery ? "**/password-recovery-disabled.spec.ts" : "**/*.spec.ts",
  testIgnore: disabledRecovery ? [] : "**/password-recovery-disabled.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "line" : "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ],
  webServer: [{
    command: `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=${!disabledRecovery} NEXT_PUBLIC_API_URL=/mock-api npm run dev -- --hostname 127.0.0.1 --port 3000`,
    url: "http://127.0.0.1:3000/login",
    reuseExistingServer: false,
    timeout: 120_000
  }, {
    command: "NEXT_PUBLIC_API_URL=/api/backend API_BACKEND_URL=http://127.0.0.1:3104 npm run dev -- tests/fixtures/session-app --hostname 127.0.0.1 --port 3103",
    url: "http://127.0.0.1:3103",
    reuseExistingServer: false,
    timeout: 120_000
  }]
});
