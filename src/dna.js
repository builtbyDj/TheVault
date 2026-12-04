'use strict';
// Phase 2 Financial DNA (P2-09..P2-12, P2-16, P2-17). Pure functions over the 18 analyses, the profile and the ledger.
// Behaviour profiles describe patterns in records or things the person said - never character or psychology - and each
// shows its evidence and can be confirmed or disputed. Every MRI dimension has a published formula and an "unknown" state,
// and is a ratio of the person's own numbers, so a low income is never penalized by itself.
const r1 = x => Math.round(x * 10) / 10, clamp = x => Math.max(0, Math.min(100, Math.round(x)));
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// months of statements each records-based pattern needs before it can be shown (a pattern, not a verdict): what one month can
// already show (income against necessities, spending right after payday) versus what needs repetition (a borrowing cycle,
// money running short before payday), saving habits (a quarter) and lifestyle growth (half a year of before and after)
const EVIDENCE_MONTHS = { survivor: 1, impulsive: 1, cycler: 2, cashflow: 2, security: 3, planner: 3, expander: 6 };
const PROFILES = {
  impulsive: { shown: 'Intentional Spending Journey', internal: 'Impulsive Spender', intervention: 'Cooling-off list and "Can I afford it?" before purchases', go: 'afford' },
  survivor: { shown: 'Building Financial Stability', internal: 'Financial Survivor', intervention: 'Recovery plan, assistance and income planning', go: 'recovery' },
  cycler: { shown: 'Breaking the Debt Cycle', internal: 'Debt Cycler', intervention: 'A cash buffer so surprises do not go on cards; borrowing awareness', go: 'credit' },
  expander: { shown: 'Balancing Income and Lifestyle', internal: 'Lifestyle Expander', intervention: 'Raise allocator and lifestyle-creep check', go: 'income' },
  avoider: { shown: 'Building Financial Confidence', internal: 'Financial Avoider', intervention: 'One small action at a time and gentle reminders', go: 'home' },
  builder: { shown: 'Ambitious Builder', internal: 'Ambitious Builder', intervention: 'Goal Architect and income planning (Phase 3)', go: 'profile' },
  security: { shown: 'Security Seeker', internal: 'Security Seeker', intervention: 'Reserve planning and stress tests', go: 'forecast' },
  planner: { shown: 'Intentional Planner', internal: 'Intentional Planner', intervention: 'Long-term wealth building and optimization', go: 'invest' },
  beginner: { shown: 'Financial Explorer', internal: 'Financial Beginner', intervention: 'Academy lessons at the moment you need them', go: 'academy' },
  cashflow: { shown: 'Cash-Flow Optimizer', internal: 'Cash-Flow Struggler', intervention: 'Dated forecast and paycheck reservations', go: 'forecast' },
};

