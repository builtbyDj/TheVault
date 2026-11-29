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

// ---------------- API helpers ----------------
const D = require('../src/db'); const { createApp } = require('../src/server'); const RD = require('../src/readers'); const CR = require('../src/credit');
let base, srv, db;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
let n = 0; const signup = async () => (await call('/api/signup', 'POST', { name: 'Phase two ' + (++n), password: 'phase-two-password' })).json.token;
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('P2-01: payoff projections follow each debt\'s method - daily interest costs more in a 31-day month, unknown is flagged as an estimate', async () => {
  const DB = require('../src/debt');
  const m = DB.simulate([{ name: 'L', balance: 3650, apr: 10, minPayment: 100, interestMethod: 'monthly' }], 100, 'avalanche', { startYM: '2027-01' });
  const d = DB.simulate([{ name: 'L', balance: 3650, apr: 10, minPayment: 100, interestMethod: 'daily' }], 100, 'avalanche', { startYM: '2027-01' });
  assert.ok(d.totalInterest !== m.totalInterest); assert.deepEqual(m.estimateDebts, []);
  const u = DB.simulate([{ name: 'Card', balance: 1000, apr: 24, minPayment: 50 }], 50, 'avalanche', { startYM: '2027-01' }); assert.deepEqual(u.estimateDebts, ['Card']);
  const t = await signup(); const r = await call('/api/loans/amortize', 'POST', { principal: 10000, apr: 6, months: 60 }, t); assert.equal(r.json.months, 60);
  assert.equal((await call('/api/loans/refinance', 'POST', { current: { balance: 1000 }, offer: {} }, t)).status, 400);
});

