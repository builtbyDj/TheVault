'use strict';
// Personal Financial Transformation Engine: deterministic projections, baseline, next-best-move,
// retirement, savings accounts, achievements, challenges, success metrics. No LLM arithmetic.
const { r2 } = require('./engine'); const DB = require('./debt');
const sum = a => a.reduce((x, y) => x + y, 0);
const money = n => '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HORIZONS = [1, 3, 6, 9, 12, 24, 60, 120];

// ---- baseline ---------------------------------------------------------------
function makeBaseline(c) {
  return { ts: c.today, totalDebt: r2(sum(c.debts.map(d => d.balance || 0))), debtCount: c.debts.filter(d => d.balance > 0).length, highAprDebt: r2(sum(c.debts.filter(d => (d.apr ?? 0) >= 15).map(d => d.balance || 0))),
    monthlyInterest: r2(sum(c.debts.filter(d => d.apr != null).map(d => d.balance * d.apr / 1200))), savings: c.savedKnown === false ? null : r2(c.saved), income: c.incomeMonthly, essentials: c.essentials, surplus: c.surplus, surplusWhy: c.surplusWhy || null,
    emergencyMonths: c.essentials && c.savedKnown !== false ? r2(c.saved / c.essentials) : null, utilization: c.util ? c.util.overall : null, retirementPct: c.retirement?.contribPct ?? null, incomeSources: 1 + (c.streamCount || 0), convenienceMonthly: c.convenienceMonthly ?? null };
}
// ---- projection --------------------------------------------------------------
// ctx: {debts[], saved, surplus, essentials, startYM, strategy, apy}; scen: {extraDebt, extraSave, incomeDelta, expenseCut}
function project(ctx, scen = {}, horizons = HORIZONS) {
  /* the data contract (Phase A): with no known monthly margin there is nothing to project from - never a $0 surplus */
  if (ctx.surplus == null) return { held: true, status: ctx.surplusHeld ? 'held' : 'unknown', why: ctx.surplusWhy || 'What is left each month is not known yet.', scenario: { extraDebt: scen.extraDebt || 0, extraSave: scen.extraSave || 0, incomeDelta: scen.incomeDelta || 0, expenseCut: scen.expenseCut || 0 }, capped: false, availablePerMonth: null, fundingGap: null, debtFreeDate: null, debtFreeMonths: null, totalInterest: null, emergencyTarget: null, emergencyFullDate: null, rows: [], assumptions: ['Nothing is projected until what is left each month is known.'], infeasible: null };
  const a = [`Debt interest compounds monthly at each APR; minimum payments are always paid.`, `Savings earn ${ctx.apy || 0}% APY (set by you; default 0%).`, 'Once a debt is paid off, its freed payment is added to savings.', 'Income and expenses stay constant except for the changes you choose here.', 'These are projections from your numbers, not guarantees.'];
  const cash = r2((scen.incomeDelta || 0) + (scen.expenseCut || 0)); const base = ctx.surplus ?? 0; const available = Math.max(0, r2(base + cash));
  let xd = Math.max(0, scen.extraDebt || 0), xs = Math.max(0, scen.extraSave || 0), capped = false;
  if (xd + xs > available + 0.005) { const k = available > 0 ? available / (xd + xs) : 0; xd = r2(xd * k); xs = r2(xs * k); capped = true; a.push(`You asked to allocate more than the ${money(available)}/month you have available, so allocations were scaled down. I never allocate money you do not have.`); }
  const mins = r2(sum(ctx.debts.map(d => d.minPayment || 0))); const budget = r2(mins + xd);
  const sim = DB.simulate(ctx.debts, budget, ctx.strategy || 'avalanche', { startYM: ctx.startYM, maxMonths: 600 });
  const series = sim.feasible ? sim.series : null; const iser = sim.feasible ? sim.interestSeries : null; const dfm = sim.feasible && !sim.empty ? sim.months : 0;
  const fundingGap = base + cash < 0 ? r2(-(base + cash)) : 0; if (fundingGap) a.push(`Your numbers show a monthly gap of ${money(fundingGap)} even before extra payments. A projection cannot fix a gap - income or fixed costs must change.`);
  const efTarget = Math.max(1000, (ctx.essentials || 0) * 3); const rows = [];
  const savedAt = m => { let s = ctx.saved; const r = (ctx.apy || 0) / 1200; for (let i = 1; i <= m; i++) { s = s * (1 + r) + xs + (i > dfm && dfm > 0 ? budget : 0); } return r2(s); };
  for (const m of horizons) { const idx = Math.min(m, series ? series.length - 1 : 0); const debt = series ? (m >= series.length ? 0 : series[m]) : null; const sv = savedAt(m);
    rows.push({ months: m, date: DB.ymAdd(ctx.startYM, m), debt, interestPaid: iser ? (m >= iser.length ? iser[iser.length - 1] : iser[m]) : null, savings: sv, emergencyPct: Math.min(100, r2(sv / efTarget * 100)), netWorthChange: debt != null ? r2(sv - debt - (ctx.saved - sum(ctx.debts.map(d => d.balance || 0)))) : null }); }
  let efMonth = null; if (xs > 0 || dfm) for (let m = 1; m <= 600; m++) if (savedAt(m) >= efTarget) { efMonth = m; break; }
  return { scenario: { extraDebt: xd, extraSave: xs, incomeDelta: scen.incomeDelta || 0, expenseCut: scen.expenseCut || 0 }, capped, availablePerMonth: available, fundingGap, debtFreeDate: sim.feasible && !sim.empty ? sim.debtFreeDate : null, debtFreeMonths: dfm || null, totalInterest: sim.feasible ? sim.totalInterest : null, emergencyTarget: r2(efTarget), emergencyFullDate: efMonth ? DB.label(DB.ymAdd(ctx.startYM, efMonth)) : null, rows, assumptions: a, infeasible: sim.feasible ? null : (sim.reason || 'stalled') };
}
// What the engine would do with your available money. Deterministic ladder, never invents surplus.
function recommend(ctx) {
  if (ctx.surplus == null) return { extraDebt: null, extraSave: null, held: true, note: 'Not worked out yet. ' + (ctx.surplusWhy || 'What is left each month is not known yet.') };
  const avail = Math.max(0, ctx.surplus); if (avail <= 0) return { extraDebt: 0, extraSave: 0, note: 'No monthly surplus to allocate. The first move is closing the gap.' };
  const highApr = ctx.debts.some(d => (d.apr ?? 0) >= 15 && d.balance > 0);
  let ds, ss; if (ctx.saved < 1000) { ss = 0.7; ds = 0.3; } else if (highApr) { ds = 0.7; ss = 0.3; } else { ds = 0.3; ss = 0.7; }
  const keep = r2(avail * 0.1); const use = avail - keep; return { extraDebt: ctx.debts.length ? r2(use * ds) : 0, extraSave: r2(use * (ctx.debts.length ? ss : 1)), keepAsBuffer: keep, note: ctx.saved < 1000 ? 'Starter fund first, then debt.' : highApr ? 'High-APR debt first; savings keeps growing.' : 'No expensive debt: build savings.' };
}
function threeScenarios(ctx, userScen = {}, currentSaveMonthly = 0, approvedExtra = 0) {
  const rec = recommend(ctx);
  return { continue: project(ctx, { extraDebt: approvedExtra, extraSave: currentSaveMonthly }), recommended: { allocation: rec, ...project(ctx, { extraDebt: rec.extraDebt, extraSave: rec.extraSave }) }, custom: project(ctx, userScen) };
}
// ---- next best move ---------------------------------------------------------
function nextBestMove(c) {
  const dollars = money; const ps = c.payday;
  if (!(c.flowShortfall > 0) && c.nextCashShort > 0) return { id: 'cover_next', title: 'Cover your next paycheck', amount: c.nextCashShort, what: `Counting the money already in your accounts, your next paycheck is ${dollars(c.nextCashShort)} short of what is due.`, why: 'Bills and minimums come before anything optional. See Payday for the per-account steps.', term: 'cash_flow' };
  if (c.flowShortfall > 0) return { id: 'close_gap', title: 'Close the monthly gap', amount: c.flowShortfall, what: `Your plan is short ${dollars(c.flowShortfall)} a month.`, why: 'Optimizing cannot fix a gap this size; income has to rise or a big fixed cost has to change.', term: 'Cash flow = money in minus money out. Negative cash flow means you borrow or skip bills to make up the difference.', ifFollow: 'Even closing half the gap stops new debt and late fees from building.', ifNot: 'The gap gets filled by overdrafts, late fees or new debt, which cost more.', goal: 'Stability', learn: ['cash_flow'] };
  if (c.missing.length) return { id: 'fill_data', title: 'Finish your profile', amount: null, what: c.missing[0], why: 'Without it, parts of the plan stay switched off rather than guessed.', term: 'Verified numbers beat estimates; I mark what I am unsure about.', ifFollow: 'Unlocks the payoff plan and payday budget.', ifNot: 'You get less personal advice.', goal: 'Accuracy', learn: [] };
  const ST = c.starterTarget || 1000, EM = c.emergencyTargetMonths || 3;
  if (c.saved < ST) { const per = ps?.emergencyPerCheck ?? r2(Math.min(50, Math.max(0, c.surplus || 0) / 2)); return { id: 'starter_fund', title: `Build a ${dollars(ST)} starter fund${c.starterTarget ? ' (your target)' : ''}`, amount: per, what: `Move ${dollars(per)} from each paycheck to savings until you reach ${dollars(ST)} (you have ${dollars(c.saved)}).`, why: 'One surprise bill (car repair, medical) without cash usually becomes card debt at 25%+ interest.', term: 'An emergency fund is cash set aside only for unexpected costs.', ifFollow: per > 0 ? `About ${Math.ceil((1000 - c.saved) / Math.max(per, 1))} paychecks to $1,000.` : 'You are covered for small surprises.', ifNot: 'The next surprise is likely to land on a credit card.', goal: 'Emergency fund', learn: ['emergency_fund'] }; }
  const hi = c.debts.filter(d => (d.apr ?? 0) >= 15 && d.balance > 0).sort((a, b) => b.apr - a.apr)[0];
  if (hi && (c.surplus ?? 0) > 0) { const x = r2(Math.min(hi.balance, (c.surplus || 0) * 0.7)); const sc = c.scenarioExtra ? c.scenarioExtra(x) : null; return { id: 'attack_debt', title: `Pay extra on ${hi.name}`, amount: x, what: `Put ${dollars(x)} a month beyond the minimum toward ${hi.name} (${hi.apr}% APR).`, why: `Every dollar you pay on a ${hi.apr}% balance saves ${hi.apr} cents a year in interest - a guaranteed return no savings account matches.`, term: 'APR is the yearly interest rate on a balance you carry.', ifFollow: sc ? `Debt-free ${sc.after.debtFreeDate} instead of ${sc.before.debtFreeDate}, saving ${dollars(sc.interestSaved)} in interest.` : 'Interest costs drop every month.', ifNot: sc ? `You keep paying about ${dollars(sc.before.totalInterest)} in total interest.` : 'Interest keeps compounding.', goal: 'Debt-free', learn: ['apr', 'avalanche'] }; }
  if (c.retirement && c.retirement.unusedMatchYear > 0 && (c.surplus ?? 0) > 0 && c.saved >= ST) return { id: 'capture_match', title: 'Capture your full employer match', amount: c.retirement.extraPerMonthForMatch, what: `Raise your 401(k) contribution to ${c.retirement.matchCapPct}% of pay to get the full match.`, why: `You are leaving about ${dollars(c.retirement.unusedMatchYear)} a year of employer money unclaimed.`, term: 'An employer match is free money added to your retirement account when you contribute.', ifFollow: 'You gain the match immediately, before any investment return.', ifNot: 'That compensation is forfeited each year.', goal: 'Retirement', learn: ['employer_match'] };
  if (c.emergencyMonths < EM) return { id: 'grow_fund', title: `Grow your emergency fund to ${EM} months`, amount: r2(Math.max(0, c.surplus || 0) * 0.5), what: `You cover ${c.emergencyMonths} months of essentials; ${EM} months is the next milestone${c.emergencyTargetMonths ? ' (your target)' : ''}.`, why: 'A job or income interruption is the most common way people fall into debt.', term: 'Months of coverage = savings divided by monthly essentials.', ifFollow: 'You can absorb an income gap without borrowing.', ifNot: 'One lost paycheck becomes a debt problem.', goal: 'Emergency fund', learn: ['emergency_fund'] };
  return { id: 'grow', title: 'Pick your next goal', amount: null, what: 'Your foundation is in place. Set a savings goal or look at investing basics.', why: 'Foundations first, then growth.', term: 'Diversification spreads money so one failure hurts less.', ifFollow: 'Your money starts working toward a goal.', ifNot: 'Idle cash loses ground to inflation.', goal: 'Wealth building', learn: ['index_funds'] };
}
// ---- retirement --------------------------------------------------------------
// inputs: {salary, contribPct, matchCapPct, matchRatePct (employer adds this % of your contribution up to cap), balance, vestedPct, returnPct}
function retirement(inp, safe = true) {
  const { salary, contribPct = 0, matchCapPct = 0, matchRatePct = 100, balance = 0, vestedPct = 100, returnPct = 6 } = inp; if (!(salary > 0)) return { needs: 'Enter your annual salary (before tax) to analyze retirement.' };
  const matchOn = Math.min(contribPct, matchCapPct), maxMatch = salary * matchCapPct / 100 * matchRatePct / 100, gotMatch = salary * matchOn / 100 * matchRatePct / 100, unused = r2(maxMatch - gotMatch);
  const extraPct = Math.max(0, matchCapPct - contribPct), extraMonthly = r2(salary * extraPct / 100 / 12);
  const grow = (pct, years, withMatchPct) => { let b = balance; const r = returnPct / 1200; const monthly = salary / 12 * (pct / 100 + Math.min(pct, matchCapPct) / 100 * matchRatePct / 100 * (vestedPct / 100)); for (let i = 0; i < years * 12; i++) b = b * (1 + r) + monthly; return r2(b); };
  const horizons = [5, 10, 20, 30].map(y => ({ years: y, current: grow(contribPct, y), withFullMatch: grow(Math.max(contribPct, matchCapPct), y) }));
  return { salary, contribPct, matchCapPct, matchRatePct, vestedPct, employerMatchPerYear: r2(gotMatch), unusedMatchYear: unused, matchCapturedPct: maxMatch ? r2(gotMatch / maxMatch * 100) : 100, extraPctForMatch: extraPct, extraPerMonthForMatch: extraMonthly, horizons, safeToIncrease: safe,
    caution: safe ? null : 'Do not raise contributions yet: your essentials are not fully covered. Cover bills first.', vestingNote: vestedPct < 100 ? `Only ${vestedPct}% of employer contributions are vested: leaving before full vesting forfeits the rest. Projections count vested money only.` : null,
    assumptions: [`Constant ${returnPct}% annual return (hypothetical, not a promise; markets can lose money).`, 'Salary and percentages stay constant; taxes and fees not modeled.', 'Contribution limits change yearly - confirm current limits at irs.gov.', 'Traditional contributions lower taxable income now and are taxed on withdrawal; Roth contributions are after tax and qualified withdrawals are tax-free.'], disclaimer: 'Education and modeling only, not investment advice. For individualized investment advice, consult a registered professional.' };
}
// ---- savings account comparison (offers are entered by the user from official sources) --------
function compareSavings(offers, amount, months) {
  return offers.map(o => { const apy = o.apy || 0, r = Math.pow(1 + apy / 100, 1 / 12) - 1; let b = amount; for (let i = 0; i < months; i++) b = b * (1 + r) - (o.monthlyFee || 0); const issues = []; if (o.minBalance && amount < o.minBalance) issues.push(`Needs a ${money(o.minBalance)} minimum; you would not qualify at ${money(amount)}.`); if (o.monthlyFee) issues.push(`${money(o.monthlyFee)}/month fee eats ${money(o.monthlyFee * months)} over ${months} months.`); if (o.promoEnds) issues.push(`Promotional rate ends ${o.promoEnds}.`); if (o.withdrawalLimit) issues.push(o.withdrawalLimit);
    return { name: o.name, apy, earnings: r2(b - amount), ending: r2(b), insured: o.insured === false ? 'NOT insured - check before depositing' : (o.insured ? 'FDIC/NCUA insured (confirm on the institution\'s official page)' : 'Insurance unknown - confirm FDIC/NCUA coverage'), issues }; }).sort((a, b) => b.earnings - a.earnings);
}
const SAVINGS_NOTE = 'I cannot look up live rates. Enter offers from the bank\'s official page. APYs are variable and can change at any time; never choose an account on APY alone.';
// ---- achievements ------------------------------------------------------------
const ACH = [['save100', 'First $100 saved'], ['save500', 'First $500 saved'], ['save1000', 'First $1,000 saved'], ['first_debt', 'First debt eliminated'], ['within_budget', 'First month within budget'], ['track30', '30 days of tracking'], ['full_match', 'Full employer match'], ['side_profit', 'First profitable side-income month'], ['save3mo', 'Three months of growing savings']];
function achievements(c) {
  // savings = what you have saved (buckets are labels on that same money, never counted twice). From your statements when a
  // savings account has one ('verified'); otherwise the number you typed ('self-reported') - and the badge says which.
  const earned = {}; const tot = c.savingsVerified != null ? c.savingsVerified : c.saved; const sBasis = c.savingsVerified != null ? 'verified' : 'self-reported';
  if (tot >= 100) earned.save100 = 1; if (tot >= 500) earned.save500 = 1; if (tot >= 1000) earned.save1000 = 1;
  if (c.debts.some(d => d.balance === 0)) earned.first_debt = 1; // a balance actually reaching zero - deleting a debt earns nothing
  if ((c.monthlyNets || []).some(n => n >= 0)) earned.within_budget = 1; if (c.trackedDays >= 30) earned.track30 = 1;
  if (c.retirement && c.retirement.matchCapturedPct >= 100 && c.retirement.matchCapPct > 0) earned.full_match = 1; if (c.streams && c.streams.some(s => s.netProfit > 0)) earned.side_profit = 1;
  const m = c.monthlySavings || []; for (let i = 2; i < m.length; i++) if (m[i] > m[i - 1] && m[i - 1] > m[i - 2]) { earned.save3mo = 1; break; }
  const zero = c.debts.find(d => d.balance === 0); const basis = { save100: sBasis, save500: sBasis, save1000: sBasis, first_debt: zero ? (zero.prov_balance === 'verified' ? 'verified' : 'self-reported') : null, within_budget: 'verified', track30: 'verified', save3mo: 'self-reported', full_match: 'self-reported', side_profit: 'self-reported' };
  return ACH.map(([key, label]) => ({ key, label, earned: !!earned[key], basis: earned[key] ? basis[key] || 'self-reported' : null }));
}
// ---- challenges ------------------------------------------------------------
const CHALLENGES = { spend7: { label: 'Seven-day spending awareness', desc: 'Upload or confirm spending for 7 different days.' }, emergency100: { label: '$100 emergency fund challenge', desc: 'Add $100 to your savings from today.' }, debt_reduce: { label: 'Debt reduction challenge', desc: 'Lower your total debt by your target.' }, weekly_checkin: { label: 'Weekly check-in', desc: 'Review your briefing and confirm your paycheck plan.' } };
function challengeProgress(ch, c) {
  const d = ch.data ? JSON.parse(ch.data) : {};
  if (ch.key === 'spend7') { const days = new Set(c.txDates.filter(x => x >= ch.start)).size; return { value: Math.min(days, 7), target: 7, pct: Math.min(100, Math.round(days / 7 * 100)) }; }
  if (ch.key === 'emergency100') { const v = r2(c.saved + sum(c.goals.map(g => g.saved || 0)) - (d.startSavings || 0)); return { value: Math.max(0, v), target: 100, pct: Math.max(0, Math.min(100, Math.round(v))) }; }
  if (ch.key === 'debt_reduce') { const v = r2((d.startDebt || 0) - sum(c.debts.map(x => x.balance || 0))); const t = ch.target || 100; return { value: Math.max(0, v), target: t, pct: Math.max(0, Math.min(100, Math.round(v / t * 100))) }; }
  if (ch.key === 'weekly_checkin') { const n = d.checkins || 0; return { value: n, target: 4, pct: Math.min(100, n * 25) }; }
  return { value: 0, target: 1, pct: 0 };
}
// ---- success metrics: measured improvement, not engagement ---------------------
function successMetrics(base, c, knowledge) {
  if (!base) return null; const now = makeBaseline(c); const d = (a, b) => (a == null || b == null) ? null : r2(b - a);
  return { since: base.ts, highAprDebtChange: d(base.highAprDebt, now.highAprDebt), monthlyInterestChange: d(base.monthlyInterest, now.monthlyInterest), totalDebtChange: d(base.totalDebt, now.totalDebt), savingsChange: d(base.savings, now.savings), surplusChange: d(base.surplus, now.surplus), emergencyMonthsChange: d(base.emergencyMonths, now.emergencyMonths), retirementPctChange: d(base.retirementPct, now.retirementPct), incomeSourcesChange: d(base.incomeSources, now.incomeSources), convenienceSpendChange: d(base.convenienceMonthly, now.convenienceMonthly), goalsCompleted: c.goals.filter(g => g.target > 0 && g.saved >= g.target).length, paymentConsistencyPct: c.confirmedChecks ? Math.round(c.onTimeChecks / c.confirmedChecks * 100) : null, knowledgeChange: knowledge ? knowledge.change : null };
}
module.exports = { HORIZONS, makeBaseline, project, recommend, threeScenarios, nextBestMove, retirement, compareSavings, SAVINGS_NOTE, achievements, ACH, CHALLENGES, challengeProgress, successMetrics, money };
