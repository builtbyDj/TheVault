const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8080/'); await p.waitForTimeout(3000); const sw = await p.evaluate(async () => !!(navigator.serviceWorker && (await navigator.serviceWorker.getRegistration())));
  await p.waitForTimeout(2000); await ctx.setOffline(true); let ok = true, txt = ''; try { await p.reload(); await p.waitForTimeout(2500); txt = (await p.innerText('body')).slice(0, 120); } catch (e) { ok = false; txt = e.message.slice(0, 120); }
  console.log(JSON.stringify({ serviceWorkerRegistered: sw, reloadOffline: ok, offlineText: txt })); await b.close(); })();
