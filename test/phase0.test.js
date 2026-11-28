// Phase 0 repair tests (post-audit integration plan). One test per defect, synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, db;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
let n = 0; const signup = async () => (await call('/api/signup', 'POST', { name: 'Phase zero ' + (++n), password: 'phase-zero-password' })).json.token;
const today = () => new Date().toISOString().slice(0, 10);
const prof = async (t, o) => { for (const [key, value] of Object.entries(o)) { const r = await call('/api/profile', 'POST', { key, value, provenance: 'verified' }, t); assert.equal(r.status, 200, key); } };
const fmt = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);
function stmt(last4, y, m, beg, rows, bank = 'Example Credit Union') {
  const days = new Date(y, m, 0).getDate(); let bal = beg; const out = [];
  for (const [d, desc, amt] of rows) { bal = Math.round((bal + amt) * 100) / 100; out.push(`${m}/${String(d).padStart(2, '0')}/${y}  ${desc.padEnd(42)}${(amt > 0 ? amt.toFixed(2) : '').padStart(12)}${(amt < 0 ? (-amt).toFixed(2) : '').padStart(14)}${bal.toFixed(2).padStart(14)}`); }
  return [bank, `Checking account ending in ${last4}`, `Statement Period ${m}/01/${y} - ${m}/${days}/${y}`, `Beginning balance on ${m}/1   ${fmt(beg)}`, `Ending balance on ${m}/${days}   ${fmt(bal)}`, '', 'Date        Description                                 Deposits/Credits  Withdrawals/Debits   Balance', ...out].join('\n');
}
async function addMonth(tok, text, extra = {}, name = 's.txt') {
  const pv = (await call('/api/import/preview', 'POST', { name, data: Buffer.from(text).toString('base64'), mime: 'text/plain' }, tok)).json;
  if (pv.kind !== 'transactions') return { preview: pv };
  const acct = extra.accountId || pv.account.chosen; const rows = pv.transactions.map(t => ({ date: t.date, description: t.description, amount: t.amount, type: t.type, category: t.category, xfer: t.xfer }));
  return (await call('/api/import/commit', 'POST', { name, text, transactions: rows, accountId: acct || undefined, ...(acct ? {} : extra) }, tok)).json;
}
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
module.exports = { call, signup, today, prof, stmt, addMonth, get db() { return db; } };

test('#1: a balance typed on payday asks whether it holds the paycheck; the answer changes the plan', async () => {
  const t = await signup(); const acc = (await call('/api/accounts', 'GET', null, t)).json.accounts[0];
  await call('/api/accounts/' + acc.id, 'PUT', { name: 'Checking', balance: 1600 }, t);
  await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 1500, next_payday: today() }); await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 28 }, t);
  const avail = async () => { const pl = (await call('/api/payday', 'GET', null, t)).json.plans.find(p => p.cashCounted); return pl.byAccount.combined.start + pl.byAccount.combined.income; };
  assert.equal(await avail(), 1600);
  const q = (await call('/api/questions', 'GET', null, t)).json.questions.find(x => x.type === 'balpay'); assert.ok(q, 'question asked'); assert.match(q.text, /already include today's \$1,500\.00 paycheck/);
  await call('/api/questions/answer', 'POST', { id: q.id, value: 'no' }, t); assert.equal(await avail(), 3100, 'not landed yet: the paycheck is added');
  await call('/api/accounts/' + acc.id, 'PUT', { balance: 3100 }, t); assert.equal(await avail(), 3100, 'a new typed balance resets the answer (still not double counted)');
});
test('#4: unresolved money movement is held apart from spending, with a lower and an upper bound; cash comes from the accounts', async () => {
  const t = await signup();
  await addMonth(t, stmt('1111', 2026, 10, 2000, [[1, 'Payroll Deposit Acme Co', 1500], [4, 'Transfer to checking 2222', -300], [8, 'Kroger', -100]]));
  await addMonth(t, stmt('2222', 2026, 10, 10, [[4, 'Transfer from checking 1111', 150], [5, 'Transfer from checking 1111', 150]]), { newAccount: { name: 'B', type: 'checking', last4: '2222' } });
  const st = (await call('/api/state', 'GET', null, t)).json;
  assert.equal(st.spendingBounds.confirmedMonthly, 100); assert.equal(st.spendingBounds.upperMonthly, 400); assert.equal(st.cashOnHand, 3100 + 310, 'both closing balances, unresolved movement still in the cash');
  assert.equal(st.cashSource, 'accounts');
});
test('extra: profile numbers, dates and schedules are validated', async () => {
  const t = await signup();
  assert.equal((await call('/api/profile', 'POST', { key: 'paycheck_amount', value: 'lots' }, t)).status, 400);
  assert.equal((await call('/api/profile', 'POST', { key: 'next_payday', value: '12/01/2026' }, t)).status, 400);
  assert.equal((await call('/api/profile', 'POST', { key: 'pay_schedule', value: 'sometimes' }, t)).status, 400);
  assert.equal((await call('/api/profile', 'POST', { key: 'paycheck_amount', value: '1500' }, t)).status, 200);
});

