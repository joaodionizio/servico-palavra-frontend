import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, request as sendHttp } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium, request } from "@playwright/test";

assert.ok(process.argv[2], "Pass the path to the Release ServicoPalavra.Api.dll.");
const backendDll = resolve(process.argv[2]);
const webDir = fileURLToPath(new URL("../..", import.meta.url));
const scratch = await mkdtemp(join(tmpdir(), "sp-client-identity-"));
const secret = randomBytes(32).toString("hex");
const password = `LocalA1${randomBytes(12).toString("hex")}`;
const email = "proxy-integration@example.test";
const memberEmail = "member-integration@example.test";
const postgresPort = process.env.SERVICO_PALAVRA_TEST_POSTGRES_PORT;
const fixtureDatabase = `servico_palavra_proxy_tests_${randomBytes(6).toString("hex")}`;
if (postgresPort !== undefined) {
  assert.ok(/^\d+$/.test(postgresPort) && Number(postgresPort) > 0 && Number(postgresPort) <= 65535);
}
const identityHeader = "x-servicopalavra-client-identity";
const servers = [];
const children = [];
const logs = [];
const contexts = [];
let browser;

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function availablePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolveClose) => server.close(resolveClose));
  return port;
}

function start(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  child.stdout.setEncoding("utf8").on("data", (chunk) => logs.push(chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => logs.push(chunk));
  return child;
}

async function ready(url, child) {
  for (let attempt = 0; attempt < 240; attempt++) {
    assert.equal(child.exitCode, null, "Local server exited before becoming ready.");
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // The local listener has not started yet.
    }
    await delay(250);
  }
  throw new Error("Local server did not become ready.");
}

async function relay(tls, port, prepareHeaders) {
  const server = createTlsServer(tls, async (incoming, response) => {
    const headers = { ...incoming.headers, host: `127.0.0.1:${port}` };
    await prepareHeaders(headers, incoming);
    const upstream = sendHttp({ hostname: "127.0.0.1", port, path: incoming.url, method: incoming.method, headers }, (result) => {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    });
    upstream.on("error", () => response.writeHead(502).end());
    incoming.pipe(upstream);
  });
  servers.push(server);
  return `https://127.0.0.1:${await listen(server)}`;
}

async function newClient(baseURL) {
  const client = await request.newContext({ baseURL, ignoreHTTPSErrors: true });
  contexts.push(client);
  return client;
}

async function csrf(client) {
  const response = await client.get("/api/backend/auth/csrf");
  assert.equal(response.status(), 200);
  return (await response.json()).data.token;
}

async function login(client, token, headers = {}) {
  return client.post("/api/backend/auth/login", { data: { email, senha: password }, headers: { "x-csrf-token": token, ...headers } });
}

