'use strict';
// Re-engineering Phase 3 acceptance tests: the financial picture as the one source (RE-16), behaviour analyses - overdraft use,
// short-term borrowing, saving and taking it back out (RE-19, AT-10), irregular obligations (RE-15 extended), evidence thresholds
// for Financial DNA (INV-9), root causes on the picture, and Coach claims checked by meaning (RE-23). Synthetic replica
// statements only; expected figures from the replica's own lists. Developer tests: not held-out, not independent verification.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const { HAND } = require('./replica-hand'); const D = require('../src/db'); const { createApp } = require('../src/server');
const BH = require('../src/behaviour'); const OBL = require('../src/obligations'); const DNA = require('../src/dna'); const C2 = require('../src/coach2');
const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Phase3 person ' + (++n), password: 'phase3-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  const up = (name, text) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text }); return { c, uid, up }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
async function load(Pp, files) { const res = []; for (const [name, text] of files) res.push({ name, text, r: await Pp.up(name, text) });
  const pending = res.filter(x => x.r.status === 409 && x.r.j.docId).map(x => ({ docId: x.r.j.docId, text: x.text })); if (!pending.length) return res;
  const plan = (await Pp.c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(p => [p.docId, p.text]));
  const groups = plan.groups.map(g => ({ files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), confirmedSame: !!g.needsConfirmation, accountId: g.existing && g.existing.confidence === 'high' ? g.existing.id : null, newAccount: g.existing && g.existing.confidence === 'high' ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }));
  const conf = (await Pp.c('/api/upload/confirm', 'POST', { groups })).j; assert.ok(conf.results.every(x => x.status === 'filed'), JSON.stringify(conf.results)); return res; }
const HS = R.household(), CS = R.caseSet();
const HFILES = () => [...HS.checking.map((t, i) => ['h-checking-' + i + '.txt', t]), ...HS.wallet.map((t, i) => ['h-wallet-' + i + '.txt', t]), ...HS.cardA.map((t, i) => ['h-card-a-' + i + '.txt', t]), ...HS.cardB.map((t, i) => ['h-card-b-' + i + '.txt', t])];
async function confirmed(Pp) { await load(Pp, HFILES()); const rc = (await Pp.c('/api/reconcile')).j; for (const m of rc.mentioned) await Pp.c('/api/reconcile/mentioned', 'POST', { key: m.key, confirm: true });
  const ob = (await Pp.c('/api/obligations')).j; await Pp.c('/api/obligations/confirm', 'POST', { confirm: ob.proposals.map(p => ({ key: p.key })) }); return (await Pp.c('/api/picture')).j; }

test('P3-01 one source: Payday essentials, Financial DNA, the budget categories and the summary all read the same picture figures (RE-16)', async () => {
  const Pp = await person(); const pc = await confirmed(Pp); const st = (await Pp.c('/api/state')).j; const dna = (await Pp.c('/api/dna')).j; const pay = (await Pp.c('/api/payday')).j;
  // essentials: hand-computed groceries and fuel per month (cash only; card purchases are paid through the card minimum)
  const groceries = r2(sum(R.H.groceries.map(x => x[1])) / 3), gas = r2(sum(R.H.gas.map(x => x[1])) / 3);
  assert.equal(pc.spending.essentials.Groceries, groceries); assert.equal(pc.spending.essentials.Gas, gas);
  assert.equal(pc.essentialsMonthly, r2(pc.obligations.billsMonthly + pc.obligations.debtMinimums + pc.spending.essentialsMonthly)); assert.equal(st.essentials, pc.essentialsMonthly, 'the summary uses the picture\'s essentials');
  assert.deepEqual(st.categoryMonthlyAvg, pc.spending.purchasesByCategory, 'budgets and trends use the picture\'s categories');
  // Payday's grocery and fuel lines are the picture's monthly figures per biweekly paycheck (x 12 / 26)
  const line = nm => pay.plans[0].lines.find(l => l.kind === 'essential' && l.name === nm); assert.equal(line('Groceries').needed, r2(groceries * 12 / 26)); assert.equal(line('Gas').needed, r2(gas * 12 / 26));
  assert.ok(!pay.plans[0].lines.some(l => l.kind === 'essential' && /Utilities|Phone|Insurance/.test(l.name)), 'bills already on file are not counted again as essentials');
  // Financial DNA: income, months and the income analysis are the picture's
  const inc = (dna.profiles, (await Pp.c('/api/dna')).j); assert.equal(inc.monthsCovered, 3);
  const an = (await Pp.c('/api/intake/analyses')).j; const ai = an.analyses.find(x => x.key === 'income'); assert.equal(ai.value.monthlyAverage, HAND.incomeMonthly, 'the income analysis is the pay-schedule income');
  const res = an.analyses.find(x => x.key === 'resilience'); assert.ok(res.status === 'ok'); const dctx = (await Pp.c('/api/dna')).j; assert.ok(dctx.mri.scores.length === 8);
});

