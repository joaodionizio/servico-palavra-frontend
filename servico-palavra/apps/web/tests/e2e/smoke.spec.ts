import { expect, test, type Page, type Route } from "@playwright/test";

const usuario = {
  id: "00000000-0000-0000-0000-000000000001",
  nome: "Pessoa Teste",
  email: "teste@example.com",
  roles: []
};

const dashboard = {
  conteudosConcluidos: 0,
  favoritos: 0,
  possuiPlanoBiblicoAtivo: false,
  formacoesRecentes: [],
  favoritosRecentes: [],
  conteudosComProgresso: [],
  planoBiblicoAtivo: null,
  leituraHoje: null,
  estatisticas: {
    totalFavoritos: 0,
    totalConteudosConcluidos: 0,
    percentualPlanoBiblico: 0
  }
};

type ApiStats = {
  loginCalls: number;
  authMeCalls: number;
  adminCategoryCalls: number;
  logoutCalls: number;
  forgotPasswordCalls: number;
  resetPasswordCalls: number;
};

type MockApiOptions = {
  forgotDelayMs?: number;
  roles?: string[];
  expireOnDashboard?: boolean;
  logoutFailures?: number;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}

async function mockApi(page: Page, authenticated = true, options: MockApiOptions = {}) {
  const sessionUser = { ...usuario, roles: options.roles ?? usuario.roles };
  let expireOnDashboard = options.expireOnDashboard ?? false;
  let remainingLogoutFailures = options.logoutFailures ?? 0;
  const stats: ApiStats = {
    loginCalls: 0,
    authMeCalls: 0,
    adminCategoryCalls: 0,
    logoutCalls: 0,
    forgotPasswordCalls: 0,
    resetPasswordCalls: 0
  };

  await page.route("**/mock-api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith("/api/auth/csrf")) {
      return json(route, { success: true, data: { token: "test-csrf-token" } });
    }

    if (path.endsWith("/api/auth/login") && request.method() === "POST") {
      stats.loginCalls += 1;
      authenticated = true;
      return json(route, { success: true, data: { usuario: sessionUser } });
    }

    if (path.endsWith("/api/auth/password/forgot") && request.method() === "POST") {
      stats.forgotPasswordCalls += 1;
      if (options.forgotDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.forgotDelayMs));
      }
      return json(route, {
        success: true,
        message: "Se existir uma conta com esse e-mail, enviaremos as instruções de recuperação.",
        errors: null
      });
    }

    if (path.endsWith("/api/auth/password/reset") && request.method() === "POST") {
      stats.resetPasswordCalls += 1;
      const payload = request.postDataJSON() as { token?: string };

      if (payload.token === "invalid") {
        return json(route, {
          success: false,
          message: null,
          errors: ["Link de recuperacao invalido ou expirado."]
        }, 400);
      }

      return json(route, {
        success: true,
        message: "Senha redefinida com sucesso.",
        errors: null
      });
    }

    if (path.endsWith("/api/auth/me")) {
      stats.authMeCalls += 1;
      return authenticated
        ? json(route, { success: true, data: sessionUser })
        : json(route, { success: false, message: "Sessão expirada." }, 401);
    }

    if (path.endsWith("/api/dashboard/me")) {
      if (expireOnDashboard) {
        expireOnDashboard = false;
        authenticated = false;
      }

      return authenticated
        ? json(route, { success: true, data: dashboard })
        : json(route, { success: false, message: "Sessão expirada." }, 401);
    }

    if (path.endsWith("/api/admin/categorias")) {
      stats.adminCategoryCalls += 1;
      return sessionUser.roles.includes("Admin")
        ? json(route, { success: true, data: [] })
        : json(route, { success: false, message: "Acesso restrito." }, 403);
    }

    if (path.endsWith("/api/conteudos/formacao")) {
      return json(route, { success: true, data: { id: "formacao-1", titulo: "Formação de teste" } });
    }

    if (path.endsWith("/api/auth/logout")) {
      stats.logoutCalls += 1;
      if (remainingLogoutFailures > 0) {
        remainingLogoutFailures -= 1;
        return json(route, { success: false, message: "Servidor indisponível." }, 503);
      }
      return json(route, { success: true });
    }

    return json(route, { success: true, data: [] });
  });

  return stats;
}

