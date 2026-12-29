import { expect, test } from "@playwright/test";
import axe from "axe-core";

for (const theme of ["light", "dark"] as const) {
  test(`404 em português com retorno interno e teclado · ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: theme === "dark" ? 320 : 1440, height: 800 });
    await page.emulateMedia({ colorScheme: theme });
    const response = await page.goto("/pagina-inexistente?redirect=https://example.invalid");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(theme === "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const link = page.getByRole("link", { name: "Voltar ao início" });
    await expect(link).toHaveAttribute("href", "/app");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.evaluate(axe.source);
    const violations = await page.evaluate(async () => {
      const runtime = window as unknown as { axe: typeof axe };
      return (await runtime.axe.run(document)).violations.map(v => v.id);
    });
    expect(violations).toEqual([]);
    await page.route("**/mock-api/api/auth/me", route => route.fulfill({ status: 401, json: { success: false } }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/login?expired=1&redirect=%2Fapp");
  });
}