test('P3-02 overdraft use from statement balances: negative days, episodes, what ended them; opposite: never below zero -> not seen (RE-19, AT-10)', () => {
  const ST = require('../src/statement'); let id = 0; const txs = [], st = [];
  const add = (acc, texts) => texts.forEach(t => { const r = ST.readStatement(t, 'x.txt'); st.push({ account_id: acc, period_start: r.period.start, period_end: r.period.end, opening: r.beginning, closing: r.ending }); r.transactions.forEach(x => txs.push({ id: ++id, account_id: acc, date: x.date, amount: x.amount, description: x.description, category: /payroll/i.test(x.description) && x.amount > 0 ? 'Income' : 'Other' })); });
  add(1, CS.checking); const pays = txs.filter(t => t.category === 'Income').map(t => t.date);
  const o = BH.overdraft({ txs, accounts: [{ id: 1, type: 'checking' }], statements: st, cashIds: new Set([1]), payDates: pays });
  assert.equal(o.status, 'seen'); assert.equal(o.pattern, 'repeating'); assert.equal(o.value.episodes, 3, 'one overdraft that runs across two statements is one episode'); assert.equal(o.value.deepest, -178.8); assert.equal(o.value.endedByPaycheck, 2);
  assert.deepEqual(o.value.monthEndNegative.map(x => x.balance), [-178.8, -61.4], 'AT-10: a negative month-end is overdraft use'); assert.match(o.text, /Overdraft used/);
  // opposite: a statement that never goes below zero (paycheck first, spending after)
  id = 0; txs.length = 0; st.length = 0; add(1, [R.bankStatement({ start: '2026-10-01', end: '2026-10-31', beginning: 120, rows: [{ date: '2026-10-02', desc: 'Payroll Deposit', type: 'Deposit', amount: 1500 }, { date: '2026-10-05', desc: 'Rent - Maple Court', type: 'Purchase', amount: -1180 }, { date: '2026-10-09', desc: 'Fresh Market Grocery', type: 'Purchase', amount: -300 }] })]);
  const o2 = BH.overdraft({ txs, accounts: [{ id: 1, type: 'checking' }], statements: st, cashIds: new Set([1]), payDates: [] }); assert.equal(o2.status, 'not seen'); assert.match(o2.text, /stayed at or above zero/);
  // the household checking dips once: the $1,200 wallet top-up on Sep 1 leaves before the Sep 4 paycheck ($412.35 - $1,200.00 = -$787.65)
  id = 0; txs.length = 0; st.length = 0; add(1, HS.checking); const o3 = BH.overdraft({ txs, accounts: [{ id: 1, type: 'checking' }], statements: st, cashIds: new Set([1]), payDates: R.H.pays.map(p => p[0]) });
  assert.deepEqual([o3.status, o3.pattern, o3.value.episodes, o3.value.deepest, o3.episodes[0].from, o3.episodes[0].to, o3.episodes[0].endedBy], ['seen', 'occasional', 1, -787.65, '2026-09-01', '2026-09-04', 'a paycheck']);
  assert.equal(BH.overdraft({ txs: [], accounts: [], statements: [], cashIds: new Set(), payDates: [] }).status, 'not_enough_history', 'no statement, no claim');
});

