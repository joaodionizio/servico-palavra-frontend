import { expect, test } from "@playwright/test";

const user = { id: "user-1", nome: "Maria Silva", email: "maria@example.invalid", roles: [] };

test("perfil mantém edição após conflito e permite corrigir e salvar", async ({ page }) => {
  let writes = 0;
  await page.route("**/mock-api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/auth/csrf")) return route.fulfill({ json: { success: true, data: { token: "local" } } });
    if (path.endsWith("/auth/me")) {
      if (request.method() === "PUT") {
        writes++;
        if (writes === 1) return route.fulfill({ status: 409, json: { message: "Email em uso" } });
        return route.fulfill({ json: { success: true, data: { ...user, ...request.postDataJSON() } } });
      }
      return route.fulfill({ json: { success: true, data: user } });
    }
    return route.fulfill({ json: { success: true, data: [] } });
  });
  await page.goto("/app/perfil");
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await page.getByLabel("Email").fill("outro@example.invalid");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.locator('.status-notice[role="alert"]')).toContainText("em uso");
  await expect(page.getByLabel("Email")).toHaveValue("outro@example.invalid");
  await page.getByLabel("Email").fill("maria.nova@example.invalid");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.locator('.status-notice[role="status"]')).toContainText("Perfil atualizado");
  await expect(page.getByText("maria.nova@example.invalid")).toBeVisible();
  expect(writes).toBe(2);
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`perfil se adapta a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/mock-api/**", route => route.fulfill({ json: { success: true, data: user } }));
    await page.goto("/app/perfil");
    await page.getByRole("button", { name: "Editar perfil" }).click();
    await expect(page.getByLabel("Nome")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("button", { name: "Editar perfil" })).toBeVisible();
  });
}