// ctx: { a: {key: analysis}, incomeMonthly, necessitiesMonthly, discretionaryMonthly, debtMinimums, emergencyMonths, utilization,
//        hasShortage, quizOverall, facts: {key: value}, goals: n, budgets: n }
function profiles(ctx) {
  const a = k => (ctx.a[k] && ctx.a[k].status === 'ok' ? ctx.a[k].value : null); const f = k => ctx.facts[k]; const out = [];
  // re-engineering Phase 4 (INV-9): each pattern needs the history that can actually show it - a profile from records is held,
  // with what it needs, until the statements cover that many months. Profiles from what you said need no statements.
  const have = ctx.monthsCovered; const held = [], heldNeeds = {};
  const add = (key, evidence, basis) => { const need = EVIDENCE_MONTHS[key] || 2; if (basis === 'records' && have != null && have < need) { held.push(key); heldNeeds[key] = need; return; } out.push({ key, ...PROFILES[key], evidence, basis, status: 'needs your confirmation', evidenceNeeds: basis === 'records' ? `${need} month${need === 1 ? '' : 's'} of statements` : null }); };
  const B = k => (ctx.pictureBehaviour || []).find(x => x.key === k) || null; const bor = B('borrowing'), od = B('overdraft');
  const pay = a('payday'), freq = a('frequency');
  if (pay && pay.shareFirst3Days >= 50 && freq && freq.perWeek >= 10) add('impulsive', [`${pay.shareFirst3Days}% of each pay period's spending happens in the first 3 days`, `about ${freq.perWeek} purchases a week`], 'records');
  if (ctx.incomeMonthly > 0 && ctx.necessitiesMonthly >= ctx.incomeMonthly * 0.85) add('survivor', [`necessities ${money(ctx.necessitiesMonthly)} take ${Math.round((ctx.necessitiesMonthly / ctx.incomeMonthly) * 100)}% of take-home ${money(ctx.incomeMonthly)}`], 'records');
  const cyc = a('cycling'), dep = a('dependency'); const dhits = Array.isArray(dep) ? dep.filter(d => ['payday loans', 'cash-advance apps', 'buy now, pay later', 'overdraft fees'].includes(d.kind)) : [];
  // Breaking the Debt Cycle needs a REPEATING pattern (INV-9): advances repaid and taken again in 2+ months, or a card paid down and run up again together with other borrowing, or short-term credit used 3+ times or of 2+ kinds
  { const ev = []; if (bor && bor.pattern === 'repeating') ev.push(bor.text); if (cyc && cyc.cardsCycling > 0 && (bor && bor.status === 'seen' || dhits.length)) ev.push(`${cyc.cardsCycling} card(s) paid down then up again`); if (dhits.length >= 2 || dhits.some(d => d.count >= 3)) ev.push(...dhits.map(d => `${d.kind}: ${d.count} time(s)`));
    if (ev.length) add('cycler', ev, 'records'); }
  const life = a('lifestyle'); if (life && life.incomeChangePct > 5 && life.spendingChangePct >= life.incomeChangePct) add('expander', [`income up ${life.incomeChangePct}%, spending up ${life.spendingChangePct}%`], 'records');
  if (/^y|yes|often|sometimes/i.test(String(f('avoid_reviewing') || ''))) add('avoider', ['you said you tend to avoid looking at bills or balances'], 'you said');
  const amb = ['career_goal', 'business_plan', 'desired_lifestyle', 'top_goals', 'vehicle_plan', 'housing_plan'].filter(k => f(k)); if (amb.length >= 2 && !(ctx.goals > 0)) add('builder', [`${amb.length} ambitions shared (${amb.join(', ').replace(/_/g, ' ')}) and no funded goals yet`], 'you said');
  if (/^low/i.test(String(f('risk_tolerance') || '')) || (ctx.emergencyMonths >= 3 && a('savings') && a('savings').monthsWithDeposit >= 3)) add('security', [/^low/i.test(String(f('risk_tolerance') || '')) ? 'you described your risk tolerance as low' : `${ctx.emergencyMonths} months of essentials saved and saving every month`], /^low/i.test(String(f('risk_tolerance') || '')) ? 'you said' : 'records');
  const sav = a('savings'); if (sav && sav.months >= 3 && sav.monthsWithDeposit / sav.months >= 0.66 && ctx.budgets > 0 && !ctx.hasShortage) add('planner', [`saved in ${sav.monthsWithDeposit} of ${sav.months} months`, 'budgets set', 'no shortage ahead'], 'records');
  if ((ctx.quizOverall != null && ctx.quizOverall < 50) || /^new/i.test(String(f('experience') || ''))) add('beginner', [ctx.quizOverall != null && ctx.quizOverall < 50 ? `knowledge check ${Math.round(ctx.quizOverall)}%` : 'you said you are new to financial products'], ctx.quizOverall != null && ctx.quizOverall < 50 ? 'knowledge check' : 'you said');
  if (od && od.pattern === 'repeating' && od.value.endedByPaycheck >= 2 && !(ctx.incomeMonthly > 0 && ctx.incomeMonthly >= ctx.necessitiesMonthly + ctx.debtMinimums && ctx.hasShortage)) add('cashflow', [od.text, 'each time the next paycheck brought it back'], 'records');
  if (ctx.incomeMonthly > 0 && ctx.incomeMonthly >= ctx.necessitiesMonthly + ctx.debtMinimums && ctx.hasShortage) add('cashflow', [`take-home ${money(ctx.incomeMonthly)} covers ${money(ctx.necessitiesMonthly + ctx.debtMinimums)} of needs and minimums over a month, but money runs short before a payday`], 'records');
  out.held = held; out.heldNeeds = heldNeeds; return out;
}

