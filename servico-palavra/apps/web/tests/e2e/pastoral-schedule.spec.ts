import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

type Day = { id: string; diaNumero: number; mesNumero: number; leiturasTexto: string; concluido: boolean; dataPrevista: string };
function generatedDays(duration: number): Day[] {
  return JSON.parse(readFileSync(join(__dirname, "../fixtures/plano-pastoral-" + duration + ".json"), "utf8"));
}

const expected = [
  ["Cartas Joaninas, Evangelhos e Cartas Apostólicas", "1 João 1; 1 João 2; 1 João 3"],
  ["Evangelhos e Cartas Apostólicas", "Colossenses 1; Colossenses 2; Colossenses 3"],
  ["Evangelhos e Cartas Apostólicas", "Atos 12; Atos 13; Salmos 61"],
  ["Cartas Joaninas, Evangelhos e Cartas Apostólicas", "Mateus 27; Salmos 91; Mateus 28"],
  ["Deuterocanônicos", "João 2; Salmos 121; João 3"],
  ["Pentateuco, Sapienciais e Deuterocanônicos", "Eclesiástico 35; Eclesiástico 36; Eclesiástico 37"],
  ["Pentateuco", "Gênesis 41; Gênesis 42; Gênesis 43"],
  ["Pentateuco e Históricos", "Números 30; Números 31; Números 32"],
  ["Históricos e Profetas", "2 Samuel 12; 2 Samuel 13; 2 Samuel 14"],
  ["Profetas", "Isaías 14; Isaías 15; Isaías 16"],
  ["Históricos e Profetas", "Ezequiel 16; Ezequiel 17; Ezequiel 18"],
  ["Históricos, Profetas e Deuterocanônicos", "2 Crônicas 17; 2 Crônicas 18; 2 Crônicas 19"],
  ["Sapienciais e Deuterocanônicos", "Ester 8; Ester 9; Ester 10"],
  ["Pentateuco, Profetas e Deuterocanônicos", "2 Macabeus 4; 2 Macabeus 5; 2 Macabeus 6"],
  ["Pentateuco", "Deuteronômio 20; Deuteronômio 21; Deuteronômio 22"]
];
const titles = [
  "Meses 1 ao 6: Cartas Joaninas, Evangelhos, Cartas Apostólicas, Pentateuco, Sapienciais e Deuterocanônicos",
  "Meses 7 ao 12: Pentateuco, Históricos, Profetas e Deuterocanônicos",
  "Meses 13 ao 15: Pentateuco, Profetas, Sapienciais e Deuterocanônicos"
];

async function mockPlan(page: Page, duration: number, completed = 0, readings?: string[]) {
  const days = generatedDays(duration).map((d, i) => ({
    ...d, leiturasTexto: readings?.[d.mesNumero - 1] ?? d.leiturasTexto, concluido: i < completed
  }));
  const plan = { id: "pastoral", nome: "Plano pastoral", ativo: true, totalDias: duration,
    duracaoAnos: Math.floor(duration / 365), duracaoMeses: duration === 425 ? 2 : duration === 180 ? 6 : 0,
    diasConcluidos: completed, sequencia: completed, dataInicio: "2026-01-01", status: "Ativo",
    calendarioAtrasos: { hoje: "2026-01-01", diasEmAtraso: 0 } };
  const writes: string[] = [];
  await page.route("**/mock-api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/mock-api", "");
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === "/api/auth/me") return ok({ id: "user", nome: "Pessoa Teste", email: "teste@example.invalid", roles: [] });
    if (path === "/api/auth/csrf") return ok({ token: "test-csrf" });
    if (path === "/api/planos-biblicos/me/ativo/cronograma") return ok({ plano: plan, dias: days });
    if (path === "/api/planos-biblicos/me/ativo/resumo") return ok({ plano: plan, totalDias: duration,
      diasConcluidos: days.filter(d => d.concluido).length, primeirosDias: days.slice(0, 7),
      proximaLeitura: days.find(d => !d.concluido) });
    if (path === "/api/planos-biblicos/me/historico") return ok([{ ...plan, id: "historico", status: "Substituido", ativo: false }]);
    if (path === "/api/planos-biblicos/historico/dias") return ok(days);
    if (request.method() === "POST" && /\/dias\/dia-\d+\/(concluir|desmarcar)$/.test(path)) {
      writes.push(path);
      const id = path.split("/").at(-2);
      const day = days.find(d => d.id === id);
      if (day) day.concluido = path.endsWith("/concluir");
      return ok(null);
    }
    return route.fulfill({ status: 404, json: { success: false } });
  });
  return { writes };
}

