/* F-87 option A verification (2026-12-05): a screenshot of a synthetic statement is read through the real upload screen with
   every outside request refused and recorded. The single file runs with the browser fully offline; the website and the server
   edition may reach only their own origin. Synthetic data only.
   Usage: node ocr-offline.js <out.json> <label=url-or-file> [<label=url> ...] */
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
const [OUT, ...TARGETS] = process.argv.slice(2); const res = { runs: [] };
const LINES = ['BRIGHTWATER FEDERAL BANK', 'Everyday Checking ...4821', 'Statement Period 11/01/2026 through 11/30/2026', 'Beginning Balance $1,000.00', '11/03 GREENLEAF MARKET -52.30', '11/05 PAYROLL DEPOSIT ACME 1,200.00', '11/09 CITY WATER UTILITY -41.10', 'Ending Balance $2,106.60'];
const WANT = [['GREENLEAF', -52.3], ['PAYROLL', 1200], ['CITY WATER', -41.1]];
(async () => {
  const b = await chromium.launch();
  /* the screenshot: the statement drawn as a phone would show it */
  const sp = await b.newPage({ viewport: { width: 720, height: 420 } }); await sp.setContent(`<body style="margin:24px;background:#fff;color:#000;font:22px/1.5 Arial">${LINES.map(l => `<div>${l}</div>`).join('')}</body>`);
  const png = await sp.screenshot(); await sp.close(); res.screenshotBytes = png.length;
  for (const t of TARGETS) {
    const [label, target] = t.split(/=(.*)/s); const file = /^file:/.test(target); const origin = file ? null : new URL(target).origin;
    const ctx = await b.newContext({ viewport: { width: 390, height: 860 } }); const run = { label, offline: file, requests: 0, outside: [], errors: [] };
    if (file) await ctx.setOffline(true);
    await ctx.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob):/.test(u) || (origin && u.startsWith(origin))) return r.continue(); run.outside.push(u); return r.abort(); });
    ctx.on('request', r => { run.requests++; const u = r.url(); if (!/^(file|data|blob):/.test(u) && !(origin && u.startsWith(origin)) && !run.outside.includes(u)) run.outside.push(u); });
    const p = await ctx.newPage(); p.on('pageerror', e => run.errors.push(e.message)); const wait = ms => p.waitForTimeout(ms);
    await p.goto(target); await wait(2500);
    await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
    await p.fill('#cn', 'Screenshot ' + label + ' ' + Date.now().toString(36)); await p.fill('#cp', 'screenshot-pass-1'); await p.fill('#cp2', 'screenshot-pass-1'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
    await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); tab = 'docs'; render(); }); await wait(800);
    await p.setInputFiles('#file', { name: 'statement-screenshot.png', mimeType: 'image/png', buffer: png }); const t0 = Date.now();
    await p.click('button:has-text("Upload")');
    await p.waitForFunction(() => typeof UPR !== 'undefined' && UPR && Array.isArray(UPR.lines) && UPR.lines.some(l => l.name === 'statement-screenshot.png') && !!document.querySelector('#upreport'), null, { timeout: 300000, polling: 200 });
    await p.waitForFunction(() => { const q = typeof AL === 'undefined' || (!AL.inflight && !AL.busy); if (!q) { window.__q = 0; return false; } window.__q = (window.__q || 0) + 1; return window.__q >= 5; }, null, { timeout: 120000, polling: 100 });
    run.readMs = Date.now() - t0; run.report = await p.evaluate(() => (document.querySelector('#upreport') || {}).innerText || ''); run.toasts = await p.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent));
    const tx = await p.evaluate(async () => (await _api('/api/transactions')).j); const docs = await p.evaluate(async () => (await _api('/api/documents')).j);
    run.documents = (docs || []).map(d => d.name); run.rows = (tx || []).map(x => `${x.date} ${x.description} ${x.amount}`);
    run.found = WANT.map(([d, a]) => (tx || []).some(x => x.description.toUpperCase().includes(d) && Math.abs(x.amount - a) < 0.005));
    run.ok = run.outside.length === 0 && run.found.every(Boolean) && run.errors.length === 0; console.log(JSON.stringify({ label, ok: run.ok, readMs: run.readMs, outside: run.outside, found: run.found, rows: run.rows.length, errors: run.errors }));
    res.runs.push(run); await ctx.close();
  }
  await b.close(); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); process.exit(res.runs.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