// MRI dimensions: formula, inputs, unknown when data is insufficient
function mri(ctx) {
  const a = k => (ctx.a[k] && ctx.a[k].status === 'ok' ? ctx.a[k].value : null); const dims = [];
  const dim = (key, label, value, formula, need) => dims.push(value == null ? { key, label, score: null, status: 'unknown', formula, need } : { key, label, score: clamp(value), status: 'known', formula });
  const inc = a('income'); dim('income', 'Income stability', inc && inc.variationPct != null ? 100 - inc.variationPct * 2 : null, '100 - 2 x month-to-month variation of income (%)', '3 months of income');
  const net = ctx.monthsNet; dim('cashflow', 'Cash-flow management', net && net.length >= 2 ? (net.filter(x => x >= 0).length / net.length) * 100 - (ctx.hasShortage ? 20 : 0) : null, 'share of months where money in covered money out x 100, minus 20 if a shortage is forecast', '2 months of statements');
  dim('debt', 'Debt management', ctx.noDebt ? 100 : ctx.utilization != null ? 100 - ctx.utilization - (ctx.arrears ? 20 : 0) : null, ctx.noDebt ? 'no debt' : '100 - overall card utilization (%) - 20 if a payment is past due', 'credit limits for your cards');
  dim('emergency', 'Emergency preparedness', ctx.emergencyMonths != null ? (ctx.emergencyMonths / 3) * 100 : null, 'months of essential costs covered by savings / 3 months x 100 (a ratio of your own costs)', 'savings and a month of spending');
  const vol = a('volatility'); dim('spending', 'Spending consistency', vol && vol.variationPct != null ? 100 - vol.variationPct * 2 : null, '100 - 2 x month-to-month variation of spending (%)', '3 months');
  const sav = a('savings'); dim('savings', 'Savings consistency', sav ? (sav.monthsWithDeposit / sav.months) * 100 : null, 'months with money put into savings / months x 100', '3 months and a savings account');
  dim('knowledge', 'Financial knowledge', ctx.quizOverall, 'your latest knowledge-check score (never from spending)', 'the knowledge check');
  dim('goals', 'Goal readiness', ctx.goalsTotal ? (ctx.goalsFunded / ctx.goalsTotal) * 100 : null, 'goals with a target date and a monthly amount that fits your plan / all goals x 100', 'at least one goal');
  return { dims, credit: ctx.score != null ? { score: ctx.score, source: ctx.scoreSource } : { score: null, status: 'Not provided' }, note: 'Each score is a ratio of your own numbers - a low income is never a low score by itself. There is no single overall score.' };
}

function strengths(ctx) {
  const a = k => (ctx.a[k] && ctx.a[k].status === 'ok' ? ctx.a[k].value : null); const s = [];
  const dep = a('dependency'); if (Array.isArray(dep) && !dep.length) s.push('No overdraft fees, payday loans or cash advances in your records.');
  const sav = a('savings'); if (sav && sav.monthsWithDeposit >= 2) s.push(`You put money into savings in ${sav.monthsWithDeposit} of ${sav.months} months.`);
  const fx = a('fixed'); if (fx && fx.pct != null && fx.pct <= 50) s.push(`Bills and minimums take ${fx.pct}% of take-home - room to plan.`);
  const leak = a('leakage'); if (leak && !leak.count) s.push('No fees or interest charges on your accounts.');
  if (ctx.quizOverall != null && ctx.quizOverall >= 75) s.push(`Strong knowledge check (${Math.round(ctx.quizOverall)}%).`);
  if (ctx.emergencyMonths != null && ctx.emergencyMonths >= 1) s.push(`About ${ctx.emergencyMonths} month(s) of essentials saved.`);
  return s;
}

