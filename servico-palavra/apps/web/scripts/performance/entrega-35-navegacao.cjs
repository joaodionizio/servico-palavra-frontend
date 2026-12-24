// Navegação medida até o título da página de destino estar visível.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { performance: clock } = require("node:perf_hooks");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const version = process.argv[2];
if (!["baseline", "candidate"].includes(version)) throw new Error("Versão inválida.");
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.5");
(async () => {
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const [i, profile] of ["desktop-local", "desktop-limitado", "mobile-limitado"].entries()) {
      const mobile = i === 2;
      for (let repeat = 1; repeat <= 3; repeat++) {
        console.log(profile + " rodada " + repeat);
        const options = { baseURL: "https://127.0.0.1:" + cfg.web, ignoreHTTPSErrors: true,
          extraHTTPHeaders: { "x-sp35-lab-client": String(30 + i * 3 + repeat) } };
        const login = await browser.newContext(options);
        const auth = await login.newPage();
        await auth.goto("/login");
        await auth.getByLabel("Endereço de e-mail").fill("sp35-user-" + repeat + "@example.invalid");
        await auth.getByLabel("Senha", { exact: true }).fill(cfg.password);
        await auth.getByRole("button", { name: "Entrar", exact: true }).click();
        await auth.waitForURL(u => u.pathname.startsWith("/app"));
        const storageState = await login.storageState();
        await login.close();
        const ctx = await browser.newContext({ ...options, storageState,
          viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
          isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
        const page = await ctx.newPage();
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: i ? 4 : 1 });
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: mobile ? 150 : i ? 80 : 0,
          downloadThroughput: i ? 200000 : -1, uploadThroughput: i ? 93750 : -1 });
        try {
          await page.goto("/app/dashboard", { waitUntil: "networkidle", timeout: 90000 });
          await page.getByRole("heading", { name: "Sua jornada de formação" }).waitFor();
          if (mobile) {
            const t = clock.now();
            await page.getByRole("button", { name: "Abrir menu" }).click();
            await page.getByRole("link", { name: "Formações" }).first().waitFor({ state: "visible" });
            results.push({ profile, repeat, action: "abrir-menu", ms: clock.now() - t });
          }
          const t = clock.now();
          await page.locator('a[href="/app/formacoes"]:visible').first().click();
          await page.waitForURL(u => u.pathname === "/app/formacoes", { timeout: 60000 });
          await page.locator(".content-card").first().waitFor({ timeout: 60000 });
          results.push({ profile, repeat, action: "dashboard-formacoes", ms: clock.now() - t });
          const t2 = clock.now();
          await page.getByRole("link", { name: "Ver formação" }).first().click();
          await page.waitForURL(u => u.pathname === "/app/formacoes/sp344-item-000001", { timeout: 60000 });
          await page.locator(".content-detail-stage h1").waitFor({ timeout: 60000 });
          results.push({ profile, repeat, action: "formacoes-detalhe", ms: clock.now() - t2 });
        } catch (error) {
          console.error("Falha em " + profile + " rodada " + repeat + " rota " + new URL(page.url()).pathname);
          throw error;
        } finally { await ctx.close(); }
      }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(out, version + "-navegacao.json"), JSON.stringify(results, null, 2) + "\n");
})().catch(e => { console.error(e.message); process.exitCode = 1; });
