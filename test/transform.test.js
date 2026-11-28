const test = require('node:test'); const assert = require('node:assert/strict'); const T = require('../src/transform');
const mk = o => ({ debts: [{ name: 'Card', balance: 4000, apr: 29.99, minPayment: 125 }, { name: 'Car', balance: 9000, apr: 8, minPayment: 250 }], saved: 100, surplus: 300, essentials: 2400, startYM: '2026-11', strategy: 'avalanche', goals: [], ...o });
test('more extra to high-APR debt: earlier debt-free date, less interest, deterministic', () => {
  const a = T.project(mk(), {}), b = T.project(mk(), { extraDebt: 200 }); assert.ok(b.totalInterest < a.totalInterest && b.debtFreeMonths < a.debtFreeMonths); assert.deepEqual(T.project(mk(), { extraDebt: 200 }), b);
});
test('NEVER allocates more than available: asks beyond surplus get capped and disclosed', () => {
  const r = T.project(mk({ surplus: 100 }), { extraDebt: 500, extraSave: 500 }); assert.equal(r.capped, true); assert.ok(r.scenario.extraDebt + r.scenario.extraSave <= 100.01); assert.ok(r.assumptions.some(x => /never allocate money you do not have/.test(x)));
});
test('deficit is reported as a funding gap, not hidden', () => { const r = T.project(mk({ surplus: -250 }), { extraDebt: 100 }); assert.equal(r.fundingGap, 250); assert.equal(r.scenario.extraDebt, 0); });
test('horizon rows cover 30d..10y and debt falls monotonically', () => { const r = T.project(mk(), { extraDebt: 100 }); assert.equal(r.rows.length, 8); for (let i = 1; i < r.rows.length; i++) assert.ok(r.rows[i].debt <= r.rows[i - 1].debt); assert.equal(r.rows[7].debt, 0); });
test('savings grow and freed payments roll into savings after payoff', () => { const r = T.project(mk({ debts: [{ name: 'C', balance: 500, apr: 20, minPayment: 100 }] }), { extraSave: 50 }); assert.ok(r.rows[4].savings > 100 + 50 * 12 - 1); });
test('three scenarios: recommended is at least as good as continuing', () => { const s = T.threeScenarios(mk(), { extraDebt: 50 }); assert.ok(s.recommended.totalInterest <= s.continue.totalInterest); assert.ok(s.recommended.allocation.extraDebt >= 0); });
test('recommend: no surplus => no allocation; starter fund first when savings low', () => { assert.equal(T.recommend(mk({ surplus: 0 })).extraDebt, 0); const r = T.recommend(mk({ surplus: 500 })); assert.ok(r.extraSave > r.extraDebt); const r2 = T.recommend(mk({ surplus: 500, saved: 1500 })); assert.ok(r2.extraDebt > r2.extraSave); });
const base = { today: '2026-11-01', flowShortfall: 0, missing: [], saved: 0, surplus: 200, debts: [{ name: 'Card', balance: 3000, apr: 29.99, minPayment: 90 }], emergencyMonths: 0 };
test('next move ladder: gap > missing data > starter fund > high APR > match > emergency', () => {
  assert.equal(T.nextBestMove({ ...base, flowShortfall: 120 }).id, 'close_gap'); assert.equal(T.nextBestMove({ ...base, missing: ['Add APR'] }).id, 'fill_data'); assert.equal(T.nextBestMove(base).id, 'starter_fund');
  assert.equal(T.nextBestMove({ ...base, saved: 1500 }).id, 'attack_debt'); const nm = T.nextBestMove({ ...base, saved: 1500, debts: [], retirement: { unusedMatchYear: 1200, extraPerMonthForMatch: 100, matchCapPct: 5 } }); assert.equal(nm.id, 'capture_match');
  assert.equal(T.nextBestMove({ ...base, saved: 1500, debts: [], emergencyMonths: 1 }).id, 'grow_fund');
  const m = T.nextBestMove(base); for (const k of ['what', 'why', 'term', 'ifFollow', 'ifNot', 'goal']) assert.ok(m[k], k);
});
test('retirement: unused match, vesting, no raise when essentials uncovered', () => {
  const r = T.retirement({ salary: 40000, contribPct: 2, matchCapPct: 5, matchRatePct: 100, vestedPct: 50 }, true); assert.equal(r.unusedMatchYear, 1200); assert.equal(r.extraPerMonthForMatch, 100); assert.ok(r.horizons[3].withFullMatch > r.horizons[3].current); assert.ok(r.vestingNote); assert.ok(T.retirement({ salary: 40000 }, false).caution);
  assert.ok(T.retirement({}).needs);
});
test('savings comparison: fees, minimums, insurance flagged; sorted by earnings', () => {
  const r = T.compareSavings([{ name: 'A', apy: 4, minBalance: 5000 }, { name: 'B', apy: 3.5, monthlyFee: 5, insured: true }, { name: 'C', apy: 1, insured: false }], 1000, 12); assert.ok(r[0].earnings >= r[1].earnings); assert.ok(r.find(x => x.name === 'A').issues[0].includes('minimum')); assert.ok(r.find(x => x.name === 'C').insured.includes('NOT'));
});
test('achievements reward saving/progress only; challenges measure real change', () => {
  const a0 = T.achievements({ saved: 600, goals: [{ saved: 450 }], debts: [{ balance: 50 }], baseline: { debtCount: 2 }, monthlyNets: [], trackedDays: 0, retirement: null, streams: [], monthlySavings: [] }); const e0 = k => a0.find(x => x.key === k).earned;
  assert.ok(e0('save500') && !e0('save1000'), 'buckets are labels on the same savings - never counted twice'); assert.ok(!e0('first_debt'), 'a debt that disappeared (deleted) is not a debt paid off');
  const a = T.achievements({ saved: 1050, goals: [{ saved: 450 }], debts: [{ balance: 0 }], monthlyNets: [-5, 20], trackedDays: 35, retirement: null, streams: [], monthlySavings: [0, 100, 200] }); const e = k => a.find(x => x.key === k).earned; assert.ok(e('save100') && e('save500') && e('save1000') && e('first_debt') && e('within_budget') && e('track30') && e('save3mo')); assert.equal(e('full_match'), false);
  assert.equal(T.challengeProgress({ key: 'emergency100', data: JSON.stringify({ startSavings: 50 }) }, { saved: 120, goals: [], debts: [], txDates: [] }).pct, 70);
});
test('success metrics compare baseline to now', () => {
  const b = { ts: 'x', highAprDebt: 4000, monthlyInterest: 100, totalDebt: 4000, savings: 100, surplus: -50, emergencyMonths: 0, retirementPct: 0, incomeSources: 1, convenienceMonthly: 200 };
  const m = T.successMetrics(b, { today: 'y', debts: [{ balance: 3000, apr: 29.99 }], saved: 500, goals: [], essentials: 2000, incomeMonthly: 2000, surplus: 100, util: null }, { change: 12 }); assert.equal(m.highAprDebtChange, -1000); assert.equal(m.savingsChange, 400); assert.equal(m.knowledgeChange, 12);
});
