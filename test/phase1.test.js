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
