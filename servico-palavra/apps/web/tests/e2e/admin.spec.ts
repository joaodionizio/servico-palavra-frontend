import { expect, test, type Page, type Route } from "@playwright/test";

const adminUser = {
  id: "00000000-0000-0000-0000-000000000010",
  nome: "Pessoa Admin",
  email: "admin@example.com",
  roles: ["Admin"]
};

const regularUser = {
  ...adminUser,
  id: "00000000-0000-0000-0000-000000000011",
  nome: "Pessoa Comum",
  email: "pessoa@example.com",
  roles: []
};

const category = {
  id: "cat-1",
  nome: "Bíblia",
  slug: "biblia",
  descricao: "Formações bíblicas",
  cor: "#0A4F8F",
  icone: "book",
  ordem: 1,
  ativo: true
};

const content = {
  id: "conteudo-1",
  slug: "introducao-evangelhos",
  titulo: "Introdução aos Evangelhos",
  descricao: "Uma formação de teste para o painel administrativo.",
  resumo: "Resumo da formação",
  tipo: 1,
  origem: 1,
  url: "https://www.youtube.com/watch?v=test",
  urlThumbnail: "https://example.com/thumb.jpg",
  duracaoMinutos: 42,
  categoriaConteudoId: category.id,
  categoria: category,
  publicado: false,
  destaque: false,
  ordem: 1,
  materiaisApoio: []
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}

type AdminMockOptions = {
  admin?: boolean;
  actionDelayMs?: number;
};

async function mockAdminApi(page: Page, options: AdminMockOptions = {}) {
  const user = options.admin === false ? regularUser : adminUser;
  let published = content.publicado;
  let categories = [category];

  await page.route("**/mock-api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (path.endsWith("/api/auth/csrf")) {
      return json(route, { success: true, data: { token: "admin-csrf-token" } });
    }

    if (path.endsWith("/api/auth/me")) {
      return json(route, { success: true, data: user });
    }

    if (path.endsWith("/api/admin/categorias") && method === "GET") {
      return json(route, { success: true, data: categories });
    }

    if (path.endsWith("/api/admin/categorias") && method === "POST") {
      if (options.actionDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.actionDelayMs));
      }

      const payload = request.postDataJSON() as Record<string, unknown>;
      const created = {
        id: "cat-2",
        nome: String(payload.nome ?? "Nova categoria"),
        slug: "nova-categoria",
        descricao: String(payload.descricao ?? ""),
        cor: String(payload.cor ?? "#0A4F8F"),
        icone: String(payload.icone ?? ""),
        ordem: 2,
        ativo: true
      };
      categories = [...categories, created];
      return json(route, { success: true, data: created }, 201);
    }

    if (path.match(/\/api\/admin\/categorias\/[^/]+\/status$/) && method === "PATCH") {
      if (options.actionDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.actionDelayMs));
      }
      return route.fulfill({ status: 204 });
    }

    if (path.match(/\/api\/admin\/categorias\/[^/]+$/) && method === "PUT") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      const updated = { ...category, ...payload };
      categories = categories.map((item) => (item.id === category.id ? updated : item));
      return json(route, { success: true, data: updated });
    }

    if (path.match(/\/api\/admin\/categorias\/[^/]+$/) && method === "DELETE") {
      categories = categories.filter((item) => item.id !== category.id);
      return route.fulfill({ status: 204 });
    }

    if (path.endsWith("/api/admin/conteudos") && method === "POST") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      return json(route, { success: true, data: { ...content, ...payload, id: "conteudo-2" } }, 201);
    }

    if (path.includes("/api/admin/conteudos?") || (path.endsWith("/api/admin/conteudos") && method === "GET")) {
      return json(route, {
        success: true,
        data: {
          itens: [{ ...content, publicado: published }],
          pagina: 1,
          tamanhoPagina: 20,
          totalItens: 1,
          totalPaginas: 1
        }
      });
    }

    if (path.endsWith(`/api/admin/conteudos/${content.id}`) && method === "GET") {
      return json(route, { success: true, data: { ...content, publicado: published } });
    }

    if (path.endsWith(`/api/admin/conteudos/${content.id}`) && method === "PUT") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      return json(route, { success: true, data: { ...content, ...payload, publicado: published } });
    }

    if (path.endsWith(`/api/admin/conteudos/${content.id}/publicacao`) && method === "PATCH") {
      if (options.actionDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.actionDelayMs));
      }
      const payload = request.postDataJSON() as { publicado?: boolean };
      published = Boolean(payload.publicado);
      return route.fulfill({ status: 204 });
    }

    if (path.endsWith(`/api/admin/conteudos/${content.id}`) && method === "DELETE") {
      return route.fulfill({ status: 204 });
    }

    if (path.endsWith("/api/auth/logout")) {
      return json(route, { success: true });
    }

    return json(route, { success: true, data: [] });
  });
}