// ---------------- P2-08 readers ----------------
test('P2-08: each reader returns only values found in the document, with evidence, and lists what is missing', () => {
  const s = RD.read('credit_score', 'Credit Karma\nTransUnion VantageScore 3.0\nYour credit score 612\nUpdated Nov 20, 2026');
  assert.equal(s.fields.score.value, 612); assert.equal(s.fields.bureau.value, 'TransUnion'); assert.match(s.fields.model.value, /VantageScore 3\.0/); assert.equal(s.fields.date.value, '2026-11-20'); assert.ok(s.fields.score.evidence.includes('612'));
  const sl = RD.read('student_loan', 'MOHELA\nDirect Unsubsidized Loan\nCurrent balance: $18,240.55\nInterest rate: 5.50%\nMonthly payment: $201.33\nDue date: 12/15/2026');
  assert.deepEqual([sl.fields.servicer.value, sl.fields.balance.value, sl.fields.apr.value, sl.fields.payment.value, sl.fields.loan_type.value, sl.fields.due_date.value], ['MOHELA', 18240.55, 5.5, 201.33, 'federal', '2026-12-15']);
  const al = RD.read('auto_loan', 'Ally Auto\nPayoff amount: $14,200.00\nAPR: 7.90%\nPayment amount: $412.00\n38 payments remaining'); assert.equal(al.fields.payoff.value, 14200); assert.equal(al.fields.remaining_months.value, 38);
  const ls = RD.read('lease', 'Residential Lease Agreement\nMonthly rent of $1,370.00 due on the 1st of each month\nSecurity deposit $1,370.00\nLate fee $75.00\nTerm ending 08/31/2027');
  assert.deepEqual([ls.fields.rent.value, ls.fields.due_day.value, ls.fields.deposit.value, ls.fields.late_fee.value, ls.fields.end_date.value], [1370, 1, 1370, 75, '2027-08-31']);
  const ins = RD.read('insurance', 'Auto policy declarations\nPremium $142.30 per month\nDeductible $500\nPolicy period ends 06/01/2027'); assert.deepEqual([ins.fields.premium.value, ins.fields.premium_period.value, ins.fields.deductible.value, ins.fields.renewal.value, ins.fields.kind.value], [142.3, 'monthly', 500, '2027-06-01', 'Auto']);
  const job = RD.read('job_offer', 'We are pleased to offer you the position of Data Analyst.\nAnnual base salary: $75,000\nStart date: January 5, 2027'); assert.deepEqual([job.fields.salary.value, job.fields.start_date.value, job.fields.title.value], [75000, '2027-01-05', 'Data Analyst']);
  const ps = RD.read('paystub', 'Gross pay 2,000.00\nFederal income tax 150.00\nState income tax 60.00\nSocial Security 124.00\nMedicare 29.00\n401(k) 80.00\nNet pay 1,557.00\nPay date 11/14/2026');
  assert.deepEqual(['gross', 'federal_tax', 'state_tax', 'social_security', 'medicare', 'retirement', 'net'].map(k => ps.fields[k].value), [2000, 150, 60, 124, 29, 80, 1557]);
  const ub = RD.read('utility_bill', 'City Electric Utility\nAmount due $110.00\nDue date 12/12/2026'); assert.equal(ub.fields.amount.value, 110);
  const cr = RD.read('credit_report', 'Experian credit report\nTotal accounts: 7\nHard inquiries in the last 12 months: 3\nCollections: 1\nPayment history: 30 days late (03/2026)'); assert.deepEqual([cr.fields.total_accounts.value, cr.fields.inquiries_12m.value, cr.fields.collections.value, cr.fields.late_payments.value], [7, 3, 1, 1]);
  assert.ok(RD.read('retirement', 'Your 401(k) statement\nVested balance $4,200.00\nEmployee contribution 4%').fields.contribution_pct.value === 4);
  assert.deepEqual(RD.read('lease', 'hello').missing.length, 6, 'nothing invented');
});
test('P2-08 API: saving a reader result routes each value to the right place, through the conflict detector', async () => {
  const t = await signup();
  const sl = (await call('/api/readers/apply', 'POST', { type: 'student_loan', fields: { servicer: 'MOHELA', balance: 18240.55, apr: 5.5, payment: 201.33, due_date: day(10), loan_type: 'federal' } }, t)).json; assert.ok(sl.saved.includes('new debt MOHELA'));
  const d = (await call('/api/debts', 'GET', null, t)).json.find(x => x.name === 'MOHELA'); assert.equal(d.balance, 18240.55); assert.equal(d.prov_balance, 'verified');
  assert.ok((await call('/api/facts', 'GET', null, t)).json.facts.some(f => f.value === 'federal' && f.linked_id === d.id));
  await call('/api/readers/apply', 'POST', { type: 'lease', fields: { rent: 1370, due_day: 1, end_date: '2027-08-31', deposit: 1370 } }, t);
  assert.ok((await call('/api/bills', 'GET', null, t)).json.some(b => b.name === 'Rent' && b.amount === 1370));
  const job = (await call('/api/readers/apply', 'POST', { type: 'job_offer', fields: { salary: 75000, start_date: '2027-01-05' } }, t)).json; assert.match(job.saved[0], /not income until/);
  const facts = (await call('/api/facts', 'GET', null, t)).json.facts; assert.equal(facts.find(f => f.key === 'job_offer').kind, 'intention');
  assert.equal((await call('/api/state', 'GET', null, t)).json.income.monthly ?? null, null, 'an offer never becomes income');
  assert.equal((await call('/api/readers/apply', 'POST', { type: 'credit_score', fields: { score: 1200 } }, t)).status, 400);
  assert.equal((await call('/api/readers/apply', 'POST', { type: 'credit_score', fields: { score: 612, bureau: 'TransUnion', model: 'VantageScore 3.0', date: day(-3) } }, t)).status, 200);
  // an older statement with a different balance asks instead of overwriting
  const r = (await call('/api/readers/apply', 'POST', { type: 'student_loan', fields: { servicer: 'MOHELA', balance: 18500, date: day(-60) } }, t)).json; assert.deepEqual(r.conflicts, ['balance']);
});

