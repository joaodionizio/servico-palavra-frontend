// Inventário de requisições locais por rota. Não registra cookies, cabeçalhos ou parâmetros.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const version = process.argv[2];
if (!["baseline", "candidate"].includes(version)) throw new Error("Versão inválida.");
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.5");
(async () => {
  const browser = await chromium.launch();
  const baseURL = "https://127.0.0.1:" + cfg.web;
  const options = { baseURL, ignoreHTTPSErrors: true, extraHTTPHeaders: { "x-sp35-lab-client": "12" } };
  const login = await browser.newContext(options);
  const page = await login.newPage();
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("sp35-user-12@example.invalid");
  await page.getByLabel("Senha", { exact: true }).fill(cfg.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(u => u.pathname.startsWith("/app"));
  const storageState = await login.storageState();
  await login.close();
  const results = [];
  try {
    for (const route of ["/app/dashboard", "/app/formacoes", "/app/plano-biblico", "/admin/conteudos"]) {
      const ctx = await browser.newContext({ ...options, storageState });
      const tab = await ctx.newPage();
      const requests = [];
      tab.on("request", req => {
        const u = new URL(req.url());
        if (u.origin !== baseURL) return;
        requests.push({ path: u.pathname, kind: u.searchParams.has("_rsc") ? "rsc" :
          u.pathname.startsWith("/api/backend/") ? "api" : req.resourceType() });
      });
      await tab.goto(route, { waitUntil: "networkidle" });
      results.push({ route, requests });
      await ctx.close();
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(out, version + "-recursos.json"), JSON.stringify(results, null, 2) + "\n");
})().catch(error => { console.error(error.message); process.exitCode = 1; });
