// Medições Chromium locais. As credenciais e cookies ficam apenas em memória.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { performance: clock } = require("node:perf_hooks");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const version = process.argv[2];
if (!["baseline", "candidate"].includes(version)) throw new Error("Informe baseline ou candidate.");
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.5");
fs.mkdirSync(out, { recursive: true });
const baseURL = "https://127.0.0.1:" + cfg.web;
const profiles = [
  { name: "desktop-local", width: 1440, height: 900, cpu: 1, latency: 0, down: -1, up: -1 },
  { name: "desktop-limitado", width: 1440, height: 900, cpu: 4, latency: 80, down: 200000, up: 93750 },
  { name: "mobile-limitado", width: 390, height: 844, cpu: 4, latency: 150, down: 200000, up: 93750, mobile: true }
];
const routes = [
  ["inicial", "/", 'input[type="email"]'],
  ["login", "/login", 'input[type="email"]'],
  ["dashboard", "/app/dashboard", "text=Sua jornada de formação"],
  ["plano", "/app/plano-biblico", "text=Plano bíblico de"],
  ["cronograma", "/app/cronograma", "text=Cronograma Completo"],
  ["historico", "/app/plano-biblico/historico", "text=Histórico de planos"],
  ["formacoes", "/app/formacoes", ".content-card"],
  ["detalhe", "/app/formacoes/sp344-item-000001", "text=Formacao 000001"],
  ["favoritos", "/app/favoritos", ".content-card"],
  ["admin", "/admin/conteudos", "text=Conteúdos"]
];
function observe() {
  const state = window.__sp35 = { lcp: 0, shifts: [], tasks: [], commits: 0 };
  const types = PerformanceObserver.supportedEntryTypes;
  function listen(type, fn) {
    if (types.includes(type)) new PerformanceObserver(list => list.getEntries().forEach(fn))
      .observe({ type, buffered: true });
  }
  listen("largest-contentful-paint", e => { state.lcp = e.startTime; });
  listen("layout-shift", e => { if (!e.hadRecentInput) state.shifts.push([e.startTime, e.value]); });
  listen("longtask", e => state.tasks.push([e.startTime, e.duration]));
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(),
    inject(renderer) { const id = this.renderers.size + 1; this.renderers.set(id, renderer); return id; },
    onCommitFiberRoot() { state.commits++; }, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}
  };
}
function collect() {
  const s = window.__sp35;
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
  let cls = 0, sum = 0, start = -Infinity, last = -Infinity;
  for (const [time, value] of s.shifts) {
    if (time - last >= 1000 || time - start >= 5000) { start = time; sum = 0; }
    last = time; sum += value; cls = Math.max(cls, sum);
  }
  const resources = performance.getEntriesByType("resource");
  const js = resources.filter(e => /\.js(?:\?|$)/.test(e.name));
  const nav = performance.getEntriesByType("navigation")[0];
  return {
    fcp_ms: fcp, lcp_ms: s.lcp || null, cls,
    // Somente bloqueio observado após FCP até a coleta, sem TTI do Lighthouse.
    blocking_proxy_ms: s.tasks.filter(([t]) => fcp !== null && t >= fcp)
      .reduce((n, [, d]) => n + Math.max(0, d - 50), 0),
    long_tasks: s.tasks.length, long_task_ms: s.tasks.reduce((n, [, d]) => n + d, 0),
    react_root_commits: s.commits,
    resource_count: resources.length + 1,
    transfer_bytes: resources.reduce((n, e) => n + e.transferSize, nav?.transferSize || 0),
    js_transfer_bytes: js.reduce((n, e) => n + e.transferSize, 0),
    js_encoded_bytes: js.reduce((n, e) => n + e.encodedBodySize, 0),
    api_count: resources.filter(e => e.name.includes("/api/backend/")).length
  };
}
async function configure(context, profile) {
  await context.addInitScript(observe);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latency,
    downloadThroughput: profile.down, uploadThroughput: profile.up });
  return { page, cdp };
}
async function contextFor(browser, profile, user, storageState) {
  return browser.newContext({ baseURL, ignoreHTTPSErrors: true, viewport: { width: profile.width, height: profile.height },
    isMobile: !!profile.mobile, hasTouch: !!profile.mobile, deviceScaleFactor: profile.mobile ? 2 : 1,
    extraHTTPHeaders: { "x-sp35-lab-client": String(user) }, ...(storageState ? { storageState } : {}) });
}
async function login(browser, profile, user) {
  const ctx = await contextFor(browser, profile, user);
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("sp35-user-" + user + "@example.invalid");
  await page.getByLabel("Senha", { exact: true }).fill(cfg.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(url => url.pathname.startsWith("/app"), { timeout: 45000 });
  const state = await ctx.storageState();
  if (!state.cookies.some(c => c.name === "__Host-ServicoPalavra")) throw new Error("Sessão ausente.");
  await ctx.close();
  return state;
}
async function visit(page, cdp, route, reload) {
  const [, url, ready] = route;
  let errors = [];
  const onResponse = r => { if (r.url().includes("/api/backend/") && r.status() >= 400) errors.push(r.status()); };
  page.on("response", onResponse);
  const before = clock.now();
  if (reload) await page.reload({ waitUntil: "domcontentloaded" });
  else await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator(ready).first().waitFor({ state: "visible", timeout: 45000 });
  const readyMs = clock.now() - before;
  await page.waitForLoadState("networkidle", { timeout: 45000 });
  const metrics = await page.evaluate(collect);
  const perf = await cdp.send("Performance.getMetrics");
  const script = perf.metrics.find(m => m.name === "ScriptDuration")?.value ?? null;
  page.off("response", onResponse);
  if (errors.length) throw new Error(url + " API HTTP " + errors.join(","));
  return { ...metrics, ready_ms: readyMs, script_duration_ms: script === null ? null : script * 1000 };
}
(async () => {
  const browser = await chromium.launch({ headless: true });
  const file = fs.createWriteStream(path.join(out, version + ".jsonl"), { flags: "w" });
  const emit = data => file.write(JSON.stringify({ version, ...data }) + "\n");
  try {
    const selected = process.env.SP35_PROFILE;
    for (let pi = 0; pi < profiles.length; pi++) {
      const profile = profiles[pi];
      if (selected && profile.name !== selected) continue;
      for (let rep = 0; rep < 3; rep++) {
        const user = pi * 3 + rep + 1;
        const state = await login(browser, profile, user);
        // Rotação da ordem reduz a influência de aquecimento do servidor.
        const ordered = routes.slice(rep * 3).concat(routes.slice(0, rep * 3));
        for (const route of ordered) {
          const ctx = await contextFor(browser, profile, user, state);
          const { page, cdp } = await configure(ctx, profile);
          try {
            for (const cache of ["cold", "warm"]) {
              const result = await visit(page, cdp, route, cache === "warm");
              emit({ stage: "page", profile: profile.name, repeat: rep + 1, route: route[0], cache, ...result });
              if (rep === 0 && ["dashboard", "formacoes"].includes(route[0]) && cache === "warm")
                await page.screenshot({ path: path.join(out, version + "-" + profile.name + "-" + route[0] + ".png") });
            }
          } finally { await ctx.close(); }
        }
        console.log(profile.name + " rodada " + (rep + 1) + " concluída.");
      }
    }
  } finally { await browser.close(); await new Promise(resolve => file.end(resolve)); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
