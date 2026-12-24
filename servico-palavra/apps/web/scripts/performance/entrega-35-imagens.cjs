// Compara miniaturas sintéticas distintas no laboratório descartável.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const version = process.argv[2];
if (!["baseline", "candidate"].includes(version)) throw new Error("Versão inválida.");
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.5");
const baseURL = "https://127.0.0.1:" + cfg.web;
const options = user => ({ baseURL, ignoreHTTPSErrors: true, extraHTTPHeaders: { "x-sp35-lab-client": String(user) } });
(async () => {
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const profile of ["desktop-local", "mobile-limitado"]) {
      const mobile = profile === "mobile-limitado";
      for (let repeat = 1; repeat <= 3; repeat++) {
        const user = 20 + repeat + (mobile ? 3 : 0);
        const login = await browser.newContext(options(user));
        const p = await login.newPage();
        await p.goto("/login");
        await p.getByLabel("Endereço de e-mail").fill("sp35-user-" + (repeat + 9) + "@example.invalid");
        await p.getByLabel("Senha", { exact: true }).fill(cfg.password);
        await p.getByRole("button", { name: "Entrar", exact: true }).click();
        await p.waitForURL(u => u.pathname.startsWith("/app"));
        const storageState = await login.storageState();
        await login.close();
        const ctx = await browser.newContext({ ...options(user), storageState,
          viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
          isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
        const page = await ctx.newPage();
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: mobile ? 4 : 1 });
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: mobile ? 150 : 0,
          downloadThroughput: mobile ? 200000 : -1, uploadThroughput: mobile ? 93750 : -1 });
        await page.addInitScript(() => {
          window.__imageLcp = 0;
          new PerformanceObserver(list => { for (const e of list.getEntries()) window.__imageLcp = e.startTime; })
            .observe({ type: "largest-contentful-paint", buffered: true });
        });
        const collect = () => {
          const images = performance.getEntriesByType("resource").filter(e => e.initiatorType === "img" && e.name.includes("/sentinelas-da-manha.png"));
          return { images: images.length, bytes: images.reduce((s, e) => s + e.transferSize, 0), lcp_ms: window.__imageLcp };
        };
        try {
          await page.goto("/app/formacoes", { waitUntil: "domcontentloaded" });
          await page.locator(".content-card").first().waitFor();
          await page.waitForLoadState("networkidle", { timeout: 90000 });
          const initial = await page.evaluate(collect);
          await page.locator(".content-card img").last().scrollIntoViewIfNeeded();
          await page.locator(".content-card img").last().evaluate(img => img.decode());
          await page.waitForLoadState("networkidle", { timeout: 90000 });
          results.push({ profile, repeat, initial, after_scroll: await page.evaluate(collect) });
        } finally { await ctx.close(); }
      }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(out, version + "-imagens.json"), JSON.stringify(results, null, 2) + "\n");
})().catch(e => { console.error(e.message); process.exitCode = 1; });
