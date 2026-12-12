'use strict';
// Re-engineering Phase 4 (branch, during the owner's real-world test of e7b6c8e): time periods asked about are answered
// exactly (F-60), Coach figures are checked for their kind, account, month and period by sentence structure (RE-23), one
// documented annual or six-monthly payment can be proposed and confirmed (RE-15), Financial DNA thresholds per pattern
// (INV-9), history stays available when balances are out of date, and a transfer is never an overdraft fee (F-61).
// Synthetic data only. Expected values are worked out in the test from plain date arithmetic or the replica's lists.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server');
const PER = require('../src/periods'); const C2 = require('../src/coach2'); const OBL = require('../src/obligations'); const DNA = require('../src/dna');
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10); const dom = k => Number(day(k).slice(8, 10));
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Phase4 person ' + (++n), password: 'phase4-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  const up = (name, text) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text }); return { c, uid, up }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('P4-01 periods are exact: this week ends on Sunday, next week is Monday to Sunday, the next 7 and 14 days, this month, next month, before the next paycheck (F-60)', () => {
  const r = (q, today, np) => PER.resolve(q, { today, nextPayday: np }); const span = p => [p.from, p.to];
  // 2026-12-04 is a Friday; 2026-12-06 a Sunday; 2026-12-07 a Monday
  assert.deepEqual(span(r('what is due this week?', '2026-12-04')), ['2026-12-04', '2026-12-06']); assert.deepEqual(span(r('this week', '2026-12-06')), ['2026-12-06', '2026-12-06'], 'on Sunday, this week is today');
  assert.deepEqual(span(r('this week', '2026-12-07')), ['2026-12-07', '2026-12-13'], 'on Monday, the whole week');
  assert.deepEqual(span(r('next week', '2026-12-04')), ['2026-12-07', '2026-12-13']); assert.deepEqual(span(r('next week', '2026-12-07')), ['2026-12-14', '2026-12-20']);
  assert.deepEqual(span(r('the next 7 days', '2026-12-04')), ['2026-12-04', '2026-12-10']); assert.deepEqual(span(r('next fourteen days', '2026-12-04')), ['2026-12-04', '2026-12-17']); assert.deepEqual(span(r('the next two weeks', '2026-12-04')), ['2026-12-04', '2026-12-17']);
  assert.deepEqual(span(r('this month', '2026-12-04')), ['2026-12-04', '2026-12-31']); assert.deepEqual(span(r('next month', '2026-12-04')), ['2027-01-01', '2027-01-31']); assert.deepEqual(span(r('next month', '2027-01-31')), ['2027-02-01', '2027-02-28'], 'February has 28 days in 2027');
  assert.deepEqual(span(r('before my next paycheck', '2026-12-04', '2026-12-11')), ['2026-12-04', '2026-12-10']); assert.equal(r('before payday', '2026-12-04', null).needs, 'your next payday', 'an unknown payday is asked about, never guessed');
  assert.equal(r('what is coming up?', '2026-12-04'), null, 'no period named'); assert.equal(PER.defaultPeriod('2026-12-04').label, 'the next 14 days');
  assert.notDeepEqual(span(r('this week', '2026-12-04')), span(r('next 7 days', '2026-12-04'))); assert.notDeepEqual(span(r('next 7 days', '2026-12-04')), span(r('next 14 days', '2026-12-04')));
});

