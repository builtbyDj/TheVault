'use strict';
// Owner corrections to the Financial Ripple Effect before publishing (2026-11-30): FRC-A goal delay and recovery from real funding
// schedules, FRC-B comparable-period behavioural outcomes, FRC-C the Rebuild recovery carried into Payday. Synthetic people only.
// Every expected value is worked out by hand in the comments; the app's calculators are not used as the oracle.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('../src/ripple'); const D = require('../src/db'); const { createApp } = require('../src/server');
const today = new Date().toISOString().slice(0, 10); const day = k => R.addDays(today, k); const dom = k => Number(day(k).slice(8, 10));
let db, srv, base; let n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person(o = {}) { const t = (await call()('/api/signup', 'POST', { name: 'FRC person ' + (++n), password: 'frc-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  for (const [key, value] of Object.entries({ monthly_income: '2400', pay_schedule: 'biweekly', paycheck_amount: '1107.69', next_payday: day(o.payIn ?? 3), ...(o.profile || {}) })) await c('/api/profile', 'POST', { key, value, provenance: 'verified' });
  for (const [name, amount, due] of o.bills || [['Rent', 1200, dom(1)]]) await c('/api/bills', 'POST', { name, amount, due_day: due });
  const acc = (await c('/api/accounts')).j.accounts[0]; if (o.checking !== null) await c('/api/accounts/' + acc.id, 'PUT', { name: 'Checking', balance: o.checking ?? 1500 });
  const pv = b => c('/api/ripple/preview', 'POST', { method: 'debit', ...b }); return { c, uid, acc: acc.id, pv }; }
const goal = async (P, name, target, saved, extra = {}) => { if (saved) await P.c('/api/profile', 'POST', { key: 'emergency_saved', value: '10000', provenance: 'verified' }); await P.c('/api/goals', 'POST', { name, target, saved, ...extra }); const id = db.prepare('SELECT id FROM goals WHERE user_id=? AND name=?').get(P.uid, name).id; if (extra.priority != null) db.prepare('UPDATE goals SET priority=? WHERE id=?').run(extra.priority, id); return id; };
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

// ---------- A: goal delay from the real contribution ----------
test('FRC-A1 the owner example: $3,000 target, $1,000 saved, $400 a month, $100 a month more spending -> 5 months becomes 7 (+2)', () => {
  // (3000-1000)/400 = 5; 400-100 = 300; 2000/300 = 6.67 -> 7; delay 2
  const g = R.goalDelay({ goal: { name: 'Apartment', target: 3000, saved: 1000, monthly: 400, basis: 'confirmed' }, today: '2026-12-01', recurring: 100 });
  assert.equal(g.baseline.months, 5); assert.equal(g.recurring.monthly, 300); assert.equal(g.recurring.months, 7); assert.equal(g.recurring.delayMonths, 2); assert.equal(g.recurring.date, '2027-07-01'); assert.equal(g.basis, 'confirmed');
});
test('FRC-A2 one-time is not recurring: a delay only when the contributions have no room, never a fixed month', () => {
  // 2000 left at 400: 5 x 400 = 2000, no slack -> one $100 shortfall needs 2100 / 400 = 5.25 -> 6 months (+1)
  const a = R.goalDelay({ goal: { name: 'Apt', target: 3000, saved: 1000, monthly: 400 }, today: '2026-12-01', oneTime: 100 }); assert.equal(a.oneTime.ifNotMadeUp.months, 6); assert.equal(a.oneTime.ifNotMadeUp.delayMonths, 1);
  assert.deepEqual(a.oneTime.keepDate, { extraPerMonth: 25, months: 4 }, '$100 over the 4 remaining months = $25 more a month keeps the date');
  // 1900 left at 400: 5 x 400 = 2000, $100 slack -> the same $100 does not move the date
  const b = R.goalDelay({ goal: { name: 'Apt', target: 2900, saved: 1000, monthly: 400 }, today: '2026-12-01', oneTime: 100 }); assert.equal(b.oneTime.ifNotMadeUp.delayMonths, 0); assert.equal(b.oneTime.gapAtOriginalDate, 0);
  // $500 once with no slack: 2500 / 400 = 6.25 -> 7 (+2) - not "one month"
  assert.equal(R.goalDelay({ goal: { name: 'Apt', target: 3000, saved: 1000, monthly: 400 }, today: '2026-12-01', oneTime: 500 }).oneTime.ifNotMadeUp.delayMonths, 2);
});
test('FRC-A3 unfundable and missing contributions are reported, never given a date', () => {
  const u = R.goalDelay({ goal: { name: 'Apt', target: 3000, saved: 1000, monthly: 400 }, today, recurring: 400 }); assert.equal(u.recurring.unfundable, true); assert.equal(u.recurring.date, null); assert.match(u.recurring.note, /unfundable/);
  const m = R.goalDelay({ goal: { name: 'Car', target: 5000, saved: 0, monthly: null }, today, oneTime: 50 }); assert.equal(m.unfundable, true); assert.equal(m.baseline.date, null); assert.equal(m.oneTime, undefined); assert.equal(m.basis, 'missing');
  // past the target date is stated: 7 months from 2026-12-01 = 2027-07-01; target 2027-05-01 -> 2 months past
  assert.equal(R.goalDelay({ goal: { name: 'Apt', target: 3000, saved: 1000, monthly: 400, targetDate: '2027-05-01' }, today: '2026-12-01', recurring: 100 }).recurring.pastTargetMonths, 2);
});
test('FRC-A4 the contribution comes from you; without it a proposal is labelled; confirming it makes the dates exact', async () => {
  // free money: 2400 income - 1200 rent = 1200; one goal of 2000 left over the default 12 months -> 2000/12 = 166.67 proposed
  const P = await person({ checking: 3000 }); const id = await goal(P, 'Apartment', 3000, 1000);
  let gs = (await P.c('/api/ripple/goal-schedule')).j.goals[0]; assert.equal(gs.basis, 'proposed'); assert.equal(gs.monthly, 166.67); assert.match(gs.basisNote, /not confirmed/);
  const r0 = (await P.pv({ amount: 20, item: 'Lunch', category: 'Dining', allowance: 15, goalId: id })).j; assert.equal(r0.goals.selected.proposed, true);
  assert.equal((await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: 400 })).status, 200); gs = (await P.c('/api/ripple/goal-schedule')).j.goals[0]; assert.equal(gs.basis, 'confirmed'); assert.equal(gs.monthly, 400); assert.equal(gs.confirmedOn, today);
  // $20 vs $15 five days a week: 5 x 5 = 25/week; 25 x 52 / 12 = 108.33 a month; 400 - 108.33 = 291.67; 2000 / 291.67 = 6.86 -> 7 (+2)
  // today: $5 over once; 2005 / 400 = 5.01 -> 6 (+1)
  const r = (await P.pv({ amount: 20, item: 'Lunch', category: 'Dining', allowance: 15, goalId: id, recurring: { perWeek: 5 } })).j.goals.selected;
  assert.equal(r.basis, 'confirmed'); assert.equal(r.baseline.months, 5); assert.equal(r.recurring.reduction, 108.33); assert.equal(r.recurring.months, 7); assert.equal(r.recurring.delayMonths, 2); assert.equal(r.oneTime.ifNotMadeUp.months, 6); assert.equal(r.combined.months, 7);
  assert.equal((await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: -5 })).status, 400);
});
test('FRC-A5 goal priorities: without a pick, the lowest-priority goal gives up money first; equal priorities ask instead', async () => {
  const P = await person({ checking: 3000 }); const a = await goal(P, 'Emergency', 1000, 0, { priority: 1 }), b = await goal(P, 'Trip', 1000, 0, { priority: 2 });
  for (const id of [a, b]) await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: 200 });
  // $60 vs $15 allowance = $45 once; Trip (priority 2) absorbs it: 1000/200 = 5 months, slack 0 -> 1045/200 = 5.2 -> 6
  const r = (await P.pv({ amount: 60, item: 'Shoes', category: 'Shopping', allowance: 15 })).j.goals; assert.equal(r.byPriority, true); assert.deepEqual(r.effects.map(e => e.name), ['Trip']); assert.equal(r.effects[0].oneTime.ifNotMadeUp.months, 6);
  db.prepare('UPDATE goals SET priority=5 WHERE user_id=?').run(P.uid); const s = (await P.pv({ amount: 60, item: 'Shoes', category: 'Shopping', allowance: 15 })).j.goals; assert.equal(s.needsChoice, true); assert.match(s.note, /no order yet/);
});
test('FRC-A6 recovery through goal funding records this month\'s lower contribution; the target date is never moved; undo restores', async () => {
  const P = await person({ checking: 3000 }); const id = await goal(P, 'Apartment', 3000, 1000, { target_date: day(400) }); await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: 400 });
  const td0 = db.prepare('SELECT target_date FROM goals WHERE id=?').get(id).target_date;
  const r = (await P.c('/api/ripple/recovery', 'POST', { planned: 75, actual: 175 })).j; const g = r.options.find(o => o.key === 'goal');
  // $100 once, no slack: 2100 / 400 = 5.25 -> 6 (+1)
  assert.equal(g.feasible, true); assert.equal(g.parts[0].after.months, 6); assert.equal(g.parts[0].after.delayMonths, 1); assert.equal(g.parts[0].basis, 'confirmed');
  const ap = (await P.c('/api/ripple/recovery/apply', 'POST', { option: 'goal', over: 100 })).j; assert.equal(db.prepare('SELECT target_date FROM goals WHERE id=?').get(id).target_date, td0, 'no target date moved');
  const gs = (await P.c('/api/ripple/goal-schedule')).j.goals[0]; assert.equal(gs.pending, 100);
  assert.equal((await P.pv({ amount: 10, item: 'X', category: 'Shopping', allowance: 10, goalId: id })).j.goals.selected.baseline.months, 6, 'every later timeline counts the approved reduction');
  await P.c(`/api/ripple/plan-changes/${ap.id}/undo`, 'POST'); assert.equal((await P.c('/api/ripple/goal-schedule')).j.goals[0].pending, 0);
});
test('FRC-A7 no contribution and no free money: goal recovery is not offered with an invented date', async () => {
  const P = await person({ profile: { monthly_income: '1000' }, bills: [['Rent', 1500, dom(1)]] }); await goal(P, 'Car', 5000, 0);
  const r = (await P.c('/api/ripple/recovery', 'POST', { planned: 50, actual: 150 })).j; const g = r.options.find(o => o.key === 'goal'); assert.equal(g.feasible, false); assert.match(g.note, /no date is invented/);
  assert.ok(r.context.goals[0].unfundable); assert.ok(r.structural);
});

