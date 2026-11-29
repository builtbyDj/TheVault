// Phase 4 browser check: a raise confirmed and undone through "Something changed?", the Life Calendar with a yearly cost
// and the expensive-months forecast, reminders with snooze and settings, a second job on the payday plan. Synthetic data only.
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase Four UI'); await p.fill('#cp', 'phase-four-ui-pass'); await p.fill('#cp2', 'phase-four-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(6).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const go = async t => { await p.evaluate(t => { p1reset && p1reset(); p2reset && p2reset(); p3reset && p3reset(); p4reset && p4reset(); tab = t; render(); }, t); await p.waitForTimeout(1500); };
  const txt = () => p.evaluate(() => document.body.innerText);
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', d.pay]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: 1 }); await api('/api/bills', 'POST', { name: 'Other bills', amount: 1700, due_day: 10 }); await api('/api/bills', 'POST', { name: 'Car payment', amount: 412, due_day: Number(d.soon.slice(8, 10)) }); }, { pay: day(3), soon: day(2) });
  await go('changes'); await p.fill('#ch_newPaycheck', '2000'); await p.fill('#ch_effectiveDate', day(0)); await p.evaluate(() => { document.querySelector('details').open = true; }); await p.fill('#ch_oldGross', '54000'); await p.fill('#ch_newGross', '75000');
  await p.click('button:has-text("Show what changes")'); await p.waitForTimeout(1500); let t = await txt();
  out.steps.raisePreview = { pct: /\+38\.9%/.test(t), gross: /\$21,000\.00 more a year/.test(t), monthly: /\$4,500\.00 to \$6,250\.00 a month/.test(t), unchanged: await p.evaluate(async () => (await api('/api/state')).j.income.monthly === 3200) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p4-change.png'), fullPage: true });
  await p.click('button:has-text("This happened - confirm it")'); await p.waitForTimeout(2000); out.steps.raiseApplied = await p.evaluate(async () => (await api('/api/state')).j.income.monthly);
  await go('changes'); t = await txt(); out.steps.history = /Raise or promotion/.test(t) && /confirmed/.test(t);
  await p.locator('a.chip:has-text("Undo")').first().click(); await p.waitForTimeout(2000); out.steps.undone = await p.evaluate(async () => (await api('/api/state')).j.income.monthly === 3200);
  await go('lifecal'); await p.fill('#lc_n', 'Dog vaccines'); await p.fill('#lc_d', day(40)); await p.fill('#lc_a', '240'); await p.selectOption('#lc_r', 'yearly'); await p.click('button:has-text("Add")'); await p.waitForTimeout(1500);
  await go('lifecal'); t = await txt(); out.steps.calendar = { dog: /Dog vaccines/.test(t), setAside: /setting aside|not reserved yet/.test(t), expensive: /Heavier months ahead/.test(t), payday: /Payday/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p4-calendar.png'), fullPage: true });
  await go('home'); t = await txt(); out.steps.homeReminder = /Car payment due in 2 days/.test(t) && /Something changed\?/.test(t);
  await go('reminders'); t = await txt(); out.steps.reminders = { car: /Car payment due in 2 days/.test(t), unavailable: /not available in this edition/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p4-reminders.png'), fullPage: true });
  await p.locator('a.chip:has-text("Tomorrow")').first().click(); await p.waitForTimeout(1200); out.steps.snoozed = !/Car payment due in 2 days/.test(await txt());
  await p.evaluate(async d => { for (const [key, value] of [['pay2_schedule', 'weekly'], ['pay2_amount', '250'], ['pay2_next', d]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' }); }, day(1));
  await go('payday'); out.steps.secondJob = await p.evaluate(async () => (await api('/api/payday')).j.plans.some(pl => (pl.sources || []).includes('Second job')));
  await go('me'); out.steps.menu = await p.evaluate(() => ['Something changed?', 'Life Calendar', 'Reminders'].filter(x => document.body.innerText.includes(x)).length);
  const a11y = {};
  for (const s of ['home', 'changes', 'lifecal', 'reminders', 'payday']) { await go(s); a11y[s] = await p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const unnamed = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label')).length;
    const unreach = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL', 'SUMMARY'].includes(el.tagName) && el.getAttribute('tabindex') == null).length;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
    let low = 0; for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || el.closest('svg,[aria-hidden=true]')) continue; const cs = getComputedStyle(el); const a = (cs.color.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low++; }
    return { unnamed, unreach, low }; }); }
  out.steps.a11y = a11y; console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
