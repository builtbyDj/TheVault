'use strict';
// The unified financial brain: reads the user's verified profile + data, runs the deterministic engine,
// and returns one state object. Every number carries provenance; nothing is invented.
const E = require('./engine');
const REQUIRED = ['monthly_income', 'emergency_saved', 'pay_schedule'];
function compute(db, uid, asOf = new Date().toISOString().slice(0, 10)) {
  const prof = {}; for (const r of db.prepare('SELECT * FROM profile WHERE user_id=?').all(uid)) if (!/_secret$/.test(r.key)) prof[r.key] = { value: r.value, provenance: r.provenance, source: r.source };
  const num = k => prof[k] && prof[k].value != null && prof[k].value !== '' ? Number(prof[k].value) : null;
  const txs = db.prepare('SELECT date,description,type,amount,category FROM transactions WHERE user_id=? ORDER BY date').all(uid);
  const debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid);
  const bills = db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid);
  const goals = db.prepare('SELECT * FROM goals WHERE user_id=?').all(uid);
  const income = E.incomeProfile(txs);
  const statedIncome = num('monthly_income');
  const incomeMonthly = statedIncome ?? (income.months ? income.avg : null);
  const incomeProv = statedIncome != null ? prof.monthly_income.provenance : income.months ? 'estimated' : 'missing';
  const mc = {}; txs.forEach(t => { const k = t.date.slice(0, 7); mc[k] = (mc[k] || 0) + 1; });
  const months = Object.keys(mc).filter(k => mc[k] >= 10).sort(); // stray carry-over days don't count as a month
  const monthsN = Math.max(1, months.length);
  const cats = E.categoryTotals(txs); const catAvg = Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, E.r2(v / monthsN)]));
  const debtMin = E.r2(debts.reduce((s, d) => s + (d.min_payment || 0), 0));
  const billTotal = E.r2(bills.reduce((s, b) => s + b.amount, 0));
  // A bill you entered is already counted once as a fixed cost. Payments that match it (same name word, or the same
  // amount within 2%) are left out of "flexible" spending so rent paid from checking is not counted twice.
  const billWords = bills.map(b => ({ amt: b.amount, words: String(b.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly'].includes(w)) }));
  const isBillPayment = t => t.amount < 0 && billWords.some(b => b.words.some(w => t.description.toLowerCase().includes(w)) || (b.amt > 20 && Math.abs(-t.amount - b.amt) <= b.amt * 0.02));
  const flexCats = ['Groceries', 'Dining', 'Gas', 'Shopping', 'Subscriptions', 'Other', 'Cash App (unclassified)'];
  const flexTx = txs.filter(t => flexCats.includes(t.category) && months.includes(t.date.slice(0, 7)) && !isBillPayment(t));
  const flexAvg = E.r2(flexTx.reduce((s, t) => s - t.amount, 0) / monthsN);
  const outAvg = E.r2(txs.filter(t => t.amount < 0 && t.category !== 'Savings transfer' && months.includes(t.date.slice(0, 7))).reduce((a, t) => a - t.amount, 0) / monthsN);
  const observed = months.length ? { incomeAvg: income.avg, outflowAvg: outAvg, netAvg: E.r2(income.avg - outAvg), months: months.length } : null;
  const flow = incomeMonthly == null || !bills.length ? null : E.monthlyCashFlow({ incomeMonthly, bills, debtMinimums: debtMin, flexibleSpend: flexAvg });
  const debtsReady = debts.filter(d => d.apr != null && d.balance != null && d.min_payment != null);
  const debtsNeedApr = debts.filter(d => d.apr == null).map(d => d.name);
  const budget = num('debt_budget');
  const payoff = debtsReady.length && budget != null ? E.compareStrategies(debtsReady.map(d => ({ name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment })), budget) : null;
  const saved = num('emergency_saved');
  const essentials = E.r2(billTotal + debtMin + (catAvg.Groceries || 0) + (catAvg.Gas || 0) + (catAvg.Insurance || 0));
  const ef = saved != null ? E.emergencyFund({ saved, monthlyEssentials: essentials || 1 }) : null;
  const cards = debts.filter(d => d.card_limit != null);
  const util = cards.length ? E.utilization(cards.map(d => ({ name: d.name, balance: d.balance, limit: d.card_limit }))) : null;
  const lastBal = num('checking_balance');
  const highApr = debts.some(d => (d.apr ?? 0) >= 20);
  const roadmap = E.roadmapStage({ cashBuffer: lastBal ?? 0, hasShortfall: !!(flow && flow.shortfall > 0), highAprDebt: highApr, emergencySaved: saved ?? 0, monthlyEssentials: essentials || 1 });
  const lastDate = txs.length ? txs[txs.length - 1].date : null;
  const week = lastDate ? E.sevenDayAssessment(txs, lastDate) : null;
  const recurring = E.detectRecurring(txs);
  const completeness = E.profileCompleteness(prof, REQUIRED);
  const opps = E.rankOpportunities([
    ...(flow && flow.shortfall > 0 ? [{ title: 'Close the monthly gap', monthlyImpact: flow.shortfall, effort: 3, needs: 'income or fixed-cost change' }] : []),
    ...(catAvg.Dining > 40 ? [{ title: 'Cut dining/delivery by half', monthlyImpact: E.r2(catAvg.Dining / 2), effort: 1, needs: 'behavior' }] : []),
    ...(catAvg.Shopping > 60 ? [{ title: 'Cap shopping', monthlyImpact: E.r2(catAvg.Shopping / 2), effort: 1, needs: 'behavior' }] : [])
  ]);
  const missingPrompts = [];
  if (statedIncome == null) missingPrompts.push('Confirm your monthly take-home income (I estimated it from deposits).');
  if (!prof.pay_schedule) missingPrompts.push('When do you get paid (weekly / biweekly / semi-monthly)? Needed to split bills by payday.');
  if (saved == null) missingPrompts.push('How much do you have in savings / emergency fund right now?');
  if (debtsNeedApr.length) missingPrompts.push('Add the APR for: ' + debtsNeedApr.join(', ') + ' (find it on each statement). Payoff optimization stays off until then.');
  if ((catAvg['Cash App (unclassified)'] || 0) > 100) missingPrompts.push(`About $${Math.round(catAvg['Cash App (unclassified)'])}/month leaves through Cash App under your own name - your biggest outflow. What is it (rent, bills, sending to family, savings)? I won't guess, and it changes your whole budget.`);
  if (!bills.length) missingPrompts.push('Add your bills (rent, utilities, phone, insurance) with due days so I can plan around them.');
  const onboarding = [
    { key: 'statements', label: 'Upload a bank statement', done: txs.length > 0, tab: 'docs' },
    { key: 'pay', label: 'Set up your pay (how often, take-home, next payday)', done: !!(prof.pay_schedule && prof.paycheck_amount && prof.next_payday), tab: 'payday' },
    { key: 'bills', label: 'Add your bills with due days (rent first)', done: bills.length > 0, tab: 'plan' },
    { key: 'debts', label: 'Add your debts with APR, minimum and due day', done: debts.length > 0 && debts.every(d => d.apr != null && d.min_payment), tab: 'plan' },
    { key: 'about', label: 'Tell me about you (what you will never cut, how stable your income is)', done: !!prof.disc_stability, tab: 'insights' },
    { key: 'savings', label: 'Enter your current savings', done: prof.emergency_saved != null, tab: 'plan' }
  ];
  return { asOf, onboarding, profile: prof, completeness, income: { ...income, monthly: incomeMonthly, provenance: incomeProv }, monthsOfData: months, transactionCount: txs.length, categoryMonthlyAvg: catAvg, flow, observed, flexAvg, essentials, debts, bills, goals, payoff, debtsNeedApr, emergency: ef, roadmap, week, recurring, util, opportunities: opps, missingPrompts };
}
module.exports = { compute, REQUIRED };
