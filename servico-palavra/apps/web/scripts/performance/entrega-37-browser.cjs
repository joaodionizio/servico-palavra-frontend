// Integração local com cookies reais. O arquivo privado existe apenas durante o ensaio.
const { chromium } = require("playwright");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const config = JSON.parse(fs.readFileSync(process.env.SP37_BROWSER_CONFIG, "utf8"));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    const writes = { login: 0, logout: 0 };
    const statuses = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "POST" && path.endsWith("/auth/login")) writes.login++;
      if (request.method() === "POST" && path.endsWith("/auth/logout")) writes.logout++;
    });
    page.on("response", response => {
      const path = new URL(response.url()).pathname;
      if (path.endsWith("/auth/csrf")) statuses.push(response.status());
    });
    await page.goto(config.url + "/login");
    async function login() {
      await page.getByLabel("Endereço de e-mail").fill("sp37-admin@example.invalid");
      await page.getByLabel("Senha", { exact: true }).fill(config.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page.getByText("Sua jornada de formação").waitFor({ timeout: 120000 });
    }
    const started = performance.now();
    fs.writeFileSync(config.directory + "/login-started", "ready");
    await page.getByLabel("Endereço de e-mail").fill("sp37-admin@example.invalid");
    await page.getByLabel("Senha", { exact: true }).fill(config.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("alert").waitFor({ timeout: 30000 });
    for (let i = 0; i < 600 && !fs.existsSync(config.directory + "/api-ready"); i++) await sleep(100);
    if (!fs.existsSync(config.directory + "/api-ready")) throw Error("API local não recuperada.");
    await login();
    const firstLoginMs = performance.now() - started;
    const warm = performance.now();
    await page.reload();
    await page.getByText("Sua jornada de formação").waitFor({ timeout: 60000 });
    const warmDashboardMs = performance.now() - warm;
    await page.getByRole("button", { name: /Sair$/ }).click();
    await page.getByRole("button", { name: "Entrar", exact: true }).waitFor();
    await login();
    fs.writeFileSync(config.directory + "/revoke", "ready");
    for (let i = 0; i < 600 && !fs.existsSync(config.directory + "/revoked"); i++) await sleep(100);
    if (!fs.existsSync(config.directory + "/revoked")) throw Error("Revogação local não concluída.");
    await page.reload();
    await page.getByRole("button", { name: "Entrar", exact: true }).waitFor({ timeout: 60000 });
    if (writes.login !== 2 || writes.logout !== 1) throw Error("Escrita duplicada ou ausente.");
    if (!statuses.includes(503)) throw Error("Indisponibilidade de CSRF não observada.");
    fs.writeFileSync(config.output, JSON.stringify({ firstLoginMs, warmDashboardMs, writes, csrfStatuses: statuses,
      manualRecovery: true, revokedRedirect: new URL(page.url()).pathname === "/login" }, null, 2) + "\n");
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
