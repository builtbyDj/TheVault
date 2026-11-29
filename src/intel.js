'use strict';
// Deterministic intelligence modules for systems 2,3,10,11,12,14-19,13,8,20. No LLM math, no network.
const { r2 } = require('./engine'); const DB = require('./debt');
const sum = a => a.reduce((x, y) => x + y, 0);
const addDays = (s, n) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);

// ---- 20: redaction ------------------------------------------------------------
function redact(text) { return String(text ?? '').replace(/\b\d[\d -]{7,}\d\b/g, m => { const d = m.replace(/\D/g, ''); return d.length >= 9 ? '****' + d.slice(-4) : m; }); }

// ---- 11: emergency fund -------------------------------------------------------
function emergencyIntel({ monthlyEssentials, saved, stability = 'stable', highAprDebt = false, checksPerYear = 26, horizonMonths = 12 }) {
  const rec = { stable: 3, variable: 4, irregular: 6 }[stability] ?? 3;
  const t = m => r2(monthlyEssentials * m);
  const targets = { starter: 1000, one: t(1), three: t(3), six: t(6), recommended: t(rec) };
  const gap = Math.max(0, targets.recommended - saved);
  const perCheck = r2(gap / (horizonMonths * checksPerYear / 12));
  let order;
  if (saved < 1000) order = 'Build a $1,000 starter fund first - one surprise bill can otherwise push you back into debt.';
  else if (highAprDebt && saved < targets.three) order = 'With a starter fund in place, attack debt charging 15%+ APR before growing the fund to 3 months, but keep the starter fund untouched.';
  else order = `Grow the fund toward ${rec} months of essentials (${targets.recommended.toFixed(2)}).`;
  return { monthlyEssentials: r2(monthlyEssentials), saved: r2(saved), monthsCovered: monthlyEssentials ? r2(saved / monthlyEssentials) : null, stability, recommendedMonths: rec, targets, gap: r2(gap), perPaycheckToHitIn12Months: perCheck, order, why: `Recommended ${rec} month(s) because your income is ${stability}.` };
}
// ---- 12: goals ----------------------------------------------------------------
function goalPlan(goals, availablePerMonth, today) {
  const rows = goals.map(g => { const rem = Math.max(0, g.target - (g.saved || 0)); const needed = g.targetDate ? r2(rem / Math.max(1, daysBetween(today, g.targetDate) / 30.4)) : null; return { ...g, remaining: r2(rem), neededPerMonth: needed }; })
    .sort((a, b) => (a.targetDate || '9999').localeCompare(b.targetDate || '9999') || a.remaining - b.remaining);
  let left = Math.max(0, availablePerMonth);
  const plan = rows.map(g => { const want = g.neededPerMonth ?? g.remaining; const give = r2(Math.min(left, want)); left = r2(left - give);
    return { name: g.name, remaining: g.remaining, neededPerMonth: g.neededPerMonth, allocatedPerMonth: give, onTrack: g.neededPerMonth == null ? give > 0 : give + 0.005 >= g.neededPerMonth, monthsToFinish: give > 0 ? Math.ceil(g.remaining / give) : null }; });
  return { plan, unallocated: left, note: 'Goals with the nearest deadline are funded first; goals without a date share what is left.' };
}
// ---- 17: scenarios ------------------------------------------------------------
function runScenario(ctx, s) {
  // P2-14: no default tax rate. Added income needs either its take-home amount or a tax rate the person gives.
  if (['raise', 'second_job'].includes(s.type) && s.netMonthly == null && s.taxRatePct == null) return { type: s.type, needs: 'What would you actually take home? Enter the extra take-home per month (from a paystub or offer), or your combined tax rate - I will not assume one.', missing: ['netMonthly or taxRatePct'] };
  const tax = (s.taxRatePct ?? 0) / 100; const A = s.netMonthly != null ? ['Uses the extra take-home you entered.'] : [`Take-home uses the ${Number(s.taxRatePct)}% combined tax rate you entered.`];
  const base = ctx.debts; const baseBudget = ctx.debtBudget; let delta = 0, debts = base.map(d => ({ ...d })), lump = 0, emergencyAdd = 0, debtAdd = 0;
  switch (s.type) {
    case 'raise': delta = s.netMonthly != null ? Number(s.netMonthly) : s.annual * (1 - tax) / 12; break;
    case 'rent_savings': delta = s.monthly; A.length = 0; break;
    case 'second_job': delta = s.netMonthly != null ? Number(s.netMonthly) : s.hoursPerWeek * s.hourly * 52 / 12 * (1 - tax); break;
    case 'cut_spending': delta = s.monthly; A.length = 0; break;
    case 'extra_debt': debtAdd = s.monthly; A.length = 0; break;
    case 'payoff_car_early': { const d = debts.find(x => x.name === s.debtName); if (!d) return { error: `No debt named ${s.debtName}.` }; lump = Math.min(d.balance, s.lumpSum); d.balance = r2(d.balance - lump); A.length = 0; A.push('The lump sum is assumed to come from savings, so it also lowers your cash cushion.'); break; }
    default: return { error: 'Unknown scenario type.' }; }
  const pct = (s.toDebtPct ?? 70) / 100;
  if (delta > 0) { debtAdd = r2(delta * pct); emergencyAdd = r2(delta - debtAdd); A.push(`${Math.round(pct * 100)}% of the new money goes to debt, the rest to the emergency fund.`); }
  const opts = { startYM: ctx.startYM };
  const before = DB.simulate(base, baseBudget, ctx.strategy, opts);
  if (before.empty) return { type: s.type, assumptions: A, monthlyCashChange: r2(delta), needs: 'Add debts with APR, balance and minimum payment to see how this changes your debt-free date.', before: null, after: null, interestSaved: null, monthsSaved: null, emergencyMonthsToTarget: { before: null, after: null } };
  const after = DB.simulate(debts, baseBudget + debtAdd, ctx.strategy, opts);
  const affordable = s.type === 'extra_debt' && ctx.surplus != null ? ctx.surplus >= s.monthly : null;
  const efBefore = ctx.efPerMonth > 0 ? Math.ceil(Math.max(0, ctx.efTarget - ctx.saved) / ctx.efPerMonth) : null, efAfterRate = ctx.efPerMonth + emergencyAdd;
  const efAfter = efAfterRate > 0 ? Math.ceil(Math.max(0, ctx.efTarget - ctx.saved + (s.type === 'payoff_car_early' ? lump : 0)) / efAfterRate) : null;
  return { type: s.type, assumptions: A, monthlyCashChange: r2(delta), toDebt: debtAdd, toEmergency: emergencyAdd, affordable,
    before: before.feasible ? { debtFreeDate: before.debtFreeDate, totalInterest: before.totalInterest, months: before.months } : null,
    after: after.feasible ? { debtFreeDate: after.debtFreeDate, totalInterest: after.totalInterest, months: after.months } : null,
    interestSaved: before.feasible && after.feasible ? r2(before.totalInterest - after.totalInterest) : null, monthsSaved: before.feasible && after.feasible ? before.months - after.months : null,
    emergencyMonthsToTarget: { before: efBefore, after: efAfter }, freedMonthlyPayment: s.type === 'payoff_car_early' && debts.find(x => x.name === s.debtName).balance === 0 ? base.find(x => x.name === s.debtName).minPayment : null };
}
// ---- 10: income streams ------------------------------------------------------
function incomeStreams(entries, invoices, { taxRatePct = null, targetHourly = 15, today, primaryMonthly = 0, emergencyMonths = 0 } = {}) {
  const by = {}; for (const e of entries) { const s = (by[e.stream] ||= { name: e.stream, kind: e.kind || 'other', months: {} }); const m = e.date.slice(0, 7); const x = (s.months[m] ||= { revenue: 0, expenses: 0, hours: 0 }); x.revenue += e.amount || 0; x.expenses += e.expense || 0; x.hours += e.hours || 0; }
  const streams = Object.values(by).map(s => { const ms = Object.keys(s.months).sort(); const tot = ms.reduce((a, m) => ({ revenue: a.revenue + s.months[m].revenue, expenses: a.expenses + s.months[m].expenses, hours: a.hours + s.months[m].hours }), { revenue: 0, expenses: 0, hours: 0 });
    const net = r2(tot.revenue - tot.expenses), last = s.months[ms[ms.length - 1]], prev = ms.length > 1 ? s.months[ms[ms.length - 2]] : null; const netM = x => x.revenue - x.expenses;
    const hourly = tot.hours ? r2(net / tot.hours) : null; const losing = ms.length >= 2 && netM(last) <= 0 && netM(prev) <= 0; const under = hourly != null && hourly < targetHourly;
    return { name: s.name, kind: s.kind, months: ms.length, revenue: r2(tot.revenue), expenses: r2(tot.expenses), netProfit: net, hours: r2(tot.hours), effectiveHourly: hourly, taxSetAside: taxRatePct == null ? null : r2(Math.max(0, net) * taxRatePct / 100), monthOverMonth: prev ? r2(netM(last) - netM(prev)) : null, losing, underperforming: losing || under, advice: losing ? 'This stream lost money two months running. Raise prices, cut its costs, or stop before it costs more.' : under ? `Pays ${hourly == null ? '' : '$' + hourly}/hour after costs, below your $${targetHourly} target. Compare against simply working more hours at your main job.` : null }; });
  const out = (invoices || []).filter(i => !i.paid); const overdue = out.filter(i => i.due && today && i.due < today);
  const sec = sum(streams.filter(s => s.kind !== 'primary').map(s => s.netProfit / Math.max(1, s.months)));
  const canReduce = primaryMonthly > 0 && sec >= primaryMonthly * 0.7 && emergencyMonths >= 6 && streams.some(s => s.months >= 3);
  return { streams, outstanding: r2(sum(out.map(i => i.amount))), overdueInvoices: overdue.map(i => ({ client: i.client, amount: i.amount, due: i.due })), expectedPayments: out.filter(i => !overdue.includes(i)).map(i => ({ client: i.client, amount: i.amount, due: i.due })),
    secondaryMonthlyNet: r2(sec), reduceEmploymentDependence: canReduce ? 'Side income is covering 70%+ of your main paycheck for 3+ months and you have 6+ months of essentials saved. Dropping hours could be worth modeling - confirm the income is repeatable first.' : null, taxNote: taxRatePct == null ? 'Enter the share of side income you set aside for taxes (Insights > tax set-aside) to see a set-aside amount - I do not assume a rate.' : `Set-aside uses the ${taxRatePct}% you entered as a planning estimate. It is not a tax calculation; confirm with a tax professional.` };
}
// ---- 15: pivots ---------------------------------------------------------------
function pivots({ incomeMonthly, obligationsMonthly, flexibleMonthly, debtMinMonthly, flow, streams = [], roadmap, emergencyMonths = 0, highAprDebt }) {
  const out = []; const gap = incomeMonthly != null ? r2(obligationsMonthly - incomeMonthly) : null;
  if (gap != null && gap > 0) { out.push({ level: 'critical', title: `Expenses exceed income by $${gap}/month`, detail: flexibleMonthly >= gap ? 'Cutting flexible spending could close the gap, but only by cutting nearly all of it.' : `Even eliminating ALL flexible spending ($${r2(flexibleMonthly)}) leaves $${r2(gap - flexibleMonthly)} uncovered. Cutting alone cannot fix this - income has to rise or fixed costs have to change.`, next: 'Add income (hours, second job, higher-paying job) and look at lowering your biggest fixed cost (housing, vehicle).' }); }
  if (incomeMonthly > 0 && debtMinMonthly / incomeMonthly >= 0.4) out.push({ level: 'warn', title: 'Debt minimums take 40%+ of income', detail: `Minimums are ${Math.round(debtMinMonthly / incomeMonthly * 100)}% of income.`, next: 'Investigate restructuring: ask lenders about hardship programs, and look at nonprofit credit counseling (NFCC member agencies). This is exploration, not a recommendation to enroll.' });
  for (const s of streams) if (s.losing) out.push({ level: 'warn', title: `${s.name} is losing money`, detail: s.advice, next: 'Decide: fix pricing/costs within 30 days or stop.' });
  if (roadmap && roadmap.stage >= 5 && emergencyMonths >= 3 && !highAprDebt) out.push({ level: 'good', title: 'Ready for the next stage', detail: 'Cash flow positive, no high-APR debt, 3+ months saved.', next: 'Consider employer match, retirement accounts, and bigger goals (see Investing).' });
  if (!out.length) out.push({ level: 'ok', title: 'No pivot needed right now', detail: 'Your plan is sustainable on the numbers provided.', next: 'Keep confirming each paycheck.' });
  return out;
}
// ---- 3: spending patterns -----------------------------------------------------
function spendingPatterns(txs, protectedCats = []) {
  const spend = txs.filter(t => t.amount < 0 && !['Savings transfer', 'Refund'].includes(t.category)); if (!spend.length) return null;
  const months = new Set(spend.map(t => t.date.slice(0, 7))).size || 1; const tot = -sum(spend.map(t => t.amount));
  const conv = spend.filter(t => /Dining/.test(t.category) || /uber|doordash|grubhub|eats|starbucks|dunkin/i.test(t.description)); const small = spend.filter(t => t.amount > -15);
  const days = {}; for (const t of spend) (days[t.date + '|' + t.category] ||= []).push(t);
  const impulse = Object.values(days).filter(a => a.length >= 3 && !['Gas', 'Groceries', 'Income', 'Debt payment', 'Car loan', 'Insurance', 'Utilities', 'Housing', 'Phone/Internet', 'Cash App (unclassified)', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement'].includes(a[0].category)).map(a => ({ date: a[0].date, category: a[0].category, count: a.length, total: r2(-sum(a.map(x => x.amount))) }));
  const incomeDates = [...new Set(txs.filter(t => t.category === 'Income' && t.amount > 0).map(t => t.date))];
  const near = spend.filter(t => incomeDates.some(d => { const k = daysBetween(d, t.date); return k >= 0 && k <= 2; })); const paydayShare = r2(-sum(near.map(t => t.amount)) / tot * 100);
  const wk = spend.filter(t => { const d = new Date(t.date + 'T00:00:00Z').getUTCDay(); return d === 0 || d === 5 || d === 6; }); const weekendShare = r2(-sum(wk.map(t => t.amount)) / tot * 100);
  const merchants = {}; for (const t of spend) merchants[t.description] = (merchants[t.description] || 0) - t.amount; const top = Object.entries(merchants).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => ({ merchant: n, total: r2(v) }));
  const convM = r2(-sum(conv.map(t => t.amount)) / months); const savings = [];
  if (!protectedCats.includes('Dining') && convM > 40) savings.push({ what: 'Cut convenience/dining by a third', monthly: r2(convM / 3) });
  const subs = spend.filter(t => t.category === 'Subscriptions'); if (!protectedCats.includes('Subscriptions') && subs.length) savings.push({ what: 'Review subscriptions', monthly: r2(-sum(subs.map(t => t.amount)) / months * 0.5) });
  return { monthsAnalyzed: months, byCategoryMonthly: Object.fromEntries(Object.entries(spend.reduce((a, t) => (a[t.category] = (a[t.category] || 0) - t.amount, a), {})).map(([k, v]) => [k, r2(v / months)])),
    convenienceMonthly: convM, smallPurchaseCount: small.length, smallPurchaseTotal: r2(-sum(small.map(t => t.amount))), possibleImpulseDays: impulse.slice(0, 5), spendingWithin2DaysOfPayday: paydayShare, friThroughSunShare: weekendShare, topMerchants: top, potentialMonthlySavings: r2(sum(savings.map(s => s.monthly))), savingsIdeas: savings,
    cannotDetermine: 'Emotional spending needs your input: statements show what and when, not why. The Discovery questions capture your triggers.' };
}
// ---- 14/16: review and progress ----------------------------------------------
function weeklyReview(txs, asOf) {
  const w = (from, to) => txs.filter(t => t.date >= from && t.date <= to && t.amount < 0 && !['Savings transfer', 'Refund'].includes(t.category));
  const cur = w(addDays(asOf, -6), asOf), prev = w(addDays(asOf, -13), addDays(asOf, -7)); const cat = a => a.reduce((o, t) => (o[t.category] = (o[t.category] || 0) - t.amount, o), {});
  const c = cat(cur), p = cat(prev); const changes = Object.keys({ ...c, ...p }).map(k => ({ category: k, thisWeek: r2(c[k] || 0), lastWeek: r2(p[k] || 0), change: r2((c[k] || 0) - (p[k] || 0)) })).filter(x => Math.abs(x.change) >= 20).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  return { asOf, spentThisWeek: r2(-sum(cur.map(t => t.amount))), spentLastWeek: r2(-sum(prev.map(t => t.amount))), changes };
}
function progress(prev, cur) {
  if (!prev) return { note: 'Not enough history yet. Progress appears after your second snapshot.' };
  const debt = s => sum((s.debts || []).map(d => d.balance || 0)); const ef = s => Number(s.profile?.emergency_saved?.value ?? 0);
  return { since: prev.asOf, debtChange: r2(debt(cur) - debt(prev)), emergencyChange: r2(ef(cur) - ef(prev)), observedNetChange: cur.observed && prev.observed ? r2(cur.observed.netAvg - prev.observed.netAvg) : null, roadmapFrom: prev.roadmap?.name, roadmapTo: cur.roadmap?.name };
}
// ---- 19: deadlines ------------------------------------------------------------
function deadlines({ bills, debts, custom, today, days = 30, entrepreneur = false }) {
  const out = []; const y = +today.slice(0, 4);
  const dueDay = (day, name, kind, amount) => { if (!day) return; for (const m of [0, 1]) { const dt = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + m, 1)); const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate(); const s = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), Math.min(day, last))).toISOString().slice(0, 10); if (s >= today) { out.push({ date: s, name, kind, amount }); break; } } };
  for (const b of bills) dueDay(b.due_day, b.name, 'bill', b.amount); for (const d of debts) { dueDay(d.due_day, d.name + ' payment', 'debt', d.min_payment); if (d.promo_apr != null && d.promo_ends) out.push({ date: d.promo_ends, name: `${d.name} promo rate ends`, kind: 'promo', amount: d.balance }); }
  for (const c of custom) out.push({ date: c.date, name: c.name, kind: c.kind || 'custom' });
  if (entrepreneur) for (const [md, n] of [[`${y}-04-15`, 'Q1 estimated tax (typical date - confirm)'], [`${y}-06-15`, 'Q2 estimated tax (typical date - confirm)'], [`${y}-09-15`, 'Q3 estimated tax (typical date - confirm)'], [`${y + 1}-01-15`, 'Q4 estimated tax (typical date - confirm)']]) out.push({ date: md, name: n, kind: 'tax' });
  const end = addDays(today, days); return out.filter(x => x.date >= today && x.date <= end).sort((a, b) => a.date.localeCompare(b.date)).map(x => ({ ...x, daysAway: daysBetween(today, x.date) }));
}
// ---- 18: negotiation ----------------------------------------------------------
const NEGOTIABLE = [[/phone|internet|comcast|xfinity|verizon|t-?mobile|at&t|spectrum|cable/i, 'Phone/Internet', 'Ask about retention/loyalty promotions, a cheaper plan, or removing add-ons. Be ready to say you will switch.'], [/insur|progressive|geico|state ?farm|allstate/i, 'Insurance', 'Re-quote at renewal, ask about discounts (bundle, safe-driver, paid-in-full), and compare 2-3 insurers.'], [/gym|subscription|netflix|hulu|spotify|streaming/i, 'Subscription', 'Cancel or downgrade; many offer retention discounts when you try to cancel.']];
function negotiables(items) { return items.map(i => { const m = NEGOTIABLE.find(([re]) => re.test(i.name)); return m ? { name: i.name, amount: i.amount, type: m[1], approach: m[2] } : null; }).filter(Boolean); }
function negotiationScript({ provider, type, currentAmount, goal }) {
  return { phone: [`Hi, I've been a customer for a while and my bill is $${currentAmount}/month. I'm reviewing my budget and need to bring it down${goal ? ' to about $' + goal : ''}.`, 'Are there any current promotions, loyalty rates, or lower-cost plans I qualify for?', `If not, I'll need to look at other providers - what's the best you can do to keep my business?`, 'Please confirm the new monthly total, any fees, how long the rate lasts, and send it in writing.'], email: { subject: `Request to review my ${type} rate`, body: `Hello ${provider},\n\nI've been a customer for some time and my current charge is $${currentAmount}/month. I'm reviewing my household budget and would like to lower this${goal ? ' to around $' + goal : ''}. Could you tell me about promotions, loyalty pricing, or lower-cost plans available to me, and confirm in writing what the new total would be and how long it lasts?\n\nThank you,\n[Your name]` }, points: ['Know your current price and a competitor quote before you call.', 'Ask for retention/loyalty department.', 'Stay polite; ask for the written confirmation.', 'Note the date, rep name, and result.'] };
}
const NEGOTIATE_TOPICS = {
  salary: { goal: 'a higher salary or better offer', script: ['Thank you for the offer - I am excited about the role.', 'Based on the responsibilities and what similar roles pay, I was hoping for [your number]. Is there flexibility on the base salary?', 'If the base is fixed, could we look at a signing bonus, an earlier review, or extra time off?'], tradeoffs: ['Bring a number you can support (similar job listings, your results).', 'Ask once, clearly; a "no" on salary can still be a "yes" on other terms.'] },
  rent: { goal: 'a lower renewal increase', script: ['I would like to renew - I have paid on time and kept the place in good shape.', 'Similar units nearby are listed around [amount]. Could you keep the rent at [amount] if I sign for [12] months?'], tradeoffs: ['A longer lease can earn a smaller increase.', 'Know what moving would really cost first (Simulator > Move).'] },
  insurance: { goal: 'a lower premium', script: ['I am reviewing my coverage and comparing quotes.', 'Are there discounts I am missing (bundling, safe driving, paperless, autopay)?', 'What would raising my deductible to [amount] do to the premium?'], tradeoffs: ['A higher deductible means more out of pocket in a claim - keep that much in your emergency fund.'] },
  apr: { goal: 'a lower card APR', script: ['I have been a customer since [year] and pay on time.', 'My APR is [rate]. I am looking at balance-transfer offers - can you lower my rate?'], tradeoffs: ['A lower APR helps only on balances you carry.', 'Do not open new cards just to negotiate.'] },
  billing: { goal: 'a lower bill', script: ['My bill is [amount] a month and I need to lower it.', 'Are there current promotions, loyalty rates or a lower plan that still covers what I use?', 'If not, I will need to compare other providers.'], tradeoffs: ['Write down any new rate and how long it lasts.'] },
};

