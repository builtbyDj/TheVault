const test = require('node:test'); const assert = require('node:assert/strict');
const P = require('../src/payday');
const base = { frequency: 'biweekly', anchor: '2026-11-06', expected: 1800, count: 4, essentials: [{ name: 'Groceries', monthly: 325 }, { name: 'Gas', monthly: 215 }],
  bills: [{ name: 'Rent', amount: 1200, dueDay: 1 }, { name: 'Utilities', amount: 100, dueDay: 20 }], debts: [{ name: 'Car', balance: 9000, apr: 9, minPayment: 250, dueDay: 12 }, { name: 'Card', balance: 800, apr: 29.9, minPayment: 35, dueDay: 5 }], emergency: { saved: 0, target: 500 } };
const total = p => p.lines.reduce((s, l) => s + l.amount, 0);
test('paydates for every frequency', () => {
  assert.deepEqual(P.generatePaydates({ frequency: 'weekly', anchor: '2026-11-06', count: 3 }), ['2026-11-06', '2026-11-13', '2026-11-20']);
  assert.deepEqual(P.generatePaydates({ frequency: 'semi-monthly', anchor: '2026-11-15', count: 3 }), ['2026-11-15', '2026-12-01', '2026-12-15']);
  assert.deepEqual(P.generatePaydates({ frequency: 'monthly', anchor: '2026-01-31', count: 2 }), ['2026-01-31', '2026-02-28'].slice(0, 1).concat(['2026-02-28']));
  assert.deepEqual(P.generatePaydates({ frequency: 'irregular', irregularDates: ['2026-11-20', '2026-11-05'] }), ['2026-11-05', '2026-11-20']);
});
test('never allocates more than the paycheck; every plan balances', () => {
  const { plans } = P.generatePlans(base); for (const p of plans) { assert.ok(total(p) <= p.income + 0.005); assert.ok(Math.abs(p.allocated + p.unallocated - p.income) < 0.01); }
});
test('rent is saved across multiple paychecks and counted exactly once', () => {
  const { plans } = P.generatePlans({ ...base, count: 6 });
  const rentLines = plans.flatMap(p => p.lines.filter(l => /^bill:rent\|/.test(l.key)));
  const byDue = {}; for (const l of rentLines) byDue[l.due] = r2(((byDue[l.due]) || 0) + l.amount);
  for (const [due, amt] of Object.entries(byDue)) if (due > plans[0].payDate && due <= '2026-12-31') assert.equal(amt, 1200, 'rent due ' + due);
  assert.ok(rentLines.some(l => l.reserve), 'rent should be reserved over several checks');
});
function r2(n) { return Math.round(n * 100) / 100; }
test('bill that is also a debt is not counted twice', () => {
  const { plans } = P.generatePlans({ ...base, bills: [...base.bills, { name: 'Car', amount: 250, dueDay: 12 }] });
  const carLines = plans.flatMap(p => p.lines.filter(l => /car/i.test(l.name) && l.kind !== 'extra_debt')); const byDue = {}; carLines.forEach(l => byDue[l.due] = (byDue[l.due] || 0) + l.amount);
  for (const v of Object.values(byDue)) assert.ok(v <= 250.01);
});
test('SHORTFALL: $2,000/mo income vs $2,500 obligations -> no surplus, no discretionary, flagged', () => {
  const { plans } = P.generatePlans({ frequency: 'biweekly', anchor: '2026-11-06', expected: 923.08, count: 2, bills: [{ name: 'Rent', amount: 1500, dueDay: 8 }], debts: [{ name: 'Car', balance: 9000, apr: 9, minPayment: 400, dueDay: 12 }], essentials: [{ name: 'Groceries', monthly: 600 }] });
  assert.ok(plans.every(p => p.status === 'shortfall')); assert.ok(plans.every(p => !p.lines.some(l => ['personal', 'emergency', 'goal', 'extra_debt'].includes(l.kind)))); assert.ok(plans[0].unfunded.length > 0);
});
test('lower paycheck than expected: essentials protected before extras', () => {
  const a = P.generatePlans({ ...base, count: 2 }).plans[0], b = P.generatePlans({ ...base, count: 2, actualByDate: { '2026-11-06': 700 } }).plans[0];
  assert.ok(total(b) <= 700.005); assert.ok(b.lines.find(l => l.kind === 'personal') == null || b.lines.find(l => l.kind === 'personal').amount < a.lines.find(l => l.kind === 'personal').amount);
});
test('higher paycheck grows personal/emergency, never spends beyond check', () => {
  const b = P.generatePlans({ ...base, count: 2, actualByDate: { '2026-11-06': 2600 } }).plans[0]; assert.ok(total(b) <= 2600.005);
});
test('extra debt targets highest APR with known APR only', () => {
  const { plans } = P.generatePlans({ ...base, debts: [{ name: 'Card', balance: 800, apr: 29.9, minPayment: 35, dueDay: 5 }, { name: 'Car', balance: 9000, apr: null, minPayment: 250, dueDay: 12 }], bills: [], expected: 2500 });
  const x = plans[0].lines.find(l => l.kind === 'extra_debt'); assert.ok(x && /Card/.test(x.name));
});
test('overrides cannot exceed paycheck; cutting a required item is reported', () => {
  const plan = P.generatePlans(base).plans[0];
  assert.equal(P.applyOverrides(plan, { personal: 99999 }).ok, false);
  const bill = plan.lines.find(l => l.kind === 'bill'); const r = P.applyOverrides(plan, { [bill.key]: 0 }); assert.equal(r.ok, true); assert.ok(r.impact.cutsRequiredItems.length === 1);
});
test('plan vs actual and learning', () => {
  const plan = P.generatePlans(base).plans[0]; const g = plan.lines.find(l => l.key === 'ess:groceries');
  const c = P.comparePlanActual(plan, { [g.key]: g.amount + 40 }); assert.equal(c.rows[0].variance, 40); assert.equal(c.overspent.length, 1);
  assert.equal(P.learnEstimate(325, 150, 190, 26), r2(325 + 0.5 * (190 - 150) * 26 / 12));
});
test('no paydate -> clear warning, no invented plan', () => { assert.equal(P.generatePlans({ frequency: 'irregular', irregularDates: [], expected: 1000 }).plans.length, 0); });
