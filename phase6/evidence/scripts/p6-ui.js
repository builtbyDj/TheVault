// Phase 6 browser check: Your path (7 stages + verified outcomes), monthly review, Decision Journal with predicted vs actual,
// operating manual, home stage card. Synthetic data only.
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase Six UI'); await p.fill('#cp', 'phase-six-ui-pass'); await p.fill('#cp2', 'phase-six-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(11).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const go = async t => { await p.evaluate(t => { p1reset && p1reset(); p2reset && p2reset(); p3reset && p3reset(); p4reset && p4reset(); p5reset && p5reset(); p6reset && p6reset(); tab = t; render(); }, t); await p.waitForTimeout(1600); };
  const txt = () => p.evaluate(() => document.body.innerText);
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', d]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: 1 }); await api('/api/bills', 'POST', { name: 'Other bills', amount: 1600, due_day: 10 });
    const ch = (await api('/api/changes', 'POST', { type: 'new_subscription', input: { name: 'Gym', amount: 30, frequency: 'monthly', effectiveDate: new Date().toISOString().slice(0, 10) } })).j; await api(`/api/changes/${ch.id}/confirm`, 'POST', {}); }, day(3));
  await go('home'); out.steps.homeStage = /Stage 2 of 7: Control/.test(await txt());
  await go('progress'); let t = await txt(); out.steps.path = { stage: /Stage 2 of 7: Control/.test(t), seven: ['Survival', 'Control', 'Stability', 'Recovery', 'Growth', 'Wealth', 'Independence'].filter(x => t.includes(x)).length === 7, verified: /Verified progress/.test(t), selfReported: /Self-reported/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p6-path.png'), fullPage: true });
  await go('review'); t = await txt(); out.steps.review = /Income/.test(t) && /Spending/.test(t) && /Stage 2/.test(t);
  await go('journal'); t = await txt(); out.steps.timeline = /New subscription or bill/.test(t) && /Predicted: free monthly \$340\.00/.test(t);
  await p.locator('a.chip:has-text("Track how it turns out")').first().click(); await p.waitForTimeout(1500); await go('journal'); await p.locator('a.chip:has-text("Look back now")').first().click(); await p.waitForTimeout(1500); await go('journal');
  t = await txt(); out.steps.predictedVsActual = /Predicted: free monthly \$340\.00/.test(t) && /Actual \(measured/.test(t);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p6-journal.png'), fullPage: true });
  await go('manual'); t = await txt(); out.steps.manual = /My Personal Financial Operating Manual/.test(t) && /Free each month: \$340\.00/.test(t) && /If something goes wrong/.test(t);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p6-manual.png'), fullPage: true });
  await go('guide'); t = await txt(); out.steps.guide = /How The Vault works/.test(t) && /never moves money/.test(t) && (t.match(/Open/g) || []).length >= 25;
  await go('me'); out.steps.menu = await p.evaluate(() => ['Your path', 'Monthly review', 'Decision Journal', 'My operating manual', 'How The Vault works'].filter(x => document.body.innerText.includes(x)).length);
  const a11y = {};
  for (const s of ['home', 'progress', 'review', 'journal', 'manual', 'guide']) { await go(s); a11y[s] = await p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const unnamed = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label')).length;
    const unreach = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL', 'SUMMARY'].includes(el.tagName) && el.getAttribute('tabindex') == null).length;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
    let low = 0; for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || el.closest('svg,[aria-hidden=true]')) continue; const cs = getComputedStyle(el); const a = (cs.color.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low++; }
    return { unnamed, unreach, low }; }); }
  out.steps.a11y = a11y; console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
