import { defineConfig, devices } from "@playwright/test";

const webPort = process.env.TEST_WEB_PORT ?? "3000";
const sessionPort = process.env.TEST_SESSION_PORT ?? "3103";
const apiPort = process.env.TEST_API_PORT ?? "3104";
const useBuild = process.env.TEST_USE_BUILD === "true";
const disabledRecovery = process.env.TEST_PASSWORD_RECOVERY_DISABLED === "true";
const devBundler = process.env.TEST_USE_WEBPACK === "true" ? " --webpack" : "";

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
    baseURL: `http://127.0.0.1:${webPort}`,
    launchOptions: process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"] } : undefined,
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
    command: useBuild ? `npm run start -- --hostname 127.0.0.1 --port ${webPort}` : `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=${!disabledRecovery} NEXT_PUBLIC_API_URL=/mock-api npm run dev -- --hostname 127.0.0.1 --port ${webPort}${devBundler}`,
    url: `http://127.0.0.1:${webPort}/login`,
    reuseExistingServer: false,
    timeout: 120_000
  }, {
    command: useBuild ? `API_BACKEND_URL=http://127.0.0.1:${apiPort} ./node_modules/.bin/next start tests/fixtures/session-app --hostname 127.0.0.1 --port ${sessionPort}` : `NEXT_PUBLIC_API_URL=/api/backend API_BACKEND_URL=http://127.0.0.1:${apiPort} npm run dev -- tests/fixtures/session-app --hostname 127.0.0.1 --port ${sessionPort}${devBundler}`,
    url: `http://127.0.0.1:${sessionPort}`,
    reuseExistingServer: false,
    timeout: 120_000
  }]
});
