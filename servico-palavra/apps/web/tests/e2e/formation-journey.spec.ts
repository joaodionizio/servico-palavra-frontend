import { expect, test, type Page } from "@playwright/test";

const course = (index: number) => ({
  id: "curso-" + index, slug: "curso-" + index, titulo: "Formação " + index,
  descricao: "Descrição da formação.", tipo: "texto", publicado: true,
  categoria: { id: "cat", slug: "biblia", nome: "Bíblia" },
  urlThumbnail: "https://i.ytimg.com/vi/invalido/mqdefault.jpg", favorito: false,
  materiais: [{ id: "mat", titulo: "Material de leitura", tipo: "pdf", url: "https://example.invalid/material.pdf" }]
});

async function mockFormations(page: Page) {
  const queries: string[] = [];
  let failMore = true;
  await page.route("**/mock-api/**", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/mock-api", "");
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === "/api/auth/me") return ok({ id: "user", nome: "Pessoa Teste", email: "teste@example.invalid", roles: [] });
    if (path === "/api/categorias") return ok([{ id: "cat", slug: "biblia", nome: "Bíblia" }]);
    if (path === "/api/conteudos") {
      queries.push(url.search);
      const pageNumber = Number(url.searchParams.get("pagina"));
      if (pageNumber === 2 && failMore) {
        failMore = false;
        return route.fulfill({ status: 400, json: { success: false } });
      }
      return ok({ itens: [course(pageNumber)], pagina: pageNumber, tamanhoPagina: 12, totalItens: 13, totalPaginas: 2 });
    }
    if (path === "/api/conteudos/curso-1" || path === "/api/conteudos/curso-2") return ok(course(Number(path.at(-1))));
    return route.fulfill({ status: 404, json: { success: false } });
  });
  await page.route("https://i.ytimg.com/**", route => route.abort());
  return queries;
}

test("busca, filtros, paginação e retorno preservam a jornada", async ({ page }) => {
  const queries = await mockFormations(page);
  await page.goto("/app/formacoes");
  await page.getByLabel("Buscar formações por título ou tema").fill("oração");
  await page.getByLabel("Filtrar por categoria").selectOption("biblia");
  await page.getByLabel("Filtrar por tipo de conteúdo").selectOption("texto");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/busca=ora%C3%A7%C3%A3o/);
  await expect(page.getByRole("heading", { name: "Formação 1" })).toBeVisible();
  expect(queries.at(-1)).toContain("categoriaSlug=biblia");
  expect(queries.at(-1)).toContain("tipo=5");
  await page.getByRole("button", { name: "Carregar mais" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível carregar mais" })).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais" }).click();
  await expect(page.getByRole("heading", { name: "Formação 2" })).toBeVisible();
  await page.getByRole("link", { name: "Ver formação" }).last().click();
  await expect(page.getByRole("heading", { name: "Formação 2" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Material de leitura/ })).toBeVisible();
  await page.getByRole("link", { name: "Voltar às formações" }).click();
  await expect(page.getByLabel("Buscar formações por título ou tema")).toHaveValue("oração");
  await expect(page.getByLabel("Filtrar por categoria")).toHaveValue("biblia");
  await expect(page.getByRole("heading", { name: "Formação 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Formação 2" })).toBeVisible();
});

test("retorno externo é descartado e capa com falha mantém o cartão utilizável", async ({ page }) => {
  await mockFormations(page);
  await page.goto("/app/formacoes/curso-1?retorno=https%3A%2F%2Fexample.invalid");
  await expect(page.getByRole("link", { name: "Voltar às formações" })).toHaveAttribute("href", "/app/formacoes");
  await page.getByRole("link", { name: "Voltar às formações" }).click();
  await expect(page.getByRole("heading", { name: "Formação 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver formação" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("filtros e detalhe cabem em 320px com movimento reduzido", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await mockFormations(page);
  await page.goto("/app/formacoes");
  await page.getByRole("link", { name: "Ver formação" }).first().click();
  await expect(page.getByRole("heading", { name: "Formação 1" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByRole("link", { name: "Voltar às formações" }).click();
  await expect(page.getByLabel("Buscar formações por título ou tema")).toBeVisible();
});
