'use strict';
// Deterministic finance engine. No LLM, no I/O. All money in dollars rounded to cents.
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = a => a.reduce((x, y) => x + y, 0);

// ---- Debt payoff -------------------------------------------------------------
// debts: [{name, balance, apr (percent), minPayment}]; monthlyBudget = total available for all debts.
function simulatePayoff(debts, monthlyBudget, strategy = 'avalanche', maxMonths = 600) {
  const ds = debts.map(d => ({ ...d, bal: d.balance })).filter(d => d.bal > 0);
  const totalMin = sum(ds.map(d => d.minPayment));
  if (monthlyBudget + 1e-9 < totalMin) return { feasible: false, reason: 'budget_below_minimums', shortfall: r2(totalMin - monthlyBudget), totalMin: r2(totalMin) };
  const order = d => strategy === 'snowball' ? d.bal : -d.apr;
  let month = 0, interest = 0; const payoffMonth = {}; let stalled = false;
  while (ds.some(d => d.bal > 0.005) && month < maxMonths) {
    month++;
    for (const d of ds) if (d.bal > 0) { const i = d.bal * d.apr / 100 / 12; d.bal += i; interest += i; }
    let pool = monthlyBudget;
    for (const d of ds) if (d.bal > 0) { const p = Math.min(d.bal, d.minPayment); d.bal -= p; pool -= p; }
    const targets = ds.filter(d => d.bal > 0.005).sort((a, b) => order(a) - order(b));
    for (const d of targets) { if (pool <= 0) break; const p = Math.min(d.bal, pool); d.bal -= p; pool -= p; }
    for (const d of ds) if (d.bal <= 0.005 && payoffMonth[d.name] == null) { d.bal = 0; payoffMonth[d.name] = month; }
  }
  if (ds.some(d => d.bal > 0.005)) stalled = true;
  return { feasible: !stalled, months: month, totalInterest: r2(interest), payoffMonth, strategy, stalled };
}
function compareStrategies(debts, budget) {
  const a = simulatePayoff(debts, budget, 'avalanche'), s = simulatePayoff(debts, budget, 'snowball');
  if (!a.feasible && a.reason) return { feasible: false, ...a };
  return { avalanche: a, snowball: s, interestSavedByAvalanche: r2(s.totalInterest - a.totalInterest) };
}
function minimumsOnly(debts) { return simulatePayoff(debts, sum(debts.map(d => d.minPayment)), 'avalanche'); }