try {
  const certificate = join(scratch, "test.crt");
  const privateKey = join(scratch, "test.key");
  const certificateConfig = join(scratch, "openssl.cnf");
  await writeFile(certificateConfig, "[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=extensions\n[dn]\nCN=127.0.0.1\n[extensions]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:TRUE\n");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-config", certificateConfig, "-out", certificate, "-keyout", privateKey], { stdio: "ignore" });
  const tls = { cert: await readFile(certificate), key: await readFile(privateKey) };
  const backendPort = await availablePort();
  const nextPort = await availablePort();
  const direct = `http://127.0.0.1:${backendPort}`;
  const backend = start("dotnet", [backendDll], dirname(backendDll), {
    PATH: process.env.PATH,
    ASPNETCORE_ENVIRONMENT: "Testing",
    ASPNETCORE_URLS: direct,
    DATABASE_PROVIDER: postgresPort ? "postgresql" : "sqlite",
    ConnectionStrings__DefaultConnection: postgresPort
      ? `Host=127.0.0.1;Port=${postgresPort};Database=${fixtureDatabase};Username=servico_palavra_tests;Password=disposable-content-tests`
      : `Data Source=${join(scratch, "api.db")}`,
    INITIAL_ADMIN_EMAIL: email,
    INITIAL_ADMIN_NAME: "Proxy Integration",
    INITIAL_ADMIN_PASSWORD: password,
    RENDER: "true",
    Maintenance__Mode: "open",
    Email__PasswordReset__Enabled: "false",
    TrustedClientIdentity__Mode: "required",
    TRUSTED_CLIENT_IDENTITY_KEY: secret,
    RateLimiting__Testing__auth: "2"
  });
  await ready(`${direct}/health`, backend);

  let delayedLogin = false;
  let coldStart = false;
  let loginRequestsDuringColdStart = 0;
  let sawForwardedClientHeader = false;
  let sawBrowserIdentity = false;
  const render = await relay(tls, backendPort, async (headers, upstream) => {
    sawForwardedClientHeader ||= Boolean(headers["x-forwarded-for"] || headers["x-real-ip"] || headers["x-vercel-forwarded-for"] || headers["cf-connecting-ip"]);
    sawBrowserIdentity ||= headers[identityHeader] === "browser-value";
    headers["x-forwarded-for"] = "127.0.0.1";
    headers["x-forwarded-proto"] = "https";
    if (coldStart && upstream.url === "/api/auth/csrf") await delay(6_000);
    if (coldStart && upstream.url === "/api/auth/login") loginRequestsDuringColdStart += 1;
    if (upstream.url === "/api/auth/login" && !delayedLogin) {
      delayedLogin = true;
      await delay(750);
    }
  });

  const next = start(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(nextPort)], webDir, {
    PATH: process.env.PATH,
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_EXTRA_CA_CERTS: certificate,
    VERCEL: "1",
    NEXT_PUBLIC_API_URL: "/api/backend",
    API_BACKEND_URL: render,
    TRUSTED_CLIENT_IDENTITY_SOURCE: "vercel",
    TRUSTED_CLIENT_IDENTITY_KEY: secret
  });
  await ready(`http://127.0.0.1:${nextPort}/login`, next);
  // Only the local ingress fixture simulates Vercel's replacement of the address header.
  const clientAOrigin = await relay(tls, nextPort, (headers) => { headers["x-forwarded-for"] = "192.0.2.10"; });
  const clientBOrigin = await relay(tls, nextPort, (headers) => { headers["x-forwarded-for"] = "2001:db8::10"; });
  const memberOrigin = await relay(tls, nextPort, (headers) => { headers["x-forwarded-for"] = "192.0.2.20"; });
  const invalidIngress = await relay(tls, nextPort, (headers) => { headers["x-forwarded-for"] = "192.0.2.10, 192.0.2.11"; });
  const first = await newClient(clientAOrigin);
  const second = await newClient(clientBOrigin);

  const signed = await login(first, await csrf(first), {
    [identityHeader]: "browser-value",
    "x-forwarded-for": "203.0.113.10",
    "x-vercel-forwarded-for": "203.0.113.11",
    "x-real-ip": "203.0.113.12",
    "cf-connecting-ip": "203.0.113.13"
  });
  assert.equal(signed.status(), 200);
  assert.match(signed.headers()["set-cookie"], /__Host-ServicoPalavra=.*httponly/i);
  assert.match(signed.headers()["set-cookie"], /; secure/i);
  const csrfCookie = (await first.storageState()).cookies.find((cookie) => cookie.name === "__Host-ServicoPalavra-Csrf");
  assert.ok(csrfCookie?.httpOnly && csrfCookie.secure);
  assert.equal(signed.headers()[identityHeader], undefined);
  const adminProfile = await first.get("/api/backend/auth/me");
  assert.equal(adminProfile.status(), 200);
  const adminId = (await adminProfile.json()).data.id;
  assert.equal((await first.get("/api/backend/admin/categorias")).status(), 200);
  assert.equal((await first.post("/api/backend/auth/logout")).status(), 400);
  assert.equal((await first.post("/api/backend/auth/logout", { headers: { "x-csrf-token": await csrf(first) } })).status(), 200);
  assert.equal((await first.get("/api/backend/auth/me")).status(), 401);
  const anonymousToken = await csrf(first);
  assert.equal((await login(first, anonymousToken)).status(), 200);
  const overBudget = await login(first, anonymousToken, { [identityHeader]: "browser-value", "x-forwarded-for": "203.0.113.14" });
  assert.equal(overBudget.status(), 429);
  assert.ok(Number(overBudget.headers()["retry-after"]) > 0);
  assert.equal((await login(second, await csrf(second))).status(), 200);
  assert.equal((await second.get("/api/backend/health?source=a%2Fb&source=c")).status(), 200);

  assert.equal((await fetch(`${direct}/api/auth/login`, { method: "POST" })).status, 403);
  assert.equal((await fetch(`${direct}/health`)).status, 200);
  assert.equal((await (await newClient(invalidIngress)).get("/api/backend/health")).status(), 503);
  assert.equal(sawForwardedClientHeader, false);
  assert.equal(sawBrowserIdentity, false);

  browser = await chromium.launch();
  const page = await browser.newPage({ ignoreHTTPSErrors: true });
  const browserCalls = [];
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith("/api/backend/")) browserCalls.push(`${path} ${response.status()}`);
  });
  await page.goto(`${clientBOrigin}/login`);
  await page.getByLabel("Endereço de e-mail").fill(email);
  await page.getByPlaceholder("Sua senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  try {
    await page.waitForURL(/\/app(?:$|[/?#])/, { timeout: 10000 });
  } catch {
    throw new Error(`Browser login did not reach the dashboard. API responses: ${browserCalls.join(", ")}`);
  }
  await page.getByRole("button", { name: "Sair" }).click();
  await page.waitForURL(/\/login(?:$|[/?#])/);

  const memberPage = await browser.newPage({ ignoreHTTPSErrors: true });
  await memberPage.goto(`${memberOrigin}/cadastro`);
  await memberPage.getByPlaceholder("Seu nome").fill("Member Integration");
  await memberPage.locator('input[name="email"]').fill(memberEmail);
  await memberPage.getByPlaceholder("Crie uma senha").fill(password);
  await memberPage.getByPlaceholder("Confirme sua senha").fill(password);
  await memberPage.getByRole("button", { name: "Criar conta", exact: true }).click();
  await memberPage.waitForURL(/\/app$/);
  const memberProfile = await memberPage.request.get(`${memberOrigin}/api/backend/auth/me`);
  assert.equal(memberProfile.status(), 200);
  const member = (await memberProfile.json()).data;
  assert.equal(member.email, memberEmail);
  assert.notEqual(member.id, adminId);
  assert.equal((await memberPage.request.get(`${memberOrigin}/api/backend/admin/categorias`)).status(), 403);
  assert.equal((await second.get("/api/backend/auth/me")).status(), 200);
  await memberPage.getByRole("button", { name: "Sair" }).click();
  await memberPage.waitForURL(/\/login$/);
  assert.equal(await memberPage.getByLabel("Endereço de e-mail").inputValue(), "");
  const returnPath = "/app/perfil?origem=integracao#main-content";
  await memberPage.goto(`${memberOrigin}/login?redirect=${encodeURIComponent(returnPath)}`);
  coldStart = true;
  await memberPage.getByLabel("Endereço de e-mail").fill(memberEmail);
  await memberPage.getByLabel("Senha", { exact: true }).fill(password);
  await memberPage.getByRole("button", { name: "Entrar" }).click();
  await memberPage.getByText("Estamos conectando ao servidor.", { exact: true }).waitFor({ timeout: 7_000 });
  await memberPage.waitForURL(`${memberOrigin}${returnPath}`, { timeout: 15_000 });
  assert.equal(loginRequestsDuringColdStart, 1);
  coldStart = false;

  // Reproduce the 3.1 incident class with a real HttpOnly cookie and real
  // PostgreSQL session. Only this browser GET is replaced by a synthetic 503.
  let revalidationFailures = 0;
  let recoveryLoginPosts = 0;
  memberPage.on("request", (outgoing) => {
    if (outgoing.method() === "POST" && new URL(outgoing.url()).pathname === "/api/backend/auth/login") recoveryLoginPosts++;
  });
  const revalidationRoute = "**/api/backend/auth/me";
  await memberPage.route(revalidationRoute, async (route) => {
    revalidationFailures++;
    await route.fulfill({ status: 503, json: { success: false } });
  });
  const protectedDestination = `${memberOrigin}/app/dashboard?origem=continuity#main-content`;
  await memberPage.goto(protectedDestination);
  await memberPage.getByRole("heading", { name: "Não foi possível verificar sua sessão" }).waitFor();
  assert.equal(memberPage.url(), protectedDestination);
  assert.equal(revalidationFailures, 2);
  assert.equal(recoveryLoginPosts, 0);
  await memberPage.unroute(revalidationRoute);
  await memberPage.getByRole("button", { name: "Tentar novamente" }).click();
  await memberPage.getByRole("heading", { name: "Sua jornada de formação" }).waitFor();
  assert.equal(memberPage.url(), protectedDestination);
  assert.equal(recoveryLoginPosts, 0);

  const combined = logs.join("");
  assert.ok(!combined.toLowerCase().includes(secret) && !combined.includes(password), "Server logs contain test credentials.");
  console.log(`Trusted client identity (${postgresPort ? "PostgreSQL" : "SQLite"}): registration, login, logout, separate users, admin authorization, cookies, CSRF, quotas, 429, direct access, simulated cold start, and same-cookie revalidation after 503 passed.`);
} finally {
  await browser?.close();
  await Promise.all(contexts.map((client) => client.dispose()));
  await Promise.all(children.filter((child) => child.exitCode === null && child.signalCode === null).map((child) => {
    const closed = once(child, "close");
    child.kill();
    return closed;
  }));
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
  await rm(scratch, { recursive: true, force: true });
}
