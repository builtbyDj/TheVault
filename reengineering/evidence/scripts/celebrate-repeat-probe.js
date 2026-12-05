/* Investigation probe (2026-12-05): why the single-file security run failed once under load ("page.click: Timeout").
   A profile earns a level while the celebration is not shown (as the security run does), signs in again, and the probe counts
   how many times the app fetches the game state and opens the celebration, with the CPU at normal speed and slowed 4x and 8x
   (Chrome DevTools CPU throttling, a stand-in for a slow or busy device). It then presses "Keep going" on the first celebration
   and records whether it opens again afterwards. Synthetic data only. Read-only on the app.
   Usage: node celebrate-repeat-probe.js <url-or-file> <out.json> */
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
const [TARGET, OUT] = process.argv.slice(2); const res = { target: TARGET.replace(/^file:\/\/.*\//, 'file://.../'), runs: [] };
(async () => {
  const b = await chromium.launch();
  for (const rate of [1, 4, 8]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 860 } }); const p = await ctx.newPage(); const wait = ms => p.waitForTimeout(ms);
    const ev = []; const T0 = Date.now(); await p.exposeFunction('__ev', (what, x) => ev.push({ ms: Date.now() - T0, what, x }));
    await p.addInitScript(() => { addEventListener('DOMContentLoaded', () => new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.id === 'ovl') window.__ev('celebration opened'); }).observe(document.body, { childList: true }));
      addEventListener('load', () => { for (const f of ['loadGM', 'celebrate']) { const o = window[f]; if (typeof o === 'function') window[f] = function (...a) { window.__ev(f + ' called', f === 'celebrate' ? !!(a[0] && (a[0].fresh.length || a[0].levelUp)) : undefined); return o.apply(this, a); }; } }); });
    await p.goto(TARGET); await wait(2500);
    /* a profile with a level earned and not yet seen: the celebration is held back while it is earned */
    await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
    await p.fill('#cn', 'Celebrate ' + rate); await p.fill('#cp', 'celebrate-pass-1'); await p.fill('#cp2', 'celebrate-pass-1'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
    await p.evaluate(async () => { window.celebrate = () => false; closeOverlay(); await _api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); await _api('/api/debts', 'POST', { name: 'Card', balance: 500, apr: 20, minimum: 25, due_day: 5 }); });
    await wait(500); const lvl = await p.evaluate(async () => { const g = (await _api('/api/game')).j; return { level: g.level.level, fresh: g.fresh.length, levelUp: g.levelUp }; });
    await p.reload(); await wait(2500); const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    ev.length = 0; const t1 = Date.now() - T0;
    await p.evaluate(async () => { const r = await _api('/api/login', 'POST', { name: document.title && (window.__nm || ''), password: 'x' }); return r.status; }).catch(() => 0);
    const st = await p.evaluate(async nm => { const r = await _api('/api/login', 'POST', { name: nm, password: 'celebrate-pass-1' }); if (r.ok) afterLogin(r.j.token); return r.status; }, 'Celebrate ' + rate);
    /* the person presses "Keep going" as soon as the celebration shows */
    let pressedAt = null; for (let i = 0; i < 200 && pressedAt == null; i++) { await wait(50); if (await p.locator('#ovl button:has-text("Keep going")').count()) { await p.locator('#ovl button:has-text("Keep going")').click({ force: true, timeout: 2000 }).catch(() => {}); pressedAt = Date.now() - T0; } }
    await wait(8000 * Math.max(1, rate / 2));
    const opened = ev.filter(e => e.what === 'celebration opened'); const after = pressedAt == null ? [] : opened.filter(e => e.ms > pressedAt + 50);
    res.runs.push({ cpuSlowdown: rate, earned: lvl, signIn: st, loadGMCalls: ev.filter(e => e.what === 'loadGM called').length, celebrateCalls: ev.filter(e => e.what === 'celebrate called').length, celebrationsOpened: opened.length,
      keepGoingPressedMs: pressedAt == null ? null : pressedAt - t1, reopenedAfterKeepGoing: after.length, lastReopenMs: after.length ? after[after.length - 1].ms - t1 : null, stillOpenAtEnd: await p.locator('#ovl').count() > 0 });
    console.log(JSON.stringify(res.runs[res.runs.length - 1])); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await ctx.close();
  }
  await b.close(); fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
