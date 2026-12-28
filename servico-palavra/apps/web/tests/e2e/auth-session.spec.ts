import { gzipSync } from "node:zlib";
import { createServer } from "node:http";
import { expect, test, type Page, type Route } from "@playwright/test";

const probeUrl = `http://127.0.0.1:${process.env.TEST_SESSION_PORT ?? "3103"}`;
const usuarioA = { id: "a", nome: "Pessoa A", email: "a@example.test", roles: ["Admin"] };
const usuarioB = { id: "b", nome: "Pessoa B", email: "b@example.test", roles: [] };
const csrfError = { errors: ["Token CSRF invalido."] };
const logoutCoordinationWait = 10_000;
const openingCoordinationWait = 120_000;
const coordinationMessage = /O tempo de espera pelas requisições em andamento expirou.*tente novamente/;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

type MockHandler = (route: Route) => Promise<void>;

function holdResponse(reply: MockHandler) {
  const arrived = deferred();
  const release = deferred();
  const handle: MockHandler = async (route) => {
    arrived.resolve();
    await release.promise;
    await reply(route);
  };
  return { arrived: arrived.promise, release: release.resolve, handle };
}

function json(route: Route, data: unknown, { status = 200, pause }: { status?: number; pause?: string } = {}) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: pause ? { "x-pause-body": pause } : {},
    json: data
  });
}