// ---------------- P2-02 credit ----------------
test('P2-02: utilization per card and overall, paydown to 30%, two honest orders, closing-date timing; never a predicted score', () => {
  const u = CR.utilization([{ name: 'A', balance: 480, limit: 500, apr: 29 }, { name: 'B', balance: 450, limit: 500, apr: 24 }, { name: 'C', balance: 420, limit: 500, apr: 27 }, { name: 'D', balance: 400, limit: 500, apr: 19, closingDay: 3, dueDay: 28 }]);
  assert.equal(u.overall, 87.5); assert.equal(u.overallToTarget, 1150); assert.deepEqual(u.per.map(c => c.toTarget), [330, 300, 270, 250]);
  const s = CR.sequence(u); assert.deepEqual(s.utilizationFirst.map(c => c.name), ['A', 'B', 'C', 'D']); assert.deepEqual(s.interestFirst.map(c => c.name), ['A', 'C', 'B', 'D']);
  assert.match(CR.timing(u)[0].text, /Paying before day 3 - not only by the due date \(day 28\)/);
  const h = CR.history([{ score: 580, bureau: 'TransUnion', model: 'VantageScore 3.0', date: '2026-06-01' }, { score: 612, bureau: 'TransUnion', model: 'VantageScore 3.0', date: '2026-11-01' }, { score: 640, bureau: 'Experian', model: 'FICO 8', date: '2026-11-15' }]);
  assert.equal(h.change, null, 'different bureau/model is never compared'); assert.match(h.promise, /no app can promise/);
  const plan = JSON.stringify(CR.plan({ cards: [{ name: 'A', balance: 480, limit: 500 }], factors: { collections: 1, latePayments: 1 }, scores: [] }));
  assert.ok(!/will (rise|increase|go up)|points? (higher|up)|boost your score by/i.test(plan)); assert.match(plan, /AnnualCreditReport\.com/);
});
test('P2-02 API: scores and factors are recorded from a real source only', async () => {
  const t = await signup(); assert.match((await call('/api/credit', 'GET', null, t)).json.history.text, /never estimate/);
  assert.equal((await call('/api/credit/scores', 'POST', { score: 640 }, t)).status, 400, 'needs the date');
  const c = (await call('/api/credit/scores', 'POST', { score: 640, bureau: 'Experian', model: 'FICO 8', date: day(-1) }, t)).json; assert.equal(c.history.latest.score, 640);
  const f = (await call('/api/credit/factors', 'PUT', { late_payments: 0, collections: 2, inquiries_12m: 1 }, t)).json; assert.equal(f.factors.find(x => x.key === 'derogatory').status, 'needs attention');
});

// ---------------- P2-03..07 Living Financial Profile and the learned review ----------------
test('P2-03..06: facts are optional, typed by kind, linkable, editable, deletable and exported', async () => {
  const t = await signup(); const cat = (await call('/api/facts/catalog', 'GET', null, t)).json; assert.ok(cat.length >= 20); assert.ok(cat.find(c => c.key === 'pets'));
  await call('/api/facts', 'POST', { key: 'vehicle_plan', value: 'Upgrade to an SUV in 2028' }, t); await call('/api/facts', 'POST', { key: 'pets', value: 'One dog' }, t);
  assert.equal((await call('/api/facts', 'POST', { key: 'x', area: 'life', value: 'y', kind: 'guess' }, t)).status, 400);
  let f = (await call('/api/facts', 'GET', null, t)).json.facts; assert.equal(f.find(x => x.key === 'vehicle_plan').kind, 'intention'); assert.equal((await call('/api/debts', 'GET', null, t)).json.length, 0, 'an intention to buy a car is not a loan');
  const id = f.find(x => x.key === 'pets').id; await call('/api/facts/' + id, 'PUT', { value: 'One dog, one cat' }, t); f = (await call('/api/facts', 'GET', null, t)).json.facts; assert.equal(f.find(x => x.id === id).value, 'One dog, one cat');
  assert.ok((await call('/api/export', 'GET', null, t)).json.facts.length === 2); await call('/api/facts/' + id, 'DELETE', null, t); assert.equal((await call('/api/facts', 'GET', null, t)).json.facts.length, 1);
});
test('P2-07: the learned review gives every value one of six statuses and lists what is still needed', async () => {
  const t = await signup(); let l = (await call('/api/profile/learned', 'GET', null, t)).json; assert.deepEqual(l.statuses, ['source verified', 'user confirmed', 'estimated', 'missing', 'conflicting', 'outdated']);
  assert.equal(l.items.find(i => i.key === 'score').status, 'missing'); assert.ok(l.missingNext.some(x => /Credit score/.test(x)));
  await call('/api/debts', 'POST', { name: 'Car loan', balance: 9000, apr: 7, min_payment: 300, due_day: 5 }, t);
  l = (await call('/api/profile/learned', 'GET', null, t)).json; assert.ok(l.missingNext.some(x => /Car loan: upload its latest statement/.test(x) && /never|will not estimate/i.test(x)));
  await call('/api/credit/scores', 'POST', { score: 600, date: day(-200) }, t); assert.equal((await call('/api/profile/learned', 'GET', null, t)).json.items.find(i => i.key === 'score').status, 'outdated');
  const d = (await call('/api/debts', 'GET', null, t)).json[0]; await call('/api/readers/apply', 'POST', { type: 'auto_loan', name: 'Car loan', fields: { payoff: 9400, date: day(-40) } }, t);
  assert.equal((await call('/api/profile/learned', 'GET', null, t)).json.items.find(i => i.key === 'debt:' + d.id).status, 'conflicting');
});

