// Regression tests for the money-correctness fixes found by the Nov 2026 audit (scenario IDs in comments).
// Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server'); const AP = require('../src/accountplan'); const PD = require('../src/payday'); const L = require('../src/learn');
let base, srv, db;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
let n = 0; const signup = async () => (await call('/api/signup', 'POST', { name: 'Fix tester ' + (++n), password: 'fix-tester-password' })).json.token;
const today = () => new Date().toISOString().slice(0, 10);
const fmt = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);
// generic "credit union" statement layout (made up)
function stmt(last4, y, m, beg, rows) {
  const days = new Date(y, m, 0).getDate(); let bal = beg; const out = [];
  for (const [d, desc, amt] of rows) { bal = Math.round((bal + amt) * 100) / 100; out.push(`${m}/${String(d).padStart(2, '0')}/${y}  ${desc.padEnd(42)}${(amt > 0 ? amt.toFixed(2) : '').padStart(12)}${(amt < 0 ? (-amt).toFixed(2) : '').padStart(14)}${bal.toFixed(2).padStart(14)}`); }
  return [`Example Credit Union`, `Checking account ending in ${last4}`, `Statement Period ${m}/01/${y} - ${m}/${days}/${y}`, `Beginning balance on ${m}/1   ${fmt(beg)}`, `Ending balance on ${m}/${days}   ${fmt(bal)}`, '', 'Date        Description                                 Deposits/Credits  Withdrawals/Debits   Balance', ...out].join('\n');
}
async function addMonth(tok, text, extra = {}) {
  const pv = (await call('/api/import/preview', 'POST', { name: 's.txt', data: Buffer.from(text).toString('base64'), mime: 'text/plain' }, tok)).json;
  const acct = pv.account.chosen; const rows = pv.transactions.map(t => ({ date: t.date, description: t.description, amount: t.amount, type: t.type, category: t.category, xfer: t.xfer }));
  return (await call('/api/import/commit', 'POST', { name: 's.txt', text, transactions: rows, accountId: acct || undefined, ...(acct ? {} : extra) }, tok)).json;
}
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('T06 (#1): a paycheck is never counted twice, and a balance typed ON payday needs your confirmation', () => {
  const plan = { payDate: '2026-11-16', income: 1500, lines: [{ key: 'bill:rent', kind: 'bill', name: 'Rent', amount: 900, needed: 900, due: '2026-11-25' }] };
  const run = a => AP.perAccount(plan, { accounts: [{ id: 1, name: 'Checking', balance: 1600, balanceProv: 'verified', ...a }], lineAccount: () => 1, deposit: 1 });
  const avail = r => r.combined.start + r.combined.income;
  assert.equal(avail(run({ balanceDate: '2026-11-16', source: 'statement' })), 1600, 'a statement through payday already contains it');
  const unsure = run({ balanceDate: '2026-11-16', source: 'you entered it' }); assert.equal(avail(unsure), 1600, 'unconfirmed: the paycheck is not added (never overstate)'); assert.match(unsure.text.join(' '), /don't know yet whether/);
  assert.equal(avail(run({ balanceDate: '2026-11-16', source: 'you entered it', balance_includes_pay: 'yes' })), 1600);
  assert.equal(avail(run({ balanceDate: '2026-11-16', source: 'you entered it', balance_includes_pay: 'no' })), 3100, 'you said it has not landed yet');
  assert.equal(avail(run({ balanceDate: '2026-11-17', source: 'you entered it' })), 1600, 'a later balance contains it');
  assert.equal(avail(run({ balanceDate: '2026-11-15', source: 'you entered it' })), 3100, 'an earlier balance gets the paycheck');
});
test('T07 + overdraft: cash already in accounts covers what the paycheck cannot; overdrafts stay negative', () => {
  const plan = { payDate: '2026-12-15', income: 0, lines: [{ key: 'bill:rent', kind: 'bill', name: 'Rent', amount: 0, needed: 700, due: '2026-12-25' }, { key: 'bill:power', kind: 'bill', name: 'Power', amount: 0, needed: 200, due: '2026-12-26' }] };
  const r = AP.perAccount(plan, { accounts: [{ id: 1, name: 'A', balance: 800 }, { id: 2, name: 'B', balance: 0 }], lineAccount: l => l.name === 'Rent' ? 1 : 2, deposit: 1 });
  assert.deepEqual(r.moves.map(m => [m.fromName, m.toName, m.amount]), [['A', 'B', 100]]); assert.equal(r.shortfall, 100);
  const od = AP.perAccount({ payDate: '2026-12-15', income: 500, lines: [] }, { accounts: [{ id: 1, name: 'A', balance: -50 }], lineAccount: () => 1, deposit: 1 });
  assert.equal(od.accounts[0].start, -50); assert.equal(od.accounts[0].end, 450); assert.match(od.text[0], /overdrawn by \$50\.00/);
});
test('T04 + T05: unanswered transfer legs and payments to a known card are not counted as spending', async () => {
  const t = await signup();
  await call('/api/debts', 'POST', { name: 'Capital One', balance: 500, apr: 24, min_payment: 35, due_day: 20 }, t);
  await addMonth(t, stmt('1111', 2026, 10, 2000, [[1, 'Payroll Deposit Acme Co', 1500], [4, 'Transfer to checking 2222', -300], [8, 'Kroger', -100], [20, 'Capital One Mobile Pmt', -200]]));
  await addMonth(t, stmt('2222', 2026, 10, 10, [[4, 'Transfer from checking 1111', 150], [5, 'Transfer from checking 1111', 150]]), { newAccount: { name: 'B', type: 'checking', last4: '2222' } });
  const st = (await call('/api/state', 'GET', null, t)).json;
  assert.deepEqual(st.categoryMonthlyAvg, { Groceries: 100 }, 'the 300 split transfer and the 200 card payment are not spending');
  assert.ok(st.unresolved.count >= 1 && st.unresolved.out >= 300, 'the split transfer is shown as waiting for an answer');
  const leg = (await call('/api/transactions', 'GET', null, t)).json.find(x => x.amount === -300);
  await call('/api/transactions/xfer', 'POST', { id: leg.id, value: false }, t);
  assert.equal((await call('/api/state', 'GET', null, t)).json.categoryMonthlyAvg.Other, 300, 'answering "not a transfer" counts it');
});
test('T27: merging two accounts says how many identical rows will be kept once before doing it', async () => {
  const t = await signup();
  await addMonth(t, stmt('1111', 2026, 10, 100, [[7, 'Corner Market', -20]])); await addMonth(t, stmt('2222', 2026, 10, 100, [[7, 'Corner Market', -20], [8, 'Bakery', -5]]), { newAccount: { name: 'B', type: 'checking', last4: '2222' } });
  const acc = (await call('/api/accounts', 'GET', null, t)).json.accounts; const pv = (await call('/api/accounts/merge', 'POST', { from: acc[1].id, to: acc[0].id, preview: true }, t)).json;
  assert.deepEqual(pv, { moving: 1, identical: 1 }); assert.equal((await call('/api/transactions', 'GET', null, t)).json.length, 3, 'preview changes nothing');
});
test('T11: recording a payment adds interest since the balance date before subtracting it; never twice', async () => {
  const t = await signup();
  // Changed in Phase 0 (audit defect 7): interest is only added for a declared method; this loan charges daily interest.
  await call('/api/debts', 'POST', { name: 'Loan', balance: 1000, apr: 12, min_payment: 100, due_day: 20, interest_method: 'daily' }, t);
  const d = (await call('/api/debts', 'GET', null, t)).json[0]; db.prepare('UPDATE debts SET balance_date=? WHERE id=?').run(new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), d.id);
  for (const [k, v] of [['pay_schedule', 'monthly'], ['paycheck_amount', 2000], ['next_payday', today()]]) await call('/api/profile', 'POST', { key: k, value: v, provenance: 'verified' }, t);
  await call('/api/bills', 'POST', { name: 'Rent', amount: 500, due_day: 3 }, t);
  const pl = (await call('/api/payday', 'GET', null, t)).json.plans[0]; const key = pl.lines.find(l => l.kind === 'min').key;
  const c1 = (await call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [key]: 100 } }, t)).json; const c2 = (await call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [key]: 100 } }, t)).json;
  assert.equal(c1.balanceUpdates[0].interest, 9.86); assert.equal(c1.balanceUpdates[0].to, 909.86); assert.equal(c2.balanceUpdates.length, 0);
});
test('L06 + T14: no invented APR for balance transfers; numbers are validated; other people\'s rows are 404', async () => {
  const t = await signup(), u = await signup();
  const bt = await call('/api/debt/balance-transfer', 'POST', { balance: 3000, currentApr: 24, monthlyPayment: 150 }, t); assert.equal(bt.status, 400); assert.deepEqual(bt.json.missing, ['feePct', 'promoApr', 'promoMonths', 'apr']);
  assert.equal((await call('/api/debt/balance-transfer', 'POST', { balance: 3000, currentApr: 24, monthlyPayment: 150, feePct: 3, promoApr: 0, promoMonths: 15, apr: 22 }, t)).status, 200);
  assert.equal((await call('/api/debts', 'POST', { name: 'Bad', balance: 'abc' }, t)).status, 400); assert.equal((await call('/api/bills', 'POST', { name: 'Bad', amount: 10, due_day: 40 }, t)).status, 400);
  await call('/api/debts', 'POST', { name: 'Mine', balance: 100, apr: 10, min_payment: 25 }, t); const id = (await call('/api/debts', 'GET', null, t)).json[0].id;
  assert.equal((await call('/api/debts/' + id, 'PUT', { balance: 1 }, u)).status, 404); assert.equal((await call('/api/debts/' + id, 'DELETE', null, u)).status, 404);
});
test('E05 + T16 + T17: achievements need real progress; buckets cannot exceed savings; an old debt added later is not "debt went up"', async () => {
  const t = await signup();
  await call('/api/debts', 'POST', { name: 'Card A', balance: 900, apr: 22, min_payment: 30, due_day: 5 }, t); await call('/api/debts', 'POST', { name: 'Card B', balance: 400, apr: 19, min_payment: 25, due_day: 9 }, t);
  await call('/api/x/dashboard', 'GET', null, t); const del = (await call('/api/debts', 'GET', null, t)).json.find(x => x.name === 'Card B'); await call('/api/debts/' + del.id, 'DELETE', null, t);
  // Changed in Phase 0 (audit defect 13): an over-allocated bucket is refused, not just warned about.
  await call('/api/profile', 'POST', { key: 'emergency_saved', value: 500, provenance: 'verified' }, t); const refused = await call('/api/goals', 'POST', { name: 'Trip', target: 2000, saved: 600 }, t); assert.equal(refused.status, 400); assert.match(refused.json.error, /\$600\.00 in buckets .* holds \$500\.00/);
  await call('/api/profile', 'POST', { key: 'emergency_saved', value: 700, provenance: 'verified' }, t); assert.equal((await call('/api/goals', 'POST', { name: 'Trip', target: 2000, saved: 600 }, t)).status, 200); await call('/api/profile', 'POST', { key: 'emergency_saved', value: 500, provenance: 'verified' }, t);
  const g = (await call('/api/game', 'GET', null, t)).json; const recent = g.recent.map(e => e.reason || e.key).join(' | ');
  assert.doesNotMatch(recent, /First debt eliminated/); assert.doesNotMatch(recent, /First \$1,000 saved/);
  const st = (await call('/api/state', 'GET', null, t)).json; assert.equal(st.bucketsOver, 100); assert.ok(st.missingPrompts.some(p => /buckets add up to \$100\.00 more/.test(p)));
  await call('/api/debts', 'POST', { name: 'Old student loan', balance: 8000, apr: 5, min_payment: 90, due_day: 12 }, t);
  const br = (await call('/api/x/briefing', 'GET', null, t)).json; assert.ok(!br.declined.some(x => /Total debt up/.test(x)), JSON.stringify(br.declined));
});
test('T25: a yearly bill is saved up from every paycheck instead of being reserved every month', () => {
  const r = PD.generatePlans({ frequency: 'monthly', anchor: '2026-12-01', expected: 3000, count: 3, bills: [{ name: 'Car registration', amount: 240, dueDay: 15, frequency: 'yearly', dueMonth: 3 }, { name: 'Rent', amount: 1000, dueDay: 1 }] });
  for (const p of r.plans) { const l = p.lines.find(x => /Car registration/.test(x.name)); assert.equal(l.amount, 20); assert.match(l.name, /yearly, due Mar 15/); }
  assert.equal(PD.monthlyOf({ amount: 100, frequency: 'weekly' }), 100 * 52 / 12);
});
test('coach: plan gap comes first, answers "which card first", says when it cannot help and when data is old', () => {
  const c = { debts: [{ name: 'Visa', balance: 2400, apr: 27.9 }, { name: 'Store', balance: 600, apr: 24 }], saved: 0, emergencyMonths: 0, flowShortfall: 185, strategy: 'avalanche', cmp: { results: { avalanche: { order: ['Visa', 'Store'] } } }, nextMove: { title: 'Close the monthly gap' }, spending: { spendingWithin2DaysOfPayday: 10, byCategoryMonthly: { Housing: 900 } }, surplus: -185, dataAgeDays: 600, lastTxDate: '2025-03-31' };
  const fresh = { ...c, dataAgeDays: 3, lastTxDate: '2026-11-25', incomeMonthly: 2000 };
  assert.match(L.coach('I have an extra $150', fresh).answer, /^With \$150\.00: \$150\.00 to this month's bills your plan can't cover/);
  assert.match(L.coach('Which card should I pay first?', fresh).answer, /extra toward Visa \(27\.9% APR\)/);
  assert.match(L.coach('why am I always broke before payday', c).answer, /600 days ago/);
});
test('restore: a damaged backup changes nothing; AI features are switched off', async () => {
  const t = await signup(); await call('/api/debts', 'POST', { name: 'Keep me', balance: 50, apr: 5, min_payment: 10 }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json; ex.transactions.push({ date: '2026-10-09', description: 'x', amount: 1, account_id: { evil: true } });
  const r = await call('/api/import', 'POST', { data: ex }, t); assert.equal(r.status, 400); assert.match(r.json.error, /nothing was changed/);
  assert.equal((await call('/api/debts', 'GET', null, t)).json[0].name, 'Keep me');
  const ai = (await call('/api/council', 'POST', { question: 'hi' }, t)).json; assert.equal(ai.configured, false); assert.match(ai.message, /switched off/);
});