// ---------- C: Rebuild carries everything into Payday ----------
test('FRC-C1 recovery carries the decision, shortfall, bills, balances, debt payments, goals and the recalculated paycheck plan', async () => {
  const P = await person({ checking: 1500 }); await P.c('/api/debts', 'POST', { name: 'Visa', balance: 800, apr: 24, min_payment: 35, due_day: dom(5) }); const gid = await goal(P, 'Apartment', 3000, 1000); await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: gid, monthly: 400 });
  const d = (await P.c('/api/ripple/decisions', 'POST', { status: 'purchased', input: { amount: 175, item: 'Concert tickets', category: 'Entertainment', method: 'debit', allowance: 75 } })).j;
  const r = (await P.c('/api/ripple/recovery', 'POST', { planned: 75, actual: 175, decisionId: d.id })).j; const c = r.context;
  assert.equal(c.decision.item, 'Concert tickets'); assert.equal(c.over, 100); assert.equal(c.inRecords, false, 'not matched to a transaction yet, so it is overlaid');
  assert.equal(c.balances[0].balance, 1500); assert.ok(c.bills.some(b => b.name === 'Rent' && b.amount === 1200)); assert.ok(c.debtPayments.some(b => /Visa/.test(b.name) && b.amount === 35));
  assert.ok(c.goals.find(gx => gx.name === 'Apartment').oneTime); assert.ok(c.plan && c.plan.payDate >= today && c.plan.lines.length);
  const rb = r.options.find(o => o.key === 'rebuild'); assert.equal(rb.feasible, true); assert.equal(rb.covered, 100); assert.equal(rb.cuts[0].kind, 'personal', 'the spending allowance gives back first');
  assert.ok(rb.cuts.every(x => ['personal', 'goal', 'extra_debt', 'emergency', 'sub_savings'].includes(x.kind)), 'bills, essentials, minimums, buffer and giving are never cut');
});
test('FRC-C2 approving the rebuild changes the real Payday plan by exactly the overspend; undo restores it', async () => {
  const P = await person({ checking: 1500 }); const before = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); const pers0 = before.lines.find(l => l.kind === 'personal').amount;
  const ap = (await P.c('/api/ripple/recovery/apply', 'POST', { option: 'rebuild', over: 40 })).j; assert.ok(ap.id);
  const after = (await P.c('/api/payday')).j.plans.find(x => x.payDate === before.payDate); assert.equal(after.adjusted, true);
  // personal allowance - 40, unallocated + 40, nothing else changes
  assert.equal(Math.round((pers0 - after.lines.find(l => l.kind === 'personal').amount) * 100) / 100, 40); assert.equal(Math.round((after.unallocated - before.unallocated) * 100) / 100, 40);
  for (const l of before.lines.filter(x => x.kind !== 'personal')) assert.equal(after.lines.find(z => z.key === l.key).amount, l.amount, l.name + ' unchanged');
  await P.c(`/api/ripple/plan-changes/${ap.id}/undo`, 'POST'); const back = (await P.c('/api/payday')).j.plans.find(x => x.payDate === before.payDate); assert.equal(back.lines.find(l => l.kind === 'personal').amount, pers0); assert.ok(!back.adjusted);
});
test('FRC-C3 a matched decision is already in the balances: no double count', async () => {
  const P = await person({ checking: 1500 }); const d = (await P.c('/api/ripple/decisions', 'POST', { status: 'purchased', input: { amount: 60, item: 'Dinner', category: 'Dining', method: 'debit' } })).j;
  db.prepare('INSERT INTO transactions(user_id,date,description,amount,category,account_id) VALUES(?,?,?,?,?,?)').run(P.uid, today, 'Bistro', -60, 'Dining', P.acc); await P.c(`/api/ripple/decisions/${d.id}/match`, 'POST');
  const c = (await P.c('/api/ripple/recovery', 'POST', { planned: 20, actual: 60, decisionId: d.id })).j.context; assert.equal(c.inRecords, true); assert.match(c.basis, /already include/);
});