// ---------------- P2-09..P2-17 Financial DNA ----------------
const DNA = require('../src/dna'); const AC = require('../src/academy');
test('P2-10: Person A (necessities above income) is structural; Person B (room after necessities) is about spending - opposite plans', () => {
  const A = DNA.rootCause({ incomeMonthly: 3200, necessitiesMonthly: 3400, debtMinimums: 100, discretionaryMonthly: 200, monthlyNet: -500 });
  const B = DNA.rootCause({ incomeMonthly: 3200, necessitiesMonthly: 2000, debtMinimums: 100, discretionaryMonthly: 1500, monthlyNet: -400 });
  assert.equal(A.primary.key, 'structural'); assert.match(A.primary.intervention, /cannot fix this/); assert.equal(B.primary.key, 'spending'); assert.ok(!B.causes.some(c => c.key === 'structural'));
  const T = DNA.rootCause({ incomeMonthly: 3200, necessitiesMonthly: 2000, debtMinimums: 100, discretionaryMonthly: 300, monthlyNet: 200, hasShortage: true }); assert.equal(T.primary.key, 'timing');
});
test('P2-09: profiles appear only with their evidence, use behaviour-first names, and the MRI is income-neutral with unknown states', () => {
  const ok = v => ({ status: 'ok', value: v }); const base = { a: { payday: ok({ shareFirst3Days: 62 }), frequency: ok({ perWeek: 14 }), dependency: ok([{ kind: 'buy now, pay later', count: 3 }]), income: ok({ variationPct: 10 }), volatility: ok({ variationPct: 20 }), savings: ok({ monthsWithDeposit: 2, months: 3 }), leakage: ok({ count: 0 }), fixed: ok({ pct: 45 }) }, incomeMonthly: 3000, necessitiesMonthly: 1500, debtMinimums: 100, emergencyMonths: 0.4, utilization: 60, hasShortage: false, quizOverall: 40, facts: {}, goals: 0, budgets: 0, monthsNet: [100, -50, 200], goalsTotal: 0 };
  const pr = DNA.profiles(base); const keys = pr.map(x => x.key); assert.deepEqual(keys.sort(), ['beginner', 'cycler', 'impulsive'].sort());
  const imp = pr.find(x => x.key === 'impulsive'); assert.equal(imp.shown, 'Intentional Spending Journey'); assert.ok(imp.evidence[0].includes('62%')); assert.equal(imp.status, 'needs your confirmation');
  assert.ok(!JSON.stringify(pr).match(/lazy|irresponsible|addict|disorder|bad with money/i));
  const m1 = DNA.mri(base), m2 = DNA.mri({ ...base, incomeMonthly: 6000, necessitiesMonthly: 3000 }); assert.deepEqual(m1.dims.map(d => d.score), m2.dims.map(d => d.score), 'doubling income and costs changes nothing');
  assert.equal(m1.dims.find(d => d.key === 'goals').status, 'unknown'); assert.equal(m1.dims.find(d => d.key === 'knowledge').score, 40); assert.equal(m1.credit.status, 'Not provided');
  assert.ok(m1.dims.every(d => d.formula)); assert.equal(DNA.mri({ ...base, quizOverall: null }).dims.find(d => d.key === 'knowledge').status, 'unknown', 'knowledge never from spending');
});
test('P2-11/12/16/17: interview from records, raise allocator conserves cents, set-aside never assumes a tax rate, investing steps', () => {
  const ctx = { a: { convenience: { status: 'ok', value: { monthly: 480 }, text: 'About $480.00 a month' }, reversals: { status: 'ok', value: { within30DaysOfDeposit: 2 }, text: '2 withdrawals' } }, facts: { pets: 'dog' }, hasCarLoan: true, hasBill: re => re.test('Rent') };
  const q = DNA.interview(ctx); assert.match(q[0].text, /\$480\.00 a month/); assert.ok(q.some(x => x.id === 'why_reversals')); assert.ok(q.some(x => x.id === 'car_insurance' && x.blindSpot)); assert.ok(q.some(x => x.id === 'pet_costs')); assert.ok(q.some(x => x.ambition && /debt-free/.test(x.text)));
  const r = DNA.raiseAllocator({ extraMonthly: 333.33, emergencyGap: 1, highAprDebt: 'Visa', goals: ['Trip'], lifestylePct: 20 }); assert.equal(Math.round(r.plan.reduce((s, x) => s + x.amount, 0) * 100), 33333); assert.match(r.note, /until you approve/);
  const s1 = DNA.seSetAside({ netProfit: 10000 }); assert.equal(s1.selfEmploymentTax, 1412.96); assert.match(s1.text, /\$1,412\.96/, 'the sentence shows the same rounded number'); assert.equal(s1.total, null); assert.match(s1.text, /do not assume tax rates/); // 10000*0.9235*0.153
  assert.equal(DNA.seSetAside({ netProfit: 10000, federalPct: 12, statePct: 5 }).total, 3112.96);
  const inv = DNA.investSteps({ shortage: false, highAprDebt: 'Visa at 24%', emergencyMonths: 1, matchUnclaimed: 960, surplusMonthly: 200 }); assert.equal(inv.next, 'Starter emergency fund, then about 3 months of essentials'); assert.match(inv.note, /not investment advice/);
  assert.equal(DNA.smoothing([2000, 3500, 2600]).baseline, 2000);
});
test('P2-13: academy covers every topic gap with an official source; spaced review schedules the next check', () => {
  const ids = AC.LESSONS.map(l => l.id); for (const k of ['apr_apy', 'compound', 'score', 'utilization', 'statement_due', 'minimums', 'amortization', 'taxes', 'retirement', 'stocks_bonds', 'etf_index', 'reits', 'banking', 'insurance', 'net_worth', 'inflation', 'crypto', 'fear', 'wealth', 'old401k', 'student', 'collections', 'bnpl', 'payday']) assert.ok(ids.includes(k), k);
  assert.ok(AC.LESSONS.every(l => l.sources.length && l.sources.every(s => /^https:\/\//.test(s.url)) && l.check.q && l.check.a));
  assert.equal(AC.nextReview(1, true, '2026-12-01'), '2026-12-04'); assert.equal(AC.nextReview(3, false, '2026-12-01'), '2026-12-02');
  assert.ok(AC.forDecision('credit').some(l => l.id === 'utilization'));
});
test('P2 DNA API: assessment, confirm/dispute, onboarding skip, interview answers become facts, old accounts, academy progress', async () => {
  const t = await signup();
  const d0 = (await call('/api/dna', 'GET', null, t)).json; assert.ok(d0.mri.dims.length === 8); assert.match(d0.note, /not a judgment/);
  assert.equal((await call('/api/onboarding', 'POST', { status: 'skipped' }, t)).status, 200); assert.equal((await call('/api/dna', 'GET', null, t)).json.skipped, true);
  const iq = (await call('/api/interview', 'GET', null, t)).json.questions; const amb = iq.find(x => x.id === 'top_goals'); assert.ok(amb);
  await call('/api/interview', 'POST', { id: 'top_goals', value: 'Pay off cards, better apartment, higher-paying job' }, t); assert.equal((await call('/api/facts', 'GET', null, t)).json.facts.find(f => f.key === 'top_goals').kind, 'intention');
  await call('/api/interview', 'POST', { id: 'career_goal', value: 'Analyst, $75k' }, t); await call('/api/facts', 'POST', { key: 'business_plan', value: 'Bakery someday' }, t);
  let d = (await call('/api/dna', 'GET', null, t)).json; const b0 = d.profiles.find(x => x.key === 'builder'); assert.ok(b0, JSON.stringify(d.profiles)); assert.equal(b0.basis, 'you said');
  d = (await call('/api/dna/profile', 'POST', { key: 'builder', decision: 'disputed' }, t)).json; assert.equal(d.profiles.find(x => x.key === 'builder').status, 'you said this does not fit'); assert.notEqual((d.primary || {}).key, 'builder');
  await call('/api/old-accounts', 'POST', { employer: 'Former Co' }, t); const oa = (await call('/api/old-accounts', 'GET', null, t)).json; assert.equal(oa.accounts.length, 1); assert.ok(oa.checklist.length >= 5);
  await call('/api/academy', 'POST', { id: 'utilization', action: 'read' }, t); const ac = (await call('/api/academy?for=credit', 'GET', null, t)).json; assert.ok(ac.lessons.find(l => l.id === 'utilization').progress); assert.ok(ac.decision.length);
  const off = (await call('/api/income/offer', 'POST', { currentGross: 54000, offerGross: 75000 }, t)).json; assert.equal(off.grossDifference, 21000); assert.equal(off.grossPct, 38.9); assert.equal(off.netMonthlyDifference, null); assert.match(off.text, /not income until it is paid/);
  assert.equal(off.monthlyGross.current, 4500); assert.equal(off.monthlyGross.offer, 6250);
});

test('P2-01/02/12 additions: variable-rate scenario, reported vs current card balance, a second job counted in the forecast', async () => {
  const fixed = LN.amortize({ principal: 10000, apr: 6, payment: 193.33, start: '2027-01' }); const v = LN.amortize({ principal: 10000, apr: 6, payment: 193.33, start: '2027-01', rates: [{ month: 13, apr: 9 }] });
  assert.equal(v.variable, true); assert.equal(v.schedule[12].apr, 9); assert.ok(v.totalInterest > fixed.totalInterest);
  const u = CR.utilization([{ name: 'Visa', balance: 200, limit: 1000, reported: { balance: 450, date: '2026-11-03' } }]); assert.equal(u.per[0].utilization, 20); assert.equal(u.per[0].reported.utilization, 45);
  const t = await signup(); const a = (await call('/api/accounts', 'GET', null, t)).json.accounts[0]; await call('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 500 }, t);
  for (const [key, value] of [['pay2_schedule', 'weekly'], ['pay2_amount', '200'], ['pay2_next', day(3)]]) assert.equal((await call('/api/profile', 'POST', { key, value, provenance: 'verified' }, t)).status, 200);
  const f = (await call('/api/forecast?days=30', 'GET', null, t)).json; assert.ok(f.events.filter(e => e.name === 'Second job paycheck').length >= 4);
  assert.equal((await call('/api/profile', 'POST', { key: 'pay2_schedule', value: 'sometimes' }, t)).status, 400);
});
