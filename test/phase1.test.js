// Phase 1: shared money truth and stability. Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const F = require('../src/forecast'); const PD = require('../src/payday');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, db;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
let n = 0; const signup = async () => (await call('/api/signup', 'POST', { name: 'Phase one ' + (++n), password: 'phase-one-password' })).json.token;
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const prof = async (t, o) => { for (const [key, value] of Object.entries(o)) assert.equal((await call('/api/profile', 'POST', { key, value, provenance: 'verified' }, t)).status, 200, key); };
const acct0 = async t => (await call('/api/accounts', 'GET', null, t)).json.accounts[0];
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

// ---------------- engine ----------------
test('P1-02: money splits conserve every cent; 12,000 random paycheck plans add up exactly', () => {
  assert.deepEqual(F.splitCents(100, [1, 1, 1]), [33.34, 33.33, 33.33]); assert.equal(F.splitCents(0.05, [1, 1]).reduce((a, b) => a + b, 0), 0.05);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const m = k => Math.round(rnd() * k * 100) / 100; let bad = 0, plans = 0;
  for (let i = 0; i < 3000; i++) {
    const out = PD.generatePlans({ frequency: ['weekly', 'biweekly', 'semi-monthly', 'monthly'][i % 4], anchor: '2026-11-20', payDays: [1, 15], expected: m(3000) + 200, count: 4, bills: Array.from({ length: 1 + (i % 5) }, (_, k) => ({ name: 'B' + k, amount: m(900), dueDay: 1 + ((i + k * 7) % 28), frequency: 'monthly' })), debts: [{ name: 'Card', balance: m(5000), apr: 24.99, minPayment: m(120) + 1, dueDay: 12 }], essentials: [{ name: 'Groceries', monthly: m(600) }], emergency: { saved: m(500), target: 1000 }, goals: [{ name: 'Trip', target: m(2000) + 1, saved: 0 }], giving: i % 3 ? null : { pct: 7, name: 'Giving' }, priorityDebt: { name: 'Card' }, strategyLabel: 'avalanche' });
    for (const pl of out.plans) { plans++; const c = x => Math.round(x * 100); for (const l of pl.lines) if (Math.abs(l.amount * 100 - c(l.amount)) > 1e-6) bad++; if (pl.status !== 'shortfall' && pl.lines.reduce((s, l) => s + c(l.amount), 0) + c(pl.unallocated || 0) !== c(pl.income)) bad++; }
  }
  assert.equal(plans, 12000); assert.equal(bad, 0);
});
test('P1-04/P1-05: forecast keeps obligations dated; safe-to-spend is the lowest point above the cushion; uncertain income never counts', () => {
  const accounts = [{ id: 1, name: 'Checking', balance: 500, balanceDate: '2026-12-01' }, { id: 2, name: 'Savings', balance: 200, balanceDate: '2026-12-01' }];
  const events = [{ date: '2026-12-03', accountId: 1, amount: -400, kind: 'bill', name: 'Rent' }, { date: '2026-12-05', accountId: 1, amount: 900, kind: 'income', name: 'Gig', confidence: 'uncertain' }, { date: '2026-12-06', accountId: 1, amount: -250, kind: 'bill', name: 'Car' }, { date: '2026-11-30', accountId: 1, amount: -999, kind: 'bill', name: 'Old', confidence: 'scheduled' }];
  const fc = F.project({ today: '2026-12-01', days: 30, accounts, events });
  assert.equal(fc.skipped.find(e => e.name === 'Gig').why, 'uncertain income is not counted'); assert.equal(fc.skipped.find(e => e.name === 'Old').why, 'already in the balance');
  assert.deepEqual(fc.firstShortage, { date: '2026-12-06', accountId: 1, account: 'Checking', amount: 150, cause: 'Car ($250.00)' });
  assert.equal(F.safeToSpend(fc, { reserve: 0 }).amount, 50, 'combined low point 50 (savings 200 + checking -150)');
  assert.equal(F.safeToSpend(fc, { accountId: 1 }).amount, 0); assert.equal(F.safeToSpend(fc, { reserve: 30 }).amount, 20);
  assert.match(F.overdraftExit(fc, 1).text, /stays below \$0 through 2026-12-31/, 'no income it can count on, so it does not recover in the window');
});
test('P1-05: the plan\'s fixture - $75 safe to spend vs a $120 purchase is $45 over', () => {
  const fc = F.project({ today: '2026-12-01', days: 30, accounts: [{ id: 1, name: 'Checking', balance: 1075, balanceDate: '2026-12-01' }], events: [{ date: '2026-12-05', accountId: 1, amount: -1000, kind: 'bill', name: 'Rent' }] });
  const safe = F.safeToSpend(fc, {}); assert.equal(safe.amount, 75);
  const r = F.afford({ fc, safe, amount: 120 }); assert.equal(r.verdict, 'not yet'); assert.equal(r.over, 45); assert.match(r.text, /\$45\.00 more than you can safely spend \(\$75\.00\) before Rent on 2026-12-05/);
  assert.equal(F.afford({ fc, safe, amount: 60 }).verdict, 'fits');
});
test('P1-12 gate: missing or stale balances make answers conditional or blocked, never confident', () => {
  assert.equal(F.dataGate([{ name: 'A', balance: 10, balanceDate: '2026-12-01' }], '2026-12-02').level, 'ok');
  assert.equal(F.dataGate([{ name: 'A', balance: 10, balanceDate: '2026-11-20' }], '2026-12-02').level, 'conditional');
  assert.equal(F.dataGate([{ name: 'A', balance: 10, balanceDate: '2026-10-01' }], '2026-12-02').level, 'blocked');
  assert.equal(F.dataGate([{ name: 'A', balance: null }], '2026-12-02').level, 'blocked');
  const fc = F.project({ today: '2026-12-02', days: 10, accounts: [{ id: 1, name: 'A', balance: 10, balanceDate: '2026-10-01' }] });
  assert.equal(F.safeToSpend(fc, { gate: F.dataGate([{ name: 'A', balance: 10, balanceDate: '2026-10-01' }], '2026-12-02') }).status, 'blocked');
});
test('P1-07: triage pays housing, utilities, food and minimums first; every unpaid item says what happens and what to do', () => {
  const t = F.triage({ available: 1300, obligations: [{ name: 'Netflix', amount: 15, due: '2026-12-02' }, { name: 'Visa', amount: 40, due: '2026-12-09', kind: 'min' }, { name: 'Rent', amount: 1200, due: '2026-12-01' }, { name: 'Electric', amount: 90, due: '2026-12-08' }] });
  assert.deepEqual(t.covered.map(o => o.name), ['Rent', 'Electric'], 'housing, then utilities (equal rank to minimums, earlier due date)'); assert.deepEqual(t.uncovered.map(o => [o.name, o.pay, o.short]), [['Visa', 10, 30], ['Netflix', 0, 15]]);
  assert.match(t.uncovered[0].consequence, /hardship plan/); assert.equal(t.shortTotal, 45);
});

