/* Requirement 8 in the built app: the household's 19 synthetic PDFs (test/pdfcorpus/household.js) go through the real screens -
   the file input and web/pdf.js reader, "File these", the values-to-review queue (three paystubs and the car-loan statement,
   each confirmed as read), and "Confirm these" on Regular payments. Every downstream figure the app then shows is compared with
   the value household.js expected() works out by hand from the data used to draw the PDFs: accounts, balances, debts, bills,
   income, flexible spending, margin, essentials, MRI, debt plan, Payday, safe to spend and the Coach's answers.
   Usage: node reengineering/evidence/scripts/portfolio-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const HH = require('../../../test/pdfcorpus/household');
const [TARGET, SHOTS, OUT, LABEL = 'single-file'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], steps: {}, checks: [] };
const EV = path.join(__dirname, '..'); const PW = 'portfolio-pass-1';
const near = (a, b) => a != null && b != null && Math.abs(a - b) <= 0.005;
const check = (what, got, want, ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want)) => res.checks.push({ what, got, want, ok });
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const docs = HH.household().sort((a, b) => a.name.localeCompare(b.name));
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  const shot = async name => p.screenshot({ path: path.join(SHOTS, `portfolio-${LABEL}-${name}.png`), fullPage: true });
  const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  /* an upload ends when the report lists every file of THIS batch and no upload or request is still running. Waiting for #upreport
     alone returned at once on the second batch, because the first batch's report was still on screen (the 2026-12-05 7-check failure). */
  const uploadAndWait = async (label, names) => { const t0 = Date.now(); await p.click('button:has-text("Upload")');
    await p.waitForFunction(ns => typeof UPR !== 'undefined' && UPR && Array.isArray(UPR.lines) && ns.every(n => UPR.lines.some(l => l.name === n)) && !!document.querySelector('#upreport'), names, { timeout: 300000, polling: 100 });
    await p.waitForFunction(() => { const q = typeof AL === 'undefined' || (!AL.inflight && !AL.busy); if (!q) { window.__upQuiet = 0; return false; } window.__upQuiet = (window.__upQuiet || 0) + 1; return window.__upQuiet >= 5; }, null, { timeout: 120000, polling: 100 });
    (res.uploads = res.uploads || []).push({ label, files: names.length, ms: Date.now() - t0 }); };
  /* "File these" ends when its filing call has returned and no request is still running. The test waits for exactly that, instead of
     a fixed pause that a slower machine can outlast (the 2026-12-05 report: 7 held-out checks read before filing had finished). */
  const fileThese = async label => { const t0 = Date.now(); let clicks = 0;
    await p.evaluate(() => { if (window.__ftWrapped) return; const f = window.reUploadConfirm; window.__ft = { running: 0, done: 0, failed: 0 }; window.reUploadConfirm = function () { __ft.running++; return Promise.resolve().then(() => f.apply(this, arguments)).then(() => { if (!(UPR && UPR.results)) __ft.failed++; }, e => { __ft.failed++; throw e; }).finally(() => { __ft.running--; __ft.done++; }); }; window.__ftWrapped = 1; });
    for (; clicks < 3 && await p.locator('button:has-text("File these")').count(); clicks++) { const n = await p.evaluate(() => __ft.done); await p.click('button:has-text("File these")');
      await p.waitForFunction(k => __ft.done > k && !__ft.running, n, { timeout: 300000, polling: 100 });
      await p.waitForFunction(() => { const q = typeof AL === 'undefined' || (!AL.inflight && !AL.busy); if (!q) { window.__ftQuiet = 0; return false; } window.__ftQuiet = (window.__ftQuiet || 0) + 1; return window.__ftQuiet >= 5; }, null, { timeout: 120000, polling: 100 }); }
    const r = await p.evaluate(() => ({ failed: __ft.failed, filed: !!(UPR && UPR.results), results: UPR && UPR.results ? UPR.results.length : 0 })); (res.filing = res.filing || []).push({ label, clicks, ms: Date.now() - t0, ...r }); return r; };
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Household ' + LABEL); await p.fill('#cp', PW); await p.fill('#cp2', PW); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const today = await p.evaluate(() => new Date().toISOString().slice(0, 10)); const X = HH.expected(today); res.today = today;

  /* 1. all 19 PDFs chosen at once on Add statements */
  await go('docs'); await p.setInputFiles('#file', docs.map(d => ({ name: d.name, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-household', d.name)) })));
  await uploadAndWait('household', docs.map(d => d.name));
  res.steps.report = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what]), groups: UPR.plan ? UPR.plan.groups.map(g => [g.suggestedName, g.type, g.institution, g.last4, (g.files || []).length, g.existing ? g.existing.name : null]) : [] }));
  await shot('01-report');
  /* 2. one confirmation pass: "File these" */
  { const f = await fileThese('household'); check('household: "File these" finished, filed and reported no error', [f.filed, f.failed], [true, 0]); }
  await shot('02-filed');
  /* 3. the values-to-review queue, one document at a time, accepted as read (the loan keeps the lender name it read) */
  res.steps.review = [];
  for (let i = 0; i < 10; i++) { const ex = await p.evaluate(() => (EX ? { type: EX.type, file: EX._file, name: (document.querySelector('#ex_name') || {}).value || null, fields: Object.fromEntries(Object.entries(EX.fields || {}).map(([k, v]) => [k, v.value])) } : null)); if (!ex) break;
    if (i === 0 || ex.type === 'loan_statement') await shot(`03-review-${ex.type}`);
    res.steps.review.push(ex); await p.click('button:has-text("Confirm and save")'); await p.waitForTimeout(1500); }
  /* 4. Regular payments: the proposals, confirmed as found */
  await go('obligations', 'PIC=null'); await p.waitForTimeout(2000); res.steps.proposals = await p.evaluate(() => (PIC && PIC.obligations ? PIC.obligations.proposals.map(x => [x.name, x.kind, x.amount, x.dueDay]) : null)); await shot('04-regular-payments');
  if (await p.locator('button:has-text("Confirm these")').count()) { await p.click('button:has-text("Confirm these")'); await p.waitForTimeout(2500); }
  await go('obligations', 'PIC=null'); await p.waitForTimeout(2000); await shot('05-picture');

  /* 5. every figure, compared with the hand calculation */
  const acc = (await api('/api/accounts')); const accts = (acc.accounts || acc).filter(a => a.active !== 0 && !a.alias_of);
  res.steps.accounts = accts.map(a => [a.id, a.name, a.type, a.institution, a.last4, a.balance, a.txCount]);
  check('accounts', accts.length, X.accounts.length);
  for (const e of X.accounts) { const a = accts.find(z => String(z.institution || '').toLowerCase() === e.institution.toLowerCase() && (z.last4 || null) === e.last4); check(`${e.institution} ${e.last4 || ''} type`, a && a.type, e.type); check(`${e.institution} ${e.last4 || ''} balance`, a && a.balance, e.balance); check(`${e.institution} ${e.last4 || ''} rows`, a && a.txCount, e.rows); }
  check('starting account is the checking account', (accts.find(a => a.id === 1) || {}).type, 'checking');
  const st = await api('/api/state');
  for (const e of X.debts) { const d = st.debts.find(z => z.name.startsWith(e.name)); check(`debt ${e.name}`, d ? [d.balance, d.apr, d.min_payment, d.card_limit ?? null] : null, [e.balance, e.apr, e.min, e.limit]); }
  check('debts', st.debts.length, 3);
  for (const [n, amt] of Object.entries(X.bills)) { const bl = st.bills.find(z => z.name.toUpperCase() === n.toUpperCase()); check(`bill ${n}`, bl && bl.amount, amt); }
  check('bills', st.bills.length, Object.keys(X.bills).length);
  const pic = await api('/api/picture');
  check('income a month', pic.income.monthly, X.incomeMonthly); check('pay frequency', pic.income.frequency, X.frequency); check('next payday', pic.income.nextPayday, X.nextPayday);
  check('bills a month', pic.obligations.billsMonthly, X.billsMonthly); check('debt minimums a month', pic.obligations.debtMinimums, X.debtMinimums);
  check('flexible spending a month', pic.spending.flexibleMonthly, X.flexMonthly); check('margin', [pic.margin.monthly, pic.margin.low, pic.margin.high], [X.margin.monthly, X.margin.low, X.margin.high]);
  for (const [k, v] of Object.entries(X.essentials)) check(`essential ${k}`, pic.spending.essentials[k], v);
  check('card purchases a month', pic.spending.cardChargesMonthly, X.cardChargesMonthly); check('money-flow remaining', st.flow.remaining, X.margin.monthly);
  const dna = await api('/api/dna'); const sc = Object.fromEntries(dna.mri.scores.map(s => [s.key, s.score]));
  for (const k of ['income', 'spending', 'savings', 'debt', 'emergency']) check(`MRI ${k}`, sc[k], X.mri[k]); check('MRI cash flow', sc.cashflow, X.mri.cashflowShare); check('DNA patterns (none in this household)', dna.profiles, []);
  const plan = await api('/api/debt/plan'); const av = plan.results.avalanche;
  check('debt-free months, minimums only', av.months, X.debtPlan.minimumsOnly.months); check('total interest, minimums only', av.totalInterest, X.debtPlan.minimumsOnly.totalInterest);
  const s100 = plan.scenarios.find(s => s.extra === 100); check('+$100 a month: months and interest', [s100.months, s100.totalInterest], [X.debtPlan.plus100.months, X.debtPlan.plus100.totalInterest]);
  const pd = await api('/api/payday'); const p1 = pd.plans[0];
  check('Payday: next paycheck', p1.payDate, X.nextPayday); check('Payday: paycheck (latest paystub)', p1.income, X.paystubs[2].net);
  check('Payday: every dollar assigned', Math.round(p1.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100, p1.income);
  check('Payday: three minimums before the next paycheck', Math.round(p1.lines.filter(l => l.kind === 'min').reduce((s, l) => s + l.amount, 0) * 100) / 100, X.debtMinimums);
  for (const [k, v] of Object.entries(X.essentials)) check(`Payday: ${k} per paycheck`, (p1.lines.find(l => l.kind === 'essential' && (l.name || '').includes(k)) || {}).amount, Math.round(v * 12 / 26 * 100) / 100);
  check('Payday: extra goes to the highest rate', ((p1.lines.find(l => l.kind === 'extra_debt') || {}).debt || '').startsWith(X.avalanche[0]), true);
  const fc = await api('/api/forecast?days=30'); check('safe to spend (30 days)', fc.safeToSpend.amount, X.safe.amount);
  res.steps.coach = {};
  for (const q of ['When will I be debt-free?', 'What is my credit utilization?', 'Should I save or pay down my card?', 'How much is safe to spend?', 'Can I afford a $300 purchase?']) res.steps.coach[q] = (await api('/api/coach2', 'POST', { q })).answer;
  const fm = x => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2 });
  check('Coach: debt-free date and interest', /Jun 2030/.test(res.steps.coach['When will I be debt-free?']) && res.steps.coach['When will I be debt-free?'].includes(fm(X.debtPlan.minimumsOnly.totalInterest)), true);
  check('Coach: utilization', res.steps.coach['What is my credit utilization?'].includes('67.33%'), true);
  check('Coach: save or pay (savings statement counted)', /Copperline/.test(res.steps.coach['Should I save or pay down my card?']), true);
  check('Coach: safe to spend', res.steps.coach['How much is safe to spend?'].includes(fm(X.safe.amount)), true);
  check('Coach: $300 purchase', res.steps.coach['Can I afford a $300 purchase?'].includes(fm(Math.round((X.safe45.amount - 300) * 100) / 100)), true);
  /* 6. the screens the figures appear on */
  await go('accts'); await shot('06-accounts'); await go('payday', 'PD=null'); await p.waitForTimeout(1500); await shot('07-payday'); await go('plan'); await shot('08-debt-plan'); await go('forecast'); await shot('09-forecast'); await go('home'); await shot('10-home');
  /* 7. the second held-out set (nine layouts never used to tune a reader) through the same upload screen, on top of the household:
     each document lands where it should, and no account that already exists is taken over */
  const H2 = require('../../../test/pdfcorpus/heldout2').heldout2(); const before = accts.map(a => [a.id, a.type, a.balance]);
  await go('docs'); await p.setInputFiles('#file', H2.map(d => ({ name: d.name, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-heldout2', d.name)) })));
  await uploadAndWait('heldout2', H2.map(d => d.name));
  res.steps.heldout2Report = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what]), groups: UPR.plan ? UPR.plan.groups.map(g => [g.suggestedName, g.type, g.institution, g.last4, (g.files || []).length, g.existing ? g.existing.name : null]) : [] })); await shot('11-heldout2-report');
  { const f = await fileThese('heldout2'); check('held-out set 2: "File these" finished, filed and reported no error', [f.filed, f.failed], [true, 0]); }
  const acc2 = await api('/api/accounts'); const after = (acc2.accounts || acc2).filter(a => a.active !== 0 && !a.alias_of); res.steps.heldout2Accounts = after.filter(a => !before.some(b => b[0] === a.id)).map(a => [a.name, a.type, a.institution, a.last4, a.balance, a.txCount]);
  check('held-out set 2: existing accounts unchanged', before.map(b => { const a = after.find(z => z.id === b[0]); return a ? [a.id, a.type, a.balance] : null; }), before);
  const H2E = H2.filter(d => ['bank_statement', 'card_statement', 'wallet_statement'].includes(d.expected.kind));
  for (const d of H2E) { const a = after.find(z => String(z.institution || '').toLowerCase() === d.expected.institution.toLowerCase() && (z.last4 || null) === d.expected.last4); check(`held-out set 2: ${d.name} filed to its own account`, a ? [a.balance, a.txCount] : null, [d.expected.ending, d.expected.txs.length]); }
  /* the brokerage statement is not a kind the Vault files: it stays stored, and no account is invented for it (F-74) */
  check('held-out set 2: new accounts (the brokerage statement made none)', res.steps.heldout2Accounts.length, H2E.length);
  { const docs = await api('/api/documents'); check('held-out set 2: steadfast-brokerage.pdf kept stored', (Array.isArray(docs) ? docs : []).some(d => d.name === 'steadfast-brokerage.pdf'), true); }
  await go('accts'); await shot('12-accounts-after-heldout2');
  res.summary = `${res.checks.filter(c => c.ok).length} of ${res.checks.length} figures match the independent values; ${res.errors.length} page errors; ${res.external.length} outside requests`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(res.summary); for (const c of res.checks.filter(c => !c.ok)) console.log('MISMATCH', c.what, JSON.stringify(c.got), JSON.stringify(c.want)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
