// Phase 2 browser check: first-run start/skip, DNA, learned, interview, profile, credit, loans, income, old 401k, set-aside,
// invest, academy, and a lease reviewed in Add a month. Synthetic data only; accessibility counted per screen.
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase Two UI'); await p.fill('#cp', 'phase-two-ui-pass'); await p.fill('#cp2', 'phase-two-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(9).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const go = async t => { await p.evaluate(t => { p1reset && p1reset(); p2reset && p2reset(); tab = t; render(); }, t); await p.waitForTimeout(1500); };
  const txt = () => p.evaluate(() => document.body.innerText);
  await go('home'); await p.waitForTimeout(800); out.steps.firstRun = { card: /Let's understand your money/.test(await txt()), skip: /Skip to payday planning/.test(await txt()) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-start.png') });
  // a lease and a credit score go through Add a month -> reader review -> save
  await go('addmonth'); await p.evaluate(async () => {
    const files = [new File(['Residential Lease Agreement\nLandlord: Example Properties\nTenant: Sample Person\nMonthly rent of $1,370.00 due on the 1st of each month\nSecurity deposit $1,370.00\nTerm ending 08/31/2027'], 'lease.txt', { type: 'text/plain' }), new File(['Credit Karma\nTransUnion VantageScore 3.0\nYour credit score 612\nUpdated Nov 20, 2026'], 'score.txt', { type: 'text/plain' })];
    await am4Files(files); });
  await p.waitForTimeout(2500); let t = await txt(); out.steps.readerReview = { lease: /Lease agreement/.test(t), score: /Credit score/.test(t), evidence: /found: "/.test(t) };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-reader.png'), fullPage: true });
  for (let i = 0; i < 2; i++) { const btn = p.locator('button:has-text("Confirm and save"):not([disabled])').first(); if (await btn.count()) { await btn.click(); await p.waitForTimeout(1500); } }
  out.steps.readerSaved = await p.evaluate(async () => ({ rent: (await api('/api/bills')).j.some(b => b.name === 'Rent' && b.amount === 1370), score: (await api('/api/credit')).j.history.latest?.score ?? null }));
  await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 900 }); await api('/api/debts', 'POST', { name: 'Visa', balance: 450, apr: 24, min_payment: 35, due_day: 20, card_limit: 500, closing_day: 3 }); for (const [key, value] of [['pay_schedule', 'biweekly'], ['paycheck_amount', '1500'], ['next_payday', new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' }); });
  await go('dna'); t = await txt(); out.steps.dna = { title: /Your Financial DNA/.test(t), mri: /Your Financial MRI/.test(t), rootCause: /What is holding you back/.test(t) }; if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-dna.png'), fullPage: true });
  await go('learned'); t = await txt(); out.steps.learned = { statuses: ['source verified', 'user confirmed', 'estimated', 'missing'].filter(s => t.includes(s)) }; if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-learned.png'), fullPage: true });
  await go('interview'); await p.locator('button:has-text("Save")').first().click().catch(() => {}); await p.fill('#iv0', 'Pay off cards').catch(() => {}); await p.locator('button:has-text("Save")').first().click().catch(() => {}); await p.waitForTimeout(1200); out.steps.interview = await p.evaluate(async () => (await api('/api/facts')).j.facts.length);
  await go('profile'); await p.fill('#pfv', '34'); await p.click('button:has-text("Save")'); await p.waitForTimeout(1200); out.steps.profile = await p.evaluate(async () => (await api('/api/facts')).j.facts.some(f => f.value === '34'));
  await go('credit'); t = await txt(); out.steps.credit = { util: /90% /.test(t) || /90%/.test(t), timing: /Paying before day 3/.test(t), promise: /no app can promise/.test(t) }; if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-credit.png'), fullPage: true });
  await go('loans'); await p.fill('#la_p', '10000'); await p.fill('#la_r', '6'); await p.fill('#la_n', '60'); await p.click('button:has-text("Calculate")'); await p.waitForTimeout(1200); out.steps.loans = /Paid off in 60 months/.test(await txt());
  await p.evaluate(() => { LTAB = 'car'; LOANR = null; render(); }); await p.fill('#lc_po', '18000'); await p.click('button:has-text("Calculate")'); await p.waitForTimeout(1000); out.steps.loansAsk = /I need the trade-in value/.test(await txt());
  await go('income'); await p.fill('#of_c', '54000'); await p.fill('#of_o', '75000'); await p.click('button:has-text("Compare")'); await p.waitForTimeout(1200); out.steps.offer = /38\.9%/.test(await txt());
  await go('old401k'); await p.fill('#oa_e', 'Former Co'); await p.click('button:has-text("Add")'); await p.waitForTimeout(1000); out.steps.old401k = /Former Co/.test(await txt());
  await go('setaside'); await p.fill('#sa_p', '10000'); await p.click('button:has-text("Calculate")'); await p.waitForTimeout(1000); out.steps.setaside = /1,412\.96/.test(await txt());
  await go('invest'); out.steps.invest = /not investment advice/.test(await txt());
  await go('academy'); await p.evaluate(() => { OPENL = 'utilization'; render(); }); await p.waitForTimeout(500); out.steps.academy = /Quick check/.test(await txt()); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p2-academy.png') });
  await go('home'); out.steps.homeAfter = /Your Financial DNA/.test(await txt());
  await go('me'); out.steps.menu = await p.evaluate(() => ['Your Financial DNA', "What I've learned", 'A few questions', 'Your living profile', 'Credit', 'Loan math', 'Income center', 'Start investing', 'Old retirement accounts', 'Learn'].filter(x => document.body.innerText.includes(x)).length);
  const a11y = {};
  for (const s of ['home', 'dna', 'learned', 'interview', 'profile', 'credit', 'loans', 'income', 'old401k', 'setaside', 'invest', 'academy']) { await go(s); a11y[s] = await p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const unnamed = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label')).length;
    const unreach = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL', 'SUMMARY'].includes(el.tagName) && el.getAttribute('tabindex') == null).length;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
    let low = 0; for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || el.closest('svg,[aria-hidden=true]')) continue; const cs = getComputedStyle(el); const a = (cs.color.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low++; }
    return { unnamed, unreach, low }; }); }
  out.steps.a11y = a11y; console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