// ---- Cash flow ---------------------------------------------------------------
// Items: bills [{name, amount, dueDay}], income events [{date 'YYYY-MM-DD', amount, source}]
function monthlyCashFlow({ incomeMonthly, bills = [], debtMinimums = 0, flexibleSpend = 0 }) {
  const fixed = r2(sum(bills.map(b => b.amount)) + debtMinimums);
  const remaining = r2(incomeMonthly - fixed - flexibleSpend);
  return { income: r2(incomeMonthly), fixed, flexible: r2(flexibleSpend), remaining, shortfall: remaining < 0 ? r2(-remaining) : 0, status: remaining < 0 ? 'shortfall' : remaining < incomeMonthly * 0.05 ? 'tight' : 'ok' };
}
// Pivot detector: obligations exceed income => don't pretend; return forced choices.
function pivotDetector({ incomeMonthly, obligations }) {
  const total = sum(obligations.map(o => o.amount));
  if (total <= incomeMonthly) return { pivot: false, gap: 0 };
  const gap = r2(total - incomeMonthly);
  const flexible = obligations.filter(o => o.flexible).sort((a, b) => b.amount - a.amount);
  return { pivot: true, gap, options: ['raise_income', 'reduce_flexible', 'negotiate_or_hardship_on_debt', 'restructure_vehicle'], reducibleFlexible: r2(sum(flexible.map(o => o.amount))), canCloseWithFlexibleAlone: sum(flexible.map(o => o.amount)) >= gap };
}
// Allocate a paycheck across bills due before the next paycheck, then goals. Never allocates more than the check.
function allocatePaycheck({ amount, date, nextPaycheckDate, bills, goals = [] }) {
  const due = bills.filter(b => b.dueDate >= date && b.dueDate < nextPaycheckDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  let left = amount; const lines = [];
  for (const b of due) { const pay = Math.min(left, b.amount); lines.push({ kind: 'bill', name: b.name, due: b.dueDate, amount: r2(pay), covered: pay >= b.amount }); left = r2(left - pay); }
  const unfunded = lines.filter(l => !l.covered);
  for (const g of goals) { if (left <= 0) break; const pay = Math.min(left, g.target ?? left); lines.push({ kind: 'goal', name: g.name, amount: r2(pay) }); left = r2(left - pay); }
  return { lines, unallocated: r2(left), unfundedBills: unfunded.map(u => u.name), safe: unfunded.length === 0 };
}

// ---- Emergency fund ----------------------------------------------------------
function emergencyFund({ saved, monthlyEssentials }) {
  const ms = [500, 1000, monthlyEssentials, monthlyEssentials * 3, monthlyEssentials * 6].map(r2);
  const next = ms.find(m => saved < m) ?? null;
  return { saved: r2(saved), monthsCovered: monthlyEssentials > 0 ? r2(saved / monthlyEssentials) : null, milestones: ms, nextMilestone: next, toNext: next == null ? 0 : r2(next - saved) };
}
function monthsToGoal({ target, saved, monthlyContribution }) {
  if (saved >= target) return 0; if (monthlyContribution <= 0) return null; return Math.ceil((target - saved) / monthlyContribution);
}

// ---- Credit ------------------------------------------------------------------
function utilization(cards) {
  const lim = sum(cards.map(c => c.limit)); const bal = sum(cards.map(c => c.balance));
  const per = cards.map(c => ({ name: c.name, pct: c.limit ? r2(c.balance / c.limit * 100) : null }));
  const overall = lim ? r2(bal / lim * 100) : null;
  return { overall, per, band: overall == null ? 'unknown' : overall >= 90 ? 'maxed' : overall >= 50 ? 'high' : overall >= 30 ? 'elevated' : 'healthy' };
}

// ---- Spending analysis -------------------------------------------------------
// Spending categories. Money moved to savings, refunds, cash advances and payments toward debts (financing) are not consumption.
const FINANCING = ['Card payment', 'Debt payment', 'Car loan'];
function categoryTotals(txs) { const c = {}; for (const t of txs) if (t.amount < 0 && !['Savings transfer', 'Refund', 'Cash advance', ...FINANCING].includes(t.category)) c[t.category] = r2((c[t.category] || 0) - t.amount); return c; }
function financingTotals(txs) { const c = {}; for (const t of txs) if (t.amount < 0 && FINANCING.includes(t.category)) c[t.category] = r2((c[t.category] || 0) - t.amount); return c; }
function sevenDayAssessment(txs, asOf) {
  const end = new Date(asOf + 'T00:00:00Z'), start = new Date(end); start.setUTCDate(start.getUTCDate() - 6);
  const inWin = txs.filter(t => { const d = new Date(t.date + 'T00:00:00Z'); return d >= start && d <= end; });
  const out = inWin.filter(t => t.amount < 0 && t.category !== 'Savings transfer'), inc = inWin.filter(t => t.amount > 0 && t.category === 'Income');
  return { spent: r2(-sum(out.map(t => t.amount))), earned: r2(sum(inc.map(t => t.amount))), byCategory: categoryTotals(inWin), count: inWin.length };
}
// Recurring detection: same normalized merchant, >=3 months, amounts within 15%.
function detectRecurring(txs) {
  const g = {};
  for (const t of txs) if (t.amount < 0) { const k = t.description.toLowerCase().replace(/[^a-z]/g, '').slice(0, 14); (g[k] ||= []).push(t); }
  const out = [];
  for (const [k, a] of Object.entries(g)) {
    const months = new Set(a.map(t => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const amts = a.map(t => -t.amount); const avg = sum(amts) / amts.length;
    const stable = amts.every(x => Math.abs(x - avg) / avg <= 0.15);
    if (stable) out.push({ name: a[0].description, avgAmount: r2(avg), months: months.size, category: a[0].category });
  }
  return out.sort((x, y) => y.avgAmount - x.avgAmount);
}
// Income intelligence: average monthly deposits classed Income; variability.
function incomeProfile(txs) {
  const by = {}; for (const t of txs) if (t.category === 'Income' && t.amount > 0) by[t.date.slice(0, 7)] = r2((by[t.date.slice(0, 7)] || 0) + t.amount);
  const vals = Object.values(by); if (!vals.length) return { months: 0, avg: 0, min: 0, max: 0, irregular: false, byMonth: by };
  const avg = sum(vals) / vals.length, sd = Math.sqrt(sum(vals.map(v => (v - avg) ** 2)) / vals.length);
  return { months: vals.length, avg: r2(avg), min: Math.min(...vals), max: Math.max(...vals), irregular: avg > 0 && sd / avg > 0.2, byMonth: by };
}
// Side income: hours + pay vs time; returns effective hourly.
function sideIncome({ hoursPerWeek, hourly, expensesMonthly = 0, taxRatePct = 0 }) {
  const gross = hoursPerWeek * hourly * 52 / 12; const net = gross * (1 - taxRatePct / 100) - expensesMonthly;
  return { grossMonthly: r2(gross), netMonthly: r2(net), effectiveHourly: hoursPerWeek ? r2(net / (hoursPerWeek * 52 / 12)) : 0 };
}

// ---- Roadmap + opportunities -------------------------------------------------
function roadmapStage({ cashBuffer, hasShortfall, highAprDebt, emergencySaved, monthlyEssentials }) {
  if (hasShortfall || cashBuffer < 0) return { stage: 1, name: 'Stabilize', why: 'Cash flow is negative or account is overdrawn.' };
  if (emergencySaved < 1000) return { stage: 2, name: 'Starter buffer', why: 'Under $1,000 saved.' };
  if (highAprDebt) return { stage: 3, name: 'Kill high-APR debt', why: 'High-interest debt costs more than savings earn.' };
  if (emergencySaved < monthlyEssentials * 3) return { stage: 4, name: 'Build 3-month fund', why: 'Fewer than 3 months of essentials saved.' };
  return { stage: 5, name: 'Grow', why: 'Foundations in place.' };
}
// Rank opportunities by dollars/month impact; every item carries its provenance requirement.
function rankOpportunities(items) { return [...items].filter(i => i.monthlyImpact > 0).sort((a, b) => b.monthlyImpact - a.monthlyImpact || a.effort - b.effort); }

// ---- Profile provenance ------------------------------------------------------
const PROVENANCE = ['verified', 'estimated', 'missing'];
function profileCompleteness(profile, required) {
  const missing = [], estimated = []; let verified = 0;
  for (const k of required) { const f = profile[k]; if (!f || f.value == null || f.provenance === 'missing') missing.push(k); else if (f.provenance === 'estimated') estimated.push(k); else verified++; }
  return { verified, estimated, missing, pct: required.length ? Math.round(verified / required.length * 100) : 0 };
}
module.exports = { FINANCING, financingTotals, r2, simulatePayoff, compareStrategies, minimumsOnly, monthlyCashFlow, pivotDetector, allocatePaycheck, emergencyFund, monthsToGoal, utilization, categoryTotals, sevenDayAssessment, detectRecurring, incomeProfile, sideIncome, roadmapStage, rankOpportunities, profileCompleteness, PROVENANCE };
