// Mede navegação local com dados sintéticos, sem registrar cookies ou conteúdo.
const { chromium } = require("playwright");
const fs = require("node:fs");
const { performance: clock } = require("node:perf_hooks");
const cfg = JSON.parse(fs.readFileSync(process.env.SP38_BROWSER_CONFIG, "utf8"));
const routes = [
  ["dashboard", "/app/dashboard", "text=Sua jornada de formação"],
  ["plano", "/app/plano-biblico", "text=Plano bíblico de"],
  ["cronograma", "/app/cronograma", "text=Cronograma Completo"],
  ["historico", "/app/plano-biblico/historico", "text=Histórico de planos"],
  ["formacoes", "/app/formacoes", ".content-card"],
  ["detalhe", "/app/formacoes/sp344-item-000001", ".content-detail-stage h1"],
  ["favoritos", "/app/favoritos", "h1"]
];
function observe() {
  const state = window.__sp38 = { lcp: 0, shifts: [] };
  new PerformanceObserver(list => list.getEntries().forEach(e => { state.lcp = e.startTime; }))
    .observe({type:"largest-contentful-paint", buffered:true});
  new PerformanceObserver(list => list.getEntries().forEach(e => {
    if (!e.hadRecentInput) state.shifts.push([e.startTime,e.value]);
  })).observe({type:"layout-shift", buffered:true});
}
function metrics() {
  const s=window.__sp38;
  let cls=0, sum=0, start=-Infinity, last=-Infinity;
  for (const [t,v] of s.shifts) {
    if(t-last>=1000 || t-start>=5000){start=t;sum=0;} last=t;sum+=v;cls=Math.max(cls,sum);
  }
  const entries=[...performance.getEntriesByType("resource"), ...performance.getEntriesByType("navigation")];
  return {lcp_ms:s.lcp, cls, transfer_bytes:entries.reduce((n,e)=>n+e.transferSize,0)};
}
(async()=>{
  const browser=await chromium.launch(); const rows=[];
  try {
    for (const mobile of [false,true]) {
      const ctx=await browser.newContext({baseURL:cfg.url,ignoreHTTPSErrors:true,
        viewport:mobile?{width:390,height:844}:{width:1440,height:900},
        isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
      await ctx.addInitScript(observe);
      try {
        const page=await ctx.newPage();
        await page.goto("/login");
        await page.getByLabel("Endereço de e-mail").fill("sp37-admin@example.invalid");
        await page.getByLabel("Senha",{exact:true}).fill(cfg.password);
        await page.getByRole("button",{name:"Entrar",exact:true}).click();
        await page.waitForURL(u=>u.pathname.startsWith("/app"));
        for(const [journey,url,ready] of routes) {
          const t=clock.now();
          await page.goto(url,{waitUntil:"domcontentloaded"});
          await page.locator(ready).first().waitFor({timeout:60000});
          const ready_ms=clock.now()-t;
          await page.waitForLoadState("networkidle");
          const data=await page.evaluate(metrics);
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
          rows.push({profile:mobile?"mobile":"desktop",journey,ready_ms,...data,overflow});
        }
        await page.goto("/app/dashboard",{waitUntil:"networkidle"});
        if(mobile) await page.getByRole("button",{name:"Abrir menu"}).click();
        const t=clock.now();
        await page.locator('a[href="/app/formacoes"]:visible').first().click();
        await page.locator(".content-card").first().waitFor({timeout:60000});
        rows.push({profile:mobile?"mobile":"desktop",journey:"dashboard-formacoes",ready_ms:clock.now()-t});
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(cfg.output,JSON.stringify(rows));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
