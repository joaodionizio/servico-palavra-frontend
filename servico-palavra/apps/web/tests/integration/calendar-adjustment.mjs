import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { request as sendHttp } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect, request } from "@playwright/test";

assert.ok(process.argv[2] && process.argv[3] && process.argv[4],
  "Informe o DLL Release do backend, a base bíblica v2 em JSON e a pasta de capturas.");
const backendDll = resolve(process.argv[2]);
const bibleBase = resolve(process.argv[3]);
const output = resolve(process.argv[4]);
const pgPort = process.env.SERVICO_PALAVRA_TEST_POSTGRES_PORT;
if (pgPort !== undefined) assert.ok(/^\d+$/.test(pgPort) && Number(pgPort) > 0 && Number(pgPort) <= 65535);
const webDir = fileURLToPath(new URL("../..", import.meta.url));
const scratch = await mkdtemp(join(tmpdir(), "sp-calendario-"));
const children = [];
const relays = [];
const logs = [];
let browser;

async function availablePort() {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  await new Promise((done) => listener.close(done));
  return port;
}

async function relay(tls, targetPort, markForwardedHttps = false) {
  const server = createTlsServer(tls, (incoming, response) => {
    const headers = { ...incoming.headers, host: `127.0.0.1:${targetPort}` };
    if (markForwardedHttps) {
      headers["x-forwarded-for"] = "127.0.0.1";
      headers["x-forwarded-proto"] = "https";
    }
    const upstream = sendHttp({ hostname: "127.0.0.1", port: targetPort, path: incoming.url, method: incoming.method, headers },
      (result) => {
        response.writeHead(result.statusCode, result.headers);
        result.pipe(response);
      });
    upstream.on("error", () => response.writeHead(502).end());
    incoming.pipe(upstream);
  }).listen(0, "127.0.0.1");
  relays.push(server);
  await once(server, "listening");
  return `https://127.0.0.1:${server.address().port}`;
}

function start(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (chunk) => {
      logs.push(chunk);
      if (logs.length > 50) logs.shift();
    });
  }
  return child;
}

async function untilReady(probe, server) {
  let lastError;
  for (let attempt = 0; attempt < 160; attempt++) {
    assert.equal(server.exitCode, null, "Servidor local encerrou antes da inicialização.");
    try {
      if (await probe()) return;
    } catch (error) {
      lastError = error;
    }
    await delay(250);
  }
  throw new Error("Servidor local não ficou pronto.", { cause: lastError });
}

async function data(response, status = 200) {
  assert.equal(response.status(), status, new URL(response.url()).pathname);
  return (await response.json()).data;
}

async function post(client, path, body) {
  const csrf = await data(await client.get("/api/auth/csrf"));
  return data(await client.post(path, { data: body, headers: { "x-csrf-token": csrf.token } }));
}

async function preparePlan(client, email, password) {
  await post(client, "/api/auth/register", { nome: "Pessoa de teste", email, senha: password });
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  const plan = await post(client, "/api/planos-biblicos", {
    nome: "Plano Pastoral de teste", duracaoAnos: 0, duracaoMeses: 1, dataInicio: start.toISOString().slice(0, 10)
  });
  const endpoint = `/api/planos-biblicos/${plan.id}`;
  const days = await data(await client.get(`${endpoint}/dias`));
  assert.ok(days.length > 9);
  for (const day of [days[0], days[8]]) await post(client, `/api/planos-biblicos/dias/${day.id}/concluir`);
  return { plan, endpoint, days: await data(await client.get(`${endpoint}/dias`)) };
}