const CARD_STMT = (prev, rows, newBal, closing = '10/31/2026') => `Capital One\nCredit card statement\nCard ending in 4444\nStatement closing date ${closing}\nPrevious balance $${prev.toFixed(2)}\nNew balance $${newBal.toFixed(2)}\nMinimum payment due $35.00\nPayment due date 11/20/2026\nCredit limit $1,000.00\nPurchase APR 24.00%\n\n` + rows.map(([d, desc, amt]) => `${d}  ${desc}  ${amt < 0 ? '-' : ''}$${Math.abs(amt).toFixed(2)}`).join('\n') + '\n';
test('#5 (T05): card purchase is spending once; the checking payment is a transfer to the debt; liability and net worth follow the statements', async () => {
  const t = await signup();
  await call('/api/debts', 'POST', { name: 'Capital One', balance: 500, apr: 24, min_payment: 35, due_day: 20 }, t); db.prepare("UPDATE debts SET balance_date='2026-09-30'").run(); // the $500 is the opening balance (before the October statement)
  const opening = (await call('/api/state', 'GET', null, t)).json;
  await addMonth(t, stmt('1111', 2026, 10, 1000, [[20, 'Capital One Mobile Pmt', -200]]));
  const c = await addMonth(t, CARD_STMT(500, [['10/12/2026', 'Grocery Mart', 100], ['10/20/2026', 'Payment Thank You', -200]], 400), { newAccount: { name: 'Capital One card', type: 'credit card', institution: 'Capital One', last4: '4444' } });
  assert.equal(c.added, 2);
  const st = (await call('/api/state', 'GET', null, t)).json; const accts = (await call('/api/accounts', 'GET', null, t)).json.accounts; const debts = (await call('/api/debts', 'GET', null, t)).json;
  assert.equal(accts.find(a => a.type === 'checking').balance, 800, 'checking 800');
  assert.equal(debts.length, 1, 'the statement linked to the existing debt instead of creating a second one'); assert.equal(debts[0].balance, 400, 'liability 400 from the statement'); assert.equal(debts[0].prov_balance, 'verified');
  assert.equal(accts.find(a => a.type === 'credit card').balance, -400);
  assert.deepEqual(st.categoryMonthlyAvg, { Groceries: 100 }, 'consumption 100 (the purchase), not 300');
  assert.equal(st.netWorth.value, 400); assert.equal(opening.netWorth, null, 'no net worth before any cash balance is known');
  const txs = (await call('/api/transactions', 'GET', null, t)).json; const pay = txs.filter(x => Math.abs(x.amount) === 200);
  assert.equal(pay.length, 2); assert.ok(pay.every(x => x.pair_id && x.xfer === 'auto'), 'payment legs paired as one transfer');
  assert.equal((await call('/api/questions', 'GET', null, t)).json.questions.filter(q => q.type === 'debtpay').length, 0, 'no question that could apply the payment a second time');
  // a newer typed balance is never silently overwritten by an older statement: you are asked
  const did = debts[0].id; await call('/api/debts/' + did, 'PUT', { balance: 450 }, t); db.prepare("UPDATE debts SET balance_date='2026-11-20' WHERE id=?").run(did);
  await addMonth(t, CARD_STMT(400, [['11/05/2026', 'Cafe', 12]], 412, '11/10/2026'), {}, 'nov-card.txt');
  const q = (await call('/api/questions', 'GET', null, t)).json.questions.find(x => x.type === 'cardbal'); assert.ok(q, 'asked which balance is current'); assert.equal((await call('/api/debts', 'GET', null, t)).json[0].balance, 450);
  await call('/api/questions/answer', 'POST', { id: q.id, value: 'statement' }, t); assert.equal((await call('/api/debts', 'GET', null, t)).json[0].balance, 412);
});
test('#6 (T27): merging keeps both genuine identical purchases, keeps a record, and can be undone exactly', async () => {
  const t = await signup();
  await addMonth(t, stmt('1111', 2026, 10, 100, [[1, 'Payroll Deposit Acme Co', 1500], [2, 'Online Transfer to checking 2222', -400], [7, 'Corner Market', -20]]));
  await addMonth(t, stmt('2222', 2026, 10, 50, [[2, 'Online Transfer from checking 1111', 400], [7, 'Corner Market', -20]]), { newAccount: { name: 'Beta', type: 'checking', last4: '2222' } });
  const before = (await call('/api/transactions', 'GET', null, t)).json; const accs = (await call('/api/accounts', 'GET', null, t)).json.accounts;
  const mg = (await call('/api/accounts/merge', 'POST', { from: accs[1].id, to: accs[0].id }, t)).json;
  assert.equal(mg.removedDuplicates, 0); assert.equal((await call('/api/transactions', 'GET', null, t)).json.filter(x => x.description === 'Corner Market').length, 2, 'both purchases kept');
  assert.equal((await call('/api/accounts', 'GET', null, t)).json.merges.length, 1, 'the merge is recorded');
  assert.equal((await call('/api/accounts/merge/undo', 'POST', { id: mg.mergeId }, t)).status, 200);
  const after = (await call('/api/transactions', 'GET', null, t)).json; const acc2 = (await call('/api/accounts', 'GET', null, t)).json.accounts;
  assert.equal(acc2.length, 2); const beta = acc2.find(a => a.name === 'Beta'); assert.ok(beta && beta.last4 === '2222');
  assert.equal(after.length, before.length); assert.equal(after.filter(x => x.pair_id).length, 2, 'the transfer pair is linked again');
  assert.deepEqual(acc2.map(a => a.balance).sort(), accs.map(a => a.balance).sort(), 'balances are back');
  assert.equal((await call('/api/accounts/merge/undo', 'POST', { id: mg.mergeId }, t)).status, 400, 'cannot undo twice');
});
test('#7 (T11/T12): payment interest follows the debt\'s own method; unknown method adds nothing and says so', async () => {
  const DBm = require('../src/debt');
  assert.equal(DBm.accruedInterest({ balance: 1000, apr: 12, method: 'monthly', from: '2026-10-16', to: '2026-11-16' }).interest, 10, 'T11: one month at 12%/12');
  assert.equal(DBm.accruedInterest({ balance: 1000, apr: 12, method: 'daily', from: '2026-10-17', to: '2026-11-16' }).interest, 9.86, 'T12: 30 days actual/365');
  const unknown = DBm.accruedInterest({ balance: 1000, apr: 12, method: null, from: '2026-10-16', to: '2026-11-16' }); assert.equal(unknown.interest, 0); assert.match(unknown.note, /do not know how this lender charges interest/);
  assert.equal(DBm.accruedInterest({ balance: 1000, apr: 12, method: 'monthly', from: '2026-10-20', to: '2026-11-16' }).interest, 0, 'not a whole month yet');
  assert.equal(DBm.accruedInterest({ balance: 1000, apr: 12, method: 'monthly', from: '2027-01-31', to: '2027-02-28' }).interest, 10, 'month-end: Jan 31 to Feb 28 is a whole month');
  const t = await signup();
  await call('/api/debts', 'POST', { name: 'Loan', balance: 1000, apr: 12, min_payment: 100, due_day: 20, interest_method: 'monthly' }, t);
  const d0 = (await call('/api/debts', 'GET', null, t)).json[0]; const n0 = new Date(Date.now()); const py = n0.getUTCMonth() === 0 ? n0.getUTCFullYear() - 1 : n0.getUTCFullYear(), pm = (n0.getUTCMonth() + 11) % 12; const pd0 = Math.min(n0.getUTCDate(), new Date(Date.UTC(py, pm + 1, 0)).getUTCDate()); db.prepare('UPDATE debts SET balance_date=? WHERE id=?').run(`${py}-${String(pm + 1).padStart(2, '0')}-${String(pd0).padStart(2, '0')}`, d0.id);
  await prof(t, { pay_schedule: 'monthly', paycheck_amount: 2000, next_payday: today() }); await call('/api/bills', 'POST', { name: 'Rent', amount: 500, due_day: 3 }, t);
  const pl = (await call('/api/payday', 'GET', null, t)).json.plans[0]; const key = pl.lines.find(l => l.kind === 'min').key;
  const c = (await call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [key]: 100 } }, t)).json; assert.equal(c.balanceUpdates[0].to, 910, 'T11 reference: $910');
  assert.equal((await call('/api/debts', 'POST', { name: 'X', balance: 5, interest_method: 'weekly' }, t)).status, 400);
});
test('#9: deferred interest is charged in full when a balance remains at the end of the promotion, or the comparison is blocked', () => {
  const DBm = require('../src/debt');
  const blocked = DBm.simulate([{ name: 'Store card', balance: 1200, apr: 26.99, minPayment: 40, promoApr: 0, promoEnds: '2027-05-01', promoType: 'deferred' }], 40, 'avalanche', { startYM: '2026-11' });
  assert.ok(blocked.empty, 'no built-up amount -> no projection'); assert.match(blocked.issues.map(i => i.question).join(' '), /deferred-interest promotion/);
  const r = DBm.simulate([{ name: 'Store card', balance: 1200, apr: 26.99, minPayment: 40, promoApr: 0, promoEnds: '2027-05-01', promoType: 'deferred', deferredAccrued: 100 }], 40, 'avalanche', { startYM: '2026-11' });
  const waived = DBm.simulate([{ name: 'Store card', balance: 1200, apr: 26.99, minPayment: 40, promoApr: 0, promoEnds: '2027-05-01' }], 40, 'avalanche', { startYM: '2026-11' });
  assert.equal(r.interestSeries[5], 0, 'nothing shows during the promotion'); assert.ok(r.interestSeries[6] - r.interestSeries[5] > 200, 'the built-up interest lands when it ends'); assert.ok(r.totalInterest > waived.totalInterest + 200, 'deferred costs far more than a waived promo');
  const paidOff = DBm.simulate([{ name: 'Store card', balance: 1200, apr: 26.99, minPayment: 250, promoApr: 0, promoEnds: '2027-05-01', promoType: 'deferred', deferredAccrued: 100 }], 250, 'avalanche', { startYM: '2026-11' });
  assert.equal(paidOff.totalInterest, 0, 'paid before the end: the deferred interest is waived');
});
test('#11: one safety policy - deficits block optional advice, stale data blocks statement-based dollar answers, unknown income is said', () => {
  const L = require('../src/learn'); const SAFETY = require('../src/safety');
  const base = { debts: [{ name: 'Visa', balance: 2000, apr: 25 }], saved: 0, emergencyMonths: 0, strategy: 'avalanche', cmp: { results: { avalanche: { order: ['Visa'] } } }, nextMove: { title: 'Close the monthly gap' }, spending: { spendingWithin2DaysOfPayday: 10, byCategoryMonthly: { Housing: 900 } }, incomeMonthly: 2000, dataAgeDays: 3, lastTxDate: '2026-11-25', retirement: { contribPct: 2, matchCapPct: 4, unusedMatchYear: 960, extraPerMonthForMatch: 80, safeToIncrease: true } };
  const deficit = { ...base, flowShortfall: 150, surplus: -150 };
  assert.ok(SAFETY.policy(deficit).deficit); assert.ok(!SAFETY.policy(base).deficit);
  const ret = L.coach('am I contributing enough to my 401k?', deficit).answer; assert.match(ret, /^Your plan is short \$150\.00 a month\. Covering that comes before anything optional\./); assert.match(ret, /cover essential bills first/);
  assert.doesNotMatch(L.coach('am I contributing enough to my 401k?', base).answer, /short/);
  const inv = L.coach('should I start investing in an index fund?', deficit); assert.equal(inv.intent, 'invest'); assert.match(inv.answer, /^Your plan is short/);
  const stale = { ...base, dataAgeDays: 200, lastTxDate: '2026-05-01' };
  const broke = L.coach('why am I always broke before payday?', stale); assert.equal(broke.blocked, 'stale'); assert.doesNotMatch(broke.answer, /\$900/, 'no dollar figure from old statements');
  assert.match(L.coach('I have an extra $300', stale).answer, /^Estimate only: Your newest statement ends 2026-05-01 \(200 days ago\)/);
  assert.match(L.coach('I have an extra $300', { ...base, incomeMonthly: null }).answer, /I do not know your income yet/);
  assert.doesNotMatch(L.coach('how long until I am debt-free?', stale).answer, /Estimate only/, 'debt math does not depend on statement age');
});
test('#11: the next best move covers the next paycheck shortfall before anything optional', () => {
  const T = require('../src/transform');
  const m = T.nextBestMove({ flowShortfall: 0, nextCashShort: 120, missing: [], saved: 0, debts: [], goals: [] }); assert.equal(m.id, 'cover_next'); assert.match(m.what, /\$120\.00 short/);
});
test('#12: achievements say whether they come from statements or from numbers you typed; deleting records earns nothing', async () => {
  const T = require('../src/transform');
  const self = T.achievements({ saved: 600, savingsVerified: null, goals: [], debts: [], monthlyNets: [], trackedDays: 0, streams: [], monthlySavings: [] }).find(a => a.key === 'save500');
  assert.equal(self.earned, true); assert.equal(self.basis, 'self-reported');
  const ver = T.achievements({ saved: 0, savingsVerified: 650, goals: [], debts: [], monthlyNets: [], trackedDays: 0, streams: [], monthlySavings: [] }).find(a => a.key === 'save500');
  assert.equal(ver.basis, 'verified', 'a savings account statement outranks a typed number');
  const t = await signup(); await call('/api/profile', 'POST', { key: 'emergency_saved', value: 150, provenance: 'verified' }, t);
  const g = (await call('/api/game', 'GET', null, t)).json; assert.ok(g.recent.some(e => /First \$100 saved \(from numbers you entered\)/.test(e.reason || '')));
});
test('#13: a bucket linked to a savings account cannot exceed that account; when money leaves, you are asked which bucket it came from', async () => {
  const t = await signup();
  await addMonth(t, stmt('9999', 2026, 10, 1000, [[3, 'Interest paid', 1]]).replace('Checking account', 'Savings account'), { newAccount: { name: 'Ally savings', type: 'savings', last4: '9999' } });
  const sav = (await call('/api/accounts', 'GET', null, t)).json.accounts.find(a => a.type === 'savings'); assert.equal(sav.balance, 1001);
  assert.equal((await call('/api/goals', 'POST', { name: 'Car', target: 3000, saved: 1200, account_id: sav.id }, t)).status, 400, 'more than the account holds');
  assert.equal((await call('/api/goals', 'POST', { name: 'Car', target: 3000, saved: 700, account_id: sav.id }, t)).status, 200);
  assert.equal((await call('/api/goals', 'POST', { name: 'Trip', target: 900, saved: 300, account_id: sav.id }, t)).status, 200);
  const st0 = (await call('/api/state', 'GET', null, t)).json; assert.equal(st0.savingsVerified, 1001); assert.equal(st0.bucketsOver, 0);
  await addMonth(t, stmt('9999', 2026, 11, 1001, [[5, 'Withdrawal to checking', -400]]).replace('Checking account', 'Savings account'), {}, 'nov-sav.txt');
  const st = (await call('/api/state', 'GET', null, t)).json; assert.equal(st.bucketsOver, 399, '1000 in buckets, 601 in the account');
  const q = (await call('/api/questions', 'GET', null, t)).json.questions.find(x => x.type === 'bucketdraw'); assert.ok(q); assert.match(q.text, /Which bucket did the \$399\.00 come out of/);
  const car = (await call('/api/goals', 'GET', null, t)).json.find(x => x.name === 'Car');
  await call('/api/questions/answer', 'POST', { id: q.id, value: String(car.id) }, t);
  assert.equal((await call('/api/goals', 'GET', null, t)).json.find(x => x.name === 'Car').saved, 301); assert.equal((await call('/api/state', 'GET', null, t)).json.bucketsOver, 0);
});
test('#14: the original starting point is kept; later-discovered debt is an auditable adjustment; a reset keeps history', async () => {
  const t = await signup();
  await call('/api/debts', 'POST', { name: 'Card A', balance: 1000, apr: 20, min_payment: 40, due_day: 5 }, t); await call('/api/x/dashboard', 'GET', null, t);
  await call('/api/debts', 'POST', { name: 'Old loan', balance: 8000, apr: 5, min_payment: 90, due_day: 12 }, t);
  const row = JSON.parse(db.prepare('SELECT json FROM baselines ORDER BY rowid DESC LIMIT 1').get().json);
  assert.equal(row.original.totalDebt, 1000, 'original kept as captured'); assert.equal(row.totalDebt, 9000, 'adjusted'); assert.deepEqual(row.discovered.map(d => d.name), ['Old loan']);
  assert.ok(!(await call('/api/x/briefing', 'GET', null, t)).json.declined.some(x => /Total debt up/.test(x)));
  await call('/api/x/baseline/reset', 'POST', {}, t); assert.equal(db.prepare("SELECT count(*) n FROM baseline_history WHERE reason='you reset it'").get().n >= 1, true, 'the old starting point is kept in history');
});
test('#15: weekly, every-2-weeks, twice-a-month, monthly, quarterly, yearly and one-time bills; set-asides are separate from bills due', () => {
  const PD = require('../src/payday');
  const r = PD.generatePlans({ frequency: 'monthly', anchor: '2026-12-01', expected: 5000, count: 4, bills: [
    { name: 'Daycare', amount: 50, frequency: 'weekly', dueDate: '2026-12-04' }, { name: 'Gym', amount: 20, frequency: 'biweekly', dueDate: '2026-12-10' },
    { name: 'Rent', amount: 600, dueDay: 5, dueDay2: 20, frequency: 'semimonthly' }, { name: 'Phone', amount: 80, dueDay: 12 },
    { name: 'Water', amount: 300, frequency: 'quarterly', dueMonth: 1, dueDay: 15 }, { name: 'Registration', amount: 240, frequency: 'yearly', dueMonth: 3, dueDay: 15 },
    { name: 'Passport', amount: 600, frequency: 'once', dueDate: '2027-03-01' }] });
  const dec = r.plans[0]; const due = n => dec.lines.filter(l => l.kind === 'bill' && l.name.startsWith(n)).map(l => l.due);
  assert.deepEqual(due('Daycare'), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']); assert.deepEqual(due('Gym'), ['2026-12-10', '2026-12-24']);
  assert.deepEqual(due('Rent'), ['2026-12-05', '2026-12-20']); assert.deepEqual(due('Phone'), ['2026-12-12']);
  const sink = n => dec.lines.find(l => l.kind === 'sinking' && l.bill === n);
  assert.equal(sink('Water').amount, 100, 'quarterly 300 -> 100 a month'); assert.equal(sink('Registration').amount, 20, 'yearly 240 -> 20 a month');
  assert.equal(sink('Passport').amount, 150, 'one-time 600 over the 4 paychecks before Mar 1'); assert.match(sink('Passport').name, /one-time, due Mar 1, 2027/);
  assert.ok(!dec.lines.some(l => l.kind === 'bill' && /Water|Registration|Passport/.test(l.name)), 'set-asides are never also taken as bills due');
  const jan = r.plans[1]; assert.deepEqual(jan.fromFunds.map(f => [f.name, f.due]), [['Water', '2027-01-15']], 'the quarterly bill is paid from its fund in January');
  assert.ok(PD.actionList(jan).some(a => /Pay Water \$300\.00 by 2027-01-15 from the money you set aside/.test(a)));
  const mar = r.plans[3]; assert.equal(mar.lines.find(l => l.bill === 'Passport').amount, 150); assert.ok(mar.fromFunds.some(f => f.name === 'Passport'));
  assert.equal(PD.monthlyOf({ amount: 600, frequency: 'once' }), 0, 'one-time bills are not a monthly cost');
});
test('#15: the bill API validates schedules', async () => {
  const t = await signup();
  assert.equal((await call('/api/bills', 'POST', { name: 'X', amount: 50, frequency: 'weekly' }, t)).status, 400, 'weekly needs a date');
  assert.equal((await call('/api/bills', 'POST', { name: 'X', amount: 50, frequency: 'semimonthly', due_day: 5 }, t)).status, 400, 'needs both days');
  assert.equal((await call('/api/bills', 'POST', { name: 'X', amount: 50, frequency: 'once', due_date: '2027-03-01' }, t)).status, 200);
  assert.equal((await call('/api/bills', 'POST', { name: 'Y', amount: 50, frequency: 'fortnightly' }, t)).status, 400);
});
test('#16 (T18): approved plan versions, item states, past-due carried forward, bank rows matched once', async () => {
  const t = await signup(); const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const due = day(-10);
  await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 2000, next_payday: day(-14) });
  await call('/api/bills', 'POST', { name: 'Rent', amount: 1200, due_day: Number(due.slice(8, 10)) }, t);
  let pd = (await call('/api/payday', 'GET', null, t)).json; const p0 = pd.plans[0]; assert.equal(p0.payDate, day(-14)); assert.equal(p0.approval.status, 'proposed');
  const ap = (await call('/api/payday/approve', 'POST', { date: p0.payDate }, t)).json; assert.equal(ap.version, 1);
  pd = (await call('/api/payday', 'GET', null, t)).json; let rent = pd.plans[0].approval.actions.find(x => x.name === 'Rent');
  assert.equal(rent.status, 'missed', 'the due date passed and it was never marked paid');
  assert.equal(pd.plans[1].lines.find(l => l.kind === 'arrears').amount, 1200, 'missed rent is carried to the next paycheck');
  const part = (await call('/api/payday/action', 'POST', { id: rent.id, status: 'partial', amount: 600 }, t)).json; assert.equal(part.status, 'partial');
  pd = (await call('/api/payday', 'GET', null, t)).json; const arr = pd.plans[1].lines.find(l => l.kind === 'arrears'); assert.equal(arr.amount, 600); assert.match(arr.name, /^Past due: Rent \(was due/);
  assert.equal(pd.plans[0].lines.filter(l => l.kind === 'arrears').length, 0, 'never planned twice in its own paycheck');
  assert.equal((await call('/api/payday/approve', 'POST', { date: pd.plans[1].payDate }, t)).json.version, 1);
  // the bank statement shows the $600 you already marked: it confirms it, it is not added again
  const d9 = day(-9);
  await addMonth(t, stmt('1111', Number(d9.slice(0, 4)), Number(d9.slice(5, 7)), 3000, [[Number(d9.slice(8, 10)), 'Rent Payment Landlord', -600]]));
  pd = (await call('/api/payday', 'GET', null, t)).json; rent = pd.plans[0].approval.actions.find(x => x.name === 'Rent');
  assert.equal(rent.paid, 600); assert.equal(rent.matched, true); assert.match(rent.note, /your payment confirmed/);
  const arrAct = pd.plans[1].approval.actions.find(x => x.kind === 'arrears'); assert.equal(arrAct.status, 'approved', 'the confirming row did not pay the past-due line');
  // a later payment of the rest pays the past-due line - and the original rent is then fully paid
  const d0 = day(0); await addMonth(t, stmt('1111', Number(d0.slice(0, 4)), Number(d0.slice(5, 7)), 2400, [[Number(d0.slice(8, 10)), 'Rent Payment Landlord', -600]]), {}, 'later.txt');
  pd = (await call('/api/payday', 'GET', null, t)).json;
  assert.equal(pd.plans[1].approval.actions.find(x => x.kind === 'arrears').status, 'paid'); assert.equal(pd.plans[0].approval.actions.find(x => x.name === 'Rent').status, 'paid');
  // approving again makes version 2 and replaces version 1 (what was paid carries over)
  const v2 = (await call('/api/payday/approve', 'POST', { date: pd.plans[1].payDate }, t)).json; assert.equal(v2.version, 2);
  assert.equal(db.prepare("SELECT count(*) n FROM plan_versions WHERE pay_date=? AND status='superseded'").get(pd.plans[1].payDate).n, 1);
  assert.equal((await call('/api/payday/action', 'POST', { id: arrAct.id, status: 'paid' }, t)).status, 400, 'items of a replaced version cannot be marked');
});
test('#5: fees, interest, refunds and cash advances are kept apart; a card statement with no matching debt creates one from what it shows', async () => {
  const t = await signup();
  const text = 'Example Bank Visa\nMinimum Payment Due: $25.00\nPrevious Balance $1,200.50\nNew Balance $1,348.27\nOpening/Closing Date 09/18/26 - 10/17/26\n09/20 SHELL OIL 123 45.10\n10/02 PAYMENT - THANK YOU (150.00)\n10/05 AMAZON RETURN -20.00\n10/10 LATE FEE 39.00\n10/17 INTEREST CHARGE ON PURCHASES 18.67\n10/11 CASH ADVANCE ATM 200.00\n10/12 NETFLIX.COM 15.00\n';
  const r = await addMonth(t, text, { newAccount: { name: 'Example Visa', type: 'credit card' } }); assert.equal(r.added, 7);
  const st = (await call('/api/state', 'GET', null, t)).json; const cats = st.categoryMonthlyAvg;
  assert.equal(cats['Fees & interest'], 57.67); assert.equal(cats['Cash advance'], undefined, 'borrowed cash is not spending'); assert.equal(cats.Refund, undefined);
  const d = (await call('/api/debts', 'GET', null, t)).json; assert.equal(d.length, 1); assert.equal(d[0].balance, 1348.27); assert.equal(d[0].balance_date, '2026-10-17'); assert.equal(d[0].apr, null, 'no APR on the statement -> none invented');
});

