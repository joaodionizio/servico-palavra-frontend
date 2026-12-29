// Mesma suíte E2E em Chromium, com webpack e um worker para execução isolada.
const { defineConfig, devices } = require("@playwright/test");
const disabled = process.env.TEST_PASSWORD_RECOVERY_DISABLED === "true";
module.exports = defineConfig({
 testDir: "./tests/e2e",
 testMatch: disabled ? "**/password-recovery-disabled.spec.ts" : "**/*.spec.ts",
 testIgnore: disabled ? [] : ["**/password-recovery-disabled.spec.ts"],
 fullyParallel: true, workers: 1, retries: 0, reporter: "line",
 use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure", screenshot: "only-on-failure" },
 projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
 webServer: [
 { command: "NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=" + !disabled + " NEXT_PUBLIC_API_URL=/mock-api NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3000", url: "http://127.0.0.1:3000/login", reuseExistingServer: false, timeout: 180000 },
 { command: "NEXT_PUBLIC_API_URL=/api/backend API_BACKEND_URL=http://127.0.0.1:3104 NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next dev tests/fixtures/session-app --webpack --hostname 127.0.0.1 --port 3103", url: "http://127.0.0.1:3103", reuseExistingServer: false, timeout: 180000 }
 ]
});
