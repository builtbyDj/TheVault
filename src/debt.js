'use strict';
// Deterministic debt optimization engine. No LLM math. Never recommends missing a minimum.
// Assumptions (stated to the user): monthly compounding at APR/12, interest accrues before payment each month,
// annual fee is added every 12th month from now, payments happen once per month, promo APR applies while month start < promoEnds.
const { r2 } = require('./engine');
const sum = a => a.reduce((x, y) => x + y, 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymAdd = (ym, k) => { let [y, m] = ym.split('-').map(Number); m = m - 1 + k; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return `${y}-${String(m + 1).padStart(2, '0')}`; };
const label = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const STRATS = ['avalanche', 'snowball', 'hybrid', 'cashflow', 'custom'];

// Missing/contradictory data => questions, never invented numbers.
function validateDebts(debts) {
  const ready = [], fixedOnly = [], questions = [];
  for (const d of debts) {
    const q = f => questions.push({ debt: d.name, field: f.field, question: f.q });
    let bad = false;
    if (d.balance == null || !(d.balance >= 0)) { q({ field: 'balance', q: `What is the current balance on ${d.name}?` }); bad = true; }
    if (d.apr != null && (d.apr < 0 || d.apr > 100)) { q({ field: 'apr', q: `${d.name}: an APR of ${d.apr}% looks wrong. Please check the statement.` }); bad = true; }
    if (d.minPayment == null || !(d.minPayment > 0)) { q({ field: 'minPayment', q: `What is the minimum payment on ${d.name}?` }); bad = true; }
    if (d.promoApr != null && !d.promoEnds) { q({ field: 'promoEnds', q: `${d.name} has a promotional APR - when does it expire?` }); bad = true; }
    // deferred interest: if the balance is not gone when the promotion ends, ALL interest since the purchase is charged at once.
    // Without the amount already built up (it is on the statement) any payoff comparison would be fiction, so it is blocked.
    if (d.promoType === 'deferred' && !(d.deferredAccrued >= 0)) { q({ field: 'deferredAccrued', q: `${d.name} has a deferred-interest promotion. How much interest has built up so far? It is on the statement ("deferred interest" or "accrued interest").` }); bad = true; }
    if (!bad && d.apr == null) { q({ field: 'apr', q: `What is the APR on ${d.name}? Without it I can pay its minimum but cannot optimize it.` }); fixedOnly.push(d); continue; }
    if (!bad && d.balance > 0 && d.minPayment < d.balance * d.apr / 1200 - 0.005) q({ field: 'minPayment', q: `${d.name}: the minimum ($${d.minPayment}) is less than one month of interest ($${r2(d.balance * d.apr / 1200)}). Is the balance, APR or minimum right?` });
    if (!bad) ready.push(d);
  }
  return { ready, fixedOnly, questions };
}
const aprAt = (d, ym) => (d.promoApr != null && d.promoEnds && ym + '-01' < d.promoEnds) ? d.promoApr : d.apr;

function orderDebts(active, strategy, ctx) {
  const a = [...active];
  const byApr = (x, y) => y._apr - x._apr || x.bal - y.bal;
  if (strategy === 'snowball') return a.sort((x, y) => x.bal - y.bal || y._apr - x._apr);
  if (strategy === 'cashflow') return a.sort((x, y) => (y.minPayment / Math.max(y.bal, 1)) - (x.minPayment / Math.max(x.bal, 1)));
  if (strategy === 'hybrid') { // quick win: any debt clearable with ~6 months of the extra pool goes first (smallest first); then avalanche
    const quick = a.filter(d => ctx.extra0 > 0 && d.bal <= ctx.extra0 * 6 + d.minPayment * 2).sort((x, y) => x.bal - y.bal);
    return [...quick, ...a.filter(d => !quick.includes(d)).sort(byApr)];
  }
  if (strategy === 'custom') { const o = ctx.custom || []; return a.sort((x, y) => { const ix = o.indexOf(x.name), iy = o.indexOf(y.name); return (ix < 0 ? 999 : ix) - (iy < 0 ? 999 : iy) || byApr(x, y); }); }
  return a.sort(byApr);
}
// priority list for a given strategy (used by payday engine)
function priorityOrder(debts, strategy = 'avalanche', opts = {}) {
  const { ready } = validateDebts(debts); const start = opts.startYM || new Date().toISOString().slice(0, 7);
  const act = ready.filter(d => d.balance > 0).map(d => ({ ...d, bal: d.balance, _apr: aprAt(d, start) }));
  const extra0 = Math.max(0, (opts.budget ?? 0) - sum(act.map(d => d.minPayment)));
  return orderDebts(act, strategy, { extra0, custom: opts.custom }).map(d => d.name);
}

function simulate(debts, budget, strategy = 'avalanche', opts = {}) {
  const start = opts.startYM || new Date().toISOString().slice(0, 7), max = opts.maxMonths || 600;
  const v = validateDebts(debts); const fixedMin = r2(sum(v.fixedOnly.map(d => d.minPayment)));
  const ds = v.ready.filter(d => d.balance > 0).map(d => ({ ...d, bal: d.balance, interest: 0, fees: 0, paid: 0, payoff: null }));
  const totalMin = r2(sum(ds.map(d => d.minPayment)));
  const debtBudget = r2(budget - fixedMin);
  if (!ds.length) return { feasible: true, empty: true, months: 0, totalInterest: 0, totalFees: 0, totalPaid: 0, perDebt: {}, schedule: [], released: [], strategy, issues: v.questions, assumptions: ASSUMPTIONS };
  if (debtBudget + 0.005 < totalMin) return { feasible: false, reason: 'budget_below_minimums', shortfall: r2(totalMin - debtBudget), totalMin, strategy, issues: v.questions, note: 'Your debt budget is below required minimums. I will not suggest skipping a minimum.' };
  const extra0 = debtBudget - totalMin; const sched = [], released = [], series = [r2(sum(ds.map(d => d.bal)))], intSeries = [0]; let m = 0, totI = 0, totF = 0, totP = 0, first = null;
  while (ds.some(d => d.bal > 0.005) && m < max) {
    m++; const ym = ymAdd(start, m); let pool = debtBudget; const pays = {}; let mi = 0;
    for (const d of ds) if (d.bal > 0.005) {
      if (d.promoType === 'deferred' && d.promoApr != null && d.promoEnds && !d._deferDone) {
        if (ym + '-01' < d.promoEnds) d._defer = (d._defer ?? d.deferredAccrued ?? 0) + d.bal * (d.apr ?? 0) / 1200; // builds up quietly during the promotion
        else { const x = d._defer ?? d.deferredAccrued ?? 0; d.bal += x; d.interest += x; mi += x; totI += x; d._deferDone = true; } // charged at once when it ends with a balance left
      }
      d._apr = aprAt(d, ym); const i = d.interestMethod === 'daily' ? d.bal * d._apr / 100 / 365 * new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate() : d.bal * d._apr / 1200; d.bal += i; d.interest += i; mi += i; totI += i;
      if (d.annualFee && m % 12 === 0) { d.bal += d.annualFee; d.fees += d.annualFee; totF += d.annualFee; }
    }
    for (const d of ds) if (d.bal > 0.005) { const p = Math.min(d.bal, d.minPayment); d.bal -= p; d.paid += p; pool -= p; pays[d.name] = (pays[d.name] || 0) + p; totP += p; }
    for (const d of orderDebts(ds.filter(x => x.bal > 0.005), strategy, { extra0, custom: opts.custom })) { if (pool <= 0.005) break; const p = Math.min(d.bal, pool); d.bal -= p; d.paid += p; pool -= p; pays[d.name] = (pays[d.name] || 0) + p; totP += p; }
    for (const d of ds) if (d.bal <= 0.005 && d.payoff == null) { d.bal = 0; d.payoff = m; if (first == null) first = m; released.push({ month: m, date: label(ym), debt: d.name, monthlyFreed: r2(d.minPayment) }); }
    series.push(r2(sum(ds.map(d => d.bal)))); intSeries.push(r2(totI));
    if (m <= 12) sched.push({ month: m, date: label(ym), interest: r2(mi), payments: Object.fromEntries(Object.entries(pays).map(([k, x]) => [k, r2(x)])) });
  }
  const stalled = ds.some(d => d.bal > 0.005);
  const perDebt = Object.fromEntries(ds.map(d => [d.name, { payoffMonth: d.payoff, payoffDate: d.payoff ? label(ymAdd(start, d.payoff)) : null, interest: r2(d.interest), fees: r2(d.fees), paid: r2(d.paid) }]));
  return { estimateDebts: v.ready.filter(d => !d.interestMethod && (d.apr || 0) > 0).map(d => d.name), feasible: !stalled, stalled, strategy, months: m, debtFreeDate: stalled ? null : label(ymAdd(start, m)), totalInterest: r2(totI), totalFees: r2(totF), totalPaid: r2(totP), principal: r2(sum(v.ready.map(d => d.balance))), firstPayoffMonth: first, firstPayoffDate: first ? label(ymAdd(start, first)) : null, perDebt, series, interestSeries: intSeries, schedule: sched, released, extraPerMonth: r2(extra0), fixedMinimumsOutsideEngine: fixedMin, issues: v.questions, assumptions: ASSUMPTIONS, order: priorityOrder(debts, strategy, { startYM: start, budget, custom: opts.custom }) };
}
const ASSUMPTIONS = ['Interest follows each debt\'s own method: monthly = APR/12; daily = APR/365 x the days in each month. Where the method is not set, APR/12 is used and that debt\'s dates are estimates.', 'Deferred-interest promotions add all built-up interest at once if a balance remains when they end.', 'Payments are made once a month; minimums stay constant.', 'Annual fees are added every 12th month from today.', 'Promotional APRs apply until their end date, then the regular APR.', 'No new purchases on these accounts.'];

function compareAll(debts, budget, opts = {}) {
  const strategies = (opts.strategies || ['avalanche', 'snowball', 'hybrid', 'cashflow']).concat(opts.custom ? ['custom'] : []);
  const res = Object.fromEntries(strategies.map(s => [s, simulate(debts, budget, s, opts)]));
  const ok = strategies.filter(s => res[s].feasible && !res[s].empty);
  if (!ok.length) return { results: res, cheapest: null, sustainable: null, explanation: res[strategies[0]]?.note || 'Nothing to optimize yet.' };
  const cost = s => res[s].totalInterest + res[s].totalFees;
  const cheapest = [...ok].sort((a, b) => cost(a) - cost(b) || res[a].months - res[b].months)[0];
  // sustainable = earliest first win among strategies within 5% (min $75) of the cheapest cost
  const tol = Math.max(75, cost(cheapest) * 0.05); const near = ok.filter(s => cost(s) - cost(cheapest) <= tol);
  const sustainable = [...near].sort((a, b) => (res[a].firstPayoffMonth ?? 999) - (res[b].firstPayoffMonth ?? 999) || cost(a) - cost(b))[0];
  const saved = Object.fromEntries(ok.map(s => [s, r2(cost(s) - cost(cheapest))]));
  return { results: res, cheapest, sustainable, extraCostVsCheapest: saved, explanation: explain(res, cheapest, sustainable, saved) };
}
function explain(res, cheapest, sustainable, extra) {
  const c = res[cheapest], s = res[sustainable]; const worst = Math.max(...Object.values(extra));
  let t = `${cap(cheapest)} is the cheapest path: ${money(c.totalInterest + c.totalFees)} in interest and fees, debt-free ${c.debtFreeDate}.`;
  if (worst > 0) t += ` The most expensive option costs ${money(worst)} more.`;
  if (sustainable === cheapest) t += ` It also clears your first debt (${c.firstPayoffDate}) about as soon as any option, so there is no real tradeoff here.`;
  else t += ` ${cap(sustainable)} costs only ${money(extra[sustainable])} more but clears your first debt by ${s.firstPayoffDate} (vs ${c.firstPayoffDate}), which is easier to stay motivated through. Pick the cheapest if the math motivates you; pick ${sustainable} if early wins keep you going.`;
  if (c.extraPerMonth === 0) t += ' With no extra beyond minimums, the order barely matters until a debt is paid off.';
  return t;
}
const cap = s => s[0].toUpperCase() + s.slice(1); const money = n => '$' + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// What-if simulator: extra monthly payments on top of the base budget.
function scenarios(debts, baseBudget, strategy, extras = [0, 25, 50, 100, 200], opts = {}) {
  const base = simulate(debts, baseBudget, strategy, opts);
  return extras.map(x => { const r = simulate(debts, baseBudget + x, strategy, opts); return { extra: x, feasible: r.feasible, debtFreeDate: r.debtFreeDate, months: r.months, totalInterest: r.totalInterest, interestSaved: base.feasible && r.feasible ? r2(base.totalInterest - r.totalInterest) : null, monthsSaved: base.feasible && r.feasible ? base.months - r.months : null }; });
}
// Promo APR alerts: expiring within `days`, and what the balance will be + how much interest jumps.
function promoAlerts(debts, today, opts = {}) {
  const out = [];
  for (const d of debts) if (d.promoApr != null && d.promoEnds && d.balance > 0) {
    const days = Math.round((new Date(d.promoEnds) - new Date(today)) / 864e5);
    if (days < 0 || days > (opts.days ?? 120)) continue;
    const monthsLeft = Math.max(1, Math.round(days / 30.4)); let bal = d.balance;
    for (let i = 0; i < monthsLeft; i++) bal = Math.max(0, bal * (1 + d.promoApr / 1200) - d.minPayment);
    out.push({ debt: d.name, promoEnds: d.promoEnds, daysLeft: days, projectedBalanceAtExpiry: r2(bal), monthlyInterestAfter: r2(bal * (d.apr ?? 0) / 1200), needToPayMonthlyToClearBeforeExpiry: r2(d.balance / monthsLeft), message: `${d.name}'s ${d.promoApr}% rate ends ${d.promoEnds}. At current payments about ${money(bal)} remains, then interest jumps to about ${money(bal * (d.apr ?? 0) / 1200)}/month. Clearing it by then takes about ${money(d.balance / monthsLeft)}/month.` });
  }
  return out;
}
// Is a balance transfer worth it? Compares total cost over the same payoff window.
function balanceTransfer({ balance, currentApr, monthlyPayment, feePct = 3, promoApr = 0, promoMonths = 12, apr }) {
  // the APR after the promotion is never assumed: without it there is no honest comparison
  if (apr == null || !Number.isFinite(Number(apr))) return { worthIt: null, needs: 'apr', note: 'I need the APR that applies after the promotion ends (it is in the offer\'s terms) to compare.' };
  const run = (aprFn, startBal) => { let b = startBal, i = 0, m = 0; while (b > 0.005 && m < 600) { m++; const x = b * aprFn(m) / 1200; i += x; b += x; b -= Math.min(b, monthlyPayment); } return { months: m, interest: r2(i), stalled: b > 0.005 }; };
  const stay = run(() => currentApr, balance); const fee = r2(balance * feePct / 100);
  const move = run(m => m <= promoMonths ? promoApr : apr, balance + fee);
  if (stay.stalled || move.stalled) return { worthIt: null, note: 'Payment too small to pay this off under one of the options.' };
  const net = r2(stay.interest - (move.interest + fee));
  return { fee, stay, move, netSavings: net, worthIt: net > 0, note: net > 0 ? `Transferring saves about ${money(net)} after the ${money(fee)} fee, if you pay ${money(monthlyPayment)}/month and open no new debt.` : `Not worth it: it would cost about ${money(-net)} more than staying put.` };
}
// Utilization: which balances to reduce. Never promises a score change.
function utilizationOpportunities(debts, target = 30) {
  const cards = debts.filter(d => d.cardLimit > 0 && d.balance != null);
  if (!cards.length) return { cards: [], note: 'Add credit limits to see utilization.' };
  const lim = sum(cards.map(c => c.cardLimit)), bal = sum(cards.map(c => c.balance)); const overall = r2(bal / lim * 100);
  const per = cards.map(c => ({ name: c.name, pct: r2(c.balance / c.cardLimit * 100), toReach30: r2(Math.max(0, c.balance - c.cardLimit * 0.3)), toReach10: r2(Math.max(0, c.balance - c.cardLimit * 0.1)), closingDay: c.closingDay ?? null })).sort((a, b) => b.pct - a.pct);
  return { overall, toReachOverallTarget: r2(Math.max(0, bal - lim * target / 100)), cards: per, note: 'Lower utilization is generally viewed favorably by scoring models; no specific score change is promised. Balances are usually reported at the statement closing date, so paying before it can lower the reported figure.' };
}
// The bridge to the payday engine: what an extra payday payment does to the debt-free date.
function paydayImpact(debts, strategy, baseBudget, perCheckExtra, checksPerYear, opts = {}) {
  const monthlyExtra = r2(perCheckExtra * checksPerYear / 12); const without = simulate(debts, baseBudget, strategy, opts), withX = simulate(debts, baseBudget + monthlyExtra, strategy, opts);
  if (!without.feasible || !withX.feasible) return null;
  return { monthlyExtra, targetDebt: withX.order[0] || null, dateBefore: without.debtFreeDate, dateAfter: withX.debtFreeDate, monthsSaved: without.months - withX.months, interestSaved: r2(without.totalInterest - withX.totalInterest) };
}
// Interest since a balance was last known, by the method this debt actually uses. Never assumed: unknown method or date -> no interest added, and said so.
function accruedInterest({ balance, apr, method, from, to }) {
  if (apr == null) return { interest: 0, method: null, note: 'APR unknown, so no interest was added.' };
  if (!from) return { interest: 0, method, note: 'I do not know the date of the balance you entered, so no interest was added - the real balance is probably a little higher.' };
  const days = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 864e5));
  if (method === 'daily') { const x = r2(balance * apr / 100 * days / 365); return { interest: x, method, note: `$${x.toFixed(2)} interest for ${days} days (APR/365 per day) was added.` }; }
  if (method === 'monthly') { const [fy, fm, fd] = from.split('-').map(Number), [ty, tm, td] = to.split('-').map(Number); const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate(); const months = Math.max(0, (ty - fy) * 12 + (tm - fm) - (td < Math.min(fd, lastDay) ? 1 : 0)); const x = r2(balance * (Math.pow(1 + apr / 1200, months) - 1)); return { interest: x, method, note: `$${x.toFixed(2)} interest for ${months} whole month${months === 1 ? '' : 's'} (APR/12 per month) was added.` }; }
  return { interest: 0, method: null, note: 'I do not know how this lender charges interest (monthly or daily), so no interest was added - the real balance is probably a little higher. Set it on the debt to fix this.' };
}
module.exports = { accruedInterest, simulate, compareAll, scenarios, promoAlerts, balanceTransfer, utilizationOpportunities, paydayImpact, validateDebts, priorityOrder, STRATS, label, ymAdd };