async function exercise({ name, viewport, mobile, colorScheme = "light", backendOrigin, webOrigin }) {
  const client = await request.newContext({ baseURL: backendOrigin, ignoreHTTPSErrors: true });
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, colorScheme, ignoreHTTPSErrors: true });
  const password = `TesteA1${randomBytes(12).toString("hex")}`;
  const email = `calendario-${name}@example.test`;
  try {
    const { plan, endpoint, days } = await preparePlan(client, email, password);
    const before = await data(await client.get(`${endpoint}/calendario/atrasos`));
    let simulation = await data(await client.get(`${endpoint}/calendario/simulacao`));
    assert.equal(before.diasEmAtraso, 5);
    assert.ok(simulation.temAlteracoes && simulation.tokenSimulacao);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const confirmationRequests = [];
    const calendarGets = [];
    page.on("request", (req) => {
      const path = new URL(req.url()).pathname;
      if (req.method() === "GET" && path.includes("/calendario/")) calendarGets.push(path.split("/").at(-1));
      if (req.method() === "POST" && path.endsWith("/calendario/reajustes")) {
        confirmationRequests.push(req);
      }
    });

    await page.goto(`${webOrigin}/login${mobile ? "?redirect=%2Fapp%2Fplano-biblico" : ""}`);
    await page.getByLabel("Endereço de e-mail").fill(email);
    await page.getByPlaceholder("Sua senha").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Vamos retomar sua caminhada?" })).toBeVisible();
    await expect(dialog).toContainText(`${before.diasEmAtraso} dias de leitura em atraso`);
    assert.deepEqual(calendarGets, ["simulacao"]);
    await page.screenshot({ path: join(output, `${name}-01-decisao.png`), animations: "disabled" });
    if (mobile) {
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      assert.equal(confirmationRequests.length, 0);
      assert.deepEqual(await data(await client.get(`${endpoint}/dias`)), days);
      await page.getByRole("button", { name: "Reajustar calendário", exact: true }).click();
    }

    await dialog.getByRole("button", { name: "Reajustar meu calendário" }).click();
    await expect(dialog.getByRole("heading", { name: "Confirmar reajuste" })).toBeVisible();
    await page.screenshot({ path: join(output, `${name}-02-reajustar.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: "Voltar" }).click();
    await dialog.getByRole("button", { name: "Manter calendário atual" }).click();
    await expect(dialog.getByRole("heading", { name: "Manter seu calendário?" })).toBeVisible();
    await page.screenshot({ path: join(output, `${name}-03-manter.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: "Manter meu calendário" }).click();
    await expect(dialog).toContainText("Calendário mantido");
    assert.equal(confirmationRequests.length, 0);
    assert.deepEqual(await data(await client.get(`${endpoint}/dias`)), days);
    await dialog.getByRole("button", { name: "Fechar diálogo do calendário" }).click();

    if (!mobile) {
      await page.getByRole("link", { name: "Plano bíblico", exact: true }).click();
      await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
      assert.deepEqual(calendarGets, ["simulacao"]);
    }
    await page.getByRole("button", { name: "Reajustar calendário", exact: true }).click();
    await dialog.getByRole("button", { name: "Reajustar meu calendário" }).click();
    let expectedHistory = days.filter((day) => day.concluido);
    if (!mobile) {
      // Uma segunda sessão progride enquanto a pessoa está lendo a confirmação.
      await post(client, `/api/planos-biblicos/dias/${days[3].id}/concluir`);
      const stale = page.waitForResponse((res) => new URL(res.url()).pathname.endsWith("/calendario/reajustes"));
      await dialog.getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
      assert.equal((await stale).status(), 409);
      await expect(dialog).toContainText("Confira a proposta atualizada");
      assert.equal(confirmationRequests.length, 1);
      const committed = await data(await client.get(`${endpoint}/dias`));
      assert.deepEqual(committed.map((day) => day.dataPrevista), days.map((day) => day.dataPrevista));
      expectedHistory = committed.filter((day) => day.concluido);
      simulation = await data(await client.get(`${endpoint}/calendario/simulacao`));
      await dialog.getByRole("button", { name: "Reajustar meu calendário" }).click();
    }
    const responsePromise = page.waitForResponse((res) => new URL(res.url()).pathname.endsWith("/calendario/reajustes"));
    await dialog.getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
    const result = await data(await responsePromise);
    assert.equal(result.planoId, plan.id);
    assert.equal(result.dataFimPrevista, simulation.dataFimEstimada);
    assert.equal(confirmationRequests.length, mobile ? 1 : 2);
    assert.ok((await confirmationRequests.at(-1).allHeaders())["x-csrf-token"]);
    await expect(dialog).toContainText("Calendário reajustado");
    await dialog.getByRole("button", { name: "Fechar diálogo do calendário" }).click();

    const after = await data(await client.get(`${endpoint}/dias`));
    assert.deepEqual(after.filter((day) => day.concluido), expectedHistory);
    assert.equal(after[1].dataPrevista, before.hoje);
    await expect(page.locator('li[data-day="2"] time')).toHaveAttribute("datetime", before.hoje);
    const afterPlan = await data(await client.get(endpoint));
    assert.equal(afterPlan.dataInicio, plan.dataInicio);
    assert.equal(afterPlan.dataFimPrevista, simulation.dataFimEstimada);
    const dashboard = await data(await client.get("/api/dashboard/me"));
    assert.equal(dashboard.planoBiblicoAtivo.dataFimPrevista, simulation.dataFimEstimada);
    assert.equal(dashboard.leituraHoje.diaId, after.find((day) => !day.concluido).id);

    await page.reload();
    await expect(page.locator(`time[datetime="${simulation.dataFimEstimada}"]`)).toBeVisible();
    await expect(page.locator('li[data-day="2"] time')).toHaveAttribute("datetime", before.hoje);
    if (!mobile) await validateContinuity(page, client, plan, after, webOrigin);
    assert.deepEqual(errors, []);
    console.log(`${name}: 5 atrasos, 1 GET automático de simulação, 0 GET /atrasos no navegador, manutenção, reajuste e recarga aprovados.`);
  } finally {
    await context.close();
    await client.dispose();
  }
}

