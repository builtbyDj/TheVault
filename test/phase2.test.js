// Phase 2: loans, credit, Living Financial Profile, intake auto-fill, Financial DNA, discovery. Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const LN = require('../src/loans');

// ---------------- P2-01 loan intelligence (reference values computed independently) ----------------
test('P2-01: amortization payment and schedule match the standard formula; the last payment clears the loan exactly', () => {
  assert.equal(LN.paymentFor(10000, 6, 60), 193.33); // 10000*0.005/(1-1.005^-60) = 193.328 -> rounded up
  const a = LN.amortize({ principal: 10000, apr: 6, payment: 193.33, start: '2027-01' });
  assert.equal(a.months, 60); assert.equal(a.schedule[0].interest, 50); assert.equal(a.schedule[59].balance, 0); assert.ok(Math.abs(a.totalInterest - 1599.68) < 1, String(a.totalInterest));
  assert.equal(LN.paymentFor(1200, 0, 12), 100);
});
test('P2-01: daily interest uses the real days in each month; an unknown method is asked for, not assumed', () => {
  const d = LN.amortize({ principal: 3650, apr: 10, payment: 500, method: 'daily', start: '2027-02' });
  assert.equal(d.schedule[0].interest, 28); // 3650 * 0.10/365 * 28 days (Feb 2027)
  assert.equal(d.schedule[1].interest, Math.round(3178 * 0.10 / 365 * 31 * 100) / 100);
  assert.deepEqual(LN.amortize({ principal: 100, apr: 10, payment: 10, method: 'unknown' }).needs, ['how this lender charges interest (monthly or daily)']);
  assert.deepEqual(LN.amortize({ principal: 100, payment: 10 }).needs, ['the APR']);
  assert.ok(LN.amortize({ principal: 5000, apr: 30, payment: 100 }).neverPaysOff, '$100 does not cover $125 of interest');
  const p = LN.projectDebt({ name: 'Card', balance: 1000, apr: 24 }, 100, '2027-01'); assert.equal(p.estimate, true); assert.match(p.note, /not known/);
});
test('P2-01: refinance/consolidation shows savings, break-even and a lower-payment-but-costlier warning', () => {
  const r = LN.refinance({ current: [{ balance: 4000, apr: 27, payment: 200 }, { balance: 2000, apr: 22, payment: 100 }], offer: { apr: 11, months: 24, fees: 120 } });
  assert.equal(r.worthIt, true); assert.ok(r.saves > 500); assert.ok(r.breakEvenMonth >= 1 && r.breakEvenMonth <= 6, String(r.breakEvenMonth));
  const longer = LN.refinance({ current: { balance: 6000, apr: 9, payment: 300 }, offer: { apr: 8.5, months: 72 } });
  assert.equal(longer.worthIt, false); assert.match(longer.text, /lower payment is not the same as a cheaper loan/);
  assert.deepEqual(LN.refinance({ current: { balance: 1000, apr: 10 }, offer: { apr: 5 } }).needs, ['payment of loan 1', 'the offer term (months)']);
});
test('P2-01: car equity - negative equity rolled in raises the new principal, and the payment is computed, never "approved"', () => {
  const e = LN.carEquity({ payoff: 18000, value: 15000, valueSource: 'dealer quote', newPrice: 30000, taxesFees: 2400, down: 1000, apr: 7, months: 60 });
  assert.equal(e.equity, -3000); assert.equal(e.newPrincipal, 34400); assert.equal(e.rolledIn, 3000); assert.match(e.explain, /already owing more than the car is worth/);
  assert.equal(e.payment, LN.paymentFor(34400, 7, 60)); assert.ok(!/approv/i.test(JSON.stringify(e)));
  assert.deepEqual(LN.carEquity({ payoff: 1000 }).needs, ['the trade-in value (a written quote, or label it an estimate)']);
});
test('P2-01: payday loan and BNPL true cost; student-loan guidance points to the official source', () => {
  assert.equal(LN.paydayLoanCost({ amount: 300, fee: 45, days: 14 }).apr, 391.1); // 45/300 * 365/14 = 3.911
  assert.equal(LN.bnplCost({ price: 200, installments: 4, lateFee: 10, missed: 1 }).extra, 10);
  assert.ok(LN.STUDENT.federal.some(x => /studentaid\.gov/.test(x))); assert.ok(LN.STUDENT.federal.some(x => /gives up those federal protections/.test(x)));
});