test("cronograma gerado de 425 dias reproduz as três capturas", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mockPlan(page, 425);
  await page.goto("/app/cronograma");
  for (const title of titles) await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  for (const [i, [phase, summary]] of expected.entries()) {
    const card = page.getByRole("button", { name: new RegExp("^Mês " + (i + 1) + "\\b") });
    await expect(card).toContainText(phase);
    await expect(card).toContainText(summary);
    await expect(card).toContainText("0/" + (i === 14 ? 5 : 30) + " dias");
    await expect(card).not.toContainText("Leituras mistas");
  }
  await page.getByRole("button", { name: /^Mês 15\b/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("0/5 dias");
  await expect(dialog.getByText("Dia 425", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Mês 15\b/ })).toBeFocused();
});

for (const duration of [180, 365, 730]) {
  test("duração variável " + duration + " conserva mês parcial e sequência", async ({ page }) => {
    await mockPlan(page, duration, 31);
    await page.goto("/app/cronograma");
    const last = Math.ceil(duration / 30);
    const card = page.getByRole("button", { name: new RegExp("^Mês " + last + "\\b") });
    await expect(card).toContainText("0/" + (duration % 30 || 30) + " dias");
    await expect(page.getByRole("button", { name: /^Mês 1\b/ })).toContainText("30/30 dias");
    await expect(page.getByRole("button", { name: /^Mês 2\b/ })).toContainText("1/30 dias");
  });
}

test("histórico é somente consulta e não perde referências", async ({ page }) => {
  const { writes } = await mockPlan(page, 425, 31);
  await page.goto("/app/plano-biblico/historico");
  await page.getByRole("button", { name: /^Mês 15\b/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Deuteronômio 20");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Concluir|Desmarcar/ })).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test("cronograma móvel expande períodos e atualiza progresso com conclusão e desfazer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { writes } = await mockPlan(page, 425, 31);
  await page.goto("/app/cronograma");
  const section = page.getByRole("button", { name: /Meses 13 ao 15/ });
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await section.click();
  await page.getByRole("button", { name: /^Mês 15\b/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Concluir" }).first().click();
  await expect(dialog).toContainText("1/5 dias");
  const undo = dialog.getByRole("button", { name: "Desmarcar" }).first();
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(dialog).toContainText("0/5 dias");
  expect(writes).toEqual(["/api/planos-biblicos/dias/dia-421/concluir", "/api/planos-biblicos/dias/dia-421/desmarcar"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("classificação mantém limites, acentos, espaços e prioridade por período", async ({ page }) => {
  await mockPlan(page, 180, 0, ["João 1", "Jó 2", "Eclesiástico 3", "1   João 4", "xmateus 5", "Salmos 6"]);
  await page.goto("/app/cronograma");
  const phases = ["Evangelhos", "Sapienciais", "Deuterocanônicos", "Cartas Joaninas", "Leituras mistas", "Sapienciais"];
  for (const [index, phase] of phases.entries()) {
    await expect(page.getByRole("button", { name: new RegExp("^Mês " + (index + 1) + "\\b") })).toContainText(phase);
  }
  await expect(page.getByRole("heading", { name: "Meses 1 ao 6: Cartas Joaninas, Sapienciais e Deuterocanônicos" })).toBeVisible();
});