async function mockApi(page: Page, handlers: Record<string, MockHandler> = {}) {
  const calls: string[] = [];
  await page.route(`${probeUrl}/api/backend/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/backend", "");
    const key = `${request.method()} ${path}`;
    calls.push(key);
    if (handlers[key]) return handlers[key](route);

    if (path === "/auth/csrf") return json(route, { data: { token: "csrf" } });
    if (path === "/auth/login" || path === "/auth/register") {
      const { email } = request.postDataJSON();
      return json(route, { data: { usuario: email === usuarioA.email ? usuarioA : usuarioB } });
    }
    if (path === "/auth/me") return json(route, { data: usuarioA });
    return json(route, { success: true });
  });
  return calls;
}

async function openProbe(page: Page) {
  // Playwright sends headers and body together in route.fulfill. Pause JSON
  // consumption independently so the browser's fetch can receive the headers.
  await page.addInitScript(() => {
    window.sessionBodies = new Map();
    window.sessionRequests = [];
    const fetchRequest = window.fetch;
    window.fetch = (input, init) => {
      window.sessionRequests.push(String(input));
      return fetchRequest(input, init);
    };
    const read = Response.prototype.json;
    Response.prototype.json = async function () {
      const label = this.headers.get("x-pause-body");
      if (label) {
        await new Promise<void>((resume) => {
          window.sessionBodies.set(label, resume);
        });
      }
      return read.call(this);
    };
  });
  await page.goto(probeUrl);
  await page.waitForFunction(() => Boolean(window.sessionActions));
}

async function waitForBody(page: Page, label: string) {
  await expect.poll(() => page.evaluate((name) => window.sessionBodies.has(name), label)).toBe(true);
}

async function releaseBody(page: Page, label: string) {
  await page.evaluate((name) => {
    window.sessionBodies.get(name)!();
    window.sessionBodies.delete(name);
  }, label);
}

type Operation = "refresh" | "force" | "login" | "register" | "logout" | "profile" | "read" | "write";

async function start(page: Page, key: string, operation: Operation, argument?: string) {
  await page.evaluate(({ key, operation, argument }) => {
    const auth = window.sessionActions;
    let request: Promise<unknown>;
    switch (operation) {
      case "refresh":
      case "force":
        request = auth.refreshUsuario({ force: operation === "force" });
        break;
      case "login":
        request = auth.signIn({ email: argument ?? "a@example.test", senha: "fake-password" });
        break;
      case "register":
        request = auth.signUp({ nome: "Pessoa B", email: "b@example.test", senha: "fake-password" });
        break;
      case "logout":
        request = auth.signOut();
        break;
      case "profile":
        request = auth.updateProfile({ nome: "A alterada", email: "a@example.test" });
        break;
      case "read":
        request = window.sessionApi.get("/api/read");
        break;
      case "write":
        request = window.sessionApi.post(`/api/${argument ?? "write"}`, {}, {
          skipAuthExpiredHandler: true,
          headers: { "X-Test-Option": "preserved" }
        });
        break;
    }

    window.sessionWork[key] = request.then(
      (value) => ({ ok: true, value }),
      (error: Error) => ({ ok: false, name: error.name, message: error.message })
    );
  }, { key, operation, argument });
}

function finish(page: Page, key: string) {
  return page.evaluate((name) => window.sessionWork[name], key);
}

async function pauseClock(page: Page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
}

function settledResult(page: Page, key: string) {
  return page.evaluate((name) => Promise.race([window.sessionWork[name], null]), key);
}

async function expectCoordinationTimeout(page: Page, key: string) {
  await expect.poll(() => settledResult(page, key)).toMatchObject({
    ok: false, name: "SessionTransitionTimeoutError", message: coordinationMessage
  });
}

function session(page: Page) {
  return page.getByLabel("Sessão");
}

async function loginAs(page: Page, person = usuarioA) {
  await start(page, "login", "login", person.email);
  expect(await finish(page, "login")).toMatchObject({ ok: true });
  await expect(session(page)).toHaveText(person.nome);
}

test.describe("consistência de sessão @session", () => {
  test("logout aceita 401 do endpoint quando a sessão já expirou", async ({ page }) => {
    const calls = await mockApi(page, {
      "POST /auth/logout": (route) => route.fulfill({ status: 401, body: "" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "logout", "logout");
    expect(await finish(page, "logout")).toMatchObject({ ok: true });
    await expect(session(page)).toHaveText(/signed-out|unauthenticated/);
    expect(calls.filter((call) => call === "POST /auth/logout")).toHaveLength(1);
  });

  test("401 HTML de intermediário não confirma logout nem expira sessão em leitura comum", async ({ page }) => {
    const htmlUnauthorized = (route: Route) => route.fulfill({ status: 401, contentType: "text/html", body: "<h1>Intermediário temporariamente indisponível</h1>" });
    await mockApi(page, { "POST /auth/logout": htmlUnauthorized, "GET /read": htmlUnauthorized });
    await openProbe(page);
    await loginAs(page);
    await start(page, "read", "read");
    expect(await finish(page, "read")).toMatchObject({ ok: false, name: "ApiError" });
    await start(page, "logout", "logout");
    expect(await finish(page, "logout")).toMatchObject({ ok: false, name: "ApiError" });
    await expect(session(page)).toHaveAttribute("data-status", "authenticated");
    await expect(page).toHaveURL(`${probeUrl}/`);
  });

  test("401 ao preparar CSRF não confirma logout", async ({ page }) => {
    let csrfCalls = 0;
    const calls = await mockApi(page, {
      "GET /auth/csrf": (route) => ++csrfCalls === 1
        ? json(route, { data: { token: "first" } })
        : route.fulfill({ status: 401, body: "" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "logout", "logout");
    expect(await finish(page, "logout")).toMatchObject({ ok: false, name: "ApiError" });
    await expect(session(page)).toHaveText(usuarioA.nome);
    expect(calls).not.toContain("POST /auth/logout");
  });

  test("sucesso de getMe concluído após logout não restaura o usuário", async ({ page }) => {
    await mockApi(page, {
      "GET /auth/me": (route) => json(route, { data: usuarioA }, { pause: "old-me" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "me", "force");
    await waitForBody(page, "old-me");

    await start(page, "logout", "logout");
    expect(await finish(page, "logout")).toMatchObject({ ok: true });
    await releaseBody(page, "old-me");
    expect(await finish(page, "me")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveText(/signed-out|unauthenticated/);
  });

  test("401 antigo de getMe após novo login preserva a sessão B", async ({ page }) => {
    await mockApi(page, {
      "GET /auth/me": (route) => json(route, { message: "Expirada" }, { status: 401, pause: "old-401" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "me", "force");
    await waitForBody(page, "old-401");

    await loginAs(page, usuarioB);
    await releaseBody(page, "old-401");
    expect(await finish(page, "me")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveText(usuarioB.nome);
    await expect(page).toHaveURL(`${probeUrl}/`);
  });

  test("401 de serviço comum da sessão atual expira a autenticação", async ({ page }) => {
    await mockApi(page, { "GET /read": (route) => json(route, {}, { status: 401 }) });
    await openProbe(page);
    await loginAs(page);
    await start(page, "read", "read");
    await expect(page).toHaveURL(/\/login\?expired=1&redirect=/);
  });

  test("401 antigo de serviço comum também é descartado depois do login", async ({ page }) => {
    await mockApi(page, {
      "GET /read": (route) => json(route, {}, { status: 401, pause: "old-read" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "read", "read");
    await waitForBody(page, "old-read");

    await loginAs(page, usuarioB);
    await releaseBody(page, "old-read");
    expect(await finish(page, "read")).toMatchObject({ ok: false, name: "SessionChangedError" });
    await expect(session(page)).toHaveText(usuarioB.nome);
    await expect(page).toHaveURL(`${probeUrl}/`);
  });

  for (const transition of ["logout", "login"] as const) {
    test(`perfil da sessão A concluído após ${transition} não altera o usuário atual`, async ({ page }) => {
      await mockApi(page, {
        "PUT /auth/me": (route) => json(route, { data: { ...usuarioA, nome: "A alterada" } }, { pause: "profile" })
      });
      await openProbe(page);
      await loginAs(page);
      await start(page, "profile", "profile");
      await waitForBody(page, "profile");

      await start(page, "change", transition, usuarioB.email);
      expect(await finish(page, "change")).toMatchObject({ ok: true });
      await releaseBody(page, "profile");
      expect(await finish(page, "profile")).toMatchObject({ ok: false, name: "SessionChangedError" });
      await expect(session(page)).toHaveText(transition === "login" ? usuarioB.nome : /signed-out|unauthenticated/);
    });
  }

  for (const oldToken of ["old", null]) {
    test(`CSRF antigo (${oldToken ? "sucesso" : "falha"}) não repõe o cache nem apaga a requisição nova`, async ({ page }) => {
      let csrfCalls = 0;
      const tokens: (string | undefined)[] = [];
      const write: MockHandler = (route) => {
        tokens.push(route.request().headers()["x-csrf-token"]);
        return json(route, {});
      };
      const calls = await mockApi(page, {
        "GET /auth/csrf": (route) => {
          csrfCalls += 1;
          if (csrfCalls === 1) return json(route, { data: { token: oldToken } }, { pause: "old" });
          if (csrfCalls === 2) return json(route, { data: { token: "new" } }, { pause: "new" });
          return json(route, { data: { token: "unexpected" } });
        },
        "POST /write-old": write,
        "POST /write-new": write,
        "POST /write-shared": write
      });
      await openProbe(page);
      await start(page, "old", "write", "write-old");
      await waitForBody(page, "old");
      await page.getByRole("button", { name: "Remontar provider" }).click();
      await start(page, "new", "write", "write-new");
      await waitForBody(page, "new");
      await releaseBody(page, "old");
      expect(await finish(page, "old")).toMatchObject({ ok: false });
      await start(page, "shared", "write", "write-shared");
      await releaseBody(page, "new");
      expect(await finish(page, "new")).toMatchObject({ ok: true });
      expect(await finish(page, "shared")).toMatchObject({ ok: true });
      expect(calls.filter((call) => call === "GET /auth/csrf")).toHaveLength(2);
      expect(tokens).toEqual(["new", "new"]);
    });
  }

  test("refresh forçado mais novo prevalece mesmo com 401 antigo na mesma geração", async ({ page }) => {
    let requests = 0;
    await mockApi(page, {
      "GET /auth/me": (route) => ++requests === 1
        ? json(route, {}, { status: 401, pause: "old" })
        : json(route, { data: usuarioB })
    });
    await openProbe(page);
    await start(page, "old", "force");
    await waitForBody(page, "old");
    await start(page, "new", "force");
    expect(await finish(page, "new")).toMatchObject({ ok: true, value: { id: usuarioB.id } });

    await releaseBody(page, "old");
    expect(await finish(page, "old")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveText(usuarioB.nome);
  });

  test("refresh forçado mais novo prevalece sobre um sucesso antigo", async ({ page }) => {
    let requests = 0;
    await mockApi(page, {
      "GET /auth/me": (route) => ++requests === 1
        ? json(route, { data: usuarioA }, { pause: "old" })
        : json(route, { data: usuarioB })
    });
    await openProbe(page);
    await start(page, "old", "force");
    await waitForBody(page, "old");
    await start(page, "new", "force");
    expect(await finish(page, "new")).toMatchObject({ ok: true, value: { id: usuarioB.id } });

    await releaseBody(page, "old");
    expect(await finish(page, "old")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveText(usuarioB.nome);
  });

  test("login, cadastro e logout concorrentes disputam uma única transição", async ({ page }) => {
    const calls = await mockApi(page, {
      "POST /auth/login": (route) => json(route, { data: { usuario: usuarioA } }, { pause: "login" })
    });
    await openProbe(page);
    await start(page, "login", "login");
    await waitForBody(page, "login");
    await start(page, "register", "register");
    await start(page, "logout", "logout");

    expect(await finish(page, "register")).toMatchObject({ ok: false, message: /em andamento/ });
    expect(await finish(page, "logout")).toMatchObject({ ok: false, message: /em andamento/ });
    expect(calls).not.toContain("POST /auth/register");
    expect(calls).not.toContain("POST /auth/logout");

    await releaseBody(page, "login");
    expect(await finish(page, "login")).toMatchObject({ ok: true });
    await start(page, "retry", "register");
    expect(await finish(page, "retry")).toMatchObject({ ok: true, value: { id: usuarioB.id } });
    await expect(session(page)).toHaveText(usuarioB.nome);
  });

  test("novo provider não compartilha getMe pendente e deduplica as próprias chamadas", async ({ page }) => {
    let requests = 0;
    const calls = await mockApi(page, {
      "GET /auth/me": (route) => ++requests === 1
        ? json(route, { data: usuarioA }, { pause: "old" })
        : json(route, { data: usuarioB }, { pause: "new" })
    });
    await openProbe(page);
    await start(page, "old", "refresh");
    await waitForBody(page, "old");
    await page.getByRole("button", { name: "Remontar provider" }).click();
    await expect(session(page)).toHaveText("idle");
    await start(page, "new", "refresh");
    await waitForBody(page, "new");

    await releaseBody(page, "old");
    expect(await finish(page, "old")).toMatchObject({ ok: true, value: null });
    await start(page, "shared", "refresh");
    await releaseBody(page, "new");
    expect(await finish(page, "new")).toMatchObject({ ok: true, value: { id: usuarioB.id } });
    expect(await finish(page, "shared")).toMatchObject({ ok: true, value: { id: usuarioB.id } });
    expect(calls.filter((call) => call === "GET /auth/me")).toHaveLength(2);
    await expect(session(page)).toHaveText(usuarioB.nome);
  });

  test("timeout de revalidação preserva cookie e reaproveita GET ainda aguardando headers", async ({ page }) => {
    const me = holdResponse((route) => json(route, { data: usuarioA }));
    const calls = await mockApi(page, { "GET /auth/me": me.handle });
    await openProbe(page);
    await pauseClock(page);
    try {
      await start(page, "timed-out", "refresh");
      await me.arrived;
      await page.clock.runFor(100_001);
      expect(await finish(page, "timed-out")).toMatchObject({ ok: true, value: null });
      await expect(session(page)).toHaveAttribute("data-status", "indeterminate");
      await expect(session(page)).toHaveAttribute("data-failure", "timeout");
      await start(page, "retry", "force");
      await expect(session(page)).toHaveAttribute("data-status", "loading");
      expect(calls.filter((call) => call === "GET /auth/me")).toHaveLength(1);
      me.release();
      expect(await finish(page, "retry")).toMatchObject({ ok: true, value: { id: usuarioA.id } });
      await expect(session(page)).toHaveAttribute("data-status", "authenticated");
    } finally {
      me.release();
    }
  });

  test("logout explícito cancela o retry de revalidação e não restaura a sessão", async ({ page }) => {
    const calls = await mockApi(page, { "GET /auth/me": (route) => json(route, {}, { status: 503 }) });
    await openProbe(page);
    await loginAs(page);
    await pauseClock(page);
    const response = page.waitForResponse((item) => item.url().endsWith("/auth/me"));
    await start(page, "refresh-failing", "force");
    await response;
    await expect(session(page)).toHaveAttribute("data-status", "loading");
    await start(page, "logout", "logout");
    expect(await finish(page, "logout")).toMatchObject({ ok: true });
    expect(await finish(page, "refresh-failing")).toMatchObject({ ok: true, value: null });
    await page.clock.runFor(10_000);
    expect(calls.filter((call) => call === "GET /auth/me")).toHaveLength(1);
    await expect(session(page)).toHaveAttribute("data-status", "signed-out");
  });

  test("403 de revalidação forçada bloqueia a sessão até nova confirmação", async ({ page }) => {
    let calls = 0;
    await mockApi(page, { "GET /auth/me": (route) => ++calls === 1
      ? json(route, {}, { status: 403 }) : json(route, { data: usuarioA }) });
    await openProbe(page);
    await loginAs(page);
    await start(page, "denied", "force");
    expect(await finish(page, "denied")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveAttribute("data-status", "indeterminate");
    await expect(session(page)).toHaveAttribute("data-failure", "forbidden");
    await expect(page).toHaveURL(`${probeUrl}/`);
    await start(page, "recovered", "refresh");
    expect(await finish(page, "recovered")).toMatchObject({ ok: true, value: { id: usuarioA.id } });
    await expect(session(page)).toHaveAttribute("data-status", "authenticated");
  });

  test("CSRF inválido exige nova ação e preserva opções sem expirar em 401 ignorado", async ({ page }) => {
    const headers: (string | undefined)[] = [];
    let writes = 0;
    let csrfReads = 0;
    const calls = await mockApi(page, {
      "GET /auth/csrf": (route) => json(route, { data: { token: `csrf-${++csrfReads}` } }),
      "POST /write-limit": (route) => json(route, csrfError, { status: 400 }),
      "POST /write-401": (route) => {
        headers.push(route.request().headers()["x-test-option"]);
        return ++writes === 1 ? json(route, csrfError, { status: 400 }) : json(route, {}, { status: 401 });
      }
    });
    await openProbe(page);
    await start(page, "limited", "write", "write-limit");
    expect(await finish(page, "limited")).toMatchObject({ ok: false, name: "ApiError" });
    expect(calls.filter((call) => call === "POST /write-limit")).toHaveLength(1);

    await start(page, "ignored", "write", "write-401");
    expect(await finish(page, "ignored")).toMatchObject({ ok: false, name: "ApiError" });
    expect(headers).toEqual(["preserved"]);
    await start(page, "manual", "write", "write-401");
    expect(await finish(page, "manual")).toMatchObject({ ok: false, name: "ApiError" });
    expect(headers).toEqual(["preserved", "preserved"]);
    expect(csrfReads).toBe(3);
    await expect(page).toHaveURL(`${probeUrl}/`);
    await expect(session(page)).toHaveText("idle");
  });

  test("erro CSRF atrasado de A não reenvia escrita sob B", async ({ page }) => {
    const calls = await mockApi(page, {
      "POST /write": (route) => json(route, csrfError, { status: 400, pause: "retry" })
    });
    await openProbe(page);
    await loginAs(page);
    await start(page, "write", "write");
    await waitForBody(page, "retry");
    await loginAs(page, usuarioB);

    await releaseBody(page, "retry");
    expect(await finish(page, "write")).toMatchObject({ ok: false, name: "SessionChangedError" });
    expect(calls.filter((call) => call === "POST /write")).toHaveLength(1);
    await expect(session(page)).toHaveText(usuarioB.nome);
  });
});

test.describe("disponibilidade das transições @session", () => {
  test("logout libera a interface e só conclui após a leitura pendente terminar", async ({ page }) => {
    const dashboard = holdResponse((route) => json(route, { data: {} }));
    let logoutPosts = 0;
    await page.route("**/mock-api/**", async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.endsWith("/dashboard/me")) return dashboard.handle(route);
      if (pathname.endsWith("/auth/csrf")) return json(route, { data: { token: "csrf" } });
      if (pathname.endsWith("/auth/login")) return json(route, { data: { usuario: usuarioA } });
      if (pathname.endsWith("/auth/logout")) logoutPosts += 1;
      return json(route, { success: true, data: [] });
    });

    await page.goto("/login");
    await page.getByLabel("Endereço de e-mail").fill(usuarioA.email);
    await page.getByLabel("Sua senha", { exact: true }).fill("senha-teste");
    await page.getByRole("button", { name: "Entrar" }).click();
    await dashboard.arrived;
    await expect(page).toHaveURL(/\/app$/);
    await pauseClock(page);

    const logout = page.getByRole("button", { name: "Sair" });
    try {
      // Repeat while the original HTTP request is still waiting for headers.
      for (const attempt of [1, 2]) {
        await test.step(`Tentativa ${attempt} com leitura pendente`, async () => {
          await logout.click();
          await expect(page.getByRole("button", { name: "Saindo..." })).toBeDisabled();
          await page.clock.runFor(logoutCoordinationWait);
          await expect(page.getByRole("alert").filter({ hasText: coordinationMessage })).toBeVisible();
          await expect(logout).toBeEnabled();
          await expect(page).toHaveURL(/\/app$/);
          expect(logoutPosts).toBe(0);
        });
      }

      const response = page.waitForResponse((result) => result.url().endsWith("/dashboard/me"));
      dashboard.release();
      await response;
      await logout.click();
      await page.clock.resume();
      await expect(page).toHaveURL(/\/login$/);
      expect(logoutPosts).toBe(1);
    } finally {
      dashboard.release();
    }
  });

  for (const operation of ["login", "register"] as const) {
    test(`${operation} expira a espera e descarta 401 antigo após nova tentativa`, async ({ page }) => {
      const read = holdResponse((route) => json(route, {}, { status: 401, pause: "late-401" }));
      const calls = await mockApi(page, { "GET /read": read.handle });
      await openProbe(page);
      await loginAs(page);
      await pauseClock(page);
      const endpoint = operation === "login" ? "POST /auth/login" : "POST /auth/register";
      const initialPosts = operation === "login" ? 1 : 0;

      try {
        await start(page, "old", "read");
        await read.arrived;
        await start(page, "expired", operation, usuarioB.email);
        await page.clock.runFor(openingCoordinationWait);
        await expectCoordinationTimeout(page, "expired");
        await expect(session(page)).toHaveText(usuarioA.nome);
        expect(calls.filter((call) => call === endpoint)).toHaveLength(initialPosts);

        read.release();
        await waitForBody(page, "late-401");
        await start(page, "retry", operation, usuarioB.email);
        expect(await finish(page, "retry")).toMatchObject({ ok: true });
        await releaseBody(page, "late-401");
        expect(await finish(page, "old")).toMatchObject({ ok: false, name: "SessionChangedError" });
        await expect(session(page)).toHaveText(usuarioB.nome);
        expect(calls.filter((call) => call === endpoint)).toHaveLength(initialPosts + 1);
      } finally {
        read.release();
      }
    });
  }

  test("CSRF atrasado após expirar a espera não reusa o token nem envia a escrita antiga", async ({ page }) => {
    const oldCsrf = holdResponse((route) => json(route, { data: { token: "old" } }, { pause: "old-csrf" }));
    let csrfCalls = 0;
    const tokens: (string | undefined)[] = [];
    const calls = await mockApi(page, {
      "GET /auth/csrf": (route) => ++csrfCalls === 1
        ? oldCsrf.handle(route)
        : json(route, { data: { token: `fresh-${csrfCalls}` } }),
      "POST /write-new": (route) => {
        tokens.push(route.request().headers()["x-csrf-token"]);
        return json(route, {});
      }
    });
    await openProbe(page);
    await pauseClock(page);
    try {
      await start(page, "old", "write", "write-old");
      await oldCsrf.arrived;
      await start(page, "expired", "login", usuarioB.email);
      await page.clock.runFor(openingCoordinationWait);
      await expectCoordinationTimeout(page, "expired");
      expect(calls).not.toContain("POST /auth/login");

      oldCsrf.release();
      await waitForBody(page, "old-csrf");
      await loginAs(page, usuarioB);
      await releaseBody(page, "old-csrf");
      expect(await finish(page, "old")).toMatchObject({ ok: false, name: "SessionChangedError" });
      await start(page, "new", "write", "write-new");
      expect(await finish(page, "new")).toMatchObject({ ok: true });
      expect(calls).not.toContain("POST /write-old");
      expect(tokens).toEqual(["fresh-3"]);
    } finally {
      oldCsrf.release();
    }
  });

  test("remontagem libera o timer e deixa a requisição antiga sob acompanhamento", async ({ page }) => {
    const read = holdResponse((route) => json(route, {}));
    const calls = await mockApi(page, { "GET /read": read.handle });
    await openProbe(page);
    await loginAs(page);
    await pauseClock(page);
    await page.evaluate((delays) => {
      const schedule = window.setTimeout;
      const cancel = window.clearTimeout;
      const pending = new Set<number>();
      function syncCount() {
        document.body.dataset.coordinationTimers = String(pending.size);
      }
      window.setTimeout = ((callback: TimerHandler, timeout?: number, ...args: unknown[]) => {
        if (timeout === undefined || !delays.includes(timeout) || typeof callback !== "function") {
          return schedule(callback, timeout, ...args);
        }
        const timer = schedule(() => {
          pending.delete(timer);
          syncCount();
          callback(...args);
        }, timeout);
        pending.add(timer);
        syncCount();
        return timer;
      }) as typeof window.setTimeout;
      window.clearTimeout = (timer: Parameters<typeof cancel>[0]) => {
        if (typeof timer === "number" && pending.delete(timer)) syncCount();
        cancel(timer);
      };
    }, [logoutCoordinationWait, openingCoordinationWait]);

    try {
      await start(page, "old", "read");
      await read.arrived;
      await start(page, "unmounted", "logout");
      await expect(page.locator("body")).toHaveAttribute("data-coordination-timers", "1");
      await page.getByRole("button", { name: "Remontar provider" }).click();
      await expect.poll(() => settledResult(page, "unmounted")).toMatchObject({
        ok: false, name: "SessionChangedError"
      });
      await expect(page.locator("body")).toHaveAttribute("data-coordination-timers", "0");
      await expect(session(page)).toHaveText("idle");

      await start(page, "retry", "login", usuarioB.email);
      await expect(page.locator("body")).toHaveAttribute("data-coordination-timers", "1");
      expect(calls.filter((call) => call === "POST /auth/login")).toHaveLength(1);
      read.release();
      expect(await finish(page, "retry")).toMatchObject({ ok: true });
      await expect(page.locator("body")).toHaveAttribute("data-coordination-timers", "0");
      await page.clock.runFor(openingCoordinationWait);
      await expect(session(page)).toHaveText(usuarioB.nome);
      expect(calls).not.toContain("POST /auth/logout");
    } finally {
      read.release();
    }
  });
});

async function mockAuthForms(page: Page, handlers: Record<string, MockHandler> = {}) {
  const calls: string[] = [];
  await page.route("**/mock-api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/mock-api/api", "");
    const key = request.method() + " " + path;
    calls.push(key);
    if (handlers[key]) return handlers[key](route);
    if (path === "/auth/csrf") return json(route, { data: { token: "fresh" } });
    if (path === "/auth/login" || path === "/auth/register") return json(route, { data: { usuario: usuarioB } });
    return json(route, { data: [] });
  });
  return calls;
}

async function fillAuthForm(page: Page, form: "login" | "register") {
  const registering = form === "register";
  await page.getByLabel(registering ? "Crie uma senha" : "Senha").fill("Senha!1234");
  await (registering ? page.getByLabel("Seu e-mail") : page.getByLabel("Endereço de e-mail")).fill(usuarioB.email);
  if (registering) {
    await page.getByLabel("Seu nome").fill(usuarioB.nome);
    await page.getByLabel("Confirme sua senha").fill("Senha!1234");
  }
  return page.getByRole("button", { name: registering ? "Criar conta" : "Entrar", exact: true });
}

async function observeCsrfRetry(page: Page) {
  await page.evaluate(() => {
    const schedule = window.setTimeout;
    window.setTimeout = ((callback: TimerHandler, timeout?: number, ...args: unknown[]) => {
      if (timeout === 1_000) document.body.dataset.retryScheduled = "true";
      return schedule(callback, timeout, ...args);
    }) as typeof window.setTimeout;
  });
}

test.describe("espera pela conexão de autenticação @session", () => {
  for (const delay of [15_000, 60_000, 90_000, 119_999]) {
    test("primeiro login continua com GET /me anterior liberado em " + delay + " ms", async ({ page }) => {
      const me = holdResponse((route) => json(route, { data: usuarioA }));
      const calls = await mockApi(page, { "GET /auth/me": me.handle });
      await openProbe(page);
      await pauseClock(page);

      try {
        await start(page, "old", "refresh");
        await me.arrived;
        await start(page, "first", "login", usuarioB.email);
        await page.clock.runFor(delay);
        expect(await settledResult(page, "first")).toBeNull();
        expect(calls).toEqual(["GET /auth/me"]);

        me.release();
        expect(await finish(page, "first")).toMatchObject({ ok: true, value: { id: usuarioB.id } });
        expect(await finish(page, "old")).toMatchObject({ ok: true, value: null });
        await expect(session(page)).toHaveText(usuarioB.nome);
        expect(calls).toEqual(["GET /auth/me", "GET /auth/csrf", "POST /auth/login"]);
      } finally {
        me.release();
      }
    });
  }

  test("GET /me aos 120 s perde a corrida para o prazo mesmo com callback do timer atrasado", async ({ page }) => {
    const me = holdResponse((route) => json(route, {}, { status: 401 }));
    const calls = await mockApi(page, { "GET /auth/me": me.handle });
    await openProbe(page);
    await pauseClock(page);
    await page.evaluate((deadline) => {
      const schedule = window.setTimeout;
      window.setTimeout = ((callback: TimerHandler, timeout?: number, ...args: unknown[]) =>
        schedule(callback, timeout === deadline ? deadline + 1 : timeout, ...args)) as typeof window.setTimeout;
    }, openingCoordinationWait);

    try {
      await start(page, "old", "refresh");
      await me.arrived;
      await start(page, "first", "login", usuarioB.email);
      await page.clock.runFor(openingCoordinationWait);
      expect(await settledResult(page, "first")).toBeNull();

      me.release();
      await expectCoordinationTimeout(page, "first");
      expect(await finish(page, "old")).toMatchObject({ ok: true, value: null });
      expect(calls).toEqual(["GET /auth/me"]);
      await loginAs(page, usuarioB);
      expect(calls).toEqual(["GET /auth/me", "GET /auth/csrf", "POST /auth/login"]);
    } finally {
      me.release();
    }
  });

  test("um clique em Entrar aguarda o CSRF anterior à transição e descarta a escrita antiga", async ({ page }) => {
    const csrf = holdResponse((route) => json(route, { data: { token: "old" } }));
    let csrfCalls = 0;
    const calls = await mockAuthForms(page, {
      "GET /auth/csrf": (route) => ++csrfCalls === 1 ? csrf.handle(route) : json(route, { data: { token: "fresh" } }),
      "POST /auth/login": (route) => {
        expect(route.request().headers()["x-csrf-token"]).toBe("fresh");
        return json(route, { data: { usuario: usuarioB } });
      }
    });
    await page.goto("/esqueci-senha");
    await pauseClock(page);
    await page.getByRole("textbox", { name: "Endereço de e-mail" }).fill(usuarioB.email);
    await page.getByRole("button", { name: "Solicitar recuperação" }).click();
    await csrf.arrived;

    try {
      await page.getByRole("link", { name: "Voltar para entrar" }).click();
      await expect(page).toHaveURL(/\/login$/);
      const enter = await fillAuthForm(page, "login");
      await enter.click();
      await expect(page.getByRole("button", { name: "Entrando..." })).toBeDisabled();
      await page.clock.runFor(90_000);
      await expect(page.locator("form").getByRole("status")).toHaveText("A conexão está demorando mais que o habitual.");
      expect(calls).toEqual(["GET /auth/csrf"]);

      csrf.release();
      await expect(page).toHaveURL(/\/app$/);
      expect(calls.filter((call) => call.startsWith("POST "))).toEqual(["POST /auth/login"]);
    } finally {
      csrf.release();
    }
  });

  for (const form of ["login", "register"] as const) {
    test(form + " comunica progresso com CSRF demorado e bloqueia ações duplicadas", async ({ page }) => {
      const csrf = holdResponse((route) => json(route, { data: { token: "fresh" } }));
      const calls = await mockAuthForms(page, { "GET /auth/csrf": csrf.handle });
      await page.setViewportSize({ width: 320, height: 740 });
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.goto(form === "login" ? "/login" : "/cadastro");
      const submit = await fillAuthForm(page, form);
      await pauseClock(page);
      await submit.click();
      await csrf.arrived;

      try {
        const status = page.locator("form").getByRole("status");
        const busyLabel = form === "login" ? "Entrando..." : "Criando conta...";
        const busy = page.getByRole("button", { name: busyLabel, exact: true });
        await expect(status).toHaveText(busyLabel);
        await expect(busy).toBeDisabled();
        await expect(busy).toHaveAttribute("aria-busy", "true");
        await busy.evaluate((button: HTMLButtonElement) => button.form?.requestSubmit());

        await page.clock.runFor(4_999);
        await expect(status).toHaveText(busyLabel);
        await page.clock.runFor(1);
        await expect(status).toHaveText("Estamos conectando ao servidor.");
        await page.clock.runFor(24_999);
        await expect(status).toHaveText("Estamos conectando ao servidor.");
        await page.clock.runFor(1);
        await expect(status).toHaveText("A conexão está demorando mais que o habitual.");
        expect(await status.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
        await page.clock.runFor(60_000);
        expect(calls).toEqual(["GET /auth/csrf"]);

        csrf.release();
        await expect(page).toHaveURL(/\/app$/);
        expect(calls.filter((call) => call.startsWith("POST "))).toEqual(["POST /auth/" + form]);
      } finally {
        csrf.release();
      }
    });

    test(form + " descarta a intenção desmontada antes do POST e aguarda o cookie do CSRF anterior", async ({ page }) => {
      const oldCsrf = holdResponse((route) => json(route, { data: { token: "old" } }));
      let csrfCalls = 0;
      const nextForm = form === "login" ? "register" : "login";
      const calls = await mockAuthForms(page, {
        "GET /auth/csrf": (route) => ++csrfCalls === 1 ? oldCsrf.handle(route) : json(route, { data: { token: "fresh" } }),
        ["POST /auth/" + nextForm]: (route) => {
          expect(route.request().headers()["x-csrf-token"]).toBe("fresh");
          return json(route, { data: { usuario: usuarioB } });
        }
      });
      await page.goto(form === "login" ? "/login" : "/cadastro");
      await pauseClock(page);
      await (await fillAuthForm(page, form)).click();
      await oldCsrf.arrived;

      try {
        await page.getByRole("link", { name: form === "login" ? "Criar conta" : "Entrar", exact: true }).click();
        await expect(page).toHaveURL(nextForm === "login" ? /\/login$/ : /\/cadastro$/);
        const submit = await fillAuthForm(page, nextForm);
        await submit.click();
        await expect(page.getByRole("button", {
          name: nextForm === "login" ? "Entrando..." : "Criando conta...", exact: true
        })).toBeDisabled();
        await page.clock.runFor(15_000);
        await expect(page.locator("form").getByRole("status")).toHaveText("Estamos conectando ao servidor.");
        expect(calls).toEqual(["GET /auth/csrf"]);

        oldCsrf.release();
        await expect(page).toHaveURL(/\/app$/);
        expect(calls.filter((call) => call.startsWith("POST "))).toEqual(["POST /auth/" + nextForm]);
        expect(csrfCalls).toBe(2);
      } finally {
        oldCsrf.release();
      }
    });
  }

  for (const failure of ["transporte", "503", "HTML", "503 persistente"] as const) {
    test("recuperação limitada de CSRF antes do POST com " + failure, async ({ page }) => {
      let csrfCalls = 0;
      const calls = await mockAuthForms(page, {
        "GET /auth/csrf": (route) => {
          csrfCalls += 1;
          if (failure === "503 persistente") return json(route, {}, { status: 503 });
          if (csrfCalls > 1) return json(route, { data: { token: "fresh" } });
          if (failure === "transporte") return route.abort("connectionreset");
          if (failure === "HTML") return route.fulfill({ contentType: "text/html", body: "<p>Aguarde</p>" });
          return json(route, {}, { status: 503 });
        }
      });
      await page.goto("/login");
      const submit = await fillAuthForm(page, "login");
      await pauseClock(page);
      await observeCsrfRetry(page);
      await submit.click();
      await expect(page.locator("body")).toHaveAttribute("data-retry-scheduled", "true");
      await page.clock.runFor(999);
      expect(calls).toEqual(["GET /auth/csrf"]);
      await page.clock.runFor(1);

      if (failure === "503 persistente") {
        await expect(page.getByRole("alert").filter({ hasText: "Não foi possível estabelecer a conexão." })).toBeVisible();
        await expect(submit).toBeEnabled();
        await page.clock.runFor(120_000);
        expect(calls).toEqual(["GET /auth/csrf", "GET /auth/csrf"]);
      } else {
        await expect(page).toHaveURL(/\/app$/);
        expect(calls.slice(0, 3)).toEqual(["GET /auth/csrf", "GET /auth/csrf", "POST /auth/login"]);
        expect(calls.filter((call) => call.startsWith("POST "))).toEqual(["POST /auth/login"]);
      }
    });
  }

  test("CSRF que expira libera o formulário e nunca envia o POST da tentativa vencida", async ({ page }) => {
    const csrf = holdResponse((route) => json(route, { data: { token: "expired" } }));
    let csrfCalls = 0;
    const calls = await mockAuthForms(page, {
      "GET /auth/csrf": (route) => ++csrfCalls === 1 ? csrf.handle(route) : json(route, { data: { token: "fresh" } })
    });
    await page.goto("/login");
    const submit = await fillAuthForm(page, "login");
    await pauseClock(page);
    await submit.click();
    await csrf.arrived;

    try {
      await page.clock.runFor(120_000);
      await expect(page.getByRole("alert").filter({ hasText: "Não foi possível estabelecer a conexão no tempo esperado" })).toBeVisible();
      await expect(submit).toBeEnabled();
      await expect(page.locator("form").getByRole("status")).toBeEmpty();
      expect(calls).toEqual(["GET /auth/csrf"]);

      const response = page.waitForResponse((result) => result.url().endsWith("/auth/csrf"));
      csrf.release();
      await (await response).finished();
      await page.clock.runFor(1_000);
      expect(calls).toEqual(["GET /auth/csrf"]);

      await submit.click();
      await expect(page).toHaveURL(/\/app$/);
      expect(calls.slice(0, 3)).toEqual(["GET /auth/csrf", "GET /auth/csrf", "POST /auth/login"]);
      expect(calls.filter((call) => call.startsWith("POST "))).toEqual(["POST /auth/login"]);
    } finally {
      csrf.release();
    }
  });

  test("falha de transporte depois do POST libera o login sem repetir a escrita", async ({ page }) => {
    const calls = await mockAuthForms(page, { "POST /auth/login": (route) => route.abort("connectionreset") });
    await page.goto("/login");
    const submit = await fillAuthForm(page, "login");
    await pauseClock(page);
    await submit.click();
    await expect(page.getByRole("alert").filter({ hasText: "Não foi possível confirmar a resposta do servidor." })).toBeVisible();
    await expect(submit).toBeEnabled();
    await page.clock.runFor(120_000);
    expect(calls).toEqual(["GET /auth/csrf", "POST /auth/login"]);
  });
});

test("cookies HttpOnly reais pelo proxy respeitam a ordem de perfil, login e logout @session", async ({ page, context }) => {
  const profileArrived = deferred();
  const allowProfileHeaders = deferred();
  const meArrived = deferred();
  const allowMeHeaders = deferred();
  const observed: string[] = [];
  const csrfCookies: (string | undefined)[] = [];

  const correlationIds: string[] = [];
  const server = createServer(async (request, response) => {
    const sid = request.headers.cookie?.match(/(?:^|; )fixture-session=([^;]+)/)?.[1];
    const setCookie = (value: string) => `fixture-session=${value}; HttpOnly; Path=/; SameSite=Lax`;
    const reply = (body: unknown, cookie?: string) => {
      response.setHeader("Content-Type", "application/json");
      if (cookie) response.setHeader("Set-Cookie", cookie);
      response.end(JSON.stringify(body));
    };

    if (request.method !== "GET" &&
        (request.headers["x-csrf-token"] !== "csrf-local" || !request.headers.cookie?.includes("fixture-csrf=local"))) {
      response.statusCode = 400;
      reply(csrfError);
      return;
    }

    switch (`${request.method} ${request.url}`) {
      case "GET /api/planos-biblicos/me/ativo/cronograma":
        response.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip", "Cache-Control": "no-store" });
        response.end(gzipSync(JSON.stringify({ data: { dias: Array.from({ length: 425 }, (_, i) => i + 1) } })));
        break;
      case "GET /api/auth/csrf":
        csrfCookies.push(request.headers.cookie);
        if (csrfCookies.length === 1) {
          response.statusCode = 503;
          reply({}, "fixture-csrf=warming; HttpOnly; Path=/; SameSite=Lax");
          break;
        }
        reply({ data: { token: "csrf-local" } }, "fixture-csrf=local; HttpOnly; Path=/; SameSite=Lax");
        break;
      case "POST /api/auth/login": {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(chunk);
        const { email } = JSON.parse(Buffer.concat(chunks).toString());
        const person = email === usuarioA.email ? usuarioA : usuarioB;
        observed.push(`login ${person.id}: ${sid}`);
        reply({ data: { usuario: person } }, setCookie(person.id));
        break;
      }
      case "PUT /api/auth/me":
        observed.push(`profile: ${sid}`);
        profileArrived.resolve();
        await allowProfileHeaders.promise;
        response.writeHead(200, { "Content-Type": "application/json", "Set-Cookie": setCookie("a-renewed"), "x-pause-body": "real-profile" });
        response.end(JSON.stringify({ data: { ...usuarioA, nome: "A alterada" } }));
        break;
      case "GET /api/auth/me":
        correlationIds.push(request.headers["x-correlation-id"] as string);
        observed.push(`me: ${sid}`);
        meArrived.resolve();
        await allowMeHeaders.promise;
        response.writeHead(200, { "Content-Type": "application/json", "Set-Cookie": setCookie("b-renewed"), "x-pause-body": "real-me" });
        response.end(JSON.stringify({ data: usuarioB }));
        break;
      case "POST /api/auth/logout":
        observed.push(`logout: ${sid}`);
        reply({ success: true }, `${setCookie("")}; Max-Age=0`);
        break;
      default:
        response.writeHead(404).end();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(process.env.TEST_API_PORT ?? 3104), "127.0.0.1", resolve);
  });
  try {
    // Fetch descompacta a resposta da API. Confirme que o navegador recebe JSON íntegro.
    const calendar = await context.request.get(probeUrl + "/api/backend/planos-biblicos/me/ativo/cronograma");
    expect(calendar.headers()["cache-control"]).toContain("no-store");
    expect(await calendar.json()).toEqual({ data: { dias: Array.from({ length: 425 }, (_, i) => i + 1) } });
    await openProbe(page);
    await pauseClock(page);
    await observeCsrfRetry(page);
    await start(page, "login", "login");
    await expect(page.locator("body")).toHaveAttribute("data-retry-scheduled", "true");
    expect(await context.cookies(probeUrl)).toContainEqual(expect.objectContaining({
      name: "fixture-csrf", value: "warming", httpOnly: true
    }));
    await page.clock.runFor(1_000);
    expect(await finish(page, "login")).toMatchObject({ ok: true });
    expect(csrfCookies).toEqual([undefined, "fixture-csrf=warming"]);
    expect(await context.cookies(probeUrl)).toContainEqual(expect.objectContaining({
      name: "fixture-session", value: "a", httpOnly: true
    }));
    expect(await page.evaluate(() => document.cookie)).not.toContain("fixture-session");

    await start(page, "profile", "profile");
    await profileArrived.promise;
    await start(page, "expired", "login", usuarioB.email);
    await page.clock.runFor(openingCoordinationWait - 1);
    expect(await settledResult(page, "expired")).toBeNull();
    await page.clock.runFor(1);
    await expectCoordinationTimeout(page, "expired");
    expect(await context.cookies(probeUrl)).toContainEqual(expect.objectContaining({ name: "fixture-session", value: "a" }));

    await start(page, "loginB", "login", usuarioB.email);
    await page.clock.runFor(openingCoordinationWait - 1);
    expect(await page.evaluate(() => window.sessionRequests.filter((url) => url.endsWith("/auth/login")))).toHaveLength(1);
    allowProfileHeaders.resolve();
    await waitForBody(page, "real-profile");
    expect(await finish(page, "loginB")).toMatchObject({ ok: true });
    expect(await context.cookies(probeUrl)).toContainEqual(expect.objectContaining({ name: "fixture-session", value: "b" }));
    await page.clock.runFor(1);

    await releaseBody(page, "real-profile");
    expect(await finish(page, "profile")).toMatchObject({ ok: false, name: "SessionChangedError" });
    await expect(session(page)).toHaveText(usuarioB.nome);

    await start(page, "me", "force");
    await meArrived.promise;
    await start(page, "logout-expired", "logout");
    await page.clock.runFor(logoutCoordinationWait);
    await expectCoordinationTimeout(page, "logout-expired");
    expect(await context.cookies(probeUrl)).toContainEqual(expect.objectContaining({ name: "fixture-session", value: "b" }));

    await start(page, "logout", "logout");
    expect(await page.evaluate(() => window.sessionRequests.some((url) => url.endsWith("/auth/logout")))).toBe(false);
    allowMeHeaders.resolve();
    await waitForBody(page, "real-me");
    expect(await finish(page, "logout")).toMatchObject({ ok: true });
    expect(await context.cookies(probeUrl)).not.toContainEqual(expect.objectContaining({ name: "fixture-session" }));

    await releaseBody(page, "real-me");
    expect(await finish(page, "me")).toMatchObject({ ok: true, value: null });
    await expect(session(page)).toHaveText(/signed-out|unauthenticated/);
    expect(observed).toEqual([
      "login a: undefined", "profile: a", "login b: a-renewed", "me: b", "logout: b-renewed"
    ]);
    expect(correlationIds).toHaveLength(1);
    expect(correlationIds[0]).toMatch(/^[0-9a-f-]{36}$/);
    const injected = "00000000-0000-4000-8000-000000000001";
    const correlated = await page.request.get(`${probeUrl}/api/backend/auth/me`, { headers: { "X-Correlation-ID": injected } });
    expect(correlated.status()).toBe(200);
    expect(correlationIds[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(correlationIds[1]).not.toBe(injected);
    expect(correlated.headers()["x-correlation-id"]).toBe(correlationIds[1]);
  } finally {
    allowProfileHeaders.resolve();
    allowMeHeaders.resolve();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
  }
});

test("trocar para cadastro durante login mantém o formulário atual @session", async ({ page }) => {
  const loginArrived = deferred();
  const allowLogin = deferred();
  let registerCalls = 0;
  await page.route("**/mock-api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/auth/csrf")) return json(route, { data: { token: "csrf" } });
    if (pathname.endsWith("/auth/login")) {
      loginArrived.resolve();
      await allowLogin.promise;
      return json(route, { data: { usuario: usuarioA } });
    }
    if (pathname.endsWith("/auth/register")) {
      registerCalls += 1;
      return json(route, { data: { usuario: usuarioB } });
    }
    return json(route, { data: [] });
  });

  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill(usuarioA.email);
  await page.getByLabel("Sua senha", { exact: true }).fill("senha-teste");
  await page.getByRole("button", { name: "Entrar" }).click();
  await loginArrived.promise;
  try {
    await page.getByRole("link", { name: "Criar conta" }).click();
    await page.getByLabel("Seu nome").fill(usuarioB.nome);
    await page.getByLabel("Seu e-mail").fill(usuarioB.email);
    await page.getByLabel("Crie uma senha").fill("Senha!1234");
    await page.getByLabel("Confirme sua senha").fill("Senha!1234");
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByText(/Aguarde a operação de sessão/)).toBeVisible();
    expect(registerCalls).toBe(0);

    const loginResponse = page.waitForResponse((response) => response.url().endsWith("/auth/login"));
    allowLogin.resolve();
    expect(await (await loginResponse).finished()).toBeNull();
    await expect(page).toHaveURL(/\/cadastro$/);
    // Wait for the first transition to publish; submitting immediately after
    // headers can still encounter the intentional busy state during decoding.
    await expect(async () => {
      await page.getByRole("button", { name: "Criar conta" }).click({ timeout: 1000 });
      await expect(page).toHaveURL(/\/app(?:$|\/)/, { timeout: 1000 });
    }).toPass({ timeout: 8000 });
    expect(registerCalls).toBe(1);
  } finally {
    allowLogin.resolve();
  }
});
