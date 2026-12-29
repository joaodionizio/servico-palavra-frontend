// Compara a navegação no build selecionado. A rede é limitada pelo Chromium.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { performance: clock } = require("node:perf_hooks");
const cfg = JSON.parse(fs.readFileSync("/private/tmp/sp35-lab/private.json","utf8"));
const mode=process.argv[2];
if(!["disabled","automatic","selective","intent"].includes(mode)) throw Error("Modo inválido.");
const out=path.resolve(__dirname,"../../../../docs/evidencias/entrega-3.6");
(async()=>{
  const browser=await chromium.launch(), rows=[];
  try {
    for(const mobile of [false,true]) for(let repeat=1;repeat<=3;repeat++) {
      const identity=110+["disabled","automatic","selective","intent"].indexOf(mode)*3+repeat;
      const options={baseURL:"https://127.0.0.1:"+cfg.web,ignoreHTTPSErrors:true,
        extraHTTPHeaders:{"x-sp35-lab-client":String(identity)}};
      const auth=await browser.newContext(options), lp=await auth.newPage();
      await lp.goto("/login"); await lp.getByLabel("Endereço de e-mail").fill("sp35-user-"+(9+repeat)+"@example.invalid");
      await lp.getByLabel("Senha",{exact:true}).fill(cfg.password);
      await lp.getByRole("button",{name:"Entrar",exact:true}).click();
      await lp.waitForURL(u=>u.pathname.startsWith("/app"));
      const storageState=await auth.storageState(); await auth.close();
      const ctx=await browser.newContext({...options,storageState,isMobile:mobile,hasTouch:mobile,
        viewport:mobile?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:mobile?2:1});
      const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
      await cdp.send("Network.enable"); await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
      await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:mobile?150:80,
        downloadThroughput:200000,uploadThroughput:93750});
      let speculative=0, api=0;
      page.on("request",r=>{const u=new URL(r.url()); if(u.searchParams.has("_rsc"))speculative++;
        if(u.pathname.startsWith("/api/backend/"))api++;});
      const bytes=()=>page.evaluate(()=>[...performance.getEntriesByType("navigation"),...performance.getEntriesByType("resource")]
        .reduce((n,e)=>n+e.transferSize,0));
      const start=clock.now(); await page.goto("/app/dashboard",{waitUntil:"domcontentloaded"});
      await page.getByText("Sua jornada de formação").waitFor();
      await page.waitForLoadState("networkidle");
      const initial_ms=clock.now()-start, initial_bytes=await bytes(), initial_rsc=speculative, initial_api=api;
      if(mobile) await page.getByRole("button",{name:"Abrir menu"}).click();
      const link=page.locator('a[href="/app/formacoes"]:visible').first();
      if(!mobile) await link.hover();
      await page.waitForTimeout(700);
      const intent_bytes=await bytes(), intent_rsc=speculative;
      const click=clock.now();
      if(mobile) await link.tap(); else await link.click();
      await page.waitForURL(u=>u.pathname==="/app/formacoes");
      await page.locator(".formation-hero").waitFor({timeout:60000});
      await page.locator(".content-card").first().waitFor({timeout:60000});
      const navigation_ms=clock.now()-click;
      await page.waitForLoadState("networkidle");
      rows.push({mode,profile:mobile?"mobile-limitado":"desktop-limitado",repeat,initial_ms,initial_bytes,
        initial_rsc,initial_api,intent_bytes,intent_rsc,navigation_ms,total_bytes:await bytes(),total_rsc:speculative,total_api:api});
      await ctx.close();
    }
  } finally {await browser.close();}
  fs.mkdirSync(out,{recursive:true}); fs.writeFileSync(path.join(out,"prefetch-"+mode+".json"),JSON.stringify(rows,null,2)+"\n");
})().catch(e=>{console.error(e.message);process.exitCode=1;});