// ---------------- API ----------------
test('P1-04/05 API: forecast from typed balances, bills and the pay schedule; same-day typed balance does not add the paycheck twice', async () => {
  const t = await signup(); const a = await acct0(t); await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 1075 }, t);
  await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 1500, next_payday: day(20) });
  await call('/api/bills', 'POST', { name: 'Rent', amount: 1000, due_day: Number(day(5).slice(8, 10)) }, t);
  const f = (await call('/api/forecast?days=30', 'GET', null, t)).json;
  assert.equal(f.gate.level, 'ok'); assert.equal(f.safeToSpend.amount, 75); assert.match(f.snapshotId, /^[0-9a-f]{12}$/);
  assert.ok(f.events.some(e => e.name === 'Rent' && e.amount === -1000)); assert.ok(f.events.some(e => e.name === 'Paycheck' && e.amount === 1500 && e.confidence === 'scheduled'));
  const r = (await call('/api/afford', 'POST', { amount: 120 }, t)).json; assert.equal(r.over, 45); assert.equal(r.verdict, 'not yet');
  // irregular pay is never counted as cash you can spend
  await prof(t, { pay_schedule: 'irregular', irregular_dates: day(2) }); const f2 = (await call('/api/forecast', 'GET', null, t)).json;
  assert.ok(!f2.events.some(e => e.kind === 'income')); assert.ok(f2.notCounted.some(e => /uncertain/.test(e.why)));
});
test('P1-01: the snapshot ID changes when the data changes and stays the same otherwise', async () => {
  const t = await signup(); const s1 = (await call('/api/state', 'GET', null, t)).json.snapshotId; assert.equal((await call('/api/state', 'GET', null, t)).json.snapshotId, s1);
  await call('/api/bills', 'POST', { name: 'Phone', amount: 50, due_day: 3 }, t); assert.notEqual((await call('/api/state', 'GET', null, t)).json.snapshotId, s1);
});
test('P1-08 API: card and BNPL affordability use the real card limit and installment dates; the cooling-off list re-checks later', async () => {
  const t = await signup(); const a = await acct0(t); await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 800 }, t);
  await call('/api/debts', 'POST', { name: 'Visa', balance: 400, apr: 24, min_payment: 35, due_day: 20, card_limit: 1000 }, t); const d = (await call('/api/debts', 'GET', null, t)).json[0];
  const c = (await call('/api/afford', 'POST', { amount: 300, method: 'card', debtId: d.id }, t)).json; assert.equal(c.utilizationAfter, 70); assert.equal(c.interestPerMonthIfCarried, 6);
  assert.equal((await call('/api/afford', 'POST', { amount: 700, method: 'card', debtId: d.id }, t)).json.verdict, 'not yet', 'over the $600 left on the card');
  const b = (await call('/api/afford', 'POST', { amount: 200, method: 'bnpl', installments: 4, intervalDays: 14 }, t)).json; assert.equal(b.installments.length, 4); assert.equal(b.installments.reduce((s, x) => s + x.amount, 0), 200);
  const w = (await call('/api/wishlist', 'POST', { name: 'Headphones', amount: 120, waitDays: 7 }, t)).json; assert.equal(w.decideAfter, day(7));
  const list = (await call('/api/wishlist', 'GET', null, t)).json; assert.equal(list[0].ready, false); assert.equal(list[0].check.verdict, 'fits');
  assert.equal((await call('/api/wishlist/' + w.id, 'PUT', { status: 'skipped' }, t)).json.saved, 120);
});
test('P1-07 API: recovery mode orders what is due and plans the overdraft exit; budget restarts from the last 30 days', async () => {
  const t = await signup(); const a = await acct0(t); await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 300 }, t);
  await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: Number(day(3).slice(8, 10)) }, t); await call('/api/bills', 'POST', { name: 'Streaming', amount: 15, due_day: Number(day(2).slice(8, 10)) }, t);
  const r = (await call('/api/recovery', 'GET', null, t)).json; assert.equal(r.active, true); assert.equal(r.triage.covered.length + r.triage.uncovered.length, 2);
  assert.equal(r.triage.uncovered.find(o => o.name === 'Rent').short, 600); assert.ok(r.steps.some(s => /211/.test(s))); assert.ok(r.overdraft[0].overdrawn);
  assert.equal((await call('/api/recovery/restart-budget', 'POST', {}, t)).status, 200);
});
test('P1-06: a cash purchase typed by hand counts now and is replaced (not doubled) when the statement row arrives', async () => {
  const t = await signup(); const a = await acct0(t);
  const m = await call('/api/transactions/manual', 'POST', { accountId: a.id, date: day(-3), description: 'Farmers market', amount: -23.5 }, t); assert.equal(m.status, 200);
  assert.equal((await call('/api/transactions', 'GET', null, t)).json.length, 1);
  const csv = `Date,Description,Amount\n${day(-2).slice(5, 7)}/${day(-2).slice(8, 10)}/${day(-2).slice(0, 4)},FARMERS MKT 123,-23.50\n${day(-1).slice(5, 7)}/${day(-1).slice(8, 10)}/${day(-1).slice(0, 4)},Kroger,-40.00\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'x.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'x.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  const tx = (await call('/api/transactions', 'GET', null, t)).json; assert.equal(tx.length, 2, 'the bank row replaced the typed one'); assert.ok(tx.some(x => /FARMERS/.test(x.description)));
  assert.equal((await call('/api/transactions/' + tx[0].id, 'DELETE', null, t)).status, 404, 'only hand-entered rows can be deleted');
});
test('P1-14: pending CSV rows become holds that lower safe-to-spend, and disappear when the posted row arrives', async () => {
  const t = await signup(); const a = await acct0(t); await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 500 }, t);
  const ds = x => `${x.slice(5, 7)}/${x.slice(8, 10)}/${x.slice(0, 4)}`;
  const csv1 = `Date,Description,Amount,Status\n${ds(day(-1))},Kroger,-40.00,Posted\n${ds(day(0))},Shell Oil,-60.00,Pending\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'a.csv', data: Buffer.from(csv1).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'a.csv', text: csv1, transactions: pv.transactions, accountId: a.id }, t);
  const holds = (await call('/api/holds', 'GET', null, t)).json; assert.equal(holds.length, 1); assert.equal(holds[0].amount, -60);
  assert.equal((await call('/api/forecast', 'GET', null, t)).json.safeToSpend.amount, 440, '500 typed balance minus the 60 hold');
  const csv2 = `Date,Description,Amount,Status\n${ds(day(1))},Shell Oil 1234,-60.00,Posted\n`;
  const pv2 = (await call('/api/import/preview', 'POST', { name: 'b.csv', data: Buffer.from(csv2).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'b.csv', text: csv2, transactions: pv2.transactions, accountId: a.id }, t);
  assert.equal((await call('/api/holds', 'GET', null, t)).json.length, 0, 'the posted row replaced the hold');
});
test('P1-15: two bank payments settle one plan item exactly once', async () => {
  const t = await signup(); const a = await acct0(t); const due = day(-3);
  await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 2000, next_payday: day(-6) });
  await call('/api/bills', 'POST', { name: 'Rent', amount: 1000, due_day: Number(due.slice(8, 10)) }, t);
  const pd = (await call('/api/payday', 'GET', null, t)).json; await call('/api/payday/approve', 'POST', { date: pd.plans[0].payDate }, t);
  const ds = x => `${x.slice(5, 7)}/${x.slice(8, 10)}/${x.slice(0, 4)}`;
  const csv = `Date,Description,Amount\n${ds(day(-5))},Rent Payment Landlord,-400.00\n${ds(day(-4))},Rent Payment Landlord,-600.00\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'r.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'r.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  const rent = (await call('/api/payday', 'GET', null, t)).json.plans[0].approval.actions.find(x => x.name === 'Rent');
  assert.equal(rent.status, 'paid'); assert.equal(rent.paid, 1000);
  assert.equal(db.prepare('SELECT count(*) n FROM plan_payments WHERE action_id=?').get(rent.id).n, 2);
  // importing the same file again changes nothing
  await call('/api/import/commit', 'POST', { name: 'r2.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  assert.equal(db.prepare('SELECT count(*) n FROM plan_payments WHERE action_id=?').get(rent.id).n, 2);
});
test('P1-16: a payment applied without a known interest method marks the balance an incomplete estimate until fixed', async () => {
  const t = await signup(); await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 2000, next_payday: day(0) });
  await call('/api/debts', 'POST', { name: 'Store card', balance: 1000, apr: 24, min_payment: 40, due_day: Number(day(3).slice(8, 10)) }, t); const d = (await call('/api/debts', 'GET', null, t)).json[0];
  const pd = (await call('/api/payday', 'GET', null, t)).json; const pl = pd.plans.find(p => p.lines.some(l => l.kind === 'min'));
  await call('/api/payday/approve', 'POST', { date: pl.payDate }, t); const act = (await call('/api/payday', 'GET', null, t)).json.plans.find(p => p.payDate === pl.payDate).approval.actions.find(x => x.kind === 'min');
  await call('/api/payday/action', 'POST', { id: act.id, status: 'paid' }, t);
  let debt = (await call('/api/debts', 'GET', null, t)).json.find(x => x.id === d.id); assert.equal(debt.interest_incomplete, 1);
  assert.ok((await call('/api/progress/split', 'GET', null, t)).json.debts.find(x => x.name === 'Store card').incomplete);
  await call('/api/debts/' + d.id, 'PUT', { interest_method: 'daily' }, t); debt = (await call('/api/debts', 'GET', null, t)).json.find(x => x.id === d.id); assert.equal(debt.interest_incomplete, 0);
});
test('P1-03 (R-07): a payment to a card or loan the app does not know about is financing, not spending', async () => {
  const t = await signup(); const a = await acct0(t);
  const csv = `Date,Description,Amount\n11/02/2026,Capital One Mobile Pmt,-200.00\n11/03/2026,Kroger,-50.00\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'c.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'c.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  const st = (await call('/api/state', 'GET', null, t)).json; assert.deepEqual(st.categoryMonthlyAvg, { Groceries: 50 }); assert.deepEqual(st.financingMonthlyAvg, { 'Debt payment': 200 });
});
test('P1-17: verified and self-reported progress are listed apart', async () => {
  const t = await signup(); await prof(t, { emergency_saved: 600 });
  const s = (await call('/api/progress/split', 'GET', null, t)).json; assert.ok(s.selfReported.length >= 1); assert.equal(s.verified.length, 0); assert.match(s.note, /Only verified progress counts/);
});