// ---------- B: comparable periods ----------
const lunches = (from, k, amt, extra = {}) => { const out = []; for (let i = 0; i < k; i++) { const d = R.addDays(from, i); const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w >= 1 && w <= 5) out.push({ date: d, amount: -amt, category: 'Dining', description: 'Lunch', ...extra }); } return out; };
test('FRC-B1 the owner table: 5 lunches a week at $35 vs 5 at $15 -> $175 vs $75, $100 a week less; observed, not proven', () => {
  // 28 days before and after; 4 full weeks each = 20 weekday lunches; 20 x 35 = 700 -> 700 x 7 / 28 = 175; 20 x 15 = 300 -> 75
  const at = '2026-11-02'; const txs = [...lunches('2026-10-05', 28, 35), ...lunches(at, 28, 15)];
  const c = R.comparePeriods({ txs, category: 'Dining', at, today: '2026-11-29', covered: () => true });
  assert.equal(c.before.purchasesPerWeek, 5); assert.equal(c.after.purchasesPerWeek, 5); assert.equal(c.before.avgPurchase, 35); assert.equal(c.after.avgPurchase, 15);
  assert.equal(c.before.perWeek, 175); assert.equal(c.after.perWeek, 75); assert.equal(c.change.perWeek, -100); assert.equal(c.before.perWorkday, 35); assert.equal(c.after.perWorkday, 15);
  assert.equal(c.observed, 'lower'); assert.equal(c.attribution, 'not established'); assert.match(c.causeNote, /not that/); assert.equal(c.clean, true);
});
test('FRC-B2 what else changed is listed: income, refunds, transfers, other interventions; missing statements or too few days -> not comparable', () => {
  const at = '2026-11-02'; const pay = (d, a) => ({ date: d, amount: a, category: 'Income', description: 'Payroll' });
  const txs = [...lunches('2026-10-05', 28, 35), ...lunches(at, 28, 15), pay('2026-10-10', 1000), pay('2026-11-10', 1500), { date: '2026-11-12', amount: 20, category: 'Dining', description: 'Refund' }, { date: '2026-11-13', amount: -50, category: 'Dining', description: 'Moved', xfer: 'yes' }];
  const c = R.comparePeriods({ txs, category: 'Dining', at, today: '2026-11-29', covered: () => true, others: [{ name: 'The challenge "Dining"', from: '2026-11-05' }] });
  assert.ok(c.confounders.some(x => /Money coming in changed from \$1,000.00 to \$1,500.00/.test(x))); assert.ok(c.confounders.some(x => /challenge/.test(x))); assert.equal(c.clean, false);
  // after: 300 spent - 20 refund = 280 net -> 70 a week; the $50 transfer is left out
  assert.equal(c.after.net, 280); assert.equal(c.after.perWeek, 70); assert.equal(c.after.transfersLeftOut, 1); assert.ok(c.notes.some(x => /Refunds/.test(x)));
  const nc = R.comparePeriods({ txs, category: 'Dining', at, today: '2026-11-29', covered: d => d >= at }); assert.equal(nc.comparable, false); assert.equal(nc.observed, null); assert.match(nc.text, /Not comparable/);
  assert.equal(R.comparePeriods({ txs, category: 'Dining', at: '2026-11-25', today: '2026-11-29' }).status, 'too early');
});
test('FRC-B3 rules and decisions show their comparison; outcomes and Financial DNA get the summary; learning weighs it below what you marked useful', async () => {
  const P = await person({ checking: 3000 }); const at = day(-28);
  db.prepare('INSERT INTO statements(user_id,account_id,period_start,period_end) VALUES(?,?,?,?)').run(P.uid, P.acc, day(-60), today);
  const ins = db.prepare('INSERT INTO transactions(user_id,date,description,amount,category,account_id,seq) VALUES(?,?,?,?,?,?,?)'); let q = 0; for (const t of [...lunches(day(-56), 28, 35), ...lunches(at, 28, 15)]) ins.run(P.uid, t.date, 'Lunch', t.amount, 'Dining', P.acc, q++);
  await P.c('/api/ripple/rules', 'POST', { kind: 'daily', category: 'Dining', amount: 15 }); const rid = db.prepare('SELECT id FROM rfx_rules WHERE user_id=?').get(P.uid).id; db.prepare('UPDATE rfx_rule_history SET date=? WHERE rule_id=?').run(at, rid);
  const rule = (await P.c('/api/ripple/rules')).j.rules[0]; assert.equal(rule.comparison.observed, 'lower'); assert.equal(rule.comparison.attribution, 'not established');
  const o = (await P.c('/api/outcomes')).j.purchaseDecisions.comparisons; assert.equal(o.summary.lower, 1); assert.match(o.note, /not proof/);
  const d = (await P.c('/api/ripple/decisions', 'POST', { status: 'postponed', input: { amount: 40, item: 'Lunch out', category: 'Dining', method: 'debit' } })).j; db.prepare('UPDATE rfx_decisions SET created=? WHERE id=?').run(at + 'T12:00:00.000Z', d.id);
  const dec = (await P.c('/api/ripple/decisions')).j.decisions[0]; assert.equal(dec.comparison.observed, 'lower'); assert.ok(dec.comparison.confounders.some(x => /rule/.test(x)), 'the rule in place at the same time is named');
  const lo = R.interventionOrder({ observed: { cooling: 2 }, feedback: { paycheck: { useful: 2 } } }).order; assert.ok(lo.indexOf('paycheck') < lo.indexOf('cooling'), 'marked useful (1.0) outranks observed (0.5)');
  assert.ok(lo.indexOf('cooling') < R.interventionOrder({}).order.indexOf('cooling'));
  await P.c('/api/facts', 'POST', { area: 'dna', key: 'profile:impulsive', value: 'confirmed', kind: 'confirmed' }); const o2 = (await P.c('/api/outcomes')).j.purchaseDecisions.comparisons; assert.ok(o2.dna.some(x => x.profile === 'impulsive' && x.sections.includes('cooling')));
});
test('FRC-B4 a category challenge carries the same comparison into its outcome', async () => {
  // 14 days before at $35 each weekday and 14 days since the start at $15: 10 lunches each; 350 x 7 / 14 = 175 a week vs 150 x 7 / 14 = 75
  const P = await person(); const st = day(-13); db.prepare('INSERT INTO statements(user_id,account_id,period_start,period_end) VALUES(?,?,?,?)').run(P.uid, P.acc, day(-40), today);
  const ins = db.prepare('INSERT INTO transactions(user_id,date,description,amount,category,account_id,seq) VALUES(?,?,?,?,?,?,?)'); let q = 0; for (const t of [...lunches(day(-27), 14, 35), ...lunches(st, 14, 15)]) ins.run(P.uid, t.date, 'Lunch', t.amount, 'Dining', P.acc, q++);
  await P.c('/api/vfc', 'POST', { template: 'dining' }); db.prepare("UPDATE vfc_challenges SET start=?, status='active' WHERE user_id=?").run(st, P.uid);
  const it = (await P.c('/api/outcomes')).j.challenges[0]; const c = it.financial.comparison; assert.ok(c, 'comparison attached');
  assert.equal(c.before.perWeek, 175); assert.equal(c.after.perWeek, 75); assert.equal(c.observed, 'lower'); assert.equal(c.attribution, 'not established'); assert.match(it.note, /does not prove/);
});
test('FRC-R backup and restore keep confirmed contributions and the goal ids inside a recovery change', async () => {
  const P = await person({ checking: 3000 }); const id = await goal(P, 'Apartment', 3000, 1000); await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: 400 }); await P.c('/api/ripple/recovery/apply', 'POST', { option: 'goal', over: 100 });
  const ex = (await P.c('/api/export')).j; assert.equal((await P.c('/api/import', 'POST', { data: ex })).status, 200);
  const g2 = db.prepare('SELECT id, monthly_contribution FROM goals WHERE user_id=?').get(P.uid); assert.equal(g2.monthly_contribution, 400);
  const ch = JSON.parse(db.prepare('SELECT after FROM rfx_plan_changes WHERE user_id=?').get(P.uid).after); assert.equal(ch.parts[0].goalId, g2.id); assert.equal((await P.c('/api/ripple/goal-schedule')).j.goals[0].pending, 100);
});
test('FRC-A8 Payday uses the contribution you confirmed: $400 a month, paid every two weeks = $184.62 a paycheck', async () => {
  // 400 x 12 / 26 = 184.615 -> 184.62; before confirming, Payday's own share is used and labelled nothing
  const P = await person({ checking: 1500 }); const id = await goal(P, 'Apartment', 3000, 1000); const pl0 = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); const g0 = pl0.lines.find(l => l.kind === 'goal');
  await P.c('/api/ripple/goal-schedule', 'PUT', { goalId: id, monthly: 400 }); const pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate === pl0.payDate); const gl = pl.lines.find(l => l.kind === 'goal');
  assert.equal(gl.amount, 184.62); assert.match(gl.note, /you confirmed/); assert.ok(!g0 || g0.amount !== 184.62);
  assert.equal(Math.round(pl.lines.reduce((s2, l) => s2 + l.amount, 0) * 100 + Math.round(pl.unallocated * 100)), Math.round(pl.income * 100), 'every dollar of the paycheck is accounted for once');
});
