// Phase 1 browser check: every new screen renders and works, with synthetic data; accessibility counts per screen.
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200)));
  p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase One UI'); await p.fill('#cp', 'phase-one-ui-pass'); await p.fill('#cp2', 'phase-one-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(5).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async ([d5, d20, dm3, dm40]) => {
    const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 1075 });
    for (const [key, value] of [['pay_schedule', 'biweekly'], ['paycheck_amount', '1500'], ['next_payday', d20]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1000, due_day: Number(d5.slice(8, 10)) });
    await api('/api/debts', 'POST', { name: 'Visa', balance: 400, apr: 24, min_payment: 35, due_day: 25, card_limit: 1000 });
    const csv = `Date,Description,Amount,Status\n${dm40.slice(5, 7)}/${dm40.slice(8, 10)}/${dm40.slice(0, 4)},Kroger,-40.00,Posted\n${dm3.slice(5, 7)}/${dm3.slice(8, 10)}/${dm3.slice(0, 4)},Kroger,-35.00,Posted\n${dm3.slice(5, 7)}/${dm3.slice(8, 10)}/${dm3.slice(0, 4)},Shell Oil,-30.00,Pending\n`;
    const pv = await api('/api/import/preview', 'POST', { name: 'x.csv', data: btoa(csv), mime: 'text/csv', accountId: a.id }); await api('/api/import/commit', 'POST', { name: 'x.csv', text: csv, transactions: pv.j.transactions, accountId: a.id });
    await api('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Visa', fields: { apr: 29.99, closing_date: dm40 } });
  }, [day(5), day(20), day(-3), day(-40)]);
  const go = async t => { await p.evaluate(t => { p1reset && p1reset(); tab = t; render(); }, t); await p.waitForTimeout(1500); };
  const txt = () => p.evaluate(() => document.body.innerText);
  await go('home'); await p.waitForTimeout(1200); let t = await txt(); out.steps.home = { safeCard: /Safe to spend/.test(t), safeAmount: (t.match(/Safe to spend[\s\S]{0,40}?\$([\d,.]+)/) || [])[1] || null, actionCenter: /Action center/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p1-home.png') });
  await go('forecast'); t = await txt(); out.steps.forecast = { title: /Next 30 days/.test(t), rent: /Rent/.test(t), paycheck: /Paycheck/.test(t) }; if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p1-forecast.png'), fullPage: true });
  await go('afford'); await p.fill('#afa', '120'); await p.click('button:has-text("Check")'); await p.waitForTimeout(1000); t = await txt(); out.steps.afford = { verdict: (t.match(/(Fits|Not yet|Risky|Cannot tell yet) - [^\n]{0,120}/) || [null])[0] };
  await p.fill('#wln', 'Headphones'); await p.fill('#wla', '80'); await p.click('text=Save for later'); await p.waitForTimeout(1200); t = await txt(); out.steps.wishlist = /Headphones/.test(t);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p1-afford.png'), fullPage: true });
  await go('recovery'); t = await txt(); out.steps.recovery = { rendered: /Recovery plan|You are covered/.test(t) };
  await go('intake'); await p.waitForTimeout(1500); t = await txt(); out.steps.intake = { confidence: (t.match(/Confidence\s*\n?\s*(\w+)/) || [])[1] || null, checklist: /Recommended documents/.test(t), analyses: (t.match(/What your records show/) || []).length, conflict: /disagree/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p1-intake.png'), fullPage: true });
  if (out.steps.intake.conflict) { await p.click('text=Use the document'); await p.waitForTimeout(1200); out.steps.conflictResolved = !(await txt()).includes('disagree'); }
  await go('cash'); t = await txt(); out.steps.cashHold = /Shell Oil/.test(t); await p.fill('#mtn', 'Farmers market'); await p.fill('#mtv', '-12.5'); await p.click('button:has-text("Save")'); await p.waitForTimeout(1200);
  out.steps.manual = await p.evaluate(async () => (await api('/api/transactions')).j.some(x => x.description === 'Farmers market'));
  await go('flow'); t = await txt(); out.steps.flow = { rendered: /paycheck goes/.test(t) };
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click('text=Download budget (CSV)').catch(() => null)]);
  out.steps.exportCsv = dl ? { name: dl.suggestedFilename() } : null; if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p1-flow.png'), fullPage: true });
  // invoices and the balance-transfer check are the original screens (Insights, Debt) - the menu links to them
  await go('insights'); await p.waitForTimeout(800); await p.fill('#iv_c', 'Client A'); await p.fill('#iv_a', '300'); await p.click('button:has-text("Add invoice")'); await p.waitForTimeout(1500); out.steps.invoice = await p.evaluate(async () => (await api('/api/invoices')).j.some(i => i.client === 'Client A'));
  await go('debt'); await p.fill('#bt_b', '3000'); await p.click('button:has-text("Compare")'); await p.waitForTimeout(1000); out.steps.btMissing = /I need/.test(await txt());
  await go('me'); out.steps.menu = await p.evaluate(() => ['Your financial assessment', 'Forecast & safe to spend', 'Can I afford it?', 'Recovery plan', 'Cash & pending', 'Where my paycheck goes', 'Invoices', 'Balance transfer check'].filter(x => document.body.innerText.includes(x)).length);
  const a11y = {};
  for (const s of ['home', 'forecast', 'afford', 'recovery', 'intake', 'cash', 'flow']) { await go(s); a11y[s] = await p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const unnamed = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label')).length;
    const unreach = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL'].includes(el.tagName) && el.getAttribute('tabindex') == null).length;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
    let low = 0; for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || el.closest('svg,[aria-hidden=true]')) continue; const cs = getComputedStyle(el); const a = (cs.color.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low++; }
    return { unnamed, unreach, low }; }); }
  out.steps.a11y = a11y;
  console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
