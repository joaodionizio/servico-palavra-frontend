import { expect, test, type Page } from "@playwright/test";

const person = { id: "00000000-0000-0000-0000-000000000001", nome: "Pessoa Teste", email: "teste@example.invalid", roles: [] };
const course = { id: "curso-1", slug: "lectio", titulo: "Lectio Divina", descricao: "Formação de teste", tipo: "texto", publicado: true };
const plan = { id: "plano-1", nome: "Plano anual", duracaoMeses: 12, duracaoDias: 365, dataInicio: "2026-01-01", status: "Ativo" };
const initialDays = Array.from({ length: 7 }, (_, index) => ({
  id: `dia-${index + 1}`, diaNumero: index + 1, mesNumero: index + 1,
  leiturasTexto: index === 0 ? "Gênesis 1" : "João 1", concluido: false
}));

async function mockExperience(page: Page, failWrite = false) {
  let favorite = false, completed = false;
  const days = initialDays.map(day => ({ ...day }));
  const writes: string[] = [];
  await page.route("**/mock-api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api/, "");
    const method = request.method();
    const respond = (data: unknown, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });
    if (path === "/auth/me") return respond(person);
    if (path === "/auth/csrf") return respond({ token: "test-csrf" });
    if (path === "/dashboard/me") return respond({
      formacoesRecentes: [course], favoritosRecentes: [], conteudosComProgresso: [course],
      planoBiblicoAtivo: { ...plan, totalDias: 365, diasConcluidos: 0, percentual: 0 },
      leituraHoje: days[0], estatisticas: { totalFavoritos: 0, totalConteudosConcluidos: 0, percentualPlanoBiblico: 0 }
    });
    if (path === "/planos-biblicos/me/ativo/resumo") {
      return respond({ plano: plan, totalDias: 365, diasConcluidos: days.filter(d => d.concluido).length,
        sequencia: 0, proximaLeitura: days.find(d => !d.concluido) ?? null, primeirosDias: days });
    }
    if (path === "/planos-biblicos/me/ativo/cronograma") return respond({ plano: plan, dias: days });
    if (path.startsWith("/planos-biblicos/dias/") && method === "POST") {
      writes.push(method + " " + path);
      if (failWrite) return respond(null, 500);
      const day = days.find(d => path.includes("/" + d.id + "/"));
      if (day) day.concluido = path.endsWith("/concluir");
      return respond(null);
    }
    if (path === "/conteudos/lectio") return respond({ ...course, favorito: favorite, concluido: completed });
    if (path.startsWith("/favoritos/") || path.startsWith("/progresso/conteudos/")) {
      writes.push(method + " " + path);
      if (failWrite) return respond(null, 500);
      if (path.startsWith("/favoritos/")) favorite = method === "POST";
      else completed = method === "POST";
      return respond(null);
    }
    return respond(null, 404);
  });
  return writes;
}

for (const width of [390, 768, 1440]) {
  test(`jornada adaptativa e navegação em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockExperience(page);
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Progresso do plano" })).toBeVisible();
    if (width < 680) {
      const summary = await page.getByRole("heading", { name: "Progresso do plano" }).boundingBox();
      const continuation = await page.getByText("Continuar formação", { exact: true }).first().boundingBox();
      expect(summary!.y).toBeLessThan(continuation!.y);
    }
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
    expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
    const nav = page.getByRole("navigation", { name: width < 1024 ? "Navegação rápida" : "Navegação principal" });
    await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Plano bíblico" }).click();
    await expect(page.getByRole("heading", { name: "Progresso do plano" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Plano bíblico" })).toHaveAttribute("aria-current", "page");
  });
}

test("menu móvel fecha por Escape e devolve o foco", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockExperience(page);
  await page.goto("/app");
  const toggle = page.getByRole("button", { name: "Abrir menu" });
  await toggle.click();
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("favorito e conclusão permitem desfazer com uma gravação por ação", async ({ page }) => {
  const writes = await mockExperience(page);
  await page.goto("/app/formacoes/lectio");
  await page.getByRole("button", { name: "Favoritar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Adicionado aos favoritos.");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByRole("button", { name: "Favoritar", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Marcar como concluído" }).click();
  await expect(page.getByRole("status")).toContainText("Formação concluída.");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByRole("button", { name: "Marcar como concluído" })).toHaveAttribute("aria-pressed", "false");
  expect(writes).toHaveLength(4);
});

test("falha de favorito restaura estado e anuncia erro", async ({ page }) => {
  await mockExperience(page, true);
  await page.goto("/app/formacoes/lectio");
  await page.getByRole("button", { name: "Favoritar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível" })).toContainText("Não foi possível atualizar o favorito");
  await expect(page.getByRole("button", { name: "Favoritar", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Desfazer" })).toHaveCount(0);
});

test("leitura concluída pode ser desfeita após confirmação", async ({ page }) => {
  const writes = await mockExperience(page);
  await page.goto("/app/plano-biblico");
  await page.getByRole("button", { name: "Marcar como concluído" }).click();
  await expect(page.getByRole("status")).toContainText("Leitura concluída.");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByRole("status")).toContainText("Leitura desmarcada.");
  expect(writes).toEqual(["POST /planos-biblicos/dias/dia-1/concluir", "POST /planos-biblicos/dias/dia-1/desmarcar"]);
});

test("cronograma móvel expande meses e fecha painel com Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockExperience(page);
  await page.goto("/app/cronograma");
  const section = page.getByRole("button", { name: /Meses 7 ao 7/ });
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await section.click();
  await expect(section).toHaveAttribute("aria-expanded", "true");
  const month = page.getByRole("button", { name: /Mês 7/ });
  await month.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(month).toBeFocused();
});

test("movimento reduzido desativa a animação de entrada", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockExperience(page);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
  const duration = await page.locator(".sp-route-enter").evaluate(el => getComputedStyle(el).animationDuration);
  expect(Number.parseFloat(duration)).toBeLessThan(0.01);
});

test("pré-carrega a arte de leitura somente nas páginas que a utilizam", async ({ page }) => {
  await mockExperience(page);
  await page.goto("/app");
  await expect(page.locator('link[rel="preload"][as="image"][href="/visual/v14-biblia.avif"]')).toHaveCount(1);
  await page.goto("/app/formacoes");
  await expect(page.getByRole("heading", { name: "Formações" })).toBeVisible();
  await expect(page.locator('link[rel="preload"][as="image"][href="/visual/v14-biblia.avif"]')).toHaveCount(0);
});
