const test = require('node:test'); const assert = require('node:assert/strict'); const I = require('../src/intel');
const debts = [{ name: 'Card', balance: 3000, apr: 24.99, minPayment: 90 }, { name: 'Car', balance: 9000, apr: 8, minPayment: 250 }];
const ctx = { debts, debtBudget: 340, strategy: 'avalanche', startYM: '2026-11', surplus: 80, efPerMonth: 0, efTarget: 1000, saved: 0 };
test('redaction masks long digit runs, keeps last 4', () => { assert.equal(I.redact('ACH 248138750471 PAYMENT'), 'ACH ****0471 PAYMENT'); assert.equal(I.redact('Store #1557'), 'Store #1557'); });
test('emergency targets scale with stability and starter-first ordering', () => {
  const e = I.emergencyIntel({ monthlyEssentials: 3000, saved: 0.61, stability: 'irregular' }); assert.equal(e.recommendedMonths, 6); assert.equal(e.targets.six, 18000); assert.ok(/\$1,000 starter/.test(e.order));
  assert.ok(/15%\+ APR/.test(I.emergencyIntel({ monthlyEssentials: 3000, saved: 1500, highAprDebt: true }).order));
});
test('goals: nearest deadline funded first, never over-allocates', () => {
  const g = I.goalPlan([{ name: 'Bike', target: 600, saved: 0, targetDate: '2027-03-01' }, { name: 'Trip', target: 2000, saved: 0, targetDate: '2028-01-01' }], 200, '2026-11-01'); assert.equal(g.plan[0].name, 'Bike'); assert.ok(g.plan.reduce((s, x) => s + x.allocatedPerMonth, 0) <= 200.001);
});
test('scenarios: raise and extra debt reduce interest; infeasible handled; unknown type errors', () => {
  // Changed in Phase 2 (P2-14): no default 22% tax - a raise needs its take-home or a tax rate the person gives.
  assert.match(I.runScenario(ctx, { type: 'raise', annual: 5000 }).needs, /will not assume/);
  const r = I.runScenario(ctx, { type: 'raise', annual: 5000, taxRatePct: 22 }); assert.ok(r.interestSaved > 0 && r.monthsSaved >= 1); assert.ok(r.assumptions.some(a => /22% combined tax rate you entered/.test(a)));
  assert.ok(I.runScenario(ctx, { type: 'extra_debt', monthly: 100 }).interestSaved > 0); assert.equal(I.runScenario(ctx, { type: 'extra_debt', monthly: 100 }).affordable, false);
  const c = I.runScenario(ctx, { type: 'payoff_car_early', debtName: 'Car', lumpSum: 9000 }); assert.equal(c.freedMonthlyPayment, 250); assert.ok(I.runScenario(ctx, { type: 'x' }).error);
});
test('income streams: losing stream flagged, tax set-aside, overdue invoices', () => {
  const e = [{ stream: 'Lawn', kind: 'freelance', date: '2026-09-10', amount: 100, expense: 150, hours: 10 }, { stream: 'Lawn', kind: 'freelance', date: '2026-10-10', amount: 80, expense: 120, hours: 8 }, { stream: 'Design', kind: 'freelance', date: '2026-10-05', amount: 1000, expense: 100, hours: 20 }];
  // Changed in Phase 2 (P2-14): the set-aside rate is the person's own; with none given there is no set-aside figure (was an assumed 25%).
  assert.equal(I.incomeStreams(e, [], { today: '2026-10-31' }).streams.find(s => s.name === 'Design').taxSetAside, null);
  const r = I.incomeStreams(e, [{ client: 'A', amount: 500, due: '2026-10-01', paid: 0 }], { today: '2026-10-31', taxRatePct: 25 }); assert.equal(r.streams.find(s => s.name === 'Lawn').losing, true); assert.equal(r.streams.find(s => s.name === 'Design').taxSetAside, 225); assert.equal(r.overdueInvoices.length, 1);
});
test('pivot: cutting cannot close the gap', () => { const p = I.pivots({ incomeMonthly: 2000, obligationsMonthly: 2500, flexibleMonthly: 200, debtMinMonthly: 300, roadmap: { stage: 1 } }); assert.equal(p[0].level, 'critical'); assert.ok(/cannot fix/.test(p[0].detail)); });
test('deadlines include bills, promos, and flag entrepreneurs taxes', () => {
  const d = I.deadlines({ bills: [{ name: 'Rent', amount: 1000, due_day: 1 }], debts: [{ name: 'Card', balance: 500, min_payment: 35, due_day: 5, promo_apr: 0, promo_ends: '2026-11-20' }], custom: [{ name: 'Car insurance renewal', date: '2026-11-10' }], today: '2026-10-31', days: 30, entrepreneur: true });
  assert.ok(d.some(x => x.kind === 'promo') && d.some(x => x.name.includes('renewal')) && d.some(x => x.name === 'Rent')); assert.ok(d.every((x, i) => i === 0 || x.date >= d[i - 1].date));
});
test('negotiation finds phone/insurance, savings tracked', () => { assert.equal(I.negotiables([{ name: 'Comcast Xfinity', amount: 70.58 }, { name: 'Rent', amount: 1000 }]).length, 1); assert.deepEqual(I.savingsFromNegotiations([{ old_amount: 70, new_amount: 50 }]), { monthly: 20, annual: 240 }); });
test('letters include FCRA cite and user fields; unknown errors', () => { const l = I.letter('dispute', { name: 'Pat', item: 'Late payment 3/2026', reason: 'I paid on time' }); assert.ok(l.text.includes('1681i') && l.text.includes('Pat')); assert.ok(I.letter('nope', {}).error); });
test('spending patterns respect protected categories and admit what it cannot know', () => {
  const tx = [{ date: '2026-10-01', description: 'Uber Eats', amount: -30, category: 'Dining' }, { date: '2026-10-02', description: 'Uber Eats', amount: -30, category: 'Dining' }, { date: '2026-10-03', description: 'Payroll', amount: 1000, category: 'Income' }];
  assert.ok(I.spendingPatterns(tx).potentialMonthlySavings > 0); assert.equal(I.spendingPatterns(tx, ['Dining']).potentialMonthlySavings, 0); assert.ok(/Emotional/.test(I.spendingPatterns(tx).cannotDetermine));
});
test('investing readiness blocks when high APR debt', () => { assert.equal(I.investingReadiness({ emergencyMonths: 4, highAprDebt: true, positiveCashFlow: true }).ready, false); assert.ok(I.compound(100, 30, 7).endingBalance > 100000); });
test('weekly review detects category changes', () => { const r = I.weeklyReview([{ date: '2026-10-30', amount: -80, category: 'Dining' }, { date: '2026-10-23', amount: -20, category: 'Dining' }], '2026-10-31'); assert.equal(r.changes[0].change, 60); });
