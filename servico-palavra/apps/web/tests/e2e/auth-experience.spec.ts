import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";

async function mockAuth(page: Page, theme: "light" | "dark") {
  await page.addInitScript(t => {
    localStorage.setItem("servico-palavra-theme", t);
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    }, { once: true });
  }, theme);
  const requests: { path: string; method: string; csrf?: string }[] = [];
  await page.route("**/mock-api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push({ path, method: request.method(), csrf: request.headers()["x-csrf-token"] });
    if (path.endsWith("/auth/csrf")) {
      return route.fulfill({ json: { success: true, data: { token: "demo-csrf" } } });
    }
    return route.fulfill({ status: 401, json: { success: false, message: "Credenciais inválidas." } });
  });
  return requests;
}

for (const width of [320, 390, 768, 1024, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    for (const route of ["/login", "/cadastro"]) {
      test(`Autenticação ${route} em ${width}px · ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await mockAuth(page, theme);
        await page.goto(route);
        await expect(page.getByRole("heading", { name: route === "/login" ? "Entrar na conta" : "Criar cadastro" })).toBeVisible();
        const photo = page.locator(".auth-photo");
        await expect(photo).toBeVisible();
        await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
        const layout = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          width: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          theme: document.documentElement.classList.contains("dark")
        }));
        expect(layout.width).toBeLessThanOrEqual(layout.viewport + 1);
        expect(layout.body).toBeLessThanOrEqual(layout.viewport + 1);
        expect(layout.theme).toBe(theme === "dark");
        await page.evaluate(axe.source);
        const violations = await page.evaluate(async () => {
          const runtime = window as unknown as { axe: typeof axe };
          const result = await runtime.axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }
          });
          return result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }));
        });
        expect(violations).toEqual([]);
      });
    }
  }
}

test("Login por teclado anuncia erros e mantém CSRF", async ({ page }) => {
  const requests = await mockAuth(page, "light");
  await page.goto("/login?redirect=https%3A%2F%2Fexample.com");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Endereço de e-mail")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Sua senha", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".auth-form").getByRole("alert")).toContainText("Informe um endereço");
  await expect(page.getByLabel("Endereço de e-mail")).toBeFocused();
  await page.getByLabel("Endereço de e-mail").fill("demo@example.com");
  await page.getByLabel("Sua senha", { exact: true }).fill("SenhaForte123!");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".auth-form").getByRole("alert")).toContainText("Credenciais inválidas");
  expect(requests.filter(r => r.path.endsWith("/auth/login") && r.method === "POST")).toHaveLength(1);
  expect(requests.find(r => r.path.endsWith("/auth/login"))?.csrf).toBe("demo-csrf");
});

test("Cadastro preserva validação e anuncia falha sem criar sessão", async ({ page }) => {
  const requests = await mockAuth(page, "dark");
  await page.goto("/cadastro");
  await page.getByLabel("Seu nome").fill("Pessoa de Teste");
  await page.getByLabel("Seu e-mail").fill("demo@example.com");
  await page.getByLabel("Crie uma senha").fill("SenhaForte123!");
  await page.getByLabel("Confirme sua senha").fill("SenhaDiferente123!");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.locator(".auth-form").getByRole("alert")).toContainText("As senhas não conferem");
  await expect(page.getByLabel("Confirme sua senha")).toBeFocused();
  await expect(page.getByLabel("Confirme sua senha")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Confirme sua senha")).toHaveAttribute("aria-describedby", /.+/);
  expect(requests.filter(r => r.method === "POST")).toHaveLength(0);
});


for (const status of [400, 409, 429]) {
  test(`Cadastro apresenta mensagem segura para resposta ${status}`, async ({ page }) => {
    await page.route("**/mock-api/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/auth/csrf")) return route.fulfill({ json: { success: true, data: { token: "demo-csrf" } } });
      if (path.endsWith("/auth/register")) {
        return route.fulfill({ status, json: { success: false, message: "E-mail já cadastrado." } });
      }
      return route.fulfill({ status: 401, json: { success: false, message: "Sessão ausente." } });
    });
    await page.goto("/cadastro");
    await page.getByLabel("Seu nome").fill("Pessoa de Teste");
    await page.getByLabel("Seu e-mail").fill("demo@example.com");
    await page.getByLabel("Crie uma senha").fill("SenhaForte123!");
    await page.getByLabel("Confirme sua senha").fill("SenhaForte123!");
    await page.getByRole("button", { name: "Criar conta" }).click();
    const notice = page.locator(".auth-form").getByRole("alert");
    await expect(notice).toContainText(status === 429 ? "Muitas tentativas" : "Não foi possível criar sua conta");
    await expect(notice).not.toContainText("já cadastrado");
  });
}

for (const [width, dpr, expectedWidth] of [[390, 1, 480], [390, 2, 832], [390, 3, 960], [1440, 3, 1200]] as const) {
  test(`Fotografia selecionada em ${width}px com DPR ${dpr}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 }, deviceScaleFactor: dpr });
    try {
      const page = await context.newPage();
      const photos: string[] = [];
      page.on("request", request => {
        if (/\/auth-assets\/sentinelas-.*\.(avif|webp)$/.test(request.url())) photos.push(request.url());
      });
      await page.goto("/login");
      const photo = page.locator(".auth-photo");
      await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      const source = await photo.evaluate((image: HTMLImageElement) => image.currentSrc);
      expect(source).toContain(`sentinelas-${expectedWidth}-`);
      expect(photos).toHaveLength(1);
    } finally {
      await context.close();
    }
  });
}

test("Senha fraca no cadastro é anunciada uma vez e mantém o foco no campo", async ({ page }) => {
  const requests = await mockAuth(page, "light");
  await page.goto("/cadastro");
  await page.getByLabel("Seu nome").fill("Pessoa de Teste");
  await page.getByLabel("Seu e-mail").fill("demo@example.com");
  await page.getByLabel("Crie uma senha").fill("abcdefgh");
  await page.getByLabel("Confirme sua senha").fill("abcdefgh");
  await page.getByRole("button", { name: "Criar conta" }).click();
  const alerts = page.locator(".auth-form").getByRole("alert");
  await expect(alerts).toHaveCount(1);
  await expect(alerts).toContainText("A senha não atende aos requisitos informados.");
  await expect(page.getByLabel("Crie uma senha")).toBeFocused();
  await expect(page.getByLabel("Crie uma senha")).toHaveAttribute("aria-invalid", "true");
  expect(requests.filter(r => r.method === "POST")).toHaveLength(0);
});

for (const [route, title] of [
  ["/login", "Entrar na conta"],
  ["/cadastro", "Criar cadastro"],
  ["/esqueci-senha", "Recuperação de senha"],
  ["/redefinir-senha", "Redefinição de senha"]
]) {
  test(`Título identifica a finalidade de ${route}`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveTitle(`${title} | Serviço da Palavra`);
  });
}

test("Controles mantêm limites visíveis em cores forçadas", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/login");
  for (const control of [page.getByLabel("Endereço de e-mail"), page.getByRole("button", { name: "Entrar" })]) {
    const border = await control.evaluate(element => {
      const style = getComputedStyle(element);
      return { width: parseFloat(style.borderTopWidth), style: style.borderTopStyle };
    });
    expect(border.width).toBeGreaterThanOrEqual(1);
    expect(border.style).toBe("solid");
  }
  await page.getByLabel("Endereço de e-mail").focus();
  await expect(page.getByLabel("Endereço de e-mail")).toBeFocused();
});