// P2-10 root causes, ranked by urgency, financial impact and feasibility; each with evidence and the intervention
function rootCause(c) {
  const causes = []; const add = (key, label, urgency, impact, feasibility, evidence, intervention, go) => causes.push({ key, label, urgency, impact, feasibility, rank: urgency * 3 + impact * 2 + feasibility, evidence, intervention, go });
  const inc = c.incomeMonthly || 0, need = c.necessitiesMonthly || 0, mins = c.debtMinimums || 0, disc = c.discretionaryMonthly || 0;
  if (inc > 0 && need > inc) add('structural', 'Structural shortage: necessities cost more than take-home pay', 5, 5, 2, [`necessities ${money(need)} vs take-home ${money(inc)} (short ${money(need - inc)} a month)`], 'Income growth or restructuring costs (housing, transport, debt terms) - a budget template cannot fix this.', 'recovery');
  else if (inc > 0 && need + mins > inc) add('income', 'Income does not cover necessities plus minimum payments', 5, 4, 2, [`${money(need + mins)} of needs and minimums vs ${money(inc)} take-home`], 'Income gap planning, hardship plans with lenders, recovery steps.', 'recovery');
  const B = k => (c.pictureBehaviour || []).find(x => x.key === k) || null; const bor = B('borrowing'), od = B('overdraft'), sv = B('savings');
  // re-engineering Phase 3: the margin comes from the financial picture, not from a raw net of every row
  const net = c.pictureMargin != null ? c.pictureMargin : (c.monthlyNet ?? 0);
  if (bor && bor.pattern === 'repeating') add('borrowing', 'Each paycheck starts by paying back the last advance', 4, 3, 3, [bor.text], 'Stop the cycle in steps: a small buffer built over a few paychecks so the next advance is not needed; never a new loan to repay the old one.', 'payday');
  if (od && od.pattern === 'repeating') add('overdraft', 'The balance dips below zero before payday', 4, 3, 4, [od.text], 'Move bill due dates or reserve them across paychecks so the low point stays above zero; a small buffer first.', 'forecast');
  if (sv && sv.pattern === 'round trips') add('roundtrips', 'Savings go in and come back out', 2, 2, 4, [sv.text], 'Save an amount that can stay - smaller and steady beats larger and returned.', 'payday');
  if (inc > 0 && need + mins <= inc && disc > 0 && net < 0) add('spending', 'Spending beyond what is left after necessities', 4, 4, 4, [`after necessities and minimums ${money(inc - need - mins)} is left; flexible spending is ${money(disc)}`], 'Behaviour-first changes: spending plan, cooling-off list, intentional allowance.', 'afford');
  if (inc > 0 && need + mins <= inc && c.hasShortage) add('timing', 'Timing: bills land before the paycheck that covers them', 4, 3, 5, ['money runs short inside a pay period although the month adds up'], 'Dated forecast, moving due dates, reserving bills across paychecks.', 'forecast');
  if (inc > 0 && mins > inc * 0.2) add('debt', 'Debt payments take a large share of income', 3, 4, 3, [`minimums ${money(mins)} = ${Math.round((mins / inc) * 100)}% of take-home`], 'Debt strategy, hardship or refinance comparison (no new borrowing).', 'debt');
  if (c.emergencyMonths != null && c.emergencyMonths < 0.5) add('emergency', 'No cushion for surprises', 3, 3, 4, [`about ${c.emergencyMonths} months of essentials saved`], 'Starter emergency fund, a little each paycheck.', 'payday');
  if (c.behaviour && c.behaviour.length) add('behavior', 'A spending or borrowing pattern is holding progress back', 2, 3, 4, c.behaviour, 'One small experiment at a time (Income > experiments).', 'income');
  if (c.quizOverall != null && c.quizOverall < 50) add('knowledge', 'Some money concepts are new', 2, 2, 5, [`knowledge check ${Math.round(c.quizOverall)}%`], 'Short lessons at the moment of each decision.', 'academy');
  causes.sort((x, y) => y.rank - x.rank);
  return { causes, primary: causes[0] || null, note: causes.length ? 'Ranked by urgency, then money at stake, then how quickly it can change. Two people with the same income can need opposite plans.' : 'Nothing is holding you back on the numbers I have.' };
}