async function validateContinuity(page, client, original, adjusted, webOrigin) {
  const positionPath = "/api/planos-biblicos/progresso/posicao-atual";
  const before = await data(await client.get(positionPath));
  assert.ok(before.ultimaOrdemConcluida > 0);
  await page.goto(`${webOrigin}/app/cronograma`);
  await expect(page.locator(`time[datetime="${adjusted.at(-1).dataPrevista}"]`)).toBeVisible();
  await page.getByRole("button", { name: /Mês 1/ }).click();
  const scheduledDay = page.getByRole("dialog").getByText("Dia 1", { exact: true }).locator("../..");
  await scheduledDay.getByRole("button", { name: "Desmarcar", exact: true }).click();
  await expect(scheduledDay.getByRole("button", { name: "Concluir", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Leitura desmarcada.", { exact: true })).toBeVisible();
  const desmarcados = await data(await client.get(`/api/planos-biblicos/${original.id}/dias`));
  assert.equal(desmarcados[0].concluido, false);
  assert.deepEqual(desmarcados.map((day) => day.dataPrevista), adjusted.map((day) => day.dataPrevista));
  assert.deepEqual(await data(await client.get(positionPath)), before);

  await page.goto(`${webOrigin}/app/plano-biblico/configurar`);
  await page.getByRole("button", { name: "6 meses", exact: true }).click();
  await page.getByRole("button", { name: "Salvar alteração" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Seu plano", exact: true })).toBeVisible();
  const firstSuccessor = await data(await client.get("/api/planos-biblicos/ativo"));
  assert.equal(firstSuccessor.duracaoDias, 180);
  assert.equal(firstSuccessor.modoCriacao, "Continuacao");
  assert.equal(firstSuccessor.ordemInicio, original.ordemInicio);
  assert.equal((await data(await client.get(positionPath))).ultimaOrdemConcluida, 0);
  const firstDays = await data(await client.get(`/api/planos-biblicos/${firstSuccessor.id}/dias`));
  await post(client, `/api/planos-biblicos/dias/${firstDays[0].id}/concluir`);
  const secondSuccessor = await post(client, "/api/planos-biblicos/alterar", {
    duracaoAnos: 0, duracaoMeses: 2, modo: 1, planoAtivoId: firstSuccessor.id
  });
  assert.ok(secondSuccessor.ordemInicio > firstSuccessor.ordemInicio);
  const finalPlan = await data(await client.get(`/api/planos-biblicos/${secondSuccessor.id}`));
  assert.equal(finalPlan.dataFimPrevista, secondSuccessor.dataFimPrevista);
  await page.goto(`${webOrigin}/app/plano-biblico/historico`);
  const selector = page.getByRole("combobox", { name: "Plano substituído" });
  await expect(selector.getByRole("option")).toHaveCount(2);
  await selector.selectOption(original.id);
  await expect(page.locator(`time[datetime="${adjusted.at(-1).dataPrevista}"]`)).toBeVisible();
  await page.getByRole("button", { name: /Mês 1/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /^(Concluir|Desmarcar|Reajustar)$/ })).toHaveCount(0);
  assert.deepEqual(await data(await client.get(`/api/planos-biblicos/${original.id}/dias`)), desmarcados);
  console.log("Continuidade: posição, desmarcação, mudança de duração, dois sucessores e histórico somente leitura aprovados.");
}

async function validateEmptyAndCompleted(backendOrigin, webOrigin) {
  const client = await request.newContext({ baseURL: backendOrigin, ignoreHTTPSErrors: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const email = "calendario-vazio@example.test";
  const password = `TesteA1${randomBytes(12).toString("hex")}`;
  try {
    await post(client, "/api/auth/register", { nome: "Pessoa de teste", email, senha: password });
    const page = await context.newPage();
    const calendarGets = [];
    page.on("request", (req) => {
      const path = new URL(req.url()).pathname;
      if (path.includes("/calendario/")) calendarGets.push(path);
    });
    await page.goto(`${webOrigin}/login`);
    await page.getByLabel("Endereço de e-mail").fill(email);
    await page.getByPlaceholder("Sua senha").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Configure quando desejar" })).toBeVisible();
    assert.equal(calendarGets.length, 0);

    const plan = await post(client, "/api/planos-biblicos", { nome: "Plano em dia", duracaoAnos: 0, duracaoMeses: 1 });
    const path = `/api/planos-biblicos/${plan.id}`;
    await page.reload();
    await expect(page.getByText("Leitura do dia 1", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Plano bíblico", exact: true }).click();
    await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
    assert.equal(calendarGets.length, 0);
    const days = await data(await client.get(`${path}/dias`));
    for (const day of days) await post(client, `/api/planos-biblicos/dias/${day.id}/concluir`);

    await page.reload();
    await expect(page.getByRole("heading", { name: "Plano concluído", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const dashboard = await data(await client.get("/api/dashboard/me"));
    assert.equal(dashboard.leituraHoje, null);
    assert.equal(dashboard.planoBiblicoAtivo.calendarioAtrasos.diasEmAtraso, 0);
    await page.getByRole("button", { name: "Reajustar calendário", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Nenhum reajuste está disponível");
    assert.deepEqual(calendarGets.map((path) => path.split("/").at(-1)), ["simulacao"]);
    assert.deepEqual((await data(await client.get(`${path}/dias`))).map((day) => day.dataPrevista), days.map((day) => day.dataPrevista));
    console.log("Sem plano, plano em dia e plano concluído: 0 chamadas extras de detecção. Ação manual: 1 simulação.");
  } finally {
    await context.close();
    await client.dispose();
  }
}

try {
  await mkdir(output, { recursive: true });
  const cert = join(scratch, "api.crt");
  const key = join(scratch, "api.key");
  const certConfig = join(scratch, "openssl.cnf");
  await writeFile(certConfig, "[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN=127.0.0.1\n[ext]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:TRUE\n");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-config", certConfig, "-out", cert, "-keyout", key], { stdio: "ignore" });

  const tls = { cert: await readFile(cert), key: await readFile(key) };
  const backendPort = await availablePort();
  const webPort = await availablePort();
  const backendOrigin = await relay(tls, backendPort, true);
  const webOrigin = await relay(tls, webPort);
  const backendEnv = {
    PATH: process.env.PATH,
    ASPNETCORE_ENVIRONMENT: "Testing",
    Maintenance__Mode: "open",
    ASPNETCORE_URLS: `http://127.0.0.1:${backendPort}`,
    DATABASE_PROVIDER: pgPort ? "postgresql" : "sqlite",
    ConnectionStrings__DefaultConnection: pgPort
      ? `Host=127.0.0.1;Port=${pgPort};Database=servico_palavra_calendar_browser_tests;Username=servico_palavra_tests;Password=disposable-content-tests;SSL Mode=Disable`
      : `Data Source=${join(scratch, "calendar.db")}`,
    Calendar__TimeZone: "America/Sao_Paulo",
    ForwardedHeaders__KnownProxies__0: "127.0.0.1"
  };
  const importProcess = start("dotnet", [backendDll, "--run-mode", "import-base-biblica-v2",
    "--base-biblica-v2-path", bibleBase], dirname(backendDll), backendEnv);
  assert.equal((await once(importProcess, "exit"))[0], 0, "Falha ao importar a base bíblica descartável.");
  const backend = start("dotnet", [backendDll], dirname(backendDll), backendEnv);
  const health = await request.newContext({ ignoreHTTPSErrors: true });
  try {
    await untilReady(async () => (await health.get(`${backendOrigin}/health`)).ok(), backend);
  } finally {
    await health.dispose();
  }

  const next = start(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(webPort)], webDir, {
    PATH: process.env.PATH,
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_API_URL: "/api/backend",
    API_BACKEND_URL: backendOrigin,
    NODE_EXTRA_CA_CERTS: cert
  });
  await untilReady(async () => (await fetch(`http://127.0.0.1:${webPort}/login`)).ok, next);
  browser = await chromium.launch();
  await exercise({ name: "desktop", viewport: { width: 1440, height: 900 }, mobile: false, backendOrigin, webOrigin });
  await exercise({ name: "mobile-dark", viewport: { width: 320, height: 650 }, mobile: true, colorScheme: "dark", backendOrigin, webOrigin });
  await validateEmptyAndCompleted(backendOrigin, webOrigin);
  console.log("Capturas geradas em", output);
} catch (error) {
  console.error(logs.join(""));
  throw error;
} finally {
  await browser?.close();
  for (const server of relays) {
    server.close();
    server.closeAllConnections();
  }
  await Promise.all(children.map(async (child) => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }));
  await rm(scratch, { recursive: true, force: true });
}
