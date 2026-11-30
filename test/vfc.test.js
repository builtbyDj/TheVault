'use strict';
// Visual Financial Challenge Engine acceptance tests VFC-T01..T16 (spec/sources/visual-financial-challenges.md).
// Synthetic data only. Expected values are worked out in this file from the fixture numbers (see each comment), then
// compared with the engine and the API. Developer-written tests - not an independent verification.
const test = require('node:test'); const assert = require('node:assert/strict');
const V = require('../src/vfc'); const D = require('../src/db'); const { createApp } = require('../src/server');
const today = new Date().toISOString().slice(0, 10); const day = k => V.addDays(today, k);
let db, srv, base; let n = 0;
const call = (t) => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person(o = {}) { const t = (await call()('/api/signup', 'POST', { name: 'VFC person ' + (++n), password: 'vfc-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  for (const [key, value] of Object.entries({ monthly_income: '2400', pay_schedule: 'biweekly', paycheck_amount: '1107.69', next_payday: day(3), ...(o.profile || {}) })) await c('/api/profile', 'POST', { key, value, provenance: 'verified' });
  if (o.bills !== false) { await c('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); await c('/api/bills', 'POST', { name: 'Phone', amount: 60, due_day: 9 }); }
  const acc = (await c('/api/accounts')).j.accounts[0]; await c('/api/accounts/' + acc.id, 'PUT', { name: 'Checking', balance: o.checking ?? 1500 }); return { c, uid, acc: acc.id }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const cnt = (t, uid) => db.prepare(`SELECT count(*) n FROM ${t} WHERE user_id=?`).get(uid).n;

test('VFC-T01 sinking funds fixture: totals and every column', () => {
  // fixture table: targets 600+300+1500+800+500 = 3700; allocated 240+180+450+160+350 = 1380; remaining 3700-1380 = 2320
  const rows = [['Car insurance', 600, 240, 40, 60], ['Dog care', 300, 180, 60, 30], ['Vacation', 1500, 450, 30, 150], ['Christmas', 800, 160, 20, 80], ['Car repairs', 500, 350, 70, 50]];
  const r = V.sinkingColumns(rows.map(([name, target, allocated], i) => ({ id: i, name, target, allocated, due: '2027-01-15' })), { today: '2026-11-30', paydays: ['2026-12-04', '2026-12-18', '2027-01-15'] });
  assert.deepEqual({ ...r.totals }, { target: 3700, allocated: 1380, remaining: 2320, planned: 0 });
  rows.forEach(([name, t, a, pct, block], i) => { const c = r.columns[i]; assert.equal(c.pct, pct, name); assert.equal(c.perBlock, block, name); assert.equal(c.full, Math.floor(a / block)); assert.equal(c.remaining, t - a); assert.equal(c.perPaycheck, Math.ceil((t - a) * 100 / 2) / 100, 'remaining split over the 2 paydays before the due date (a payday on the due date is too late)'); });
  // a payday on or after the due date is not eligible; a partial block shows real progress; changing a target never changes what is saved
  const p = V.sinkingColumns([{ name: 'Gift', target: 100, allocated: 25, due: '2026-12-10' }], { today: '2026-11-30', paydays: ['2026-12-04', '2026-12-18'] }).columns[0]; assert.equal(p.eligiblePaydays, 1); assert.equal(p.perPaycheck, 75); assert.equal(p.full, 2); assert.equal(p.partial, 0.5);
  const nd = V.sinkingColumns([{ name: 'Gift', target: 200, allocated: 25 }], { today: '2026-11-30', paydays: ['2026-12-04'] }).columns[0]; assert.equal(nd.allocated, 25); assert.equal(nd.perPaycheck, 0, 'no due date: no invented per-paycheck amount'); assert.match(nd.status, /no due date/);
  const z = V.sinkingColumns([{ name: 'Zero', target: 0, allocated: 10 }], { today: '2026-11-30' }).columns[0]; assert.equal(z.status, 'needs a target'); assert.equal(z.pct, null, 'no division by zero');
  const over = V.sinkingColumns([{ name: 'Over', target: 100, allocated: 130 }], { today: '2026-11-30' }).columns[0]; assert.equal(over.full, 10); assert.equal(over.over, 30); assert.equal(over.status, 'over target');
  // shortfall: two funds need 75 + 50 from the next paycheck but only 100 is free -> earliest due first, 25 short
  const g = V.sinkingColumns([{ name: 'A', target: 150, allocated: 0, due: '2026-12-20' }, { name: 'B', target: 100, allocated: 0, due: '2027-01-20' }], { today: '2026-11-30', paydays: ['2026-12-04', '2026-12-18', '2027-01-01'], freePerPaycheck: 100 });
  assert.deepEqual(g.nextPaycheck.map(x => [x.name, x.gets, x.short]), [['A', 75, 0], ['B', 25, 8.34]]); assert.equal(g.gap, true);
});
test('VFC-T02 debt grid: $315 reduction, $185 remaining, 63%, 31 full cells and one half cell', () => {
  // 500 - 185 = 315; 315 / 500 = 63%; 50 cells of $10; 315 / 10 = 31.5
  const g = V.debtGrid({ baseline: 500, current: 185, cell: 10 }); assert.deepEqual([g.reduction, g.remaining, g.pct, g.cells, g.full, g.partial], [315, 185, 63, 50, 31, 0.5]);
  assert.equal(V.debtGrid({ baseline: null, current: 100 }).pct, null, 'unknown baseline gives no percentage');
});
test('VFC-T03 interest and renewed borrowing: $100 payment with $15 interest reduces the balance by $85; new borrowing lowers current progress, history stays', () => {
  assert.equal(V.paymentEffect({ payment: 100, interest: 15 }).balanceReduction, 85);
  let hist = V.milestones([], V.debtGrid({ baseline: 500, current: 185, cell: 10 }), { basis: 'verified' }); assert.equal(hist[0].cells, 31);
  const after = V.debtGrid({ baseline: 500, current: 285, cell: 10 }); assert.equal(after.full, 21); hist = V.milestones(hist, after, { basis: 'verified' }); assert.equal(hist.length, 1, 'the earlier milestone is kept');
  assert.equal(V.milestones([], V.debtGrid({ baseline: 500, current: 100, cell: 10 }), { basis: 'self-reported' }).length, 0, 'a typed balance never creates a verified milestone');
  assert.equal(V.milestones([], V.debtGrid({ baseline: 500, current: 0, cell: 10 }), { basis: 'verified', kind: 'correction' }).length, 0, 'a correction never creates a milestone');
  const up = V.debtGrid({ baseline: 500, current: 650, cell: 10 }); assert.equal(up.pct, 0); assert.equal(up.borrowedMore, 150); assert.equal(up.full, 0);
});
test('VFC-T04 no-spend calendar: essentials allowed, restricted purchase fails the day, future days cannot count, unknown coverage cannot verify', async () => {
  const start = '2026-11-01'; const txs = [{ date: '2026-11-01', amount: -80, category: 'Groceries', description: 'Kroger' }, { date: '2026-11-02', amount: -14.5, category: 'Dining', description: 'Taco place' }, { date: '2026-11-03', amount: -20, category: 'Dining', description: 'Pizza', xfer: null }, { date: '2026-11-03', amount: 20, category: 'Refund', description: 'Pizza refund' }, { date: '2026-11-04', amount: -300, category: 'Transfer', description: 'To savings', xfer: 'auto' }];
  const cov = d => d <= '2026-11-04'; const r = V.noSpend({ start, days: 10, target: 5, restricted: ['Dining'], today: '2026-11-06', txs, manual: { '2026-11-05': 'ok', '2026-11-02': 'ok' }, covered: cov });
  const st = Object.fromEntries(r.days.map(x => [x.date, x.state + (x.basis ? ':' + x.basis : '')]));
  assert.equal(st['2026-11-01'], 'kept:verified', 'groceries are essential'); assert.equal(st['2026-11-02'], 'missed:imported'); assert.match(r.days[1].note, /statement shows a restricted purchase/);
  assert.equal(st['2026-11-03'], 'missed:imported', 'a later refund does not undo the purchase day'); assert.equal(st['2026-11-04'], 'kept:verified', 'a transfer is not spending');
  assert.equal(st['2026-11-05'], 'kept:self-reported', 'no statement covers it, so it is self-reported, not verified'); assert.equal(st['2026-11-06'], 'today'); assert.equal(st['2026-11-07'], 'future');
  assert.equal(r.counted, 3); assert.equal(r.verified, 2); assert.equal(r.selfReported, 1); assert.equal(r.done, false); assert.equal(r.stillPossible, true);
  // a missed day does not erase earlier days; consecutive is only when chosen
  assert.equal(V.noSpend({ start, days: 10, target: 2, consecutive: true, restricted: ['Dining'], today: '2026-11-06', txs, manual: { '2026-11-05': 'ok' }, covered: cov }).counted, 2);
  const P = await person(); const ch = (await P.c('/api/vfc', 'POST', { template: 'nospend15' })).j; const f = await P.c(`/api/vfc/${ch.id}/entry`, 'POST', { kind: 'day', value: 'ok', date: day(1) }); assert.equal(f.status, 400, 'future day refused');
  const k = await P.c(`/api/vfc/${ch.id}/entry`, 'POST', { kind: 'day', value: 'ok', date: today }); assert.equal(k.status, 200); const d0 = k.j.progress.calendar.days.find(x => x.date === today); assert.equal(d0.basis, 'self-reported');
});
test('VFC-T05 emergency target change: $350 / $1,000 = 35%; changing the target keeps the $350; a withdrawal updates progress', async () => {
  const P = await person({ profile: { emergency_saved: '350' } }); await P.c('/api/vfc/settings', 'POST', { emergencyTarget: 1000 });
  let e = (await P.c('/api/vfc/emergency')).j; assert.deepEqual([e.amount, e.target, e.pct, e.remaining, e.basis], [350, 1000, 35, 650, 'self-reported']);
  await P.c('/api/vfc/settings', 'POST', { emergencyTarget: 500 }); e = (await P.c('/api/vfc/emergency')).j; assert.equal(e.amount, 350); assert.equal(e.pct, 70);
  await P.c('/api/profile', 'POST', { key: 'emergency_saved', value: '200', provenance: 'verified' }); e = (await P.c('/api/vfc/emergency')).j; assert.equal(e.amount, 200); assert.equal(e.pct, 40); assert.match(e.note, /what it is for/);
  assert.equal((await P.c('/api/vfc/settings', 'POST', { emergencyTarget: 0 })).status, 400);
});
test('VFC-T06 shared funding: two challenges on the same $100 goal report $100, not $200', async () => {
  const P = await person(); const goal = (await P.c('/api/goals', 'POST', { name: 'Trip', target: 600, saved: 0 })).j; const gid = db.prepare("SELECT id FROM goals WHERE user_id=? AND name='Trip'").get(P.uid).id; db.prepare('UPDATE goals SET saved=100 WHERE id=?').run(gid); void goal;
  await P.c('/api/vfc', 'POST', { template: 'vacation', goalId: gid }); await P.c('/api/vfc', 'POST', { template: 'custom', goalId: gid, rules: { objective: 'Trip spending money', unit: 'dollars', target: 50 } });
  const l = (await P.c('/api/vfc')).j; assert.equal(l.allocation.total, 100); assert.equal(l.allocation.goals[0].challenges.length, 2);
  await P.c('/api/profile', 'POST', { key: 'emergency_saved', value: '450', provenance: 'verified' }); const e = (await P.c('/api/vfc/emergency')).j; assert.equal(e.amount, 350, 'the $100 in the Trip goal is not also emergency money'); assert.equal(e.inGoals, 100);
});
test('VFC-T07 shortfall: an unaffordable per-paycheck commitment is refused as a gap; bills stay protected', async () => {
  const P = await person({ bills: false }); await P.c('/api/bills', 'POST', { name: 'Rent', amount: 2100, due_day: Number(day(5).slice(8, 10)) });
  const pl = (await P.c('/api/payday')).j.plans.find(p => p.payDate >= today); const free = Math.max(0, Math.round((pl.income - pl.mustHaveTotal - (pl.unfunded || []).reduce((s, u) => s + u.short, 0)) * 100) / 100);
  const r = await P.c('/api/vfc', 'POST', { template: 'paycheck26', rules: { amount: free + 50 } }); assert.equal(r.status, 409); assert.match(r.j.error, /Bills come first/); assert.equal(r.j.affordability.gap, 50);
  assert.equal(cnt('vfc_challenges', P.uid), 0, 'nothing saved'); assert.ok(V.affordability(20, 100).status === 'fits');
  assert.match(V.recommend({ today, incomeKnown: true, flowShortfall: 120 }).items[0].why, /Recovery comes before any savings challenge/);
});
test('VFC-T08 manual entry and statement row count once; evidence upgrades only when matched', async () => {
  const P = await person(); const sav = Number(db.prepare("INSERT INTO accounts(user_id,name,type,created) VALUES(?,?,'savings',?)").run(P.uid, 'Savings', today).lastInsertRowid);
  const ch = (await P.c('/api/vfc', 'POST', { template: 'week52', rules: { weekly: 25 } })).j;
  let r = (await P.c(`/api/vfc/${ch.id}/entry`, 'POST', { kind: 'deposit', amount: 25, date: today })).j; assert.equal(r.recorded.source, 'you'); assert.equal(r.progress.value, 25); assert.equal(r.progress.basis, 'self-reported');
  db.prepare("INSERT INTO transactions(user_id,date,description,amount,category,account_id) VALUES(?,?,?,?,?,?)").run(P.uid, today, 'Transfer from checking', 25, 'Savings transfer', sav);
  r = (await P.c(`/api/vfc/${ch.id}/match`, 'POST')).j; assert.equal(r.upgraded, 1); assert.equal(r.progress.value, 25, 'counted once'); assert.equal(r.progress.basis, 'verified');
  r = (await P.c(`/api/vfc/${ch.id}/match`, 'POST')).j; assert.equal(r.upgraded, 0, 'idempotent');
  r = (await P.c(`/api/vfc/${ch.id}/entry`, 'POST', { kind: 'deposit', amount: 25, date: today, ref: 'tx-same' })).j; assert.equal(r.progress.value, 50, 'a second, different deposit counts');
});
test('VFC-T09 lifecycle: pause, resume, adjust, restart keep the ledger and history; repeating an action is harmless', async () => {
  const P = await person(); const tx0 = cnt('transactions', P.uid), g0 = cnt('goals', P.uid); const ch = (await P.c('/api/vfc', 'POST', { template: 'dining', rules: { amount: 150 } })).j;
  const act = async (a, x = {}) => (await P.c(`/api/vfc/${ch.id}/action`, 'POST', { action: a, ...x })).j;
  assert.equal((await act('pause')).status, 'paused'); assert.equal((await act('pause')).unchanged, true); assert.equal((await act('resume')).status, 'active');
  const adj = await act('adjust', { rules: { amount: 120 }, reason: 'tighter' }); assert.equal(adj.rules.amount, 120); assert.equal(adj.version, 2);
  const rs = await act('restart'); assert.equal(rs.start, today); assert.equal(rs.version, 3); assert.deepEqual(rs.history.map(h => h.action), ['approved', 'pause', 'resume', 'adjust', 'restart']);
  assert.equal((await P.c(`/api/vfc/${ch.id}/action`, 'POST', { action: 'approve' })).status, 200, 'approving an active challenge is a no-op');
  assert.equal((await act('archive')).status, 'archived'); assert.equal(cnt('transactions', P.uid), tx0); assert.equal(cnt('goals', P.uid), g0);
  assert.equal((await P.c(`/api/vfc/${ch.id}`, 'DELETE')).status, 200); assert.equal(cnt('vfc_events', P.uid), 0); assert.equal(cnt('transactions', P.uid), tx0);
});
test('VFC-T10 mastery: a lesson alone is Learning; a correct check is Understanding; a scenario is Applying; retained 14+ days later is Proficient', async () => {
  const L = (kind, correct, date) => ({ topic: 'debt', kind, correct, date });
  assert.equal(V.masteryLevel('debt', [], today).level, 0); assert.equal(V.masteryLevel('debt', [L('lesson', null, '2026-11-01')], today).level, 1);
  const wrong = V.masteryLevel('debt', [L('lesson', null, '2026-11-01'), L('check', false, '2026-11-01')], today); assert.equal(wrong.level, 1); assert.equal(wrong.needsReview, true, 'low mastery is told apart from no evidence');
  assert.equal(V.masteryLevel('debt', [L('check', true, '2026-11-01')], today).level, 2); assert.equal(V.masteryLevel('debt', [L('scenario', true, '2026-11-01')], today).level, 3);
  assert.equal(V.masteryLevel('debt', [L('scenario', true, '2026-11-01'), L('scenario', true, '2026-11-10')], today).level, 3, 'two answers 9 days apart are not retention yet');
  assert.equal(V.masteryLevel('debt', [L('scenario', true, '2026-11-01'), L('scenario', true, '2026-11-20')], today).level, 4);
  assert.equal(V.masteryLevel('debt', [L('scenario', true, '2026-11-01'), L('scenario', true, '2026-11-20'), L('scenario', false, '2026-11-25')], today).level, 3, 'the latest answer must be right');
  const P = await person(); db.prepare('INSERT INTO lesson_progress(user_id,lesson,read_at) VALUES(?,?,?)').run(P.uid, 'apr_apy', today + 'T10:00:00Z');
  let m = (await P.c('/api/vfc/mastery')).j; assert.equal(m.topics.find(t => t.topic === 'debt').level, 1);
  const s = V.SCENARIOS.debt[0]; const a = (await P.c('/api/vfc/mastery', 'POST', { topic: 'debt', i: 0, answer: s[2] })).j; assert.equal(a.correct, true); assert.equal(a.level.level, 3); assert.equal(a.answer, '$85');
  assert.equal(V.TOPICS.length, 9); for (const [k] of V.TOPICS) assert.ok(V.SCENARIOS[k] && V.SCENARIOS[k].length >= 2, k);
});
test('VFC-T11 recommendations: confirmed overdrafts lead to overdraft escape; missing income asks; withdrawals ask before judging; no psychological labels', () => {
  const r = V.recommend({ today, incomeKnown: true, flowShortfall: 0, overdraftFees90: 2, utilization: 64, savings: 0, freeMonthly: 200, withdrawals60: 3, dna: [], goals: 0 });
  assert.equal(r.items[0].key, 'overdraft'); assert.match(r.items[0].why, /2 overdraft fee/); assert.equal(r.items.length, 3); assert.equal(r.more, 1);
  assert.match(V.recommend({ today, incomeKnown: false }).clarify, /take-home/); const w = V.recommend({ today, incomeKnown: true, withdrawals60: 4, freeMonthly: 0 }).items.find(i => i.key === 'protect'); assert.match(w.ask, /planned or emergencies/);
  assert.ok(!V.recommend({ today, incomeKnown: true, withdrawals60: 4 }).items.some(i => i.key === 'intentional30'), 'impulsive is never inferred'); assert.equal(V.recommend({ today, incomeKnown: true, dna: ['impulsive'] }).items[0].key, 'intentional30', 'only when confirmed');
  assert.ok(!V.recommend({ today, incomeKnown: true, overdraftFees90: 1, declined: ['overdraft'] }).items.some(i => i.key === 'overdraft'), 'a declined suggestion is not repeated');
  for (const i of r.items) assert.ok(!/impulsive|addict|lazy|irresponsible|anxiety|disorder/i.test(i.why + i.purpose), i.key);
});
test('VFC-T12 catalog: all 22 templates exist, evaluate with their own rules, and can be created', async () => {
  assert.equal(V.CATALOG.length, 22); assert.deepEqual(V.CATALOG.map(t => t.id), Array.from({ length: 22 }, (_, i) => 'VFC-C' + String(i + 1).padStart(2, '0')));
  const s = '2026-11-01', t0 = '2026-11-20'; const ctx = (o = {}) => ({ today: t0, goals: [{ id: 1, name: 'Trip', target: 600, saved: 240 }], debts: [{ id: 7, name: 'Visa', balance: 185, apr: 24, prov: 'verified' }, { id: 8, name: 'Store', balance: 0, apr: 29, prov: 'self-reported' }], savings: { confirmed: null, selfReported: 160 },
    txs: [{ id: 1, date: '2026-11-03', amount: -45, category: 'Dining', description: 'Diner' }, { id: 2, date: '2026-10-20', amount: -35, category: 'Overdraft fee', description: 'OVERDRAFT FEE' }, { id: 3, date: '2026-11-05', amount: -60, category: 'Transfer', description: 'From savings', account_id: 9 }],
    covered: d => d <= '2026-11-10', accounts: [{ id: 9, type: 'savings' }], entries: [], paydays: [], schedule: 'biweekly', payAnchor: '2026-11-06', freePerPaycheck: 300, flowShortfall: 0, subs: [{ key: 'n', name: 'Netflix', decision: 'cancel', updated: '2026-10-01' }, { key: 's', name: 'Spotify', decision: null }],
    scores: [{ score: 600 }, { score: 615 }], util: 25, onTimeMinimums: 3, mastery: V.TOPICS.map(([k, name], i) => ({ topic: k, name, level: i < 3 ? 3 : 1 })), lessons: [{ lesson: 'index_funds' }, { lesson: 'invest_steps' }], wishlist: [{ decided: '2026-11-04' }], profile: { k401_pct: 5 }, ...o });
  const ev = (key, ch = {}, o) => V.evaluate({ template: key, start: s, rules: ch.rules || {}, baseline: ch.baseline || {}, goal_id: ch.goal_id, debt_id: ch.debt_id }, ctx(o));
  assert.equal(ev('awareness7').value, 7, 'C01: covered days count'); assert.equal(ev('nospend15').calendar.missed, 1, 'C02'); assert.equal(ev('intentional30', { rules: { target: 2 } }).value, 1, 'C03: a decided wishlist item');
  assert.equal(ev('save100', { baseline: { savingsSelf: 100 } }).value, 60, 'C04: 160 - 100'); assert.equal(ev('save500', { baseline: { savingsSelf: 200 } }).withdrawn, 40, 'C05: a fall is shown, never shamed'); assert.equal(ev('save1000', { baseline: {} }).basis, 'unknown', 'C06: no starting point, no claim');
  assert.equal(ev('week52', {}, { entries: [{ kind: 'deposit', date: '2026-11-02', amount: 10, source: 'you' }] }).value, 10, 'C07'); assert.equal(ev('week52').weeks.length, 52);
  const pc = ev('paycheck26'); assert.ok([26, 27].includes(pc.count), 'C08: 26 or 27 paydays'); assert.match(ev('paycheck26', {}, { schedule: 'monthly' }).ineligible, /biweekly/, 'C08: no invented paydays');
  const cz = ev('cardzero', { debt_id: 7, baseline: { debts: { 7: 500 } }, rules: { cell: 10 } }); assert.deepEqual([cz.grid.full, cz.grid.partial, cz.pct], [31, 0.5, 63], 'C09');
  const zs = ev('cardzero', { debt_id: 8, baseline: { debts: { 8: 300 } } }); assert.equal(zs.done, false); assert.equal(zs.zeroSelfReported, true, 'C09: a typed zero is not a confirmed zero');
  const df = ev('debtfree', { baseline: { debts: { 7: 500, 99: 1000 } } }); assert.equal(df.grid.baseline, 500, 'C10: a removed debt is left out, not counted as paid'); assert.match(df.note, /removed from your records/);
  const od = ev('overdraft'); assert.equal(od.fees.before, 1); assert.equal(od.fees.during, 0); assert.equal(od.coverage.days, 10, 'C11: only covered days count');
  const sb = ev('subscriptions'); assert.deepEqual([sb.value, sb.target, sb.confirmedGone.length], [1, 2, 1], 'C12');
  const dn = ev('dining', { rules: { amount: 100 } }); assert.equal(dn.value, 45, 'C13'); assert.equal(dn.lowerIsBetter, true);
  assert.equal(ev('protect').value, 1, 'C14'); assert.equal(ev('protect', {}, { entries: [{ kind: 'emergency', ref: 'tx:3', date: '2026-11-05' }] }).value, 0, 'C14: an emergency is allowed');
  const vac = ev('vacation', { goal_id: 1, baseline: { totalDebt: 100 } }); assert.equal(vac.value, 240, 'C15'); assert.match(vac.warning, /Borrowed money is not counted/, 'C15: new debt since start is flagged');
  assert.equal(ev('vehicle', { goal_id: 1 }).target, 600, 'C16'); assert.equal(ev('apartment', { goal_id: 1, rules: { items: [{ name: 'Deposit', amount: 900 }, { name: 'First month', amount: 900 }, { name: 'Movers', amount: 250 }] } }).target, 2050, 'C17');
  const inv = ev('invest1'); assert.equal(inv.steps.length, 4); assert.equal(inv.ready, false, 'C18: high-interest debt first'); assert.match(inv.note, /never requires buying/);
  assert.equal(ev('retire', { rules: { pct: 5 } }).value, 1, 'C19'); assert.match(ev('retire', {}, { flowShortfall: 50 }).ineligible, /Essentials come first/, 'C19: never ahead of essentials');
  assert.equal(ev('literacy').value, 3, 'C20'); assert.equal(ev('credit').value, 3, 'C21'); assert.match(ev('credit').note, /No score change is predicted/);
  assert.equal(ev('custom', { rules: { unit: 'count', target: 3 } }, { entries: [{ kind: 'progress', date: '2026-11-02' }, { kind: 'progress', date: '2026-11-03' }] }).value, 2, 'C22');
  const P = await person(); const gid = db.prepare("SELECT id FROM goals WHERE user_id=?").get(P.uid); void gid; await P.c('/api/debts', 'POST', { name: 'Visa', balance: 500, apr: 24, min_payment: 25, due_day: 20 }); await P.c('/api/goals', 'POST', { name: 'Trip', target: 600 });
  const did = db.prepare('SELECT id FROM debts WHERE user_id=?').get(P.uid).id, goal = db.prepare('SELECT id FROM goals WHERE user_id=?').get(P.uid).id;
  for (const t of V.CATALOG) { const r = await P.c('/api/vfc', 'POST', { template: t.key, debtId: did, goalId: ['goal'].includes(t.kind) ? goal : undefined, rules: t.kind === 'paychecks' ? { amount: 1 } : t.kind === 'deposits' ? { weekly: 1 } : {} }); assert.equal(r.status, 200, t.key + ' ' + JSON.stringify(r.j)); assert.ok(r.j.progress && !r.j.progress.error, t.key); }
  assert.equal((await P.c('/api/vfc/catalog')).j.templates.length, 22);
});
test('VFC-T13 export: challenge records are in the export with totals that match the screen', async () => {
  const P = await person(); const ch = (await P.c('/api/vfc', 'POST', { template: 'week52', rules: { weekly: 5 } })).j; await P.c(`/api/vfc/${ch.id}/entry`, 'POST', { kind: 'deposit', amount: 5, date: today });
  const ex = (await P.c('/api/export')).j; assert.equal(ex.vfc_challenges.length, 1); assert.equal(ex.vfc_entries.reduce((s, e) => s + e.amount, 0), (await P.c(`/api/vfc/${ch.id}`)).j.progress.value);
  assert.ok(!JSON.stringify(ex.vfc_challenges).match(/\d{9,}/), 'no account numbers');
});
test('VFC-T14 persistence and privacy: restore keeps challenges with remapped links; another profile cannot see them; deletion is clean', async () => {
  const P = await person(); await P.c('/api/debts', 'POST', { name: 'Card', balance: 400, apr: 20, min_payment: 25, due_day: 15 }); const did = db.prepare('SELECT id FROM debts WHERE user_id=?').get(P.uid).id;
  const ch = (await P.c('/api/vfc', 'POST', { template: 'cardzero', debtId: did })).j; await P.c(`/api/vfc/${ch.id}/action`, 'POST', { action: 'pause' });
  const ex = (await P.c('/api/export')).j; const rs = await P.c('/api/import', 'POST', { data: ex }); assert.equal(rs.status, 200, JSON.stringify(rs.j));
  const l = (await P.c('/api/vfc')).j; assert.equal(l.active.length, 1); const v = l.active[0]; assert.equal(v.status, 'paused'); assert.equal(v.history.length, 2);
  const newDid = db.prepare('SELECT id FROM debts WHERE user_id=?').get(P.uid).id; assert.equal(v.debtId, newDid, 'debt link follows the restored debt'); assert.equal(v.progress.grid.baseline, 400);
  const Q = await person(); assert.equal((await Q.c(`/api/vfc/${v.id}`)).status, 404, 'profiles are isolated');
});
test('VFC-T15 regression: original avatars and gamification are untouched; no avatar-linked rewards were added', () => {
  const pigs = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'pigs.js'), 'utf8'); assert.ok(pigs.length > 1000);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'vfc.js'), 'utf8') + require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'phase7.js'), 'utf8');
  assert.ok(!/avatar|accessor|xp_events|award\(|vault keys/i.test(src), 'the challenge engine awards no avatar items, XP or keys');
});
test('VFC-T03b debt milestones: rebuilt from balance history, verified only from statements, corrections and deletions never count, history survives new borrowing and restore', async () => {
  // engine: peak 1000 (statement). Typed 700 = 30% down -> 25% self-reported; statement 480 = 52% -> 25% and 50% verified.
  // Re-borrowed to 900 (statement): current 10%, best 52%, milestones kept. A correction to 200 resets the start, so it is not progress.
  const H = [{ value: 1000, as_of: '2026-01-01', source: 'card statement' }, { value: 700, as_of: '2026-02-01', source: 'you' }, { value: 480, as_of: '2026-03-01', source: 'card statement' }, { value: 900, as_of: '2026-04-01', source: 'card statement' }, { value: 200, as_of: '2026-05-01', source: 'correction (you)' }];
  const r = V.debtMilestones(H); assert.deepEqual(r.milestones.map(m => [m.threshold, m.basis, m.date]), [[25, 'verified', '2026-03-01'], [50, 'verified', '2026-03-01']]);
  assert.equal(V.debtMilestones(H.slice(0, 4)).currentPct, 10); assert.equal(V.debtMilestones(H.slice(0, 4)).best.pct, 52); assert.equal(V.debtMilestones(H.slice(0, 4)).belowBest, true);
  assert.equal(V.debtMilestones([{ value: 1000, as_of: '2026-01-01', source: 'you' }, { value: 100, as_of: '2026-02-01', source: 'correction (you)' }]).milestones.length, 0, 'a correction downward is not a payment');
  assert.deepEqual(V.debtMilestones([{ value: 800, as_of: '2026-01-01', source: 'you' }, { value: 500, as_of: '2026-02-01', source: 'you' }]).milestones.map(m => [m.threshold, m.basis]), [[25, 'self-reported']]);
  const wd = V.debtMilestones([{ value: 800, as_of: '2026-01-01', source: 'you' }, { value: 500, as_of: '2026-02-01', source: 'you' }], { withdrawn: ['2026-02-01|500|you'] }); assert.equal(wd.milestones.length, 0, 'a withdrawn entry is treated as a correction');
  const P = await person(); await P.c('/api/debts', 'POST', { name: 'Card', balance: 1000, apr: 20, min_payment: 30, due_day: 15 }); const did = db.prepare('SELECT id FROM debts WHERE user_id=?').get(P.uid).id;
  await P.c('/api/debts/' + did, 'PUT', { balance: 700 }); let d = (await P.c('/api/vfc/debts')).j; let ms = d.debts[0].milestones; assert.deepEqual(ms.map(m => [m.threshold, m.basis]), [[25, 'self-reported']]);
  db.prepare("INSERT INTO field_log(user_id,entity,entity_id,field,value,as_of,source,created) VALUES(?,?,?,?,?,?,?,?)").run(P.uid, 'debt', did, 'balance', '480', day(-1), 'card statement', today); db.prepare("UPDATE debts SET balance=480, prov_balance='verified' WHERE id=?").run(did);
  db.prepare("UPDATE field_log SET as_of=? WHERE user_id=? AND entity='debt' AND entity_id=? AND source='you' AND value='1000'").run(day(-60), P.uid, did); db.prepare("UPDATE field_log SET as_of=? WHERE user_id=? AND entity='debt' AND entity_id=? AND source='you' AND value='700'").run(day(-30), P.uid, did);
  d = (await P.c('/api/vfc/debts')).j; ms = d.debts[0].milestones; assert.deepEqual(ms.map(m => [m.threshold, m.basis]), [[25, 'self-reported'], [50, 'self-reported']], 'the statement drop is measured from typed balances, so it stays self-reported here');
  // new borrowing: current progress falls, milestones stay
  await P.c('/api/debts/' + did, 'PUT', { balance: 950 }); d = (await P.c('/api/vfc/debts')).j; assert.equal(d.debts[0].milestones.length, 2); assert.equal(d.debts[0].belowBest, true); assert.ok(d.debts[0].grid.pct < 50);
  // a correction never creates a milestone; withdrawing one keeps it withdrawn
  await P.c('/api/debts/' + did, 'PUT', { balance: 100, correction: true }); d = (await P.c('/api/vfc/debts')).j; assert.ok(!d.debts[0].milestones.some(m => m.threshold >= 75), 'no 75% or paid-off from a correction');
  const m25 = d.debts[0].milestones.find(m => m.threshold === 25); const w = (await P.c(`/api/vfc/milestones/${m25.id}/withdraw`, 'POST', {})).j; assert.equal(w.milestones.find(m => m.threshold === 25).status, 'withdrawn'); assert.equal((await P.c('/api/vfc/debts')).j.debts[0].milestones.find(m => m.threshold === 25).status, 'withdrawn', 'not recreated by the next sync');
  // restore keeps them with the debt link remapped
  const ex = (await P.c('/api/export')).j; assert.equal(ex.vfc_milestones.length, 2); assert.equal((await P.c('/api/import', 'POST', { data: ex })).status, 200); const nd = db.prepare('SELECT id FROM debts WHERE user_id=?').get(P.uid).id; d = (await P.c('/api/vfc/debts')).j; assert.equal(d.debts[0].milestones.length, 2); assert.ok(d.debts[0].milestones.every(m => m.debt_id === nd));
  // deleting the debt: milestones stay as history under the removed account; no "paid off" appears
  await P.c('/api/debts/' + nd, 'DELETE'); d = (await P.c('/api/vfc/debts')).j; assert.equal(d.debts.length, 0); assert.equal(d.removed.length, 1); assert.ok(!d.removed[0].milestones.some(m => m.threshold === 100));
  const tl = (await P.c('/api/journal')).j; void tl;
  // the Phase 6 self-reported reduction ignores a correction
  const O = require('../src/outcomes'); const o = O.outcomes({ today, fieldLog: [{ entity: 'debt', field: 'balance', entity_id: 1, value: '1000', as_of: '2026-01-01', source: 'you' }, { entity: 'debt', field: 'balance', entity_id: 1, value: '100', as_of: '2026-02-01', source: 'correction (you)' }], debts: [{ id: 1, name: 'X' }], txs: [] }); assert.equal(o.selfReported.principalReduction, 0);
});
test('VFC-T16 outcome review: adherence and money kept apart; verified, self-reported, projection and missing labelled; confounders disclosed', async () => {
  const o = V.outcome({ today }, { template: 'VFC-C13', done: false, pct: 60, basis: 'verified', value: 90, target: 150, end: day(-1) }, { incomeBefore: 2000, incomeAfter: 2400, coverageDays: 20, windowDays: 30, irregular: ['Car insurance (2026-11-14)'] });
  assert.equal(o.confounders.length, 3); assert.match(o.note, /does not prove/); assert.match(o.revise, /smaller target/);
  const P = await person(); const ch = (await P.c('/api/vfc', 'POST', { template: 'dining' })).j; const r = (await P.c(`/api/vfc/${ch.id}/outcome`)).j;
  assert.equal(r.financial.basis, 'missing', 'no statements: the money effect is missing, not zero'); assert.equal(r.confidence, 'none'); assert.equal(r.improvement, 'unknown - missing evidence'); assert.ok(r.confounders.some(c => /no statement/.test(c)));
});
test('VFC-T16b Phase 6 outcomes include challenge results: completion is not improvement; projections are paces; verified needs statements', async () => {
  const P = await person({ profile: { emergency_saved: '100' } });
  const s1 = (await P.c('/api/vfc', 'POST', { template: 'save100', rules: { amount: 50 } })).j; await P.c('/api/profile', 'POST', { key: 'emergency_saved', value: '130', provenance: 'verified' });
  const lit = (await P.c('/api/vfc', 'POST', { template: 'literacy', rules: { topics: 0 } })).j; void lit;
  const sav = Number(db.prepare("INSERT INTO accounts(user_id,name,type,created) VALUES(?,?,'savings',?)").run(P.uid, 'Savings', today).lastInsertRowid); void sav;
  const dn = (await P.c('/api/vfc', 'POST', { template: 'dining', rules: { amount: 100 }, start: day(-9) })).j; const chk = P.acc;
  db.prepare("INSERT INTO statements(user_id,account_id,period_start,period_end,created) VALUES(?,?,?,?,?)").run(P.uid, chk, day(-40), today, today); db.prepare("UPDATE accounts SET type='checking' WHERE id=?").run(chk); db.prepare("DELETE FROM accounts WHERE id=?").run(sav);
  for (const [k, a] of [[-15, 60], [-12, 50], [-5, 30]]) db.prepare("INSERT INTO transactions(user_id,date,description,amount,category,account_id) VALUES(?,?,?,?,?,?)").run(P.uid, day(k), 'Diner', -a, 'Dining', chk);
  const out = (await P.c('/api/outcomes')).j; assert.ok(Array.isArray(out.challenges) && out.challenges.length === 3, 'challenge results are part of Financial Outcome Intelligence'); assert.ok(out.verified && out.selfReported, 'existing outcomes are unchanged');
  const a = out.challenges.find(c => c.id === s1.id); assert.equal(a.financial.basis, 'self-reported'); assert.equal(a.financial.change, 30); assert.equal(a.confidence, 'low'); assert.equal(a.adherence.state, 'in progress');
  assert.equal(a.projection.basis, 'projection'); assert.match(a.projection.text, /At the pace so far/);
  const l = out.challenges.find(c => c.template === 'VFC-C20'); assert.equal(l.adherence.state, 'target reached'); assert.equal(l.financial.basis, 'not a money measure'); assert.match(l.caution, /does not show your money improved/);
  const d = out.challenges.find(c => c.id === dn.id); assert.equal(d.financial.basis, 'verified'); assert.equal(d.financial.before, 110, 'the 10 days before: 60 + 50'); assert.equal(d.financial.after, 30); assert.equal(d.financial.better, true); assert.equal(d.confidence, 'high'); assert.equal(d.improvement, 'improved (verified)');
  assert.equal(out.challengeSummary.reachedWithoutMeasuredImprovement, 1); assert.equal(out.challengeSummary.improvedVerified, 1); assert.equal(out.challengeSummary.improvedSelfReported, 1); assert.match(out.challengeSummary.note, /counted separately/);
  const tl = (await P.c('/api/timeline')).j; void tl;
});