test('P3-03 short-term borrowing: draws repaid from the next paycheck, cost and repetition; opposite: a one-off deposit and a refund are not borrowing (RE-19, AT-10)', () => {
  let id = 0; const T = (date, description, amount, category = 'Other', account_id = 2) => ({ id: ++id, account_id, date, amount, description, category });
  const txs = [T('2026-09-04', 'Payroll', 1500, 'Income', 1), T('2026-09-18', 'Payroll', 1500, 'Income', 1), T('2026-10-02', 'Payroll', 1500, 'Income', 1),
    T('2026-09-10', 'Borrow advance', 40), T('2026-09-18', 'Borrow repayment', -42), T('2026-09-24', 'Borrow advance', 35), T('2026-10-02', 'Borrow repayment', -36.75),
    T('2026-09-12', 'Refund - Corner Store', 15), T('2026-09-20', 'Gift from Riley', 50), T('2026-09-21', 'Corner Store', -20)];
  const b = BH.borrowing({ txs, cashIds: new Set([1, 2]), payDates: ['2026-09-04', '2026-09-18', '2026-10-02'] });
  assert.equal(b.status, 'seen'); assert.equal(b.value.draws, 2); assert.equal(b.value.borrowed, 75); assert.equal(b.value.cost, 3.75); assert.equal(b.value.repaidOnPayday, 2); assert.equal(b.pattern, 'occasional', 'two draws in ONE month are not yet a month-after-month pattern');
  txs.push(T('2026-10-08', 'Borrow advance', 40), T('2026-10-16', 'Borrow repayment', -42)); const b2 = BH.borrowing({ txs, cashIds: new Set([1, 2]), payDates: ['2026-09-04', '2026-09-18', '2026-10-02', '2026-10-16'] }); assert.equal(b2.pattern, 'repeating');
  assert.ok(!b2.cycles.some(c => [8, 9].includes(c.drawId)), 'a refund and a gift are not draws');
  const none = BH.borrowing({ txs: [T('2026-09-04', 'Payroll', 1500, 'Income', 1), T('2026-09-05', 'Fresh Market', -40, 'Groceries', 1)], cashIds: new Set([1]), payDates: [] }); assert.equal(none.status, 'not seen');
});

test('P3-04 saving and taking it back out: what went in, what came back within two weeks, what stayed (RE-19)', async () => {
  const Pp = await person(); const pc = await confirmed(Pp); const sv = pc.behaviour.find(b => b.key === 'savings');
  assert.equal(sv.status, 'seen'); assert.equal(sv.value.in, HAND.savingsOut); assert.equal(sv.value.out, HAND.savingsIn); assert.equal(sv.value.net, r2(HAND.savingsOut - HAND.savingsIn));
  assert.equal(sv.value.quickReturns, 2, 'both withdrawals came within two weeks of a deposit'); assert.equal(sv.value.returnedShare, 51); assert.equal(sv.pattern, 'round trips', '$90 of $175 came back out: more than half');
  assert.equal(pc.behaviour.find(b => b.key === 'overdraft').value.episodes, 1); assert.equal(pc.behaviour.find(b => b.key === 'borrowing').status, 'not seen', 'the household takes no advances');
});

test('P3-05 quarterly, six-monthly and yearly obligations are proposed with their next due month; Payday sets money aside for them (RE-15 extended)', async () => {
  let id = 0; const row = (d, desc, a, cat = 'Other') => ({ id: ++id, account_id: 1, date: d, amount: -a, description: desc, category: cat });
  const txs = [row('2026-01-15', 'Harbor Mutual Insurance', 612, 'Insurance'), row('2026-07-15', 'Harbor Mutual Insurance', 612, 'Insurance'), row('2026-02-03', 'Water District', 88, 'Utilities'), row('2026-05-04', 'Water District', 95, 'Utilities'), row('2026-08-03', 'Water District', 91, 'Utilities'), row('2026-11-03', 'Water District', 90, 'Utilities'),
    row('2025-03-10', 'Vehicle Registration', 145), row('2026-03-11', 'Vehicle Registration', 145), row('2026-04-02', 'Gift Shop', 40), row('2026-09-20', 'Gift Shop', 75)];
  const p = Object.fromEntries(OBL.detect({ txs, accounts: [{ id: 1, type: 'checking' }] }).map(x => [x.name, x]));
  assert.deepEqual([p['Harbor Mutual Insurance'].frequency, p['Harbor Mutual Insurance'].dueMonth, p['Harbor Mutual Insurance'].monthly], ['semiannual', 1, 102]);
  assert.deepEqual([p['Water District'].frequency, p['Water District'].dueMonth, p['Water District'].amount], ['quarterly', 2, 91]); assert.deepEqual([p['Vehicle Registration'].frequency, p['Vehicle Registration'].dueMonth], ['yearly', 3]);
  assert.ok(!p['Gift Shop'], 'two different purchases six months apart are not an obligation');
  const PD = require('../src/payday'); const plan = PD.generatePlans({ frequency: 'monthly', anchor: '2026-12-05', expected: 3000, bills: [{ name: 'Harbor Mutual Insurance', amount: 612, dueDay: 15, frequency: 'semiannual', dueMonth: 1 }], count: 1 }).plans[0];
  const sink = plan.lines.find(l => l.kind === 'sinking'); assert.ok(sink, 'a share set aside'); assert.equal(sink.amount, 102); assert.match(sink.name, /semiannual, due Jan 15/);
});

