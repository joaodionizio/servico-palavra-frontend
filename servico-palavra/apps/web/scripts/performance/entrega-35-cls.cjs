// Atribuição de deslocamentos na entrada pública mobile.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.5");
(async () => {
  const browser = await chromium.launch();
  const results = [];
  try {
    for (let repeat = 1; repeat <= 3; repeat++) {
      const ctx = await browser.newContext({ baseURL: "https://127.0.0.1:" + cfg.web, ignoreHTTPSErrors: true,
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150,
        downloadThroughput: 200000, uploadThroughput: 93750 });
      await page.addInitScript(() => {
        window.__shifts = [];
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shifts.push({
            value: e.value, time: e.startTime,
            sources: e.sources.map(s => ({ tag: s.node?.nodeName, className: s.node?.className?.toString().slice(0, 150),
              previous: [s.previousRect.x, s.previousRect.y, s.previousRect.width, s.previousRect.height],
              current: [s.currentRect.x, s.currentRect.y, s.currentRect.width, s.currentRect.height] }))
          });
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto("/login", { waitUntil: "networkidle", timeout: 90000 });
      results.push({ repeat, shifts: await page.evaluate(() => window.__shifts) });
      await ctx.close();
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(out, "mobile-cls-candidata.json"), JSON.stringify(results, null, 2) + "\n");
})().catch(e => { console.error(e.message); process.exitCode = 1; });