async function submitLogin(page: Page) {
  await page.getByLabel("Endereço de e-mail").fill("teste@example.com");
  await page.getByPlaceholder("Sua senha").fill("senha-teste");
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function signInTo(page: Page, redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  await submitLogin(page);
}

async function signIn(page: Page) {
  const stats = await mockApi(page, true);
  await page.goto("/login");
  await submitLogin(page);
  await expect(page).toHaveURL(/\/app(?:$|[/?#])/, { timeout: 10_000 });
  await expect(page.getByRole("heading", { name: "Sua jornada de formação" })).toBeVisible();
  return stats;
}

test("login usa a resposta do POST sem GET /me redundante", async ({ page }) => {
  const stats = await signIn(page);
  expect(stats.loginCalls).toBe(1);
  expect(stats.authMeCalls).toBe(0);
});

for (const { label, redirect } of [
  { label: "redirect vazio", redirect: "" },
  { label: "URL externa", redirect: "https://example.invalid/formacao" },
  { label: "URL protocol-relative", redirect: "//example.invalid/formacao" },
  { label: "esquema não permitido", redirect: "javascript:void(0)" },
  { label: "barra invertida", redirect: "/app\\dashboard" },
  { label: "caractere de controle", redirect: "/app/dash\tboard" },
  { label: "segmento relativo para fora da área protegida", redirect: "/app/../login" },
  { label: "segmento relativo codificado para fora da área protegida", redirect: "/app/%2e%2e/login" },
  { label: "separador codificado", redirect: "/app/dash%2Fboard" },
  { label: "separador invertido codificado", redirect: "/app/dash%5Cboard" },
  { label: "caractere de controle codificado", redirect: "/app/dash%09board" },
  { label: "caractere de controle Unicode codificado", redirect: "/app/dash%C2%85board" },
  { label: "codificação em camadas", redirect: "/app/dash%252Fboard" },
  { label: "codificação inválida", redirect: "/app/dash%ZZboard" },
  { label: "prefixo parecido com /app", redirect: "/application/dashboard" },
  { label: "prefixo parecido com /admin", redirect: "/administracao" }
]) {
  test(`login usa /app como fallback para ${label}`, async ({ page }) => {
    const stats = await mockApi(page);
    await signInTo(page, redirect);

    await expect(page).toHaveURL("/app");
    expect(stats.loginCalls).toBe(1);
  });
}

test("login usa destino protegido e preserva query e fragmento", async ({ page }) => {
  const stats = await mockApi(page);
  const destination = "/app/dashboard?origem=leitura&filtro=a%2Fb#main-content";
  await signInTo(page, destination);

  await expect(page).toHaveURL(destination);
  await expect(page.locator("#main-content")).toBeVisible();
  expect(stats.loginCalls).toBe(1);
});

test("login usa caminho relativo normalizado dentro da área protegida", async ({ page }) => {
  await mockApi(page);
  await signInTo(page, "/app/formacoes/../favoritos");

  await expect(page).toHaveURL("/app/favoritos");
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toBeVisible();
});

test("login usa rota dinâmica com segmento codificado válido", async ({ page }) => {
  await mockApi(page);
  await signInTo(page, "/app/formacoes/form%61cao");

  await expect(page).toHaveURL("/app/formacoes/formacao");
  await expect(page.getByRole("heading", { name: "Formação de teste", exact: true })).toBeVisible();
});

test("login usa destino administrativo com permissão de administrador", async ({ page }) => {
  const stats = await mockApi(page, true, { roles: ["Admin"] });
  await signInTo(page, "/admin/categorias");

  await expect(page).toHaveURL("/admin/categorias");
  await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toBeVisible();
  await expect(page.getByText("Nenhuma categoria encontrada")).toBeVisible();
  expect(stats.adminCategoryCalls).toBeGreaterThan(0);
});

test("login usa destino administrativo, mas bloqueia conta comum", async ({ page }) => {
  const stats = await mockApi(page);
  await signInTo(page, "/app/admin/categorias");

  await expect(page).toHaveURL("/admin/categorias");
  await expect(page.getByRole("heading", { name: "Área administrativa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toHaveCount(0);
  expect(stats.adminCategoryCalls).toBe(0);

  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page).toHaveURL("/app");
});

test("login usa destino administrativo legado preservando query e fragmento", async ({ page }) => {
  await mockApi(page, true, { roles: ["Admin"] });
  await signInTo(page, "/app/admin/categorias?origem=atalho#main-content");

  await expect(page).toHaveURL("/admin/categorias?origem=atalho#main-content");
  await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toBeVisible();
});

test("login apresenta e-mail e senha com preenchimento automático e validação em português", async ({ page }) => {
  const stats = await mockApi(page, false);
  await page.goto("/login");
  const email = page.getByLabel("Endereço de e-mail");
  const password = page.getByLabel("Senha", { exact: true });
  const submit = page.getByRole("button", { name: "Entrar" });

  await expect(email).toHaveAttribute("placeholder", "voce@exemplo.com");
  await expect(email).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("autocomplete", "current-password");

  await submit.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Informe um endereço de e-mail válido.");
  await email.fill("email-invalido");
  await submit.click();
  await expect(email).toHaveAccessibleDescription("Informe um endereço de e-mail válido.");

  await email.fill("teste@example.com");
  await submit.click();
  await expect(password).toBeFocused();
  await expect(password).toHaveAccessibleDescription("Informe sua senha.");
  expect(stats.loginCalls).toBe(0);

  await password.fill("senha-teste");
  await submit.click();
  await expect(page).toHaveURL("/app");
  expect(stats.loginCalls).toBe(1);
});

test("login usa página inicial do admin preservando query e fragmento", async ({ page }) => {
  await mockApi(page, true, { roles: ["Admin"] });
  await signInTo(page, "/admin?origem=atalho#main-content");

  await expect(page).toHaveURL("/admin/conteudos?origem=atalho#main-content");
  await expect(page.getByRole("heading", { name: "Conteúdos", exact: true })).toBeVisible();
});

test("logout navega assim que a requisicao real termina", async ({ page }) => {
  const stats = await signIn(page);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login(?:$|[/?#])/, { timeout: 5_000 });
  expect(stats.logoutCalls).toBe(1);
});

test("logout navega apenas com sucesso e preserva sessao em falhas", async ({ page }) => {
  const stats = await mockApi(page, true, { logoutFailures: 1 });
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("teste@example.com");
  await page.getByPlaceholder("Sua senha").fill("senha-teste");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/app(?:$|[/?#])/, { timeout: 10_000 });

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível encerrar sua sessão" })).toBeVisible();
  await expect(page).toHaveURL(/\/app(?:$|[/?#])/);
  await expect(page.getByRole("button", { name: "Sair" })).toBeEnabled();
  expect(stats.logoutCalls).toBe(1);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login(?:$|[/?#])/, { timeout: 5_000 });
  expect(stats.logoutCalls).toBe(2);
});

test("logout navega no celular depois de exibir erro e permitir nova tentativa", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const stats = await mockApi(page, true, { logoutFailures: 1 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Abrir menu" }).click();

  const logout = page.getByRole("button", { name: "Sair" });
  await logout.click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível encerrar sua sessão" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Fechar menu" }).first()).toHaveAttribute("aria-expanded", "true");
  await expect(logout).toBeEnabled();
  expect(stats.logoutCalls).toBe(1);

  await logout.click();
  await expect(page).toHaveURL(/\/login$/);
  expect(stats.logoutCalls).toBe(2);
});

test("login oferece acesso por teclado ao fluxo de recuperacao", async ({ page }) => {
  await page.goto("/login");
  const recoveryLink = page.getByRole("link", { name: "Esqueci minha senha" });
  await expect(recoveryLink).toBeVisible();
  await recoveryLink.focus();
  await expect(recoveryLink).toBeFocused();
  await recoveryLink.press("Enter");
  await expect(page).toHaveURL(/\/esqueci-senha$/);
});

test("solicitacao de recuperacao mostra confirmacao generica", async ({ page }) => {
  const stats = await mockApi(page);
  await page.goto("/esqueci-senha");
  await page.getByLabel("Endereço de e-mail").fill("qualquer@example.com");
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();

  await expect(page.getByRole("status")).toContainText("Se existir uma conta com esse e-mail");
  await expect(page.getByText("Por segurança, esta confirmação é a mesma")).toBeVisible();
  expect(stats.forgotPasswordCalls).toBe(1);
});

test("solicitacao bloqueia dupla submissao enquanto a API responde", async ({ page }) => {
  const stats = await mockApi(page, true, { forgotDelayMs: 500 });
  await page.goto("/esqueci-senha");
  await page.getByLabel("Endereço de e-mail").fill("qualquer@example.com");

  const submit = page.getByRole("button", { name: "Solicitar recuperação" });
  await submit.click();
  await expect(page.getByRole("button", { name: "Aguardando resposta..." })).toBeDisabled();
  await expect(page.getByRole("status")).toBeVisible();
  await expect.poll(() => stats.forgotPasswordCalls).toBe(1);
});

test("reset valido conclui sem autenticar automaticamente", async ({ page }) => {
  const stats = await mockApi(page);
  await page.goto("/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=valid");
  await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByLabel("Confirme a nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();

  await expect(page.getByRole("heading", { name: "Senha redefinida" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Entrar com a nova senha" })).toHaveAttribute("href", "/login");
  expect(stats.resetPasswordCalls).toBe(1);
  expect(stats.loginCalls).toBe(0);
});

test("token de reset permanece apenas na URL e nao vai para storage ou cookie", async ({ page }) => {
  const token = "storage-secret-token";
  await mockApi(page);
  await page.goto(`/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=${token}`);

  const stored = await page.evaluate((sensitiveToken) => ({
    local: Object.values(localStorage).some((value) => value.includes(sensitiveToken)),
    session: Object.values(sessionStorage).some((value) => value.includes(sensitiveToken)),
    cookie: document.cookie.includes(sensitiveToken)
  }), token);

  expect(stored).toEqual({ local: false, session: false, cookie: false });
});

test("token invalido oferece solicitar novo link", async ({ page }) => {
  const stats = await mockApi(page);
  await page.goto("/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=invalid");
  await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByLabel("Confirme a nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "inválido ou expirou" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Solicitar novo link" })).toHaveAttribute("href", "/esqueci-senha");
  expect(stats.resetPasswordCalls).toBe(1);
});

test("link sem parametros mostra estado invalido sem chamar reset", async ({ page }) => {
  const stats = await mockApi(page);
  await page.goto("/redefinir-senha");

  await expect(page.getByRole("heading", { name: "Link inválido" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Solicitar novo link" })).toHaveAttribute("href", "/esqueci-senha");
  expect(stats.resetPasswordCalls).toBe(0);
});

test("senhas divergentes sao rejeitadas antes da API", async ({ page }) => {
  const stats = await mockApi(page);
  await page.goto("/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=valid");
  await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByLabel("Confirme a nova senha", { exact: true }).fill("OutraSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "As senhas não conferem" })).toBeVisible();
  expect(stats.resetPasswordCalls).toBe(0);
});

test("recuperacao preserva dark mode e reduced motion quando ativos", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/esqueci-senha");
  await page.evaluate(() => document.documentElement.classList.add("dark"));

  const submit = page.getByRole("button", { name: "Solicitar recuperação" });
  await expect(submit).toBeVisible();

  const styles = await submit.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      transitionDuration: style.transitionDuration,
      transform: style.transform
    };
  });

  expect(styles.transitionDuration === "0s" || styles.transitionDuration === "0ms").toBe(true);
  expect(styles.transform).toBe("none");
  await expect(page.getByRole("heading", { name: "Esqueceu sua senha?" })).toBeVisible();
});

test("menu móvel abre e expõe a navegação principal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await expect(page.getByRole("link", { name: "Início", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Formações", exact: true })).toBeVisible();
});

test("rota protegida redireciona para login quando a sessão expira", async ({ page }) => {
  const destination = "/app/favoritos?origem=atalho#main-content";
  const stats = await mockApi(page, false);
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("redirect") === destination);
  await submitLogin(page);

  await expect(page).toHaveURL(destination);
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toBeVisible();
  expect(stats.authMeCalls).toBeGreaterThan(0);
  expect(stats.loginCalls).toBe(1);
});

test("rota protegida restaura query e fragmento após 401 dentro do dashboard", async ({ page }) => {
  const destination = "/app/dashboard?origem=leitura#main-content";
  const stats = await mockApi(page, true, { expireOnDashboard: true });
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("redirect") === destination);
  await submitLogin(page);

  await expect(page).toHaveURL(destination);
  await expect(page.locator("#main-content")).toBeVisible();
  expect(stats.loginCalls).toBe(1);
});

test("503 na revalidação preserva destino e recupera a sessão sem novo login", async ({ page }) => {
  const destination = "/app/favoritos?origem=atalho#main-content";
  const stats = await mockApi(page);
  let failures = 0;
  await page.route("**/mock-api/api/auth/me", async (route) => {
    failures += 1;
    if (failures <= 2) return json(route, { success: false }, 503);
    return json(route, { success: true, data: usuario });
  });
  await page.goto(destination);
  await expect(page.getByRole("heading", { name: "Não foi possível verificar sua sessão" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(destination);
  expect(failures).toBe(2);
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toBeVisible();
  expect(stats.loginCalls).toBe(0);
  expect(failures).toBe(3);
});

for (const { status, message, attempts } of [
  { status: 403, message: "Não foi possível autorizar", attempts: 1 },
  { status: 429, message: "Muitas tentativas", attempts: 1 },
  { status: 502, message: "temporariamente indisponível", attempts: 2 },
  { status: 503, message: "temporariamente indisponível", attempts: 2 },
  { status: 504, message: "demorou mais", attempts: 2 },
]) {
  test(`HTTP ${status} na revalidação não redireciona nem abre dados protegidos`, async ({ page }) => {
    const stats = await mockApi(page);
    let calls = 0;
    await page.route("**/mock-api/api/auth/me", (route) => {
      calls += 1;
      return json(route, { success: false }, status);
    });
    await page.goto("/app/dashboard");
    await expect(page.getByRole("status").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sua jornada de formação" })).toHaveCount(0);
    await expect(page).toHaveURL("/app/dashboard");
    if (status === 429) await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeDisabled();
    expect(calls).toBe(attempts);
    expect(stats.loginCalls).toBe(0);
  });
}

for (const kind of ["network", "malformed", "html", "html-401"] as const) {
  test(`falha ${kind} na revalidação mantém sessão indeterminada`, async ({ page }) => {
    await mockApi(page);
    let calls = 0;
    await page.route("**/mock-api/api/auth/me", async (route) => {
      calls += 1;
      if (kind === "network") return route.abort("failed");
      if (kind.startsWith("html")) return route.fulfill({ status: kind === "html-401" ? 401 : 200, contentType: "text/html", body: "<h1>Serviço temporariamente indisponível</h1>" });
      return json(route, { success: true, data: { id: "", roles: ["Admin"] } });
    });
    await page.goto("/admin/categorias");
    await expect(page.getByRole("heading", { name: "Não foi possível verificar sua sessão" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: kind === "network" ? "Verifique sua conexão" : "resposta inesperada" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Categorias", exact: true })).toHaveCount(0);
    await expect(page).toHaveURL("/admin/categorias");
    expect(calls).toBe(kind === "network" ? 2 : 1);
  });
}

test("429 respeita Retry-After e permite nova verificação após o prazo", async ({ page }) => {
  await mockApi(page);
  let calls = 0;
  await page.route("**/mock-api/api/auth/me", (route) => ++calls === 1
    ? route.fulfill({ status: 429, headers: { "Retry-After": "12" }, json: { success: false } })
    : json(route, { success: true, data: usuario }));
  await page.clock.install();
  await page.goto("/app/favoritos");
  const retry = page.getByRole("button", { name: "Tentar novamente" });
  await expect(retry).toBeDisabled();
  await page.clock.fastForward(12_001);
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toBeVisible();
  expect(calls).toBe(2);
});

test("503 temporário é recuperado por uma única retentativa automática e registra diagnóstico sanitizado", async ({ page }) => {
  const stats = await mockApi(page);
  let calls = 0;
  const failedCorrelation = "9a6674e0-9fb1-4e1e-a8ec-2e90e20f504e";
  const recoveredCorrelation = "4e477285-3aa5-4162-a68a-eed81ae33ab0";
  const events: Record<string, unknown>[] = [];
  page.on("console", async (message) => {
    if (message.text().startsWith("[auth]")) events.push(await message.args()[1].jsonValue());
  });
  await page.route("**/mock-api/api/auth/me", (route) => ++calls === 1
    ? route.fulfill({ status: 503, headers: { "X-Correlation-ID": failedCorrelation }, json: { message: "synthetic-private-body" } })
    : route.fulfill({ status: 200, headers: { "X-Correlation-ID": recoveredCorrelation }, json: { success: true, data: usuario } }));
  await page.goto("/app/favoritos");
  await expect(page.getByRole("heading", { name: "Favoritos", exact: true })).toBeVisible();
  expect(calls).toBe(2);
  expect(stats.loginCalls).toBe(0);
  await expect.poll(() => events.length).toBe(2);
  expect(events[0]).toMatchObject({ event: "revalidation", outcome: "unavailable", correlationId: failedCorrelation, durationMs: expect.any(Number) });
  expect(events[1]).toMatchObject({ event: "revalidation", outcome: "session_valid", correlationId: recoveredCorrelation, durationMs: expect.any(Number) });
  expect(JSON.stringify(events)).not.toContain("synthetic-private-body");
  expect(JSON.stringify(events)).not.toContain(usuario.email);
  expect(JSON.stringify(events)).not.toContain(usuario.id);
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 }
]) {
  test(`login sem overflow horizontal em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/login");
    await expect(page.getByLabel("Endereço de e-mail")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
  });

  test(`recuperacao sem overflow horizontal em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/esqueci-senha");
    await expect(page.getByRole("heading", { name: "Esqueceu sua senha?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Solicitar recuperação" })).toBeVisible();

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
  });
}

test("fragmento de recuperacao e removido antes do POST", async ({ page }) => {
  const stats = await mockApi(page);
  const token = "fragment-secret-token";
  const requests: string[] = [];
  const resetBodies: unknown[] = [];
  page.on("request", (request) => {
    requests.push(request.url());
    if (request.method() === "POST" && request.url().includes("/api/auth/password/reset")) {
      resetBodies.push(request.postDataJSON());
    }
  });
  await page.goto(`/redefinir-senha#userId=11111111-2222-3333-4444-555555555555&token=${token}`);
  await expect(page.getByLabel("Nova senha", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  expect(requests.some((url) => url.includes(token))).toBe(false);
  await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByLabel("Confirme a nova senha").fill("NovaSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(page.getByRole("heading", { name: "Senha redefinida" })).toBeVisible();
  expect(stats.resetPasswordCalls).toBe(1);
  expect(resetBodies).toEqual([{ userId: "11111111-2222-3333-4444-555555555555", token, novaSenha: "NovaSenha123" }]);
  expect(requests.every((url) => !url.includes(token))).toBe(true);
  const stored = await page.evaluate((secret) =>
    [...Object.values(localStorage), ...Object.values(sessionStorage), document.cookie].some((value) => value.includes(secret)), token);
  expect(stored).toBe(false);
});

test("link antigo e limpo do historico e continua utilizavel", async ({ page, request }) => {
  await mockApi(page);
  const response = await request.get("/redefinir-senha");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toContain("no-store");
  await page.goto("/redefinir-senha?userId=11111111-2222-3333-4444-555555555555&token=legacy");
  await expect(page.getByLabel("Nova senha", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
  await page.getByLabel("Confirme a nova senha").fill("NovaSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(page.getByRole("heading", { name: "Senha redefinida" })).toBeVisible();
});

test("login exibe o aviso apenas quando a sessão expirou", async ({ page }) => {
  await page.goto("/login?expired=1&redirect=%2Fapp%2Ffavoritos");
  await expect(page.getByText("Sua sessão não está mais válida. Entre novamente para continuar.")).toBeVisible();
  await page.goto("/login");
  await expect(page.getByText("Sua sessão não está mais válida. Entre novamente para continuar.")).toHaveCount(0);
});