// P2-11: questions generated from what the records show, plus ambitions and blind spots; answers are stored as facts
const AMBITIONS = [['career_goal', 'What do you do for a living, and what would you like to earn?'], ['housing_plan', 'Are you satisfied with where you live?'], ['vehicle_plan', 'Do you want to keep or upgrade your vehicle?'], ['debt_free_by', 'When would you ideally like to be debt-free?'], ['business_plan', 'Are you planning to start a business?'], ['dependents', 'Do you financially support anyone else?'], ['pets', 'Do you have pets? What do they cost each month and each year?'], ['lifestyle', 'What experiences or purchases are important to you?'], ['retirement_age', 'At what age would you like more financial freedom?'], ['habits_to_change', 'What financial habits would you most like to change?'], ['non_negotiables', 'What expenses are you unwilling to give up?'], ['top_goals', 'What are your three biggest financial goals for the next two years?']];
function interview(ctx) {
  const a = k => (ctx.a[k] && ctx.a[k].status === 'ok' ? ctx.a[k] : null); const q = []; const have = ctx.facts;
  const conv = a('convenience'); if (conv && conv.value.monthly >= 150 && !have.why_convenience) q.push({ id: 'why_convenience', area: 'habits', text: `Delivery, dining and convenience purchases average ${money(conv.value.monthly)} a month. Is that mostly your work schedule, convenience, social plans, or something else?`, evidence: conv.text, options: ['Work schedule', 'Convenience', 'Social plans', 'Something else'] });
  const rev = a('reversals'); if (rev && rev.value.within30DaysOfDeposit > 0 && !have.why_reversals) q.push({ id: 'why_reversals', area: 'habits', text: 'Money moved from savings back to checking soon after you saved it. Were those planned purchases, or did you run short before payday?', evidence: rev.text, options: ['Planned', 'Ran short before payday', 'Both'] });
  const dep = a('dependency'); if (dep && Array.isArray(dep.value) && dep.value.length && !have.why_borrowing) q.push({ id: 'why_borrowing', area: 'habits', text: `I saw ${dep.value.map(d => d.kind).join(', ')}. What usually leads to that?`, evidence: dep.text, options: ['An emergency', 'Bills before payday', 'Planned purchase', 'Something else'] });
  const pay = a('payday'); if (pay && pay.value.shareFirst3Days >= 50 && !have.why_payday) q.push({ id: 'why_payday', area: 'habits', text: `About ${pay.value.shareFirst3Days}% of each pay period's spending happens in the first three days. Is that bills going out, catching up, or something else?`, evidence: pay.text, options: ['Bills go out then', 'Catching up', 'Treating myself', 'Something else'] });
  // blind spots: obligations that rarely show on bank statements
  const blind = [];
  if (ctx.hasCarLoan && !ctx.hasBill(/insur/i)) blind.push(['car_insurance', 'You have a car loan but no car insurance bill. Is insurance paid some other way (or every 6 months)?']);
  if (!ctx.hasBill(/rent|mortgage|housing/i)) blind.push(['housing_cost', 'I do not see rent or a mortgage. Do you pay for housing some other way?']);
  if (have.pets && !ctx.hasBill(/vet|pet/i)) blind.push(['pet_costs', 'You mentioned pets: do vaccinations, vet visits or grooming come up each year? Roughly when?']);
  if (ctx.hasCarLoan && !ctx.hasBill(/registration|dmv/i)) blind.push(['registration', 'When is your vehicle registration due, and about how much?']);
  if (!ctx.hasBill(/phone|wireless|mobile/i)) blind.push(['phone', 'Is your phone bill paid by someone else or inside another bill?']);
  blind.push(['annual_subscriptions', 'Any yearly memberships or subscriptions (Amazon Prime, warehouse clubs, software) that renew once a year?']);
  for (const [id, text] of blind) if (!have[id]) q.push({ id, area: 'obligations', text, evidence: 'not seen in your statements or bills', blindSpot: true });
  for (const [id, text] of AMBITIONS) if (!have[id]) q.push({ id, area: 'goals', text, ambition: true });
  return q;
}

