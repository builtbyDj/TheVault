// Phase 6: verified outcomes, 7-stage path, monthly review with relapse signals, decision journal (predicted vs actual),
// life timeline and the operating manual. Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const O = require('../src/outcomes');

test('P6-01: only statement or document balances count as verified progress; typed changes are self-reported; a debt found later is not progress', () => {
  const r = O.outcomes({ today: '2027-03-15', debts: [{ id: 1, name: 'Visa' }, { id: 2, name: 'Auto' }, { id: 3, name: 'Found later' }],
    fieldLog: [{ entity: 'debt', entity_id: 1, field: 'balance', value: '1000', as_of: '2027-01-05', source: 'card statement' }, { entity: 'debt', entity_id: 1, field: 'balance', value: '700', as_of: '2027-03-05', source: 'card statement' },
      { entity: 'debt', entity_id: 2, field: 'balance', value: '9000', as_of: '2027-01-01', source: 'you' }, { entity: 'debt', entity_id: 2, field: 'balance', value: '8000', as_of: '2027-03-01', source: 'you' },
      { entity: 'debt', entity_id: 3, field: 'balance', value: '500', as_of: '2027-03-01', source: 'credit report' }],
    savings: { verified: [{ date: '2027-01-31', balance: 200 }, { date: '2027-02-28', balance: 450 }] },
    txs: [{ date: '2027-01-10', description: 'OVERDRAFT FEE', amount: -35 }, { date: '2027-02-03', description: 'Late fee - Visa', amount: -29 }, { date: '2027-01-15', description: 'Pay', amount: 2000 }, { date: '2027-02-15', description: 'Pay', amount: 2000 }, { date: '2027-01-20', description: 'Rent', amount: -1500 }, { date: '2027-02-20', description: 'Rent', amount: -2100 }],
    actions: [{ kind: 'bill', due: '2027-02-01', status: 'paid' }, { kind: 'min', due: '2027-02-10', status: 'missed' }, { kind: 'bill', due: '2027-03-01', status: 'paid' }, { kind: 'bill', due: '2027-04-01', status: 'planned' }],
    paychecks: [{ actual: 1480, expected: 1500 }, { actual: 1500, expected: 1500 }], goals: [{ name: 'Trip', saved: 300, target: 1200 }] });
  assert.equal(r.verified.principalReduction.amount, 300); assert.equal(r.selfReported.principalReduction, 1000); assert.equal(r.verified.principalReduction.detail.length, 1, 'the debt found later is not counted');
  assert.equal(r.verified.emergencySavings.change, 250); assert.equal(r.verified.missedBills, 1); assert.deepEqual(r.verified.planCompletion, { paid: 2, partial: 0, missed: 1, pct: 67 });
  assert.equal(r.verified.overdraftFees.total, 35); assert.equal(r.verified.lateFees.count, 1); assert.equal(r.verified.forecastError.averageMiss, 10);
  assert.equal(r.verified.cashFlowStability.negativeMonths, 1); assert.equal(r.selfReported.goalProgress[0].pct, 25);
});
const base = { shortfall: 0, overdue: 0, cashNegative: false, incomeKnown: true, billsOnFile: true, dataAgeDays: 10, approvedPlanRecent: true, saved: 1500, missed60: 0, highAprDebt: 0, essentials: 2000, retirement: { contribPct: 5, matchCapPct: 5 }, nonMortgageDebt: 0, investing: null, passiveIncome: null, monthlyExpenses: 2500 };
test('P6-03 7-stage path: each stage from the records, with the reason and the next step; unknowns stay unknown', () => {
  assert.equal(O.stages({ ...base, shortfall: 120 }).name, 'Survival'); assert.match(O.stages({ ...base, shortfall: 120 }).next[0], /No monthly shortfall/);
  assert.equal(O.stages({ ...base, approvedPlanRecent: false }).name, 'Control');
  assert.equal(O.stages({ ...base, saved: 400 }).name, 'Stability'); assert.equal(O.stages({ ...base, saved: 400, starterTarget: 300 }).stage > 3, true, 'your own starter target is used');
  assert.equal(O.stages({ ...base, highAprDebt: 2500 }).name, 'Recovery');
  assert.equal(O.stages(base).name, 'Growth', '1,500 saved is under 3 months of 2,000');
  const w = O.stages({ ...base, saved: 13000 }); assert.equal(w.name, 'Wealth'); assert.ok(w.unknown.includes('Investing regularly (your answer)'));
  assert.equal(O.stages({ ...base, saved: 13000, investing: true, passiveIncome: 3000 }).name, 'Independence');
  assert.equal(O.stages(base).path.length, 7); assert.match(O.stages(base).note, /common guidelines/);
});
test('P6-03 monthly review: better and worse with numbers, relapse signals, movement on the path', () => {
  const prev = { spending: 2000, net: 100, lateFees: 0, overdraftFees: 0, missed: 0, verifiedDebt: 3000, verifiedSavings: 200, categories: { Dining: 120, Shopping: 100 } };
  const cur = { spending: 1900, net: 250, lateFees: 29, overdraftFees: 0, missed: 1, verifiedDebt: 2700, verifiedSavings: 300, categories: { Dining: 260, Shopping: 90 } };
  const r = O.review({ month: '2027-03', cur, prev, baseline: { totalDebt: 3500, savings: 0 }, experiments: [{ name: 'Cook at home', status: 'kept', baseline: 250, metricCategory: 'Dining' }], stage: { stage: 3, name: 'Stability' }, prevStage: 2 });
  assert.ok(r.better.some(b => /Debt \(verified\): \$3,000\.00 to \$2,700\.00/.test(b))); assert.ok(r.worse.some(w => /Late fees/.test(w))); assert.ok(r.worse.some(w => /Dining up/.test(w)));
  assert.equal(r.relapse.length, 2); assert.match(r.relapse[0], /missed this month after a month with none/); assert.match(r.relapse[1], /Cook at home/);
  assert.equal(r.stage.moved, 'up'); assert.ok(r.sinceStart.length === 2); assert.ok(!/fail|bad|lazy/i.test(JSON.stringify(r)), 'no shaming words');
});