// FLI-9.15: one negotiation coach. Billing keeps the original phone/email script; salary, rent, insurance and APR add topic scripts.
// Scripts to read and adapt - nothing is sent and no outcome is promised.
function negotiationCoach(topic, f = {}) { const T = NEGOTIATE_TOPICS[topic]; if (!T) return { error: 'Unknown topic.' }; const base = topic === 'billing' ? negotiationScript({ provider: f.provider || 'your provider', type: f.type || 'service', currentAmount: f.currentAmount || '[amount]', goal: f.goal }) : null;
  return { topic, goal: T.goal, script: T.script, tradeoffs: T.tradeoffs, ...(base ? { phone: base.phone, email: base.email } : {}), note: 'A script to adapt and read - The Vault never contacts anyone for you, and no result is guaranteed.' }; }
const savingsFromNegotiations = rows => ({ monthly: r2(sum(rows.map(r => (r.old_amount || 0) - (r.new_amount || 0)))), annual: r2(sum(rows.map(r => (r.old_amount || 0) - (r.new_amount || 0))) * 12) });
// ---- 7: letters (templates; user reviews before sending) ----------------------
function letter(type, f) {
  const hdr = `${f.name || '[Your name]'}\n${f.address || '[Your address]'}\n\n[Date]\n\n`; const acct = f.account ? `Account (last 4): ${f.account}\n` : '';
  const T = {
    dispute: `${hdr}${f.bureau || '[Credit bureau name and address]'}\n\nRe: Dispute of inaccurate information\n${acct}\nI am writing to dispute the following information in my file: ${f.item || '[describe the item]'}.\n\nThis information is inaccurate because: ${f.reason || '[explain]'}.\n\nUnder the Fair Credit Reporting Act (15 U.S.C. 1681i), please conduct a reasonable reinvestigation and correct or delete the information I have identified. I have enclosed copies of supporting documents: ${f.docs || '[list]'}. Please send me the results of your investigation in writing.\n\nSincerely,\n${f.name || '[Your name]'}`,
    goodwill: `${hdr}${f.creditor || '[Creditor name]'}\n\nRe: Goodwill adjustment request\n${acct}\nI am a customer who has ${f.history || '[describe your history with the account]'}. I missed a payment on ${f.date || '[date]'} because ${f.reason || '[brief honest reason]'}. Since then I have ${f.fix || '[what you have done to stay current]'}.\n\nI am asking, as a courtesy, that you consider removing the late-payment mark from my credit report. I understand this is at your discretion. Thank you for your consideration.\n\nSincerely,\n${f.name || '[Your name]'}`,
    hardship: `${hdr}${f.creditor || '[Creditor name]'}\n\nRe: Request for hardship assistance\n${acct}\nI am experiencing financial hardship due to ${f.reason || '[reason]'} and want to keep this account in good standing. Please tell me what hardship options are available (reduced payment, lower interest rate, fee waiver, or a temporary payment plan) and what documentation you need. I can currently afford approximately $${f.canPay || '[amount]'} per month.\n\nSincerely,\n${f.name || '[Your name]'}`,
    apr: `${hdr}${f.creditor || '[Creditor name]'}\n\nRe: Request for APR review\n${acct}\nI have been a cardholder since ${f.since || '[year]'} and have ${f.history || '[on-time payments / improved record]'}. My current APR is ${f.apr || '[x]'}%. I would like you to review my account for a lower rate. Please let me know the outcome in writing.\n\nSincerely,\n${f.name || '[Your name]'}`
  };
  if (!T[type]) return { error: 'Unknown letter type.' };
  return { type, text: T[type], note: 'A template to edit. Verify every fact before sending. Not legal advice. Do not dispute information that is accurate.' };
}
const CREDIT_RULES = ['Negative items generally can stay on your credit reports about 7 years (bankruptcy longer). Accurate information cannot be removed just by disputing it.', 'You can get free weekly reports from the three bureaus at annualcreditreport.com.', 'You have the right to dispute inaccurate information; bureaus must generally investigate within about 30 days.', 'Utilization is often reported as of your statement closing date, so balances before closing matter.', 'A secured card or credit-builder loan reports your on-time payments and can help build history; compare fees and confirm that they report to all three bureaus.', 'Becoming an authorized user can help only if the primary account is old, low-balance and always on time - and it can hurt if not.'];
// ---- 8: savings discovery (curated checklist; verify at official sources) -----
const PROGRAMS = [
  { area: 'Phone/Internet', name: 'Lifeline (FCC)', check: 'Monthly discount on phone or internet if your income or program participation qualifies.', link: 'https://www.lifelinesupport.org', needs: ['income_or_benefits'] },
  { area: 'Utilities', name: 'LIHEAP', check: 'Help with heating/cooling bills through your state.', link: 'https://www.acf.hhs.gov/ocs/programs/liheap', needs: ['income_or_benefits'] },
  { area: 'Government assistance', name: 'Benefits.gov eligibility finder', check: 'Screens many federal benefits in one questionnaire.', link: 'https://www.benefits.gov', needs: [] },
  { area: 'Local help', name: '211', check: 'Local rent, utility, food and emergency assistance.', link: 'https://www.211.org', needs: [] },
  { area: 'Taxes', name: 'Earned Income Tax Credit', check: 'A credit for many low-to-moderate earners; check eligibility each year.', link: 'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit-eitc', needs: ['income_or_benefits'] },
  { area: 'Taxes', name: 'IRS Free File / VITA free tax help', check: 'Free filing and volunteer tax prep if you qualify.', link: 'https://www.irs.gov/filing/free-tax-return-preparation-for-qualifying-taxpayers', needs: [] },
  { area: 'Debt', name: 'NFCC nonprofit credit counseling', check: 'Free/low-cost counseling and possible debt management plans.', link: 'https://www.nfcc.org', needs: [] },
  { area: 'Employer', name: 'Employer benefits', check: 'Ask HR about 401(k) match, HSA/FSA, employee assistance program, tuition help.', link: null, needs: [] },
  { area: 'Insurance', name: 'Re-shop auto insurance', check: 'Compare quotes at renewal; ask about discounts.', link: null, needs: [] }
];
const savingsDiscovery = () => ({ programs: PROGRAMS, note: 'This is a starting checklist, not a live search and not an eligibility decision. Rules and amounts change - confirm on each official site. I did not look up live promotions.' });
// ---- 13: investing education + readiness -------------------------------------
function investingReadiness({ emergencyMonths, highAprDebt, positiveCashFlow }) {
  const steps = [{ step: 'Positive monthly cash flow', ok: !!positiveCashFlow }, { step: '$1,000+ starter fund and 3 months of essentials', ok: emergencyMonths >= 3 }, { step: 'No debt above ~15% APR', ok: !highAprDebt }];
  const ready = steps.every(s => s.ok);
  return { ready, steps, guidance: ready ? 'You are in a position to start investing. If your employer offers a match, that is typically the first dollar to capture. Then consider IRAs and low-cost diversified funds.' : 'Investing comes after the basics. Paying off a 25% APR card is a guaranteed 25% return; investments are not guaranteed.' };
}
const EDUCATION = [
  { term: 'Employer match', body: 'Some employers add money to your 401(k) when you contribute, up to a limit. It is part of your pay; not taking it leaves compensation unclaimed.' },
  { term: 'Traditional vs Roth IRA', body: 'Traditional: contributions may be tax-deductible now, withdrawals taxed later. Roth: contributions are after-tax, qualified withdrawals are tax-free. Eligibility and limits change yearly - check IRS.gov.' },
  { term: 'Index funds and ETFs', body: 'Baskets that hold many companies at once, usually with low fees, so you are not betting on one company.' },
  { term: 'Diversification', body: 'Spreading money across many investments so one failure hurts less. It reduces risk; it does not remove it.' },
  { term: 'Compound growth', body: 'Returns earn returns. $100/month at a hypothetical 7% average for 30 years grows to roughly $120,000 vs $36,000 contributed; actual returns vary and can be negative.' },
  { term: 'Fees', body: 'A 1% yearly fee sounds small but can consume a large share of long-term growth. Compare expense ratios.' },
  { term: 'Risk tolerance', body: 'How much loss you can stomach AND afford. Money you need within ~5 years generally should not be in stocks.' }
];
function compound(monthly, years, annualPct) { let b = 0; const r = annualPct / 1200; for (let i = 0; i < years * 12; i++) b = (b + monthly) * (1 + r); return { contributed: r2(monthly * years * 12), endingBalance: r2(b), note: 'Hypothetical constant return; real returns vary.' }; }
module.exports = { redact, emergencyIntel, goalPlan, runScenario, incomeStreams, pivots, spendingPatterns, weeklyReview, progress, deadlines, negotiables, negotiationScript, negotiationCoach, NEGOTIATE_TOPICS, savingsFromNegotiations, letter, CREDIT_RULES, savingsDiscovery, investingReadiness, EDUCATION, compound, daysBetween, addDays };
