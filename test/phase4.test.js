// Phase 4: change events (pivot engine), life changes, raises, Life Calendar, annual forecaster, reminders, two paycheck
// schedules. Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const CH = require('../src/changes'); const LC = require('../src/lifecal'); const PD = require('../src/payday');

const ctx = { profile: { monthly_income: '3200', pay_schedule: 'biweekly' }, bills: [{ id: 1, name: 'Rent', amount: 1230 }], debts: [{ id: 7, name: 'Visa', balance: 900, min_payment: 35 }], ppy: 26 };
test('P4-02: all twelve life-change types produce reversible operations; missing facts are asked for', () => {
  const cases = {
    raise: { newPaycheck: 2000, effectiveDate: '2027-01-15' }, job_loss: { effectiveDate: '2027-01-15', replacementMonthly: 0 }, rent_increase: { billId: 1, newAmount: 1300, effectiveDate: '2027-02-01' },
    debt_paid_off: { debtId: 7, effectiveDate: '2027-01-10' }, new_loan: { name: 'Auto', balance: 15000, apr: 7, minPayment: 300, dueDay: 12, effectiveDate: '2027-01-12' }, medical_emergency: { amount: 900, effectiveDate: '2027-01-05' },
    new_subscription: { name: 'Gym', amount: 30, frequency: 'monthly', effectiveDate: '2027-01-03' }, separation: { newMonthlyIncome: 2600, effectiveDate: '2027-02-01' }, moving: { rentBillId: 1, newRent: 1100, moveCost: 1500, effectiveDate: '2027-03-01' },
    business: { startup: 800, monthlyCosts: 60, effectiveDate: '2027-02-01' }, unexpected_expense: { name: 'Car repair', amount: 700, effectiveDate: '2027-01-20' }, new_goal: { name: 'Trip', target: 1500, effectiveDate: '2027-08-01' } };
  assert.equal(Object.keys(CH.TYPES).length, 12); assert.deepEqual(Object.keys(cases).sort(), Object.keys(CH.TYPES).sort());
  for (const [k, inp] of Object.entries(cases)) { const p = CH.plan(k, inp, ctx); assert.ok(!p.missing && !p.error, k + JSON.stringify(p)); assert.ok(p.ops.length >= 1, k); assert.ok(p.reassess.length >= 1, k); assert.ok(CH.plan(k, {}, ctx).missing.length >= 1, k + ' asks'); }
  assert.equal(CH.plan('raise', cases.raise, ctx).monthlyIncome, 1133.33, '2,000 x 26 / 12 = 4,333.33 vs 3,200');
  assert.equal(CH.plan('debt_paid_off', cases.debt_paid_off, ctx).monthlyCost, -35); assert.match(CH.plan('debt_paid_off', cases.debt_paid_off, ctx).notes[0], /counted once/);
  assert.equal(CH.plan('job_loss', cases.job_loss, ctx).mode, 'survival'); assert.match(CH.plan('business', cases.business, ctx).notes[0], /not counted until it is received/);
});
test('P4-03 raise fixture: $54,000 to $75,000 = +$21,000 (+38.9%), $4,500 to $6,250 a month gross; net only from the paystub; the gap is not filled with a paycheck', () => {
  const r = CH.raiseFacts({ oldGross: 54000, newGross: 75000, lastOldPay: '2027-01-01', effectiveDate: '2027-01-29' }, { ppy: 26 });
  assert.equal(r.grossChange, 21000); assert.equal(r.grossPct, 38.9); assert.deepEqual(r.monthlyGross, [4500, 6250]); assert.match(r.text, /Take-home depends on taxes, benefits and deductions/);
  assert.equal(r.gapDays, 28); assert.match(r.gapText, /No paycheck is planned in between/);
  assert.deepEqual(CH.plan('raise', { effectiveDate: '2027-01-29' }, ctx).missing, ['New take-home per paycheck (from your paystub)'], 'gross alone is never used as take-home');
});
test('P4-04/05: an annual pet cost appears once on its date, is reserved across paychecks, and marks that month as heavier', () => {
  const bills = [{ id: 1, name: 'Rent', amount: 1000, due_day: 1, frequency: 'monthly' }, { id: 2, name: 'Dog vaccines', amount: 240, due_day: 10, due_month: 4, frequency: 'yearly' }];
  const e = LC.build({ from: '2027-01-01', to: '2027-12-31', today: '2027-01-01', bills, reserved: { dogvaccines: 60 } });
  const dog = e.filter(x => x.name === 'Dog vaccines'); assert.equal(dog.length, 1); assert.equal(dog[0].date, '2027-04-10'); assert.equal(dog[0].status, 'reserving'); assert.equal(dog[0].reservedSoFar, 60);
  assert.equal(e.filter(x => x.name === 'Rent').length, 12);
  const f = LC.forecast(e, '2027-01-01'); const apr = f.months.find(m => m.month === '2027-04'); assert.equal(apr.expensive, true); assert.equal(apr.overTypical, 240); assert.equal(f.typicalMonth, 1000); assert.match(f.text, /April 2027 \(Dog vaccines\)/);
  const plans = PD.generatePlans({ frequency: 'biweekly', anchor: '2027-01-08', expected: 2000, count: 6, bills: [{ name: 'Rent', amount: 1000, dueDay: 1, frequency: 'monthly' }, { name: 'Dog vaccines', amount: 240, dueDay: 10, dueMonth: 4, frequency: 'yearly' }], debts: [] }).plans;
  for (const pl of plans) { const s = pl.lines.filter(l => l.kind === 'sinking' && l.bill === 'Dog vaccines'); assert.equal(s.length, 1); assert.equal(s[0].amount, Math.round(240 / 26 * 100) / 100); assert.ok(!pl.lines.some(l => l.kind === 'bill' && /Dog/.test(l.name)), 'never taken a second time'); }
});
test('P4-04: a past date is overdue only with evidence - never assumed missed or paid', () => {
  const bills = [{ id: 1, name: 'Phone', amount: 60, due_day: 5, frequency: 'monthly' }]; const args = { from: '2027-01-01', to: '2027-01-31', today: '2027-01-20', bills };
  assert.equal(LC.build(args).find(e => e.name === 'Phone').status, 'not confirmed', 'no statements, no plan: unknown');
  assert.equal(LC.build({ ...args, coveredThrough: '2027-01-15' }).find(e => e.name === 'Phone').status, 'overdue', 'statements cover the date and show no payment');
  assert.equal(LC.build({ ...args, planned: { 'phone|2027-01-05': true } }).find(e => e.name === 'Phone').status, 'overdue', 'an approved plan item is unpaid');
  assert.equal(LC.build({ ...args, coveredThrough: '2027-01-15', paid: [{ name: 'Phone', date: '2027-01-06' }] }).find(e => e.name === 'Phone').status, 'paid');
  assert.equal(LC.reminders({ entries: LC.build(args), today: '2027-01-20' }).reminders.length, 0);
});
test('P4-06 reminders: explained with a next action; no amounts on the lock screen by default; topics, snooze and dismiss respected; never claims a payment cleared', () => {
  const entries = [{ date: '2027-01-03', name: 'Car payment', kind: 'payment', amount: 412, status: 'unconfirmed', account: 'Checking' }, { date: '2027-01-31', name: 'Dog vaccines', kind: 'payment', amount: 240, sinking: true, reservedSoFar: 0, status: 'unconfirmed' }, { date: '2027-01-01', name: 'Payday', kind: 'payday', amount: 1500 }, { date: '2026-12-28', name: 'Phone', kind: 'payment', amount: 60, status: 'overdue' }, { date: '2027-03-15', name: 'Lease ends', kind: 'appointment' }];
  const r = LC.reminders({ entries, today: '2027-01-01', balances: [{ name: 'Checking', balance: 800, balanceDate: '2026-12-30' }] });
  const car = r.reminders.find(x => /Car payment/.test(x.title)); assert.match(car.title, /due in 2 days - \$412\.00/); assert.match(car.prep, /Checking \$800\.00 as of 2026-12-30/); assert.ok(!/\$/.test(car.lockScreen), 'no amount on the lock screen');
  assert.match(r.reminders.find(x => x.topic === 'annual').action, /next two paycheck plans/); assert.match(r.reminders.find(x => x.topic === 'paydays').action, /Confirm the amount you received/);
  assert.match(r.reminders.find(x => x.topic === 'overdue').prep, /I will not assume it cleared/); assert.match(r.reminders.find(x => x.topic === 'lease').action, /simulator/);
  assert.ok(!/cleared\b(?! - )/.test(JSON.stringify(r.reminders).replace('I will not assume it cleared', '')));
  assert.equal(LC.reminders({ entries, today: '2027-01-01', prefs: { topics: { bills: false } } }).reminders.some(x => x.topic === 'bills'), false);
  assert.equal(LC.reminders({ entries, today: '2027-01-01', state: { [car.key]: { snoozedUntil: '2027-01-02' } } }).reminders.some(x => x.key === car.key), false);
  assert.equal(r.delivery.outside, false); assert.match(r.delivery.text, /not available in this edition/);
  assert.equal(LC.inQuiet(23, { quietStart: 22, quietEnd: 7 }), true); assert.equal(LC.inQuiet(12, { quietStart: 22, quietEnd: 7 }), false);
});
test('P4-01 (from P2-12): payday plans combine two paycheck schedules; each check pays what is due before the next', () => {
  const o = PD.generatePlans({ frequency: 'biweekly', anchor: '2027-01-08', expected: 1500, count: 4, bills: [{ name: 'Rent', amount: 1200, dueDay: 1, frequency: 'monthly' }], debts: [], second: { frequency: 'weekly', anchor: '2027-01-05', amount: 300, name: 'Second job' } });
  assert.equal(o.combined, true); assert.ok(o.plans.some(p => p.sources.includes('Second job'))); assert.ok(o.plans.some(p => p.sources.includes('Main paycheck')));
  assert.equal(o.plans.filter(p => p.sources.includes('Main paycheck')).length, 4); assert.ok(!o.warnings.some(w => /Irregular income/.test(w)));
  const total = o.plans.reduce((s, p) => s + p.income, 0); assert.equal(total, 4 * 1500 + o.plans.filter(p => p.sources.includes('Second job')).length * 300);
});

