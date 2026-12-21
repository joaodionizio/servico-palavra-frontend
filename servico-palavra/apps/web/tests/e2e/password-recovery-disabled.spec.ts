import { expect, test } from "@playwright/test";

test("recuperação desabilitada preserva login e bloqueia formulários por acesso direto", async ({ page }) => {
  const passwordRequests: string[] = [];
  await page.route("**/mock-api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/auth/password/")) passwordRequests.push(path);
    await route.fulfill({ status: 401, json: { success: false } });
  });
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Esqueci minha senha" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Criar conta" })).toBeVisible();

  for (const path of ["/esqueci-senha", "/redefinir-senha#userId=11111111-2222-3333-4444-555555555555&token=simulado", "/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=simulado"]) {
    await page.goto(path);
    await expect(page.getByText("A recuperação de senha está temporariamente indisponível.")).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${path.split(/[?#]/)[0]}$`));
    await page.getByRole("link", { name: "Voltar ao login" }).click();
    await expect(page).toHaveURL(/\/login$/);
  }
  await page.goto("/redefinir-senha");
  await page.evaluate(() => { window.location.hash = "token=simulado"; });
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  expect(passwordRequests).toEqual([]);
});