// ---------------- intake ----------------
const IN = require('../src/intake');
test('P1-10: each document type is recognized from its own wording, and routed (import / review / reader in Phase 2)', () => {
  const docs = {
    bank_statement: 'Alpha Credit Union\nChecking account ending in 1111\nStatement period 10/01/2026 - 10/31/2026\nBeginning balance $100.00\nEnding balance $90.00\nDeposits and withdrawals',
    card_statement: 'Capital One\nCard ending in 4444\nPrevious balance $500.00\nNew balance $400.00\nMinimum payment due $35.00\nCredit limit $1,000.00',
    paystub: 'ACME Co Earnings Statement\nGross pay 2,000.00\nFederal income tax 150.00\nSocial Security 124.00\nNet pay 1,600.00\nYTD 20,000.00',
    credit_report: 'Your Experian credit report\nAccount history\nInquiries\nPayment history: on time',
    credit_score: 'Credit Karma\nTransUnion VantageScore 3.0\nYour credit score 612',
    student_loan: 'MOHELA student loan statement\nPrincipal balance 18,000.00\nInterest rate 5.5%\nLoan type: Direct Unsubsidized',
    auto_loan: 'Ally Auto loan statement\nVIN 1ABCD\nPayoff amount 14,200.00\nRemaining term 38 months\nPayment due 412.00',
    lease: 'Residential Lease Agreement\nLandlord: Example Properties\nTenant: Sample Person\nMonthly rent $1,370\nSecurity deposit $1,370\nTerm of 12 months',
    insurance: 'Declarations page\nPolicy number AB-123\nPremium $142.30 per month\nDeductible $500\nCoverage: liability',
    retirement: 'Your 401(k) retirement plan statement\nVested balance 4,200\nEmployee contribution 4%\nFund allocation: target date 2060',
    job_offer: 'We are pleased to offer you the position of Analyst.\nAnnual base salary: $75,000\nStart date: January 5, 2027',
    utility_bill: 'City Electric Utility\nService address 1 Main St\nkWh used 640\nAmount due $110.00\nDue date 12/12/2026',
  };
  for (const [type, text] of Object.entries(docs)) { const c = IN.classifyDoc(text, type + '.pdf'); assert.equal(c.type, type, `${type} -> ${c.type} (${c.signals})`); }
  assert.equal(IN.classifyDoc('Date,Description,Amount\n11/01/2026,Kroger,-40').type, 'csv_export');
  assert.equal(IN.classifyDoc('hello world').type, 'unknown');
  assert.equal(IN.routeFor('card_statement'), 'import'); assert.equal(IN.routeFor('paystub'), 'extract'); assert.equal(IN.routeFor('lease'), 'store');
});
function synthMonths(n, opts = {}) { // n months of synthetic checking (+ optional savings) rows ending last month
  const rows = []; const now = new Date(); let id = 1;
  for (let k = n; k >= 1; k--) { const y = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)); const ym = y.toISOString().slice(0, 7); const d = x => `${ym}-${String(x).padStart(2, '0')}`;
    rows.push({ id: id++, account_id: 1, date: d(1), description: 'Payroll Acme', amount: 1500 + (opts.raise && k <= 3 ? 400 : 0), category: 'Income' }, { id: id++, account_id: 1, date: d(15), description: 'Payroll Acme', amount: 1500 + (opts.raise && k <= 3 ? 400 : 0), category: 'Income' });
    for (const [day, desc, amt, cat] of [[2, 'DoorDash order', -32, 'Dining'], [3, 'Kroger', -80, 'Groceries'], [6, 'Shell Oil', -40, 'Gas'], [9, 'Netflix', -15.49, 'Subscriptions'], [16, 'Kroger', -75, 'Groceries'], [17, 'Uber Eats', -28, 'Dining'], [20, 'Overdraft fee', -35, 'Other'], [22, 'Target', -60 - (opts.raise && k <= 3 ? 300 : 0), 'Shopping']]) rows.push({ id: id++, account_id: 1, date: d(day), description: desc, amount: amt, category: cat });
    if (opts.savings) rows.push({ id: id++, account_id: 2, date: d(2), description: 'Transfer from checking', amount: 100, category: 'Savings transfer', xfer: 'auto' }, { id: id++, account_id: 1, date: d(2), description: 'Transfer to savings', amount: -100, category: 'Savings transfer', xfer: 'auto' });
  }
  return rows;
}
test('P1-13: the 18 analyses report only with enough history; below it they say so', () => {
  const accounts = [{ id: 1, name: 'Checking', type: 'checking' }, { id: 2, name: 'Savings', type: 'savings' }];
  const base = { today: new Date().toISOString().slice(0, 10), accounts, statements: [], bills: [{ name: 'Rent', amount: 1200, frequency: 'monthly' }], debts: [{ name: 'Visa', min_payment: 40 }], incomeMonthly: 3000, cashOnHand: 900, essentialsMonthly: 1800 };
  const one = IN.analyses({ ...base, txs: synthMonths(1) }); const by = k => one.analyses.find(a => a.key === k);
  assert.equal(one.analyses.length, 18);
  assert.equal(by('income').status, 'ok'); assert.match(by('income').text, /Stability needs 3 months/); assert.equal(by('volatility').status, 'not_enough_history'); assert.equal(by('lifestyle').status, 'not_enough_history'); assert.equal(by('recurring').status, 'not_enough_history');
  assert.equal(by('payday').status, 'not_enough_history', 'two paychecks in one month make only one full pay period; it needs two'); assert.match(by('dependency').text, /overdraft fees \(1x\)/); assert.equal(by('convenience').value.monthly, 60);
  assert.equal(by('fixed').value.pct, 41); assert.equal(by('resilience').value.monthsCovered, 0.5);
  const three = IN.analyses({ ...base, txs: synthMonths(3, { savings: true }) }); const b3 = k => three.analyses.find(a => a.key === k);
  assert.equal(b3('volatility').status, 'ok'); assert.equal(b3('payday').status, 'ok'); assert.equal(b3('timing').status, 'ok'); assert.equal(b3('savings').value.monthsWithDeposit, 3); assert.ok(b3('recurring').value.some(r => /Netflix/.test(r.name))); assert.equal(b3('lifestyle').status, 'not_enough_history');
  const six = IN.analyses({ ...base, txs: synthMonths(6, { raise: true }) }).analyses.find(a => a.key === 'lifestyle');
  assert.equal(six.status, 'ok'); assert.ok(six.value.incomeChangePct > 20 && six.value.spendingChangePct > 20); assert.match(six.text, /keeping pace/);
});
test('P1-12 API: data confidence, the recommended-documents checklist and completeness with its formula', async () => {
  const t = await signup(); let s = (await call('/api/intake/status', 'GET', null, t)).json; assert.equal(s.level, 'none'); assert.equal(s.checklist.find(c => c.key === 'bank').status, 'needed');
  const a = await acct0(t); const ds = x => `${x.slice(5, 7)}/${x.slice(8, 10)}/${x.slice(0, 4)}`;
  /* three consecutive calendar months ending 5 days ago, on any run date (70/40/5 days back spans four months early in a month) */
  const back = k => { const d = new Date(Date.now() - 5 * 864e5); d.setUTCDate(Math.min(d.getUTCDate(), 28)); d.setUTCMonth(d.getUTCMonth() - k); return d.toISOString().slice(0, 10); };
  const csv = `Date,Description,Amount\n${ds(back(2))},Kroger,-40.00\n${ds(back(1))},Kroger,-40.00\n${ds(back(0))},Kroger,-40.00\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'c.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json; assert.equal(pv.docType.type, 'csv_export');
  await call('/api/import/commit', 'POST', { name: 'c.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  s = (await call('/api/intake/status', 'GET', null, t)).json; assert.equal(s.monthsCovered, 3); assert.equal(s.level, 'high'); assert.match(s.completenessFormula, /received/);
  const an = (await call('/api/intake/analyses', 'GET', null, t)).json; assert.equal(an.analyses.length, 18); assert.match(an.note, /not why they happen/);
  const cl = (await call('/api/intake/classify', 'POST', { name: 'lease.pdf', text: 'Residential Lease Agreement\nLandlord: X\nTenant: Y\nMonthly rent $1,370\nSecurity deposit' }, t)).json; assert.equal(cl.route, 'store'); assert.equal(cl.readerPhase, 2);
});
test('P1-11: an older card statement never overwrites newer values you typed - it asks; choosing the statement applies it', async () => {
  const t = await signup();
  await call('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Visa', fields: { balance: 500, apr: 24.99, min_payment: 35, card_limit: 1000, closing_date: day(-40) } }, t);
  const d = (await call('/api/debts', 'GET', null, t)).json[0]; await call('/api/debts/' + d.id, 'PUT', { apr: 19.99 }, t);
  const r = (await call('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Visa', fields: { balance: 450, apr: 24.99, card_limit: 1500, closing_date: day(-10) } }, t)).json;
  assert.deepEqual(r.conflicts, ['apr'], 'the APR you typed today is newer than the statement; balance and limit come from the newer statement');
  let d2 = (await call('/api/debts', 'GET', null, t)).json[0]; assert.equal(d2.apr, 19.99); assert.equal(d2.balance, 450); assert.equal(d2.card_limit, 1500);
  const c = (await call('/api/conflicts', 'GET', null, t)).json; assert.equal(c.length, 1); assert.match(c[0].text, /Visa: card statement dated .* says the APR is 24.99, but you said 19.99/);
  assert.equal((await call('/api/conflicts/' + c[0].id, 'POST', { use: 'document' }, t)).status, 200);
  d2 = (await call('/api/debts', 'GET', null, t)).json[0]; assert.equal(d2.apr, 24.99); assert.equal((await call('/api/conflicts', 'GET', null, t)).json.length, 0);
});
test('T09 (audit scenario, exact): cash 1250, bills 650, rent reserve 250, essentials 175, buffer 100 -> safe 75; a 120 purchase is 45 over; a stale balance warns', () => {
  const acc = d => [{ id: 1, name: 'Checking', balance: 1250, balanceDate: d }];
  const ev = [{ date: '2026-12-04', accountId: 1, amount: -650, kind: 'bill', name: 'Bills' }, { date: '2026-12-06', accountId: 1, amount: -250, kind: 'sinking', name: 'Rent reserve' }, { date: '2026-12-08', accountId: 1, amount: -175, kind: 'essential', name: 'Essentials' }];
  const fc = F.project({ today: '2026-12-01', days: 14, accounts: acc('2026-12-01'), events: ev }); const safe = F.safeToSpend(fc, { reserve: 100, gate: F.dataGate(acc('2026-12-01'), '2026-12-01') });
  assert.equal(safe.amount, 75); assert.equal(safe.status, 'ok'); assert.equal(F.afford({ fc, safe, amount: 120 }).over, 45);
  const stale = F.safeToSpend(F.project({ today: '2026-12-01', days: 14, accounts: acc('2026-11-15'), events: ev }), { reserve: 100, gate: F.dataGate(acc('2026-11-15'), '2026-12-01') });
  assert.equal(stale.status, 'conditional'); assert.match(stale.notes.join(' '), /16 days old/);
});
test('Phase 1 data round-trips through backup/restore (ids remapped) and is removed when the profile is deleted', async () => {
  const t = await signup(); const a = await acct0(t); const ds = x => `${x.slice(5, 7)}/${x.slice(8, 10)}/${x.slice(0, 4)}`;
  await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 900 }, t);
  const csv = `Date,Description,Amount,Status\n${ds(day(-2))},Kroger,-40.00,Posted\n${ds(day(0))},Shell Oil,-30.00,Pending\n`;
  const pv = (await call('/api/import/preview', 'POST', { name: 'h.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id }, t)).json;
  await call('/api/import/commit', 'POST', { name: 'h.csv', text: csv, transactions: pv.transactions, accountId: a.id }, t);
  await call('/api/wishlist', 'POST', { name: 'Jacket', amount: 90 }, t);
  await call('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Visa', fields: { apr: 24.99, closing_date: day(-30) } }, t); const d = (await call('/api/debts', 'GET', null, t)).json[0];
  await call('/api/debts/' + d.id, 'PUT', { apr: 19.99 }, t); await call('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Visa', fields: { apr: 24.99, closing_date: day(-20) } }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json; for (const k of ['holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments']) assert.ok(Array.isArray(ex[k]), k);
  assert.equal(ex.holds.length, 1); assert.equal(ex.conflicts.length, 1);
  const t2 = await signup(); assert.equal((await call('/api/import', 'POST', { data: ex }, t2)).status, 200);
  const h2 = (await call('/api/holds', 'GET', null, t2)).json; const acc2 = (await call('/api/accounts', 'GET', null, t2)).json.accounts.find(x => x.name === 'Checking');
  assert.equal(h2.length, 1); assert.equal(h2[0].account_id, acc2.id, 'hold points at the restored account');
  assert.equal((await call('/api/wishlist', 'GET', null, t2)).json.length, 1); const c2 = (await call('/api/conflicts', 'GET', null, t2)).json; assert.equal(c2.length, 1);
  const d2 = (await call('/api/debts', 'GET', null, t2)).json[0]; assert.equal(db.prepare('SELECT entity_id FROM conflicts WHERE id=?').get(c2[0].id).entity_id, d2.id, 'conflict points at the restored debt');
  const uid2 = db.prepare("SELECT user_id FROM holds WHERE id=?").get(h2[0].id).user_id; assert.equal((await call('/api/account', 'DELETE', { password: 'phase-one-password' }, t2)).status, 200);
  for (const k of ['holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments']) assert.equal(db.prepare(`SELECT count(*) n FROM ${k} WHERE user_id=?`).get(uid2).n, 0, k);
});
