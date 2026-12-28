const { chromium } = require("@playwright/test");
const http = require("node:http");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");

const baseline = process.env.SP_BASELINE;
const optimized = process.env.SP_OPTIMIZED;
const final = process.env.SP_FINAL;
const output = process.env.SP_METRICS;
if (!baseline || !optimized || !final || !output) throw new Error("Informe SP_BASELINE, SP_OPTIMIZED, SP_FINAL e SP_METRICS.");
const processes = [], servers = [];
const user = { id: "demo", nome: "Pessoa de Teste", email: "demo@example.com", roles: [] };
const plan = { id: "plano-demo", nome: "Plano demonstrativo", duracaoAnos: 1, duracaoMeses: 0, duracaoDias: 365, dataInicio: "2026-10-01", dataFimPrevista: "2027-09-30", status: "Ativo" };
function startNext(dir, port) {
  const child = spawn(process.execPath, [path.join(dir, "node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: dir, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_API_URL: "/mock-api", API_BACKEND_URL: "http://127.0.0.1:3104", NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED: "false" },
    stdio: "ignore"
  });
  processes.push(child);
}
function proxy(port, upstream) {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/mock-api/")) {
      const data = req.url.includes("/auth/me") ? user : req.url.includes("/auth/csrf") ? { token: "demo-csrf" } : req.url.includes("/planos-biblicos/ativo") ? plan : [];
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify({ success: true, data }));
    }
    const forwarded = http.request({ hostname: "127.0.0.1", port: upstream, path: req.url, method: req.method, headers: req.headers }, upstreamRes => {
      res.writeHead(upstreamRes.statusCode, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    forwarded.on("error", () => { if (!res.headersSent) res.writeHead(503); res.end(); });
    req.pipe(forwarded);
  });
  servers.push(server);
  return new Promise(resolve => server.listen(port, "127.0.0.1", resolve));
}
async function ready(port) {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/login`); if (r.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error("Servidor local não iniciou.");
}
(async () => {
  let browser;
  try {
    startNext(baseline, 3412);
    startNext(optimized, 3416);
    startNext(final, 3418);
    await Promise.all([ready(3412), ready(3416), ready(3418)]);
    await Promise.all([proxy(3414, 3412), proxy(3417, 3416), proxy(3419, 3418)]);
    browser = await chromium.launch({ headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
    const results = [];
    for (const width of [390, 1440]) for (const route of ["/login", "/cadastro", "/app/plano-biblico/configurar"]) {
      for (let sample = 1; sample <= 3; sample++) for (const [version, port] of [["3.8", 3414], ["4.2", 3417], ["4.3", 3419]]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: "light", reducedMotion: "reduce" });
        await context.addInitScript(() => {
          localStorage.setItem("servico-palavra-theme", "light");
          window.__metrics = { lcp: 0, cls: 0 };
          new PerformanceObserver(list => { for (const e of list.getEntries()) window.__metrics.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__metrics.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        });
        const page = await context.newPage();
        const external = [];
        page.on("request", req => { if (!req.url().startsWith(`http://127.0.0.1:${port}/`)) external.push(req.url()); });
        for (const cache of ["frio", "quente"]) {
          await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: "networkidle" });
          await page.getByRole("heading", { name: route === "/login" ? /serviço/i : route === "/cadastro" ? /criar cadastro/i : /Alterar plano bíblico/ }).first().waitFor();
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(200);
          const metrics = await page.evaluate(() => {
            const resources = performance.getEntriesByType("resource");
            const nav = performance.getEntriesByType("navigation")[0];
            const sum = entries => entries.reduce((n, e) => n + e.transferSize, 0);
            return { ...window.__metrics, domContentLoaded: Math.round(nav.domContentLoadedEventEnd), transferBytes: nav.transferSize + sum(resources), requests: resources.length + 1,
              fontTransferBytes: sum(resources.filter(e => /\.woff2(?:\?|$)/.test(e.name))),
              photoTransferBytes: sum(resources.filter(e => e.name.includes("/auth-assets/sentinelas-"))),
              fonts: resources.filter(e => /\.woff2(?:\?|$)/.test(e.name)).map(e => new URL(e.name).pathname) };
          });
          results.push({ version, width, route, sample, cache, ...metrics, externalRequests: external.length });
        }
        await context.close();
      }
    }
    await fs.writeFile(output, JSON.stringify(results, null, 2));
  } finally {
    if (browser) await browser.close();
    for (const s of servers) s.close();
    for (const p of processes) p.kill("SIGTERM");
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
