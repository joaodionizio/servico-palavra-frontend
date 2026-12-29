import { expect, test } from "@playwright/test";

const maintenanceHeaders = { "X-ServicoPalavra-Maintenance": "active", "Retry-After": "60" };

test("maintenance replaces protected screen without treating the session as expired", async ({ page }) => {
  let calls = 0;
  await page.route("**/mock-api/**", async (route) => {
    calls++;
    await route.fulfill({ status: 503, headers: maintenanceHeaders, json: { success: false } });
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/app/dashboard");
  await expect(page.getByRole("heading", { name: "Serviço em manutenção" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(calls).toBe(1);
});

test("maintenance during CSRF preparation avoids automatic retries or writes", async ({ page }) => {
  const methods: string[] = [];
  await page.route("**/mock-api/**", async (route) => {
    methods.push(route.request().method());
    await route.fulfill({ status: 503, headers: maintenanceHeaders, json: { success: false } });
  });
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("teste@example.invalid");
  await page.getByLabel("Sua senha", { exact: true }).fill("SenhaTeste123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Serviço em manutenção" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(methods).toEqual(["GET"]);
});
