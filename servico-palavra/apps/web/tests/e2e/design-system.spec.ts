import { test, expect, type Page, type Route } from "@playwright/test";
import axe from "axe-core";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const user = { id: "demo", nome: "Pessoa de Teste", email: "demo@example.com", roles: ["Admin"] };
const plan = { id: "plano-demo", nome: "Plano demonstrativo", duracaoAnos: 1, duracaoMeses: 0, duracaoDias: 365, dataInicio: "2026-10-01", dataFimPrevista: "2027-09-30", status: "Ativo" };
const days = [{ id: "dia-demo", diaNumero: 1, mesNumero: 1, dataPrevista: "2026-10-01", leiturasTexto: "Gênesis 1–3 e uma referência extensa para verificar a quebra de linha em telas estreitas", concluido: false }];
async function json(route: Route, data: unknown) {
  await route.fulfill({ json: { success: true, data } });
}
async function mock(page: Page, theme: "light" | "dark") {
  await page.addInitScript(t => localStorage.setItem("servico-palavra-theme", t), theme);
  await page.route("**/mock-api/**", async route => {
    const p = new URL(route.request().url()).pathname;
    if (/\/api\/planos-biblicos\/me\/ativo\/(resumo|cronograma)$/.test(p)) return route.fulfill({ status: 404 });
    if (p.endsWith("/api/auth/me")) return json(route, user);
    if (p.endsWith("/api/auth/csrf")) return json(route, { token: "demo-csrf" });
    if (p.endsWith("/api/planos-biblicos/ativo")) return json(route, plan);
    if (p.endsWith("/api/planos-biblicos/plano-demo/dias")) return json(route, days);
    return json(route, []);
  });
}
async function audit(page: Page) {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const runtime = window as unknown as { axe: typeof axe };
    const result = await runtime.axe.run({ include: [[".ui-choice"], [".ui-dialog"], [".ui-field"], [".ui-control"], [".ui-notice"]] }, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }
    });
    return result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }));
  });
}
const evidence = process.env.DESIGN_EVIDENCE_DIR;
for (const width of [320, 390, 768, 1024, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Fundação visual em ${width}px · ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => {
        const style = document.createElement("style");
        style.textContent = "nextjs-portal { display: none !important; }";
        document.addEventListener("DOMContentLoaded", () => document.head.appendChild(style), { once: true });
      });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await mock(page, theme);
      await page.goto("/app/plano-biblico/configurar");
      await expect(page.getByRole("button", { name: "Personalizado" })).toBeVisible();
      await page.getByRole("button", { name: "Personalizado" }).click();
      await expect(page.getByRole("button", { name: "Personalizado" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Meses", exact: true })).toHaveAttribute("aria-pressed", "true");
      expect(await audit(page)).toEqual([]);
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
        body: document.body.scrollWidth
      }));
      expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
      if (evidence && [390, 1440].includes(width)) {
        await mkdir(evidence, { recursive: true });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: path.join(evidence, `configuracao-${width}-${theme}.png`), fullPage: true });
      }
      await page.goto("/app/cronograma");
      const month = page.getByRole("button", { name: /Mês 1/ }).first();
      await month.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Fechar" })).toBeFocused();
      expect(await dialog.evaluate(el => el.matches(":modal"))).toBe(true);
      expect(await audit(page)).toEqual([]);
      if (evidence && [390, 1440].includes(width)) {
        await page.screenshot({ path: path.join(evidence, `cronograma-${width}-${theme}.png`) });
      }
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(month).toBeFocused();
      await page.goto("/admin/conteudos/novo");
      await page.getByRole("button", { name: "Adicionar material" }).click();
      await expect(page.getByLabel("Tipo do material 1")).toBeVisible();
      expect(await audit(page)).toEqual([]);
      await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
      await expect(page.getByLabel("Tipo do material 1")).toBeVisible();
      const zoom = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      expect(zoom.scroll).toBeLessThanOrEqual(zoom.viewport + 1);
      if (evidence) {
        await mkdir(evidence, { recursive: true });
        await writeFile(path.join(evidence, `medidas-${width}-${theme}.json`), JSON.stringify({ dimensions, zoom, axe: "sem violações nos componentes examinados", reducedMotion: true }, null, 2));
      }
    });
  }
}
