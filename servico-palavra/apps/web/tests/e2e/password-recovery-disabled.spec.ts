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
  await expect(page.getByRole("button", { name: "Esqueci minha senha" })).toBeDisabled();
  await expect(page.getByText("Indisponível no momento")).toHaveCount(0);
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

for (const theme of ["light", "dark"] as const) {
  test(`Recuperação indisponível mantém ação legível no tema ${theme}`, async ({ page }) => {
    await page.addInitScript(t => localStorage.setItem("servico-palavra-theme", t), theme);
    for (const route of ["/esqueci-senha", "/redefinir-senha"]) {
      await page.goto(route);
      const link = page.getByRole("link", { name: "Voltar ao login" });
      await expect(link).toBeVisible();
      const contrast = await link.evaluate(element => {
        const style = getComputedStyle(element);
        const luminance = (color: string) => {
          const rgb = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
          const [r, g, b] = rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        };
        const a = luminance(style.color), b = luminance(style.backgroundColor);
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      await link.focus();
      await expect(link).toBeFocused();
    }
  });
}

for (const width of [390, 768]) {
  test(`Aviso de recuperação próximo da fotografia em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ["/esqueci-senha", "/redefinir-senha"]) {
      await page.goto(route);
      const visual = await page.locator(".auth-visual").boundingBox();
      const card = await page.locator(".auth-card").boundingBox();
      const gap = card!.y - visual!.y - visual!.height;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(42);
      await expect(page.getByRole("link", { name: "Voltar ao login" })).toBeInViewport();
    }
  });
}