// ---------------- API ----------------
const D = require('../src/db'); const { createApp } = require('../src/server');
let baseUrl, srv, db;
const mk = t => async (p, m = 'GET', b) => { const r = await fetch(baseUrl + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
let n = 0; const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); baseUrl = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const setup = async () => { const t = (await mk()('/api/signup', 'POST', { name: 'Phase six ' + (++n), password: 'phase-six-password' })).json.token; const c = mk(t);
  for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', day(3)]]) await c('/api/profile', 'POST', { key, value, provenance: 'verified' });
  await c('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: 1 }); await c('/api/bills', 'POST', { name: 'Other', amount: 1600, due_day: 10 }); return c; };

test('P6-03 API: the path is reassessed and recorded monthly; the review and the operating manual come from the records', async () => {
  const c = await setup(); const p = (await c('/api/path')).json; assert.equal(p.name, 'Control', 'no approved plan yet'); assert.equal(p.history.length, 1); assert.equal(p.history[0].stage, 2);
  const r = (await c('/api/review')).json; assert.equal(r.path.name, 'Control'); assert.ok(r.text);
  const mn = (await c('/api/manual')).json; assert.equal(mn.sections.length, 7); assert.match(mn.markdown, /# My Personal Financial Operating Manual/); assert.match(mn.markdown, /Free each month: \$370\.00/);
  const o = (await c('/api/outcomes')).json; assert.equal(o.verified.principalReduction.amount, 0); assert.match(o.notes[0], /never counted as progress/);
});
test('P6-02 / FLI-T14: the journal keeps predicted and actual apart; the timeline joins decisions, life changes and milestones', async () => {
  const c = await setup(); const sv = (await c('/api/scenarios', 'POST', { type: 'vacation', name: 'Beach trip', inputs: { total: 900 } })).json; await c('/api/scenarios/' + sv.id + '/approve', 'POST', {});
  const ch = (await c('/api/changes', 'POST', { type: 'new_subscription', input: { name: 'Gym', amount: 30, frequency: 'monthly', effectiveDate: day(0) } })).json; await c(`/api/changes/${ch.id}/confirm`, 'POST', {});
  let tl = (await c('/api/journal')).json.timeline; assert.ok(tl.some(i => i.kind === 'decision (simulated)' && i.title === 'Beach trip')); assert.ok(tl.some(i => i.kind === 'life change' && i.predicted && i.predicted.freeMonthly === 340));
  const j = (await c('/api/journal', 'POST', { title: 'Joined the gym', ref: { kind: 'change', id: ch.id } })).json; assert.ok(j.id);
  tl = (await c('/api/journal')).json.timeline; const e = tl.find(i => i.id === j.id); assert.equal(e.predicted.freeMonthly, 340); assert.equal(e.actual, null, 'no actual until reviewed');
  await c('/api/bills', 'POST', { name: 'Parking', amount: 40, due_day: 5 });
  const rv = (await c(`/api/journal/${j.id}/review`, 'POST', { note: 'Parking came up too' })).json; assert.equal(rv.predicted.freeMonthly, 340); assert.equal(rv.actual.freeMonthly, 300); assert.ok(rv.compare.some(x => x.what === 'freeMonthly' && x.predicted === 340 && x.actual === 300));
  assert.equal((await c('/api/journal', 'POST', { title: '' })).status, 400);
  const exp = (await c('/api/export')).json; assert.equal(exp.decisions.length, 1); assert.ok(exp.stage_history.length >= 0);
});

// ---------------- audit re-check: remaining gaps closed in Phase 6 ----------------
test('AUD-D07: loan proceeds, investment sales and reimbursements are told apart from other deposits and never counted as income', () => {
  const P = require('../src/parse'); const c = d => P.categorize({ type: 'Deposit', description: d });
  assert.equal(c('LENDING CO LOAN PROCEEDS'), 'Loan proceeds'); assert.equal(c('ROBINHOOD SECURITIES'), 'Investment transfer'); assert.equal(c('EMPLOYER EXPENSE REIMBURSEMENT'), 'Reimbursement'); assert.equal(c('ACME CORP PAYROLL'), 'Income'); assert.equal(c('VENMO FROM SAM'), 'Other deposit');
});
test('AUD-D13: yearly renewals and trials that turned into charges are found', () => {
  const B = require('../src/brain'); const fakeDb = { prepare: () => ({ all: () => [] }) };
  const txs = [{ date: '2026-01-10', description: 'CLOUDSTORE ANNUAL', amount: -99, category: 'Other' }, { date: '2027-01-09', description: 'CLOUDSTORE ANNUAL', amount: -99, category: 'Other' },
    { date: '2027-02-01', description: 'STREAMLY TRIAL', amount: -1, category: 'Other' }, { date: '2027-02-08', description: 'STREAMLY TRIAL', amount: -15.99, category: 'Other' }];
  const r = B.subscriptions(fakeDb, 1, txs, [], 13); assert.equal(r.yearly.length, 1); assert.equal(r.yearly[0].amount, 99); assert.equal(r.trials.length, 1); assert.equal(r.trials[0].then, 15.99);
});
test('AUD-L13: the next-step ladder uses your own starter-fund and emergency targets when you set them', () => {
  const TR = require('../src/transform'); const c = { payday: null, flowShortfall: 0, nextCashShort: 0, missing: [], saved: 600, surplus: 300, debts: [], emergencyMonths: 1, retirement: null };
  assert.match(TR.nextBestMove(c).title, /\$1,000\.00 starter fund|\$1,000 starter fund/); assert.equal(TR.nextBestMove({ ...c, starterTarget: 500 }).id, 'grow_fund');
  assert.match(TR.nextBestMove({ ...c, starterTarget: 500, emergencyTargetMonths: 2 }).title, /2 months/);
});
test('AUD-B10 API: optional budget rollover carries last month\'s unused budget into the budgets you set', async () => {
  const c = await setup(); const ym = d => d.slice(0, 7); const prev = new Date(); prev.setUTCDate(1); prev.setUTCMonth(prev.getUTCMonth() - 1); const pm = prev.toISOString().slice(0, 10);
  const acct = (await c('/api/accounts')).json.accounts[0]; assert.equal((await c('/api/transactions/manual', 'POST', { accountId: acct.id, date: pm.slice(0, 8) + '05', description: 'Grocer', amount: -150, category: 'Groceries' })).status, 200);
  await c('/api/budgets', 'POST', { category: 'Groceries', amount: 200 });
  let b = (await c('/api/budget?month=' + ym(new Date().toISOString().slice(0, 10)))).json; assert.equal(b.rows.find(r => r.category === 'Groceries').budget, 200);
  await c('/api/profile', 'POST', { key: 'budget_rollover', value: 'yes', provenance: 'verified' });
  b = (await c('/api/budget?month=' + ym(new Date().toISOString().slice(0, 10)))).json; const g = b.rows.find(r => r.category === 'Groceries'); assert.equal(g.carryIn, 50); assert.equal(g.budget, 250);
});
