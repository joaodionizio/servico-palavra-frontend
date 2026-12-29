import { expect, test, type Page } from "@playwright/test";

const course = { id: "curso-1", slug: "lectio", titulo: "Lectio Divina", descricao: "Formação de teste", tipo: "texto", publicado: true, favorito: false };

async function mockCatalog(page: Page, fail = false, thumbnail?: string) {
  const writes: string[] = [];
  await page.route("**/mock-api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api/, "");
    const respond = (data: unknown, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });
    if (path === "/auth/me") return respond({ id: "teste", nome: "Pessoa Teste", email: "teste@example.invalid", roles: [] });
    if (path === "/auth/csrf") return respond({ token: "test-csrf" });
    if (path === "/conteudos") return respond({ itens: [{ ...course, urlThumbnail: thumbnail }], pagina: 1, tamanhoPagina: 12, totalItens: 1, totalPaginas: 1 });
    if (path === "/categorias") return respond([]);
    if (path.startsWith("/favoritos/")) {
      writes.push(request.method());
      return respond(null, fail ? 500 : 200);
    }
    return respond(null, 404);
  });
  return writes;
}

for (const width of [320, 390, 768, 1440]) {
  test(`autenticação conserva rótulos e cabe em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/mock-api/**", route => route.fulfill({ status: 401, json: { success: false } }));
    await page.goto("/login");
    await expect(page.locator("form.auth-form")).toHaveAttribute("method", "post");
    await expect(page.getByRole("heading", { name: "Entrar na conta" })).toBeVisible();
    await expect(page.getByLabel("Endereço de e-mail")).toBeVisible();
    await expect(page.getByLabel("Sua senha", { exact: true })).toHaveAttribute("autocomplete", "current-password");
    await expect(page.getByPlaceholder("Digite sua senha")).toBeVisible();
    await expect(page.getByText("“Ignorar as Escrituras é ignorar Cristo.” — São Jerônimo")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "Criar conta" }).click();
    await expect(page.locator("form.auth-form")).toHaveAttribute("method", "post");
    await expect(page.getByRole("heading", { name: "Criar cadastro" })).toBeVisible();
    await expect(page.getByLabel("Seu nome")).toBeVisible();
    await expect(page.getByLabel("Seu e-mail")).toBeVisible();
    await expect(page.getByLabel("Crie uma senha")).toHaveAttribute("autocomplete", "new-password");
    await expect(page.getByLabel("Confirme sua senha")).toHaveAttribute("autocomplete", "new-password");
    await expect(page.getByPlaceholder("Nome completo")).toBeVisible();
    await expect(page.getByPlaceholder("Digite sua senha")).toBeVisible();
    await expect(page.getByPlaceholder("Repita sua senha")).toBeVisible();
    await expect(page.getByText("“Tua palavra é lâmpada para os meus pés e luz para o meu caminho.”")).toBeVisible();
    const quoteFits = await page.locator(".auth-quote").evaluate(quote => {
      const bounds = quote.getBoundingClientRect();
      const visual = quote.closest(".auth-visual")!.getBoundingClientRect();
      return bounds.left >= visual.left && bounds.right <= visual.right;
    });
    expect(quoteFits).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const fail of [false, true]) {
  test(`favorito direto no cartão conserva estado após ${fail ? "falha" : "sucesso"}`, async ({ page }) => {
    const writes = await mockCatalog(page, fail);
    await page.goto("/app/formacoes");
    const favorite = page.getByRole("button", { name: "Favoritar: Lectio Divina" });
    await favorite.click();
    if (fail) {
      await expect(page.getByRole("alert").filter({ hasText: "Não foi possível atualizar o favorito agora." })).toContainText("Não foi possível atualizar o favorito agora.");
      await expect(favorite).toHaveAttribute("aria-pressed", "false");
      expect(writes).toEqual(["POST"]);
    } else {
      const remove = page.getByRole("button", { name: "Remover favorito: Lectio Divina" });
      await expect(remove).toHaveAttribute("aria-pressed", "true");
      await remove.click();
      await expect(favorite).toHaveAttribute("aria-pressed", "false");
      expect(writes).toEqual(["POST", "DELETE"]);
    }
  });
}

test("cartão sem miniatura utiliza a arte local com reserva JPEG", async ({ page }) => {
  await mockCatalog(page);
  await page.goto("/app/formacoes");
  await expect(page.getByText("Formação de teste")).toBeVisible();
  const picture = page.locator(".sp-content-cover picture").first();
  await expect(picture).toBeVisible();
  await expect(picture.locator("source")).toHaveAttribute("type", "image/avif");
  const image = picture.locator("img");
  await expect(image).toHaveAttribute("src", /v14-estudo\.jpg$/);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await image.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/\.avif$/);
});

test("miniatura local conhecida usa a variante AVIF equivalente", async ({ page }) => {
  await mockCatalog(page, false, "/visual/v14-oracao.jpg");
  await page.goto("/app/formacoes");
  const image = page.locator(".sp-content-cover picture img").first();
  await expect(image).toHaveAttribute("src", /v14-oracao\.jpg$/);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await image.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/v14-oracao(?:-480)?\.avif$/);
});

test("início e plano apresentam os textos aprovados em tempo de execução", async ({ page }) => {
  const plan = { id: "plano", nome: "Plano pastoral", ativo: true, duracaoAnos: 1, duracaoMeses: 2,
    totalDias: 425, diasConcluidos: 1, progresso: 100 / 425, dataInicio: "2026-01-01", status: "Ativo",
    calendarioAtrasos: { hoje: "2026-01-02", diasEmAtraso: 0 } };
  const reading = { id: "dia-2", diaNumero: 2, mesNumero: 1, leiturasTexto: "1 João 5, Salmos 2", concluido: false };
  const course = { id: "c", slug: "lectio", titulo: "Lectio Divina", descricao: "Descrição completa", tipo: "texto", publicado: true };
  await page.route("**/mock-api/**", route => {
    const path = new URL(route.request().url()).pathname.replace("/mock-api/api", "");
    const data = path === "/auth/me" ? { id: "u", nome: "Maria Silva", email: "m@example.invalid", roles: [] }
      : path === "/dashboard/me" ? { planoBiblicoAtivo: plan, leituraHoje: reading, possuiPlanoBiblicoAtivo: true,
        formacoesRecentes: [course], favoritosRecentes: [course], conteudosComProgresso: [course],
        estatisticas: { totalFavoritos: 1, totalConteudosConcluidos: 0, percentualPlanoBiblico: 1 } }
      : path === "/planos-biblicos/me/ativo/resumo" ? { plano: plan, totalDias: 425, diasConcluidos: 1, proximaLeitura: reading, primeirosDias: [reading] }
      : null;
    return route.fulfill({ status: data ? 200 : 404, json: { success: Boolean(data), data } });
  });
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Olá, Maria." })).toHaveCount(1);
  await expect(page.getByText("Continue sua caminhada na Palavra.", { exact: true })).toBeVisible();
  for (const title of ["Formações recentes", "Para rever", "Conteúdos para hoje", "Progresso do plano"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Retomar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver plano" })).toHaveAttribute("href", "/app/plano-biblico");
  await expect(page.getByText("424 leituras restantes", { exact: true })).toBeVisible();
});