// P2-12 income tools
function raiseAllocator({ extraMonthly, emergencyGap, highAprDebt, goals = [], lifestylePct = 20 }) {
  let left = Math.round(extraMonthly * 100); const out = []; const take = (name, cents, why) => { const t = Math.max(0, Math.min(left, cents)); if (t > 0) { out.push({ name, amount: t / 100, why }); left -= t; } };
  take('Your lifestyle', Math.round(extraMonthly * 100 * Math.max(0, Math.min(100, lifestylePct)) / 100), `${lifestylePct}% you chose to enjoy`);
  if (emergencyGap > 0) take('Emergency fund', Math.ceil(left / 2), 'until the cushion is built');
  if (highAprDebt) take(`Extra toward ${highAprDebt}`, left, 'highest-interest debt first');
  for (const g of goals) take(g, Math.ceil(left / 2), 'your goal');
  if (left > 0) out.push({ name: 'Not assigned yet', amount: left / 100 });
  return { plan: out, note: 'A proposal only - nothing changes until you approve it. Enjoying part of a raise is part of a sustainable plan.' };
}
function smoothing(monthlyIncome) { // irregular income: plan on the lowest recent month, bank the rest as a buffer
  const v = monthlyIncome.filter(x => x != null); if (v.length < 3) return { status: 'not_enough_history', text: 'Needs 3 months of income.' };
  const base = Math.min(...v.slice(-3)), avg = v.slice(-3).reduce((a, b) => a + b, 0) / 3; return { baseline: Math.round(base * 100) / 100, average: Math.round(avg * 100) / 100, bufferPerMonth: Math.round((avg - base) * 100) / 100, text: `Plan your month on ${money(base)} (your lowest recent month). In better months, set aside the extra - about ${money(avg - base)} on average - as an income buffer.` };
}
// P2-16: self-employment tax set-aside. SE tax 15.3% on 92.35% of net earnings (IRS Schedule SE). Income-tax rates are the
// person's own - nothing is assumed.
const SE = { rate: 0.153, base: 0.9235, source: 'IRS Schedule SE (self-employment tax): 15.3% (Social Security 12.4% + Medicare 2.9%) on 92.35% of net earnings; Social Security part has a yearly wage cap.' };
function seSetAside({ netProfit, federalPct, statePct }) {
  if (!(netProfit > 0)) return { error: 'Enter your profit after business costs.' }; const rc = x => Math.round(x * 100) / 100; const se = rc(netProfit * SE.base * SE.rate);
  const missing = [federalPct == null || federalPct === '' ? 'your federal income-tax bracket %' : null, statePct == null || statePct === '' ? 'your state income-tax rate % (0 if none)' : null].filter(Boolean);
  const inc = missing.length ? null : rc(netProfit * (Number(federalPct) + Number(statePct)) / 100);
  return { selfEmploymentTax: Math.round(se * 100) / 100, incomeTax: inc == null ? null : Math.round(inc * 100) / 100, total: inc == null ? null : rc(se + inc), missing, source: SE.source,
    text: inc == null ? `Self-employment tax alone is about ${money(se)} on ${money(netProfit)} of profit. Add ${missing.join(' and ')} to include income tax - I do not assume tax rates.` : `Set aside about ${money(se + inc)} (${Math.round(((se + inc) / netProfit) * 100)}% of profit): ${money(se)} self-employment tax + ${money(inc)} income tax at the rates you entered. An estimate, not tax advice; quarterly estimated payments may apply (irs.gov).` };
}
// P2-17 investment plan steps (education, not advice)
function investSteps({ shortage, highAprDebt, emergencyMonths, matchUnclaimed, surplusMonthly }) {
  const s = [];
  s.push({ step: 'Cover every bill and minimum payment', done: !shortage });
  s.push({ step: 'Starter emergency fund, then about 3 months of essentials', done: emergencyMonths != null && emergencyMonths >= 3, detail: emergencyMonths != null ? `${emergencyMonths} months now` : 'unknown' });
  s.push({ step: 'Get the full employer 401(k) match - it is part of your pay', done: !matchUnclaimed, detail: matchUnclaimed ? `about ${money(matchUnclaimed)} a year unclaimed` : null });
  s.push({ step: 'Pay off high-interest debt (roughly above 8-10% APR)', done: !highAprDebt, detail: highAprDebt || null });
  s.push({ step: 'Learn the basics: index funds, diversification, fees, time horizon (Academy)', done: false });
  s.push({ step: 'Decide an amount per paycheck that leaves your plan whole', done: false, detail: surplusMonthly > 0 ? `your plan leaves about ${money(surplusMonthly)} a month` : 'your plan has no room yet' });
  const next = s.find(x => !x.done); return { steps: s, next: next ? next.step : null, note: 'Education, not investment advice. The Vault never picks investments or moves money.' };
}

module.exports = { EVIDENCE_MONTHS, PROFILES, profiles, mri, strengths, rootCause, interview, AMBITIONS, raiseAllocator, smoothing, seSetAside, SE, investSteps };