async function expectNoHorizontalOverflow(page: Page) {
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.bodyScrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
}

const viewports = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 }
];

const adminRoutes = [
  { path: "/admin/conteudos", heading: "Conteúdos" },
  { path: "/admin/categorias", heading: "Categorias" },
  { path: "/admin/conteudos/novo", heading: "Novo conteúdo" },
  { path: `/admin/conteudos/${content.id}/editar`, heading: "Editar conteúdo" }
];

for (const viewport of viewports) {
  for (const route of adminRoutes) {
    test(`admin ${route.path} sem overflow horizontal em ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAdminApi(page);
      await page.goto(route.path);
      await expect(page.getByRole("heading", { name: route.heading, exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
}

test("filtro de conteúdos carrega as categorias administrativas", async ({ page }) => {
  await mockAdminApi(page);
  await page.goto("/admin/conteudos");
  await expect(page.getByLabel("Filtrar por categoria").getByRole("option", { name: "Bíblia" })).toHaveCount(1);
});

test("admin conteúdos usa loading e feedback acessível ao publicar", async ({ page }) => {
  await mockAdminApi(page, { actionDelayMs: 300 });
  await page.goto("/admin/conteudos");
  await expect(page.getByRole("heading", { name: "Conteúdos", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  const busyButton = page.getByRole("button", { name: "Atualizando", exact: true });
  await expect(busyButton).toHaveAttribute("aria-busy", "true");
  await expect(busyButton).toBeDisabled();

  await expect(page.locator('.status-notice[role="status"]')).toContainText("Conteúdo publicado.");
  await expect(page.getByText("Publicado", { exact: true })).toBeVisible();
});

test("admin categorias cria categoria com loading e confirmação acessível", async ({ page }) => {
  await mockAdminApi(page, { actionDelayMs: 300 });
  await page.goto("/admin/categorias");
  await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toBeVisible();

  await page.getByLabel(/^Nome/).fill("Liturgia");
  await page.getByRole("button", { name: "Criar categoria", exact: true }).click();
  const busyButton = page.getByRole("button", { name: "Salvando", exact: true });
  await expect(busyButton).toHaveAttribute("aria-busy", "true");
  await expect(busyButton).toBeDisabled();

  await expect(page.locator('.status-notice[role="status"]')).toContainText("Categoria criada.");
  await expect(page.getByText("Liturgia", { exact: true })).toBeVisible();
});

test("usuário sem role Admin permanece bloqueado", async ({ page }) => {
  await mockAdminApi(page, { admin: false });
  await page.goto("/admin/conteudos");

  await expect(page.getByRole("heading", { name: "Área administrativa" })).toBeVisible();
  await expect(page.getByText("Sua conta não possui permissão de administrador para acessar esta área.")).toBeVisible();
});

test("admin root direciona para conteúdos", async ({ page }) => {
  await mockAdminApi(page);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/conteudos/);
  await expect(page.getByRole("heading", { name: "Conteúdos", exact: true })).toBeVisible();
});

test("exclusão administrativa exige confirmação e permite cancelar pelo teclado", async ({ page }) => {
  await mockAdminApi(page);
  let deletes = 0;
  await page.route("**/mock-api/api/admin/conteudos/conteudo-1", async route => {
    if (route.request().method() === "DELETE") deletes++;
    await route.fallback();
  });
  await page.goto("/admin/conteudos");
  const remove = page.getByRole("button", { name: "Excluir", exact: true });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Confirmar exclusão" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  expect(deletes).toBe(0);
});

test("edição preserva materiais omitidos e mantém o formulário após conflito", async ({ page }) => {
  await mockAdminApi(page);
  const writes: Record<string, unknown>[] = [];
  await page.route("**/mock-api/api/admin/conteudos/conteudo-1", async route => {
    if (route.request().method() !== "PUT") return route.fallback();
    writes.push(route.request().postDataJSON());
    await json(route, { success: false, message: "Conflito" }, 409);
  });
  await page.goto("/admin/conteudos/conteudo-1/editar");
  const title = page.getByLabel(/^Título/).first();
  await expect(title).toHaveValue(content.titulo);
  await title.fill("Título em edição");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.locator('.status-notice[role="alert"]')).toContainText("conflito");
  await expect(title).toHaveValue("Título em edição");
  expect(writes).toHaveLength(1);
  expect(writes[0]).not.toHaveProperty("materiaisApoio");
});

test("remoção do último material envia lista vazia", async ({ page }) => {
  await mockAdminApi(page);
  const writes: Record<string, unknown>[] = [];
  await page.route("**/mock-api/api/admin/conteudos/conteudo-1", async route => {
    if (route.request().method() === "GET") {
      return json(route, { success: true, data: { ...content, materiaisApoio: [
        { id: "mat-1", titulo: "Leitura", tipo: 1, url: "https://example.invalid/leitura" }
      ] } });
    }
    if (route.request().method() !== "PUT") return route.fallback();
    writes.push(route.request().postDataJSON());
    await json(route, { success: true, data: content });
  });
  await page.goto("/admin/conteudos/conteudo-1/editar");
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.locator('.status-notice[role="status"]')).toContainText("Conteúdo atualizado");
  expect(writes[0].materiaisApoio).toEqual([]);
});

test("substituição de material envia a lista editada", async ({ page }) => {
  await mockAdminApi(page);
  let payload: Record<string, unknown> | undefined;
  await page.route("**/mock-api/api/admin/conteudos/conteudo-1", async route => {
    if (route.request().method() === "GET") {
      return json(route, { success: true, data: { ...content, materiaisApoio: [
        { id: "mat-1", titulo: "Leitura anterior", tipo: 1, url: "https://example.invalid/anterior" }
      ] } });
    }
    if (route.request().method() !== "PUT") return route.fallback();
    payload = route.request().postDataJSON();
    await json(route, { success: true, data: content });
  });
  await page.goto("/admin/conteudos/conteudo-1/editar");
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar material" }).click();
  await page.getByLabel("Título do material 1").fill("Nova leitura");
  await page.getByLabel("URL do material 1").fill("https://example.invalid/nova");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.locator('.status-notice[role="status"]')).toContainText("Conteúdo atualizado");
  expect(payload?.materiaisApoio).toEqual([expect.objectContaining({ titulo: "Nova leitura", url: "https://example.invalid/nova" })]);
});

test("cabeçalho administrativo reserva a linha de ações em largura intermediária", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await mockAdminApi(page);
  await page.goto("/admin/conteudos");
  await page.evaluate(() => document.fonts.ready);
  const heading = await page.getByRole("heading", { name: "Conteúdos", exact: true }).boundingBox();
  const actions = await page.getByRole("link", { name: "Novo conteúdo" }).boundingBox();
  expect(heading).not.toBeNull();
  expect(actions).not.toBeNull();
  expect(actions!.y).toBeGreaterThan(heading!.y + heading!.height);
});
