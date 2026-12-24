// Laboratório local: registra tamanhos e tempos, sem gravar dados pessoais ou cookies.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { performance: clock } = require("node:perf_hooks");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json", "utf8"));
const version = process.argv[2];
if (!["baseline", "candidate"].includes(version)) throw Error("Versão inválida.");
const out = path.resolve(__dirname, "../../../../docs/evidencias/entrega-3.6");
const baseURL = "https://127.0.0.1:" + cfg.web;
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
  const s = window.__sp36 = { lcp: 0, shifts: [] };
  new PerformanceObserver(l => l.getEntries().forEach(e => { s.lcp = e.startTime; }))
    .observe({type:"largest-contentful-paint", buffered:true});
  new PerformanceObserver(l => l.getEntries().forEach(e => {
    if (!e.hadRecentInput) s.shifts.push([e.startTime,e.value]);
  })).observe({type:"layout-shift", buffered:true});
}
function metrics() {
  const s=window.__sp36; let cls=0, sum=0, start=-Infinity,last=-Infinity;
  for (const [t,v] of s.shifts) {
    if(t-last>=1000 || t-start>=5000){start=t;sum=0;} last=t;sum+=v;cls=Math.max(cls,sum);
  }
  const entries=[...performance.getEntriesByType("resource"), ...performance.getEntriesByType("navigation")];
  return {lcp_ms:s.lcp,cls,transfer_bytes:entries.reduce((n,e)=>n+e.transferSize,0),
    encoded_bytes:entries.reduce((n,e)=>n+e.encodedBodySize,0),
    decoded_bytes:entries.reduce((n,e)=>n+e.decodedBodySize,0)};
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch(); const rows=[];
  try {
    for(const profile of ["desktop-local","desktop-limitado","mobile-limitado"]) {
      const mobile=profile==="mobile-limitado", limited=profile!=="desktop-local";
      for(let repeat=1;repeat<=3;repeat++) {
        const user = ["desktop-local","desktop-limitado","mobile-limitado"].indexOf(profile)*3 + repeat;
        const headers = {"x-sp35-lab-client":String(80 + user)};
        const login=await browser.newContext({baseURL,ignoreHTTPSErrors:true,extraHTTPHeaders:headers});
        const lp=await login.newPage(); await lp.goto("/login");
        await lp.getByLabel("Endereço de e-mail").fill("sp35-user-" + user + "@example.invalid");
        await lp.getByLabel("Senha",{exact:true}).fill(cfg.password);
        await lp.getByRole("button",{name:"Entrar",exact:true}).click();
        await lp.waitForURL(u=>u.pathname.startsWith("/app"));
        const storageState=await login.storageState(); await login.close();
        const ctx=await browser.newContext({baseURL,ignoreHTTPSErrors:true,storageState,
          viewport:mobile?{width:390,height:844}:{width:1440,height:900},
          isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,
          extraHTTPHeaders:headers});
        await ctx.addInitScript(observe);
        const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
        await cdp.send("Network.enable"); await cdp.send("Performance.enable");
        await cdp.send("Emulation.setCPUThrottlingRate",{rate:limited?4:1});
        await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:mobile?150:limited?80:0,
          downloadThroughput:limited?200000:-1,uploadThroughput:limited?93750:-1});
        try {
          for(const [name,url,ready] of routes) {
            console.log(profile, repeat, name);
            const api=[]; const pending=[];
            const listener=r=>{
              const u=new URL(r.url());
              if(!u.pathname.startsWith("/api/backend/"))return;
              pending.push((async()=>{const body=await r.body();const h=await r.allHeaders();
                api.push({path:u.pathname,status:r.status(),body_bytes:body.length,encoding:h["content-encoding"]||"identity"});
              })().catch(()=>{}));
            };
            page.on("response",listener);
            const t=clock.now(); await page.goto(url,{waitUntil:"domcontentloaded"});
            await page.locator(ready).first().waitFor({timeout:60000});
            const ready_ms=clock.now()-t; await page.waitForLoadState("networkidle");
            await Promise.all(pending); page.off("response",listener);
            const m=await page.evaluate(metrics);
            const perf=await cdp.send("Performance.getMetrics");
            rows.push({profile,repeat,journey:name,ready_ms,...m,api,
              script_ms:(perf.metrics.find(x=>x.name==="ScriptDuration")?.value||0)*1000});
          }
          await page.goto("/app/dashboard",{waitUntil:"networkidle"});
          if(mobile) await page.getByRole("button",{name:"Abrir menu"}).click();
          const t=clock.now(); await page.locator('a[href="/app/formacoes"]:visible').first().click();
          await page.locator(".content-card").first().waitFor({timeout:60000});
          rows.push({profile,repeat,journey:"dashboard-formacoes",ready_ms:clock.now()-t});
        } finally {await ctx.close();}
      }
    }
  } finally {await browser.close();}
  fs.writeFileSync(path.join(out,version+"-jornadas.json"),JSON.stringify(rows,null,2)+"\n");
})().catch(e=>{console.error(e.message);process.exitCode=1;});
