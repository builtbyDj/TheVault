const test = require('node:test'); const assert = require('node:assert/strict'); const D = require('../src/debt');
const three = [{ name: 'A', balance: 4000, apr: 29.99, minPayment: 125 }, { name: 'B', balance: 2000, apr: 24.99, minPayment: 75 }, { name: 'C', balance: 800, apr: 19.99, minPayment: 35 }];
const S = { startYM: '2026-11' };
test('closed form: $1000 @12% paying $100 -> 11 months; paid = principal + interest', () => {
  const r = D.simulate([{ name: 'X', balance: 1000, apr: 12, minPayment: 100 }], 100, 'avalanche', S);
  assert.equal(r.months, 11); assert.ok(Math.abs(r.totalPaid - (1000 + r.totalInterest + r.totalFees)) < 0.02);
});
test('avalanche is cheapest; snowball clears C first; user example', () => {
  const c = D.compareAll(three, 400, S); assert.equal(c.cheapest, 'avalanche'); assert.ok(c.results.snowball.totalInterest >= c.results.avalanche.totalInterest);
  assert.ok(c.results.snowball.perDebt.C.payoffMonth <= c.results.avalanche.perDebt.C.payoffMonth); assert.ok(c.explanation.length > 40);
});
test('hybrid is between and clears a quick win first', () => { const c = D.compareAll(three, 400, S); assert.equal(c.results.hybrid.order[0], 'C'); });
test('NEVER pays below a minimum while a debt is open', () => {
  const r = D.simulate(three, 300, 'avalanche', S); for (const mo of r.schedule) for (const d of three) { if (mo.payments[d.name] != null && r.perDebt[d.name].payoffMonth > mo.month) assert.ok(mo.payments[d.name] >= d.minPayment - 0.005); }
});
test('budget below minimums => infeasible, no strategy', () => { const r = D.simulate(three, 200, 'avalanche', S); assert.equal(r.feasible, false); assert.equal(r.shortfall, 35); });
test('missing APR is asked about, not invented; minimum still reserved', () => {
  const d = [...three, { name: 'Z', balance: 500, minPayment: 25 }]; const r = D.simulate(d, 425, 'avalanche', S);
  assert.ok(r.issues.some(q => q.debt === 'Z' && q.field === 'apr')); assert.equal(r.fixedMinimumsOutsideEngine, 25); assert.ok(!r.perDebt.Z);
});
test('contradictory minimum below monthly interest is flagged', () => { const q = D.validateDebts([{ name: 'Q', balance: 30000, apr: 30, minPayment: 100 }]).questions; assert.ok(q.some(x => /less than one month of interest/.test(x.question))); });
test('promo APR lowers interest versus regular APR', () => {
  const base = { name: 'P', balance: 2000, apr: 26, minPayment: 60 }; const a = D.simulate([base], 150, 'avalanche', S), b = D.simulate([{ ...base, promoApr: 0, promoEnds: '2027-05-01' }], 150, 'avalanche', S);
  assert.ok(b.totalInterest < a.totalInterest); assert.deepEqual(D.promoAlerts([{ ...base, promoApr: 0, promoEnds: '2026-12-31' }], '2026-11-01').length, 1);
});
test('annual fee counts toward total repayment', () => { const r = D.simulate([{ name: 'F', balance: 1000, apr: 20, minPayment: 100, annualFee: 99 }], 100, 'avalanche', { ...S }); assert.equal(r.totalFees, 99 * Math.floor(r.months / 12)); });
test('scenario simulator: more extra never costs more or takes longer', () => {
  const s = D.scenarios(three, 300, 'avalanche', [0, 25, 50, 100, 200], S); for (let i = 1; i < s.length; i++) { assert.ok(s[i].totalInterest <= s[i - 1].totalInterest); assert.ok(s[i].months <= s[i - 1].months); }
  assert.ok(s[4].interestSaved > 0);
});
test('cash flow released is reported as debts clear', () => { const r = D.simulate(three, 400, 'snowball', S); assert.equal(r.released.length, 3); assert.equal(r.released[0].debt, 'C'); });
test('custom order respected', () => { const r = D.simulate(three, 400, 'custom', { ...S, custom: ['B', 'A', 'C'] }); assert.equal(r.order[0], 'B'); });
test('balance transfer: worth it vs not', () => {
  assert.equal(D.balanceTransfer({ balance: 3000, currentApr: 27, monthlyPayment: 200, feePct: 3, promoApr: 0, promoMonths: 15, apr: 25 }).worthIt, true);
  assert.equal(D.balanceTransfer({ balance: 300, currentApr: 8, monthlyPayment: 100, feePct: 5, promoApr: 0, promoMonths: 3, apr: 25 }).worthIt, false);
  assert.equal(D.balanceTransfer({ balance: 3000, currentApr: 27, monthlyPayment: 200 }).needs, 'apr', 'the after-promo APR is never assumed');
});
test('utilization: dollars to reach 30%, no score promise', () => { const u = D.utilizationOpportunities([{ name: 'K', balance: 662, cardLimit: 700 }]); assert.equal(u.cards[0].toReach30, 452); assert.ok(/no specific score/.test(u.note)); });
test('payday impact moves the debt-free date', () => { const i = D.paydayImpact(three, 'avalanche', 300, 50, 26, S); assert.ok(i.monthsSaved >= 1 && i.interestSaved > 0 && i.targetDebt === 'A'); });