test('P3-06 Financial DNA needs repeating evidence (INV-9): one card balance going up is not a debt cycle; repeated advances are, with their rows; root causes come from the picture', () => {
  const okA = v => ({ status: 'ok', value: v }); const base = { a: { cycling: okA({ cardsCycling: 1 }), dependency: okA([]) }, incomeMonthly: 3000, necessitiesMonthly: 1500, debtMinimums: 100, facts: {}, goals: 0, budgets: 0, monthsCovered: 3 };
  assert.ok(!DNA.profiles(base).some(p => p.key === 'cycler'), 'INV-9: a single balance movement assigns no profile');
  const bor = { key: 'borrowing', status: 'seen', pattern: 'repeating', text: 'Short-term borrowing: 3 draws in 2 months', value: {} };
  const pr = DNA.profiles({ ...base, pictureBehaviour: [bor] }); const cy = pr.find(p => p.key === 'cycler'); assert.ok(cy); assert.match(cy.evidence.join(' '), /3 draws in 2 months/);
  const few = DNA.profiles({ ...base, pictureBehaviour: [bor], monthsCovered: 1 }); assert.ok(!few.some(p => p.basis === 'records'), 'one month of statements assigns no records-based profile'); assert.ok(few.held.includes('cycler'));
  const od = { key: 'overdraft', status: 'seen', pattern: 'repeating', text: 'Overdraft used: below zero on 10 days in 3 months', value: { endedByPaycheck: 2 } };
  const rc = DNA.rootCause({ incomeMonthly: 3000, necessitiesMonthly: 1500, debtMinimums: 100, discretionaryMonthly: 400, pictureBehaviour: [bor, od], pictureMargin: 300 });
  assert.ok(rc.causes.some(c => c.key === 'borrowing' && /paying back the last advance/.test(c.label))); assert.ok(rc.causes.some(c => c.key === 'overdraft'));
  assert.ok(!rc.causes.some(c => c.key === 'spending'), 'with a positive margin from the picture, spending is not called the cause');
});

test('P3-07 Coach figures are checked by meaning against the picture (RE-23): income presented as "left each month" is withheld; a held margin cannot be stated; correct statements pass', () => {
  const pc = { income: { monthly: 3792.8, perPaycheck: 1750.52, streams: [] }, margin: { monthly: 1303.64, low: 1222.37, high: 1345.27, held: null }, obligations: { billsMonthly: 1485.63, monthly: 1986.23, debtMinimums: 500.6, bills: [] }, spending: { flexibleMonthly: 502.93, byCategory: { Groceries: 357.56 } }, debts: [], accounts: [{ name: 'Main account', balance: 5335.35 }] };
  const M = C2.typedMetrics(pc); const facts = { pc };
  assert.equal(C2.validate('You have about $3,792.80 left each month.', facts, { metrics: M }).problems.find(p => p.kind === 'wrong meaning').detail, '$3,792.80 is your income figure, not your margin');
  assert.ok(C2.validate('Your take-home is $3,792.80 a month and about $1,303.64 is left each month.', facts, { metrics: M }).ok);
  assert.ok(!C2.validate('Your bills and minimums are $502.93 a month.', facts, { metrics: M }).ok, 'day-to-day spending called bills is rejected');
  const held = C2.typedMetrics({ ...pc, margin: { monthly: 1303.64, held: ['OBLIGATIONS_INCOMPLETE'] } });
  assert.equal(C2.validate('You have $1,303.64 left each month.', facts, { metrics: held }).problems[0].kind, 'held figure', 'a held margin is never stated');
});
