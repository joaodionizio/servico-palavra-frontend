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
  start.setUTCDate(start.getUTCDate() - 7);
  const plan = await post(client, "/api/planos-biblicos", {
    nome: "Plano Pastoral de teste", duracaoAnos: 0, duracaoMeses: 1, dataInicio: start.toISOString().slice(0, 10)
  });
  const endpoint = `/api/planos-biblicos/${plan.id}`;
  const days = await data(await client.get(`${endpoint}/dias`));
  assert.ok(days.length > 9);
  for (const day of [days[0], days[8]]) await post(client, `/api/planos-biblicos/dias/${day.id}/concluir`);
  return { plan, endpoint, days: await data(await client.get(`${endpoint}/dias`)) };
}

async function exercise({ name, viewport, mobile, backendOrigin, webOrigin }) {
  const client = await request.newContext({ baseURL: backendOrigin, ignoreHTTPSErrors: true });
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, colorScheme: "light", ignoreHTTPSErrors: true });
  const password = `TesteA1${randomBytes(12).toString("hex")}`;
  const email = `calendario-${name}@example.test`;
  try {
    const { plan, endpoint, days } = await preparePlan(client, email, password);
    const before = await data(await client.get(`${endpoint}/calendario/atrasos`));
    const simulation = await data(await client.get(`${endpoint}/calendario/simulacao`));
    assert.ok(before.diasEmAtraso > 0);
    assert.ok(simulation.temAlteracoes && simulation.tokenSimulacao);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const confirmationRequests = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && new URL(req.url()).pathname.endsWith("/calendario/reajustes")) {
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
    await page.screenshot({ path: join(output, `${name}-01-decisao.png`), animations: "disabled" });

    await dialog.getByRole("button", { name: "Reajustar meu calendário" }).click();
    await expect(dialog.getByRole("heading", { name: "Confirmar reajuste" })).toBeVisible();
    await page.screenshot({ path: join(output, `${name}-02-reajustar.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: "Voltar" }).click();
    await dialog.getByRole("button", { name: "Manter calendário atual" }).click();
    await expect(dialog.getByRole("heading", { name: "Manter seu calendário?" })).toBeVisible();
    await page.screenshot({ path: join(output, `${name}-03-manter.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: "Confirmar manutenção" }).click();
    await expect(dialog).toContainText("Calendário mantido");
    assert.equal(confirmationRequests.length, 0);
    assert.deepEqual(await data(await client.get(`${endpoint}/dias`)), days);
    await dialog.getByRole("button", { name: "Fechar diálogo do calendário" }).click();

    if (!mobile) await page.getByRole("link", { name: "Plano", exact: true }).click();
    await page.getByRole("button", { name: "Reajustar calendário", exact: true }).click();
    await dialog.getByRole("button", { name: "Reajustar meu calendário" }).click();
    const responsePromise = page.waitForResponse((res) => new URL(res.url()).pathname.endsWith("/calendario/reajustes"));
    await dialog.getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
    const result = await data(await responsePromise);
    assert.equal(result.planoId, plan.id);
    assert.equal(result.dataFimPrevista, simulation.dataFimEstimada);
    assert.equal(confirmationRequests.length, 1);
    assert.ok((await confirmationRequests[0].allHeaders())["x-csrf-token"]);
    await expect(dialog).toContainText("Calendário reajustado");
    await dialog.getByRole("button", { name: "Fechar diálogo do calendário" }).click();

    const after = await data(await client.get(`${endpoint}/dias`));
    assert.deepEqual(after.filter((day) => day.concluido), days.filter((day) => day.concluido));
    assert.equal(after[1].dataPrevista, before.hoje);
    await expect(page.locator(".schedule-row").filter({ hasText: "Dia 2" })).toContainText(before.hoje);
    const afterPlan = await data(await client.get(endpoint));
    assert.equal(afterPlan.dataInicio, plan.dataInicio);
    assert.equal(afterPlan.dataFimPrevista, simulation.dataFimEstimada);
    const dashboard = await data(await client.get("/api/dashboard/me"));
    assert.equal(dashboard.planoBiblicoAtivo.dataFimPrevista, simulation.dataFimEstimada);
    assert.deepEqual(errors, []);
    console.log(`${name}: login, oferta automática, manutenção, ação manual, confirmação, atualização e histórico verificados.`);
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
    ASPNETCORE_URLS: `http://127.0.0.1:${backendPort}`,
    DATABASE_PROVIDER: "sqlite",
    ConnectionStrings__DefaultConnection: `Data Source=${join(scratch, "calendar.db")}`,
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
  await exercise({ name: "mobile", viewport: { width: 390, height: 844 }, mobile: true, backendOrigin, webOrigin });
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