test('P4-02 the Coach answers the period asked about and names its dates; a bill after Sunday is not "this week" (F-60)', async () => {
  const P = await person(); const today = day(0); const dw = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; const sunday = day(6 - dw), nextMon = day(7 - dw), nextSun = day(13 - dw);
  for (const [key, value] of [['monthly_income', '3000'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1384.62'], ['next_payday', day(10)]]) await P.c('/api/profile', 'POST', { key, value, provenance: 'verified' });
  await P.c('/api/bills', 'POST', { name: 'Rent', amount: 1100, due_day: dom(0) }); await P.c('/api/bills', 'POST', { name: 'Phone', amount: 60, due_day: dom(9) }); await P.c('/api/bills', 'POST', { name: 'Water', amount: 45, due_day: dom(20) });
  const ask = async q => (await P.c('/api/coach2', 'POST', { q })).j; const has = (a, nm) => new RegExp(nm).test(a.answer);
  const w = await ask("What's due this week?"); assert.match(w.answer, /^Due this week \(/); assert.ok(has(w, 'Rent')); assert.equal(has(w, 'Phone'), day(9) <= sunday, 'Phone (due in 9 days) is never inside this week'); assert.ok(!has(w, 'Water'));
  const f = await ask("What's due in the next 14 days?"); assert.match(f.answer, /the next 14 days/); assert.ok(has(f, 'Rent') && has(f, 'Phone')); assert.ok(!has(f, 'Water'), 'day 20 is outside 14 days');
  const s = await ask("What's due in the next 7 days?"); assert.ok(has(s, 'Rent')); assert.ok(!has(s, 'Phone'), 'day 9 is outside 7 days');
  const nw = await ask("What's due next week?"); assert.match(nw.answer, /next week/); assert.equal(has(nw, 'Phone'), day(9) >= nextMon && day(9) <= nextSun); assert.ok(!has(nw, 'Rent'), 'today is not next week');
  const bp = await ask("What's due before my next paycheck?"); assert.match(bp.answer, /before your next paycheck/); assert.ok(has(bp, 'Rent') && has(bp, 'Phone'), 'both fall before the paycheck in 10 days'); assert.ok(!has(bp, 'Water'));
  const d = await ask("What's coming up?"); assert.match(d.answer, /the next 14 days/, 'no period asked: the default is stated, not implied');
});

test('P4-03 Coach figures are bound to their kind, account, month and period by sentence structure, across 20 sentence shapes (RE-23)', () => {
  const pc = { income: { monthly: 3792.8, perPaycheck: 1750.52, streams: [] }, margin: { monthly: 1303.64, low: 1222.37, high: 1345.27, held: null }, obligations: { billsMonthly: 1485.63, monthly: 1986.23, debtMinimums: 500.6, bills: [{ name: 'Rent - Maple Court', monthly: 1180 }] },
    spending: { flexibleMonthly: 502.93, flexByMonth: { '2026-09': 461.3, '2026-10': 584.2, '2026-11': 463.3 }, byCategory: { Groceries: 338.67 } }, debts: [{ name: 'Northwind Bank card', balance: 707.57, minPayment: 38 }, { name: 'Lumen Credit card', balance: 285.95, minPayment: 52 }],
    accounts: [{ name: 'Main account', balance: 5335.35, balanceDate: '2026-11-30' }, { name: 'Pocketpay wallet', balance: 58.55, balanceDate: '2026-11-30' }], cash: { known: 5393.9 } };
  const M = C2.typedMetrics(pc, '2026-12-04'); const typed = s => C2.validate(s, { pc }, { metrics: M }).problems.filter(p => ['wrong meaning', 'wrong account', 'wrong period', 'held figure'].includes(p.kind));
  for (const s of ['Left each month: $1,303.64.', 'After bills you keep about $1,303.64 a month.', '$3,792.80 is what you take home each month.', 'You take home $1,750.52 per paycheck.', 'In October you spent $584.20.', 'Spending last month came to $463.30.',
    'Your Main account balance is $5,335.35.', 'Pocketpay wallet has $58.55 as of 2026-11-30.', 'The Lumen Credit card minimum is $52.00.', 'Northwind Bank card ($707.57 at 27.99%): putting the minimum plus free money toward it.', 'Your paycheck ($1,750.52): Rent - Maple Court $1,180.00, groceries $338.67.'])
    assert.deepEqual(typed(s), [], 'correct: ' + s);
  const wrong = { 'You have about $3,792.80 left each month.': 'wrong meaning', 'Left each month: $3,792.80.': 'wrong meaning', 'You take home $3,792.80 per paycheck.': 'wrong period', 'You take home $1,750.52 a month.': 'wrong period', 'In October you spent $461.30.': 'wrong period',
    'Your Main account balance is $58.55.': 'wrong account', 'The Lumen Credit card minimum is $38.00.': 'wrong account', 'Your bills come to $502.93 a month.': 'wrong meaning' };
  for (const [s, k] of Object.entries(wrong)) { const p = typed(s); assert.equal(p.length ? p[0].kind : null, k, 'wrong: ' + s); }
  const held = C2.typedMetrics({ ...pc, margin: { monthly: 1303.64, held: ['OBLIGATIONS_INCOMPLETE'] } }, '2026-12-04'); assert.equal(C2.validate('You keep $1,303.64 each month.', { pc }, { metrics: held }).problems[0].kind, 'held figure');
});

test('P4-04 one documented annual or six-monthly payment is proposed with its next due month and can be confirmed with a different schedule; one-off purchases are not (RE-15)', async () => {
  let id = 0; const row = (d, desc, a, cat = 'Other') => ({ id: ++id, account_id: 1, date: d, amount: -a, description: desc, category: cat });
  const p = Object.fromEntries(OBL.detect({ txs: [row('2026-10-12', 'Vehicle Registration Renewal', 145), row('2026-09-03', 'Harbor Mutual 6-Month Premium', 612, 'Insurance'), row('2026-11-02', 'Concert Tickets', 180, 'Entertainment'), row('2026-10-05', 'Corner Store', 40), row('2026-11-08', 'Annual fee', 8)], accounts: [{ id: 1, type: 'checking' }] }).map(x => [x.name, x]));
  assert.deepEqual(Object.keys(p).sort(), ['Harbor Mutual 6-Month Premium', 'Vehicle Registration Renewal']);
  assert.deepEqual([p['Vehicle Registration Renewal'].frequency, p['Vehicle Registration Renewal'].dueMonth, p['Vehicle Registration Renewal'].monthly], ['yearly', 10, 12.08]);
  assert.deepEqual([p['Harbor Mutual 6-Month Premium'].frequency, p['Harbor Mutual 6-Month Premium'].dueMonth, p['Harbor Mutual 6-Month Premium'].monthly], ['semiannual', 3, 102]);
  // in the app: one statement month with the renewal; confirmed as yearly, then the next one is set aside by Payday
  const P = await person(); const chk = R.bankStatement({ start: '2026-11-01', end: '2026-11-30', beginning: 900, rows: [{ date: '2026-11-03', desc: 'Payroll Deposit - Example Services Co', type: 'Deposit', amount: 1500, detail: 'EXAMPLE SERVICES PAYROLL' }, { date: '2026-11-10', desc: 'Vehicle Registration Renewal', type: 'Purchase', amount: -145 }, { date: '2026-11-12', desc: 'Fresh Market Grocery', type: 'Purchase', amount: -80 }] });
  await P.up('chk.txt', chk); const ob = (await P.c('/api/obligations')).j; const reg = ob.proposals.find(x => /Registration/.test(x.name)); assert.ok(reg, JSON.stringify(ob.proposals.map(x => x.name))); assert.equal(reg.frequency, 'yearly'); assert.equal(reg.dueMonth, 11);
  assert.equal(db.prepare("SELECT count(*) n FROM bills WHERE user_id=?").get(P.uid).n, 0, 'not added before confirmation');
  assert.equal((await P.c('/api/obligations/confirm', 'POST', { confirm: [{ key: reg.key, frequency: 'yearly', dueMonth: 0 }] })).status, 400, 'a yearly bill needs its month');
  await P.c('/api/obligations/confirm', 'POST', { confirm: [{ key: reg.key, frequency: 'yearly', dueMonth: 11 }] }); const b = db.prepare("SELECT frequency, due_month, amount FROM bills WHERE user_id=?").get(P.uid); assert.deepEqual([b.frequency, b.due_month, b.amount], ['yearly', 11, 145]);
});

test('P4-05 Financial DNA evidence differs by pattern (INV-9): one month can show income against necessities; a cycle needs two; savings habits three; lifestyle growth six', () => {
  const okA = v => ({ status: 'ok', value: v }); const base = { a: {}, incomeMonthly: 2000, necessitiesMonthly: 1900, debtMinimums: 50, facts: {}, goals: 0, budgets: 0 };
  assert.ok(DNA.profiles({ ...base, monthsCovered: 1 }).some(p => p.key === 'survivor'), 'necessities at 95% of income: visible in one month');
  const bor = { key: 'borrowing', status: 'seen', pattern: 'repeating', text: 'Short-term borrowing: 3 draws in 2 months', value: {} };
  const one = DNA.profiles({ ...base, necessitiesMonthly: 900, monthsCovered: 1, pictureBehaviour: [bor] }); assert.ok(!one.some(p => p.key === 'cycler')); assert.equal(one.heldNeeds.cycler, 2);
  assert.ok(DNA.profiles({ ...base, necessitiesMonthly: 900, monthsCovered: 2, pictureBehaviour: [bor] }).some(p => p.key === 'cycler'));
  const life = { ...base, necessitiesMonthly: 900, a: { lifestyle: okA({ incomeChangePct: 12, spendingChangePct: 15 }) } };
  assert.equal(DNA.profiles({ ...life, monthsCovered: 3 }).heldNeeds.expander, 6); assert.ok(DNA.profiles({ ...life, monthsCovered: 6 }).some(p => p.key === 'expander'));
  assert.ok(DNA.profiles({ ...base, necessitiesMonthly: 900, monthsCovered: 1, facts: { avoid_reviewing: 'yes, often' } }).some(p => p.key === 'avoider'), 'what you said needs no statements');
  assert.deepEqual(DNA.EVIDENCE_MONTHS, { survivor: 1, impulsive: 1, cycler: 2, cashflow: 2, security: 3, planner: 3, expander: 6 });
});

test('P4-06 history stays available when balances are out of date; only "safe to spend now" and recommendations are held. A transfer is never an overdraft fee (F-61)', async () => {
  const P = await person(); const S = R.household(); const res = [];
  for (const [i, text] of [...S.checking, ...S.wallet, ...S.cardA, ...S.cardB].entries()) res.push({ text, r: await P.up('f' + i + '.txt', text) });
  const pending = res.filter(x => x.r.status === 409 && x.r.j.docId).map(x => ({ docId: x.r.j.docId, text: x.text })); const plan = (await P.c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(p => [p.docId, p.text]));
  await P.c('/api/upload/confirm', 'POST', { groups: plan.groups.map(g => ({ files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), confirmedSame: !!g.needsConfirmation, accountId: g.existing && g.existing.confidence === 'high' ? g.existing.id : null, newAccount: g.existing && g.existing.confidence === 'high' ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } })) });
  const rc = (await P.c('/api/reconcile')).j; for (const m of rc.mentioned) await P.c('/api/reconcile/mentioned', 'POST', { key: m.key, confirm: true }); const ob = (await P.c('/api/obligations')).j; await P.c('/api/obligations/confirm', 'POST', { confirm: ob.proposals.map(p => ({ key: p.key })) });
  // F-61: the household's savings transfers are not overdraft fees, and no debt-cycle profile comes from them
  const an = (await P.c('/api/intake/analyses')).j; assert.deepEqual(an.analyses.find(a => a.key === 'dependency').value, [], '"traNSFer" is not "NSF"'); assert.equal(an.analyses.find(a => a.key === 'leakage').value.count, 0, 'transfers are not fees');
  assert.ok(!(await P.c('/api/dna')).j.profiles.some(p => p.key === 'cycler'));
  // age every record by 60 days: the same history, nothing current
  db.prepare("UPDATE transactions SET date=date(date,'-60 days') WHERE user_id=?").run(P.uid); db.prepare("UPDATE statements SET period_start=date(period_start,'-60 days'), period_end=date(period_end,'-60 days') WHERE user_id=?").run(P.uid);
  const ig = (await P.c('/api/integrity')).j; assert.ok(ig.issues.some(i => i.code === 'STALE_DATA')); assert.ok(ig.suspend.safeToSpend && ig.suspend.recommendations); assert.equal(ig.suspend.margins, null, 'the monthly margin is history, not a current balance');
  const pc = (await P.c('/api/picture')).j; assert.equal(pc.monthsCovered.length, 3); assert.equal(pc.margin.held, null); assert.equal(pc.behaviour.find(b => b.key === 'overdraft').status, 'seen'); assert.equal(pc.behaviour.find(b => b.key === 'savings').status, 'seen');
  const dna = (await P.c('/api/dna')).j; assert.equal(dna.monthsCovered, 3, 'DNA counts the same months as the picture'); assert.ok(dna.mri.scores.filter(s => s.score != null).length >= 5);
  const j = (await P.c('/api/journey')).j; assert.ok(j.patterns.some(b => b.status === 'seen')); assert.ok(j.priorities.some(p => p.key === 'stale'), "today's balances are asked for");
});