// ---------------- G9: privacy, retention, restore, accounts, AI guard, server mode ----------------
test('extra: pending rows in a CSV export are left out and counted, so a later posted copy is not doubled', async () => {
  const t = await signup();
  const csv = 'Date,Description,Amount,Status\n10/01/2026,Kroger,-40.00,Posted\n10/02/2026,Shell Oil,-30.00,Pending\n10/03/2026,PENDING Target,-25.00,\n';
  const pv = (await call('/api/import/preview', 'POST', { name: 'x.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv' }, t)).json;
  assert.equal(pv.transactions.length, 1); assert.equal(pv.transactions[0].description, 'Kroger');
  // changed in Phase 1 (P1-14): pending rows are kept apart as holds instead of being dropped
  assert.ok((pv.warnings || []).some(w => /2 pending rows were kept apart as pending holds/.test(w)), JSON.stringify(pv.warnings));
});
test('extra: a profile holding sample data refuses real statements by every route', async () => {
  const t = await signup(); assert.equal((await call('/api/demo', 'POST', {}, t)).status, 200);
  const text = stmt('1111', 2026, 10, 100, [[2, 'Kroger', -10]]); const data = Buffer.from(text).toString('base64');
  for (const [route, b] of [['/api/upload', { name: 'real.txt', data, mime: 'text/plain' }], ['/api/paste', { text }], ['/api/import/commit', { name: 'r.txt', text, transactions: [] }]]) {
    const r = await call(route, 'POST', b, t); assert.equal(r.status, 409, route); assert.match(r.json.error, /sample data/);
  }
  await call('/api/demo', 'DELETE', null, t); assert.equal((await call('/api/upload', 'POST', { name: 'real.txt', data, mime: 'text/plain' }, t)).status, 200, 'allowed once cleared');
});
test('extra: stored original files can be deleted one at a time or all at once; the saved transactions stay', async () => {
  const t = await signup(); const up = n => call('/api/upload', 'POST', { name: n + '.txt', data: Buffer.from(stmt('1111', 2026, n, 100, [[2, 'Kroger ' + n, -10]])).toString('base64'), mime: 'text/plain' }, t);
  assert.equal((await up(9)).status, 200); assert.equal((await up(10)).status, 200);
  const docs = (await call('/api/documents', 'GET', null, t)).json; assert.equal(docs.length, 2); assert.ok(docs.every(d => d.bytes > 0));
  assert.equal((await call('/api/documents/' + docs[0].id, 'DELETE', null, t)).status, 200);
  assert.equal((await call('/api/documents/999999', 'DELETE', null, t)).status, 404);
  const other = await signup(); assert.equal((await call('/api/documents/' + docs[1].id, 'DELETE', null, other)).status, 404, 'another profile cannot touch it');
  assert.equal((await call('/api/documents/originals', 'DELETE', null, t)).json.deleted, 1);
  assert.ok((await call('/api/documents', 'GET', null, t)).json.every(d => !d.bytes));
  assert.equal((await call('/api/transactions', 'GET', null, t)).json.length, 2, 'transactions kept');
});
test('extra: a debit card marked "same account as" checking files its rows under checking', async () => {
  const t = await signup(); const chk = (await call('/api/accounts', 'GET', null, t)).json.accounts[0];
  const card = (await call('/api/accounts', 'POST', { name: 'Debit card', type: 'debit card', last4: '9999' }, t)).json;
  const cid = card.id || (card.account && card.account.id) || (await call('/api/accounts', 'GET', null, t)).json.accounts.find(a => a.type === 'debit card').id;
  assert.equal((await call('/api/accounts/' + cid, 'PUT', { alias_of: cid }, t)).status, 400, 'not itself');
  assert.equal((await call('/api/accounts/' + cid, 'PUT', { alias_of: chk.id }, t)).status, 200);
  await addMonth(t, stmt('9999', 2026, 10, 100, [[3, 'Kroger', -10]]), { accountId: cid });
  const tx = (await call('/api/transactions', 'GET', null, t)).json; assert.equal(tx.length, 1); assert.equal(tx[0].account_id, chk.id);
  const up = await call('/api/upload', 'POST', { name: 'nov.txt', data: Buffer.from(stmt('9999', 2026, 11, 90, [[3, 'Shell Oil', -20]])).toString('base64'), mime: 'text/plain' }, t); assert.equal(up.status, 200, JSON.stringify(up.json));
  const tx2 = (await call('/api/transactions', 'GET', null, t)).json; assert.equal(tx2.length, 2); assert.ok(tx2.every(x => x.account_id === chk.id), 'found by the card number, filed under checking');
});
test('extra: a backup from a newer version is refused and nothing changes', async () => {
  const t = await signup(); await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json; assert.equal(ex.version, 3);
  const r = await call('/api/import', 'POST', { data: { ...ex, version: 99, bills: [] } }, t); assert.equal(r.status, 400); assert.match(r.json.error, /newer version/);
  assert.equal((await call('/api/bills', 'GET', null, t)).json.length, 1);
});
test('extra: an AI request that hangs is cut off with a plain message; a burst is rate limited', async () => {
  const { askClaude } = require('../src/server'); const real = globalThis.fetch; process.env.VAULT_AI_TIMEOUT_MS = '50';
  globalThis.fetch = (u, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; no(e); }));
  try {
    const r = await askClaude('test-key', 'sys', 'hello'); assert.match(r.error, /did not answer/);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: 'ok' }] }) });
    let limited = 0; for (let i = 0; i < 25; i++) if ((await askClaude('test-key', 'sys', 'x')).error) limited++;
    assert.ok(limited >= 5, 'at most 20 an hour');
  } finally { globalThis.fetch = real; delete process.env.VAULT_AI_TIMEOUT_MS; }
});
test('extra: the unencrypted computer (server) version refuses to start unless explicitly allowed', () => {
  const { spawnSync } = require('node:child_process'); const env = { ...process.env }; delete env.VAULT_ALLOW_PLAINTEXT_SERVER;
  const r = spawnSync(process.execPath, [require('node:path').join(__dirname, '..', 'src', 'server.js')], { env, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 1); assert.match(r.stdout, /switched off/); assert.match(r.stdout, /encrypted browser edition/);
});
test('extra (B14): the payday headline states everything left after bills, essentials and minimums, not just extra debt + buffer', async () => {
  const t = await signup(); await prof(t, { pay_schedule: 'biweekly', paycheck_amount: 2400, next_payday: today(), emergency_saved: 0 }); // enough slack that some money is left for extra debt on any calendar date
  for (const [name, amount, due_day] of [['Rent', 1100, 1], ['Phone', 85, 9], ['Internet', 60, 12]]) await call('/api/bills', 'POST', { name, amount, due_day }, t);
  await call('/api/debts', 'POST', { name: 'Credit Card A', balance: 3000, apr: 24.99, min_payment: 125, due_day: 15 }, t);
  const pl = (await call('/api/payday', 'GET', null, t)).json.plans[0]; const head = pl.actions.find(a => /^After your bills/.test(a));
  assert.ok(head, JSON.stringify(pl.actions.slice(0, 3)));
  const left = Math.round((pl.income - pl.mustHaveTotal) * 100) / 100; const lines = pl.lines.filter(l => !['bill', 'min', 'essential', 'sinking', 'arrears'].includes(l.kind)).reduce((s, l) => s + l.amount, 0);
  assert.ok(head.includes('$' + left.toFixed(2) + ' left from this paycheck'), head);
  assert.ok(Math.abs(left - lines - (pl.unallocated || 0)) < 0.02, 'the headline equals the lines after the must-haves');
});
test('extra: a backup made before accounts existed (version 2, no account columns) restores, and every row gets an account', async () => {
  const t = await signup(); await addMonth(t, stmt('1111', 2026, 10, 100, [[2, 'Kroger', -10], [3, 'Shell Oil', -20]])); await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json; const old = { ...ex, version: 2, transactions: ex.transactions.map(({ account_id, pair_id, xfer, ...r }) => r), bills: ex.bills.map(({ paid_from_account_id, frequency, ...r }) => r) }; delete old.accounts; delete old.statements;
  const t2 = await signup(); const r = await call('/api/import', 'POST', { data: old }, t2); assert.equal(r.status, 200, JSON.stringify(r.json));
  const tx = (await call('/api/transactions', 'GET', null, t2)).json; assert.equal(tx.length, 2); assert.ok(tx.every(x => x.account_id != null));
  assert.equal((await call('/api/bills', 'GET', null, t2)).json[0].frequency, 'monthly');
});
test('P3 #27: a request over 25 MB gets a plain "too large" answer instead of a dropped connection; unreadable JSON is a 400', async () => {
  const t = await signup(); const big = 'x'.repeat(26e6);
  const r = await fetch(base + '/api/paste', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ text: big }) });
  assert.equal(r.status, 413); assert.match((await r.json()).error, /over 25 MB/);
  const r2 = await fetch(base + '/api/bills', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: '{not json' }); assert.equal(r2.status, 400);
  assert.equal((await call('/api/state', 'GET', null, t)).status, 200, 'the server keeps working');
});
test('#18: a damaged backup is refused whole - nothing is replaced', async () => {
  const t = await signup(); await addMonth(t, stmt('1111', 2026, 10, 100, [[2, 'Kroger', -10]])); await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json;
  for (const bad of [{ ...ex, transactions: [...ex.transactions, { date: 'yesterday', amount: 5, description: 'x' }] }, { ...ex, accounts: [{ id: { x: 1 }, name: 'A' }] }, { ...ex, bills: [{ name: 'B', amount: 'lots' }] }, { vault: 'nope' }]) {
    const r = await call('/api/import', 'POST', { data: bad }, t); assert.equal(r.status, 400, JSON.stringify(r.json));
  }
  assert.equal((await call('/api/transactions', 'GET', null, t)).json.length, 1); assert.equal((await call('/api/bills', 'GET', null, t)).json.length, 1);
});
test('P3 #25: a new person with no deposits is asked for income, not told it was estimated from deposits', async () => {
  const t = await signup(); const st = (await call('/api/state', 'GET', null, t)).json;
  assert.ok(st.missingPrompts.some(x => /No paychecks uploaded yet/.test(x))); assert.ok(!st.missingPrompts.some(x => /estimated it from deposits/.test(x)));
});
test('P3 #26: restoring a backup never creates two profiles with the same name', async () => {
  const name = 'Same Name ' + Date.now(); const a = (await call('/api/signup', 'POST', { name, password: 'phase-zero-password' })).json.token;
  const ex = (await call('/api/export', 'GET', null, a)).json; const b = await signup(); const bName = (await call('/api/me', 'GET', null, b)).json;
  assert.equal((await call('/api/import', 'POST', { data: ex }, b)).status, 200);
  const names = (await call('/api/profiles')).json.map(p => p.name); assert.equal(names.filter(n => n === name).length, 1, JSON.stringify(bName).slice(0, 80));
});
test('rollback safety: data is stamped with its schema version, and data from a newer version is refused, not misread', () => {
  const fresh = D.open(':memory:'); assert.equal(D.schemaVersionOf(fresh), D.SCHEMA_VERSION);
  const newer = D.open(':memory:'); newer.exec(`PRAGMA user_version = ${D.SCHEMA_VERSION + 1}`);
  assert.throws(() => D.schema(newer), e => e.code === 'NEWER_SCHEMA' && /newer version of the Vault/.test(e.message));
  const old = D.open(':memory:'); old.exec('PRAGMA user_version = 0'); assert.doesNotThrow(() => D.schema(old)); assert.equal(D.schemaVersionOf(old), D.SCHEMA_VERSION, 'older data is upgraded');
});
test('rollback safety: backups carry a marker that older builds refuse; this build restores both old and new markers', async () => {
  const t = await signup(); await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }, t);
  const ex = (await call('/api/export', 'GET', null, t)).json; assert.equal(ex.vault, 'export-v3');
  const t2 = await signup(); assert.equal((await call('/api/import', 'POST', { data: ex }, t2)).status, 200);
  const t3 = await signup(); assert.equal((await call('/api/import', 'POST', { data: { ...ex, vault: 'export', version: 2 } }, t3)).status, 200, 'an older backup still restores');
});
