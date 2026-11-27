const test = require('node:test'); const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const fs = require('fs'); const { parseStatement, categorize } = require('../src/parse.js');

test('statements reconcile to the penny', () => {
  for (const m of ['March', 'April', 'May', 'June']) {
    const r = parseStatement(fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8'));
    assert.equal(r.reconciles, true, m); assert.ok(r.transactions.length > 50);
  }
});
test('avalanche never costs more interest than snowball', () => {
  const d = [{ name: 'A', balance: 1000, apr: 29.99, minPayment: 35 }, { name: 'B', balance: 300, apr: 12, minPayment: 25 }, { name: 'C', balance: 5000, apr: 8, minPayment: 100 }];
  const c = E.compareStrategies(d, 400); assert.ok(c.interestSavedByAvalanche >= 0);
});
test('payoff infeasible when budget below minimums', () => {
  const r = E.simulatePayoff([{ name: 'A', balance: 500, apr: 20, minPayment: 50 }], 30); assert.equal(r.feasible, false); assert.equal(r.shortfall, 20);
});
test('single debt interest matches closed form roughly', () => {
  const r = E.simulatePayoff([{ name: 'A', balance: 1200, apr: 0, minPayment: 100 }], 100); assert.equal(r.months, 12); assert.equal(r.totalInterest, 0);
});
test('minimums-only on interest-exceeding payment stalls (never pretends)', () => {
  const r = E.simulatePayoff([{ name: 'A', balance: 30000, apr: 30, minPayment: 100 }], 100); assert.equal(r.feasible, false);
});
test('pivot: $2,000 income vs $2,500 obligations', () => {
  const p = E.pivotDetector({ incomeMonthly: 2000, obligations: [{ name: 'rent', amount: 1500 }, { name: 'food', amount: 600, flexible: true }, { name: 'car', amount: 400 }] });
  assert.equal(p.pivot, true); assert.equal(p.gap, 500); assert.equal(p.canCloseWithFlexibleAlone, true);
});
test('cash flow shortfall', () => { const c = E.monthlyCashFlow({ incomeMonthly: 2000, bills: [{ amount: 1800 }], debtMinimums: 300 }); assert.equal(c.status, 'shortfall'); assert.equal(c.shortfall, 100); });
test('paycheck allocation never exceeds the check and flags unfunded bills', () => {
  const a = E.allocatePaycheck({ amount: 300, date: '2026-07-01', nextPaycheckDate: '2026-07-15', bills: [{ name: 'Car', amount: 584.13, dueDate: '2026-07-12' }, { name: 'Phone', amount: 70.58, dueDate: '2026-07-05' }] });
  assert.equal(a.safe, false); assert.ok(a.lines.reduce((s, l) => s + l.amount, 0) <= 300 + 1e-9); assert.deepEqual(a.unfundedBills, ['Car']);
});
test('emergency fund milestones', () => { const e = E.emergencyFund({ saved: 0.61, monthlyEssentials: 3000 }); assert.equal(e.nextMilestone, 500); assert.equal(e.toNext, 499.39); });
test('utilization maxed band', () => { assert.equal(E.utilization([{ name: 'x', balance: 662, limit: 700 }]).band, 'maxed'); });
test('roadmap: overdrawn => stabilize', () => { assert.equal(E.roadmapStage({ cashBuffer: -5, hasShortfall: false, highAprDebt: true, emergencySaved: 0, monthlyEssentials: 3000 }).stage, 1); });
test('profile completeness counts provenance', () => {
  const c = E.profileCompleteness({ a: { value: 1, provenance: 'verified' }, b: { value: 2, provenance: 'estimated' } }, ['a', 'b', 'c']);
  assert.deepEqual([c.verified, c.estimated.length, c.missing.length], [1, 1, 1]);
});
test('income profile & recurring detection on real data', () => {
  let all = []; for (const m of ['March', 'April', 'May', 'June']) all = all.concat(parseStatement(fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8')).transactions);
  all.forEach(t => t.category = categorize(t));
  const inc = E.incomeProfile(all); assert.equal(inc.months, 4); assert.ok(inc.avg > 2000);
  const rec = E.detectRecurring(all); assert.ok(Array.isArray(rec)); assert.ok(!rec.some(r => /vw credit/i.test(r.name)), 'irregular VW payments (292, 292.13, 584.13) must not be called stable recurring');
});
test('side income effective hourly', () => { assert.equal(E.sideIncome({ hoursPerWeek: 10, hourly: 20 }).grossMonthly, 866.67); });