// ---------------- API ----------------
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, db;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null), text: r.status === 200 && /ics/.test(p) ? null : undefined }; };
let n = 0; const signup = async () => (await call('/api/signup', 'POST', { name: 'Phase four ' + (++n), password: 'phase-four-password' })).json.token;
const prof = async (t, o) => { for (const [key, value] of Object.entries(o)) assert.equal((await call('/api/profile', 'POST', { key, value, provenance: 'verified' }, t)).status, 200, key); };
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const setup = async () => { const t = await signup(); await prof(t, { monthly_income: 3200, pay_schedule: 'biweekly', paycheck_amount: 1476.92, next_payday: day(3) }); await call('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: 1 }, t); await call('/api/bills', 'POST', { name: 'Other', amount: 1700, due_day: 10 }, t); return t; };

test('FLI-T13 confirm twice: no duplicate; a raise flows into the plan; undo restores; past transactions untouched', async () => {
  const t = await setup(); const acct = (await call('/api/accounts', 'GET', null, t)).json.accounts[0]; assert.equal((await call('/api/transactions/manual', 'POST', { accountId: acct.id, date: day(-3), description: 'Coffee', amount: -4.5 }, t)).status, 200); const tx0 = db.prepare('SELECT count(*) n FROM transactions').get().n;
  const body = { type: 'raise', idemKey: 'raise-1', input: { newPaycheck: 2000, effectiveDate: day(0), oldGross: 54000, newGross: 75000 } };
  const a = (await call('/api/changes', 'POST', body, t)).json; assert.equal(a.preview.raise.grossPct, 38.9); assert.equal(a.preview.before.freeMonthly, 270); assert.equal(a.preview.after.freeMonthly, 1403.33);
  assert.equal((await call('/api/changes', 'POST', body, t)).json.duplicate, true, 'same key, same event');
  assert.equal((await call('/api/state', 'GET', null, t)).json.income.monthly, 3200, 'a proposal changes nothing');
  assert.equal((await call(`/api/changes/${a.id}/confirm`, 'POST', {}, t)).json.status, 'confirmed'); assert.equal((await call(`/api/changes/${a.id}/confirm`, 'POST', {}, t)).json.already, true);
  assert.equal((await call('/api/state', 'GET', null, t)).json.income.monthly, 4333.33); assert.equal(db.prepare('SELECT count(*) n FROM transactions').get().n, tx0);
  assert.equal((await call('/api/changes', 'GET', null, t)).json.events.length, 1);
  assert.equal((await call(`/api/changes/${a.id}/revert`, 'POST', {}, t)).json.status, 'reverted'); assert.equal((await call('/api/state', 'GET', null, t)).json.income.monthly, 3200);
  assert.equal((await call(`/api/changes/${a.id}/confirm`, 'POST', {}, t)).status, 400, 'an undone change is not re-applied silently');
});
test('P4-01: a future change is scheduled and applied on its date; a failed apply changes nothing (atomic)', async () => {
  const t = await setup(); const rent = (await call('/api/bills', 'GET', null, t)).json.find(b => b.name === 'Rent');
  const a = (await call('/api/changes', 'POST', { type: 'rent_increase', input: { billId: rent.id, newAmount: 1300, effectiveDate: day(20) } }, t)).json;
  assert.equal((await call(`/api/changes/${a.id}/confirm`, 'POST', {}, t)).json.status, 'scheduled'); assert.equal((await call('/api/bills', 'GET', null, t)).json.find(b => b.name === 'Rent').amount, 1230);
  db.prepare('UPDATE change_events SET effective_date=? WHERE id=?').run(day(-1), a.id); await call('/api/changes', 'GET', null, t);
  assert.equal((await call('/api/bills', 'GET', null, t)).json.find(b => b.name === 'Rent').amount, 1300, 'applied once its date arrived');
  const mv = (await call('/api/changes', 'POST', { type: 'moving', input: { rentBillId: rent.id, newRent: 1100, moveCost: 1500, effectiveDate: day(0) } }, t)).json; const bills0 = db.prepare('SELECT count(*) n FROM bills').get().n;
  await call('/api/bills/' + rent.id, 'DELETE', null, t); const bills1 = db.prepare('SELECT count(*) n FROM bills').get().n;
  const r = await call(`/api/changes/${mv.id}/confirm`, 'POST', {}, t); assert.equal(r.status, 400); assert.equal(db.prepare('SELECT count(*) n FROM bills').get().n, bills1, 'no "Moving costs" bill was left behind'); assert.equal(bills1, bills0 - 1);
});
test('P4-02 API: debt paid off frees the minimum once; the preview names affected goals', async () => {
  const t = await setup(); await call('/api/debts', 'POST', { name: 'Visa', balance: 900, apr: 24, min_payment: 35, due_day: 5, interest_method: 'monthly' }, t); const d = (await call('/api/debts', 'GET', null, t)).json[0];
  await call('/api/goals', 'POST', { name: 'Emergency', target: 3000, saved: 0, priority: 1 }, t);
  const pv = (await call('/api/changes/preview', 'POST', { type: 'debt_paid_off', input: { debtId: d.id, effectiveDate: day(0) } }, t)).json;
  assert.equal(pv.before.freeMonthly, 235); assert.equal(pv.after.freeMonthly, 270); assert.equal(pv.after.debtFree, null); assert.ok(pv.before.debtFree);
  assert.ok(pv.affectedGoals.length === 1 && pv.affectedGoals[0].name === 'Emergency');
});
test('P4-04 API: one calendar over bills, debts, dates and paydays; adding with an amount makes a payment, without one a date (R-03)', async () => {
  const t = await setup(); const due = day(25);
  assert.equal((await call('/api/life-calendar', 'POST', { name: 'Dog vaccines', date: due, amount: 240, recurrence: 'yearly' }, t)).json.saved, 'payment');
  assert.equal((await call('/api/life-calendar', 'POST', { name: 'Dentist', date: day(12) }, t)).json.saved, 'appointment');
  assert.equal((await call('/api/life-calendar', 'POST', { name: 'Haircut', date: day(12), recurrence: 'monthly' }, t)).status, 400);
  const c = (await call('/api/life-calendar?days=120', 'GET', null, t)).json; const dog = c.entries.filter(e => e.name === 'Dog vaccines'); assert.equal(dog.length, 1); assert.equal(dog[0].date, due); assert.equal(dog[0].sinking, true);
  assert.equal(c.entries.find(e => e.name === 'Dentist').kind, 'appointment'); assert.ok(c.entries.some(e => e.kind === 'payday')); assert.ok(c.forecast.months.length === 12);
  const pd = (await call('/api/payday', 'GET', null, t)).json; assert.ok(pd.plans.every(p => p.lines.filter(l => l.bill === 'Dog vaccines').length === 1), 'reserved from every paycheck once');
  /* amounts stay out of the calendar file unless the person turns on "show amounts" (reminder preference, off by default) */
  const ics0 = await fetch(base + '/api/calendar.ics', { headers: { authorization: 'Bearer ' + t } }).then(r => r.text()); assert.match(ics0, /SUMMARY:Dog vaccines\r\n/); assert.doesNotMatch(ics0, /\$240/); assert.match(ics0, /Dentist/);
  assert.match(ics0, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Dog vaccines\r\nTRIGGER:-P2DT15H\r\nEND:VALARM/, 'alert at 9am, 3 days before (default lead)');
  assert.equal((await call('/api/reminders/prefs', 'PUT', { showAmounts: true }, t)).status, 200);
  const ics = await fetch(base + '/api/calendar.ics', { headers: { authorization: 'Bearer ' + t } }).then(r => r.text()); assert.match(ics, /Dog vaccines \(\$240\)/); assert.match(ics, /Dentist/);
  const ics1y = await fetch(base + '/api/calendar.ics?days=366', { headers: { authorization: 'Bearer ' + t } }).then(r => r.text()); assert.ok(ics1y.split('BEGIN:VEVENT').length > ics.split('BEGIN:VEVENT').length, 'a year holds more than 90 days');
});
test('P4-06 API: reminder preferences, snooze, dismiss; outside channels are refused with an explanation', async () => {
  const t = await setup(); await call('/api/bills', 'POST', { name: 'Car payment', amount: 412, due_day: Number(day(2).slice(8, 10)) }, t);
  let r = (await call('/api/reminders', 'GET', null, t)).json; const car = r.reminders.find(x => /Car payment/.test(x.title)); assert.ok(car, JSON.stringify(r.reminders.map(x => x.title)));
  r = (await call(`/api/reminders/${encodeURIComponent(car.key)}/snooze`, 'POST', { days: 1 }, t)).json; assert.ok(!r.reminders.some(x => x.key === car.key));
  r = (await call(`/api/reminders/${encodeURIComponent(car.key)}/restore`, 'POST', {}, t)).json; assert.ok(r.reminders.some(x => x.key === car.key));
  r = (await call('/api/reminders/prefs', 'PUT', { topics: { bills: false }, quietStart: 22, quietEnd: 7 }, t)).json; assert.ok(!r.reminders.some(x => x.topic === 'bills')); assert.match(r.quietHours, /22:00-7:00/);
  const sms = await call('/api/reminders/prefs', 'PUT', { channels: { sms: true } }, t); assert.equal(sms.status, 400); assert.match(sms.json.error, /not available in this edition/);
  assert.equal((await call('/api/reminders/prefs', 'PUT', { quietStart: 25 }, t)).status, 400);
});
test('P4-01 API: a second job is counted in the payday plans', async () => {
  const t = await setup(); await prof(t, { pay2_schedule: 'weekly', pay2_amount: 250, pay2_next: day(1) });
  const pd = (await call('/api/payday', 'GET', null, t)).json; assert.ok(pd.plans.some(p => (p.sources || []).includes('Second job')), JSON.stringify(pd.plans.map(p => p.sources)));
});
test('FLI-T20 backup round trip keeps change events; a restored change cannot be undone blindly', async () => {
  const t = await setup(); const a = (await call('/api/changes', 'POST', { type: 'new_goal', input: { name: 'Trip', target: 1500, effectiveDate: day(200) } }, t)).json;
  db.prepare('UPDATE change_events SET effective_date=? WHERE id=?').run(day(0), a.id); assert.equal((await call(`/api/changes/${a.id}/confirm`, 'POST', {}, t)).json.status, 'confirmed');
  const exp = (await call('/api/export', 'GET', null, t)).json; assert.equal(exp.change_events.length, 1);
  const t2 = await signup(); assert.equal((await call('/api/import', 'POST', { data: exp }, t2)).status, 200); const ev = (await call('/api/changes', 'GET', null, t2)).json.events;
  assert.equal(ev.length, 1); assert.equal(ev[0].status, 'confirmed'); const rv = await call(`/api/changes/${ev[0].id}/revert`, 'POST', {}, t2); assert.equal(rv.status, 400); assert.match(rv.json.error, /Restored from a backup/);
});
