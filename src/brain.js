'use strict';
// The unified financial brain: reads the user's verified profile + data, runs the deterministic engine,
// and returns one state object. Every number carries provenance; nothing is invented.
const E = require('./engine'); const AC = require('./accounts'); const PIC = require('./picture');
const REQUIRED = ['monthly_income', 'emergency_saved', 'pay_schedule'];
// Same merchant key the recurring detector uses (letters only, first 14) so decisions follow the merchant across months.
const subKey = d => String(d || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 14);
const SUB_CATS = ['Subscriptions', 'Phone/Internet', 'Insurance'];
const NOT_SUB = ['Housing', 'Utilities', 'Debt payment', 'Car loan', 'Income', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement', 'Savings transfer', 'Refund', 'Groceries', 'Dining', 'Gas', 'Cash App (unclassified)'];
// Recurring charges you can review: Keep / Could cancel / Cancel. Monthly cost = average of the months it appeared.
function subscriptions(db, uid, txs, bills, months) {
  const rev = Object.fromEntries(db.prepare('SELECT * FROM sub_reviews WHERE user_id=?').all(uid).map(r => [r.key, r]));
  const g = {}; for (const t of txs) if (t.amount < 0) { const k = subKey(t.description); if (k.length >= 3) (g[k] ||= []).push(t); }
  const items = [];
  for (const [k, a] of Object.entries(g)) {
    const ms = [...new Set(a.map(t => t.date.slice(0, 7)))].sort(); const amts = a.map(t => -t.amount); const avg = amts.reduce((x, y) => x + y, 0) / amts.length;
    const stable = amts.every(x => Math.abs(x - avg) / avg <= 0.15); const perMonth = a.length / ms.length; const cat = a[a.length - 1].category;
    const isSub = rev[k] || (SUB_CATS.includes(cat) && perMonth <= 1.5) || (!NOT_SUB.includes(cat) && ms.length >= 3 && stable && perMonth <= 1.2 && avg < 300);
    if (!isSub) continue; const recent = ms.slice(-3); const monthly = E.r2(a.filter(t => recent.includes(t.date.slice(0, 7))).reduce((s, t) => s - t.amount, 0) / recent.length);
    items.push({ key: k, name: a[a.length - 1].description, category: cat, monthly, months: ms.length, last: a[a.length - 1].date, decision: rev[k] ? rev[k].decision : null, source: 'statements' });
  }
  for (const b of bills) { const k = subKey(b.name); if (items.some(i => i.key === k || i.name.toLowerCase().includes(String(b.name).toLowerCase().split(/\s+/)[0]))) continue; if (/netflix|hulu|spotify|disney|hbo|max\b|prime|apple|youtube|gym|fitness|club|membership|subscription|xbox|playstation|audible|paramount|peacock|icloud|google/i.test(b.name) || rev[k]) items.push({ key: k, name: b.name, category: 'Subscriptions', monthly: b.amount, months: null, last: null, decision: rev[k] ? rev[k].decision : null, source: 'bill', billId: b.id }); }
  // yearly renewals: the same merchant charged about a year apart at a similar amount; trials: a $0-$1.99 charge followed by a bigger one 6-35 days later
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5; const yearly = [], trials = [];
  for (const [k, a] of Object.entries(g)) { if (items.some(i => i.key === k)) continue; const s = [...a].sort((x, y) => x.date.localeCompare(y.date));
    for (let i = 1; i < s.length; i++) { const gap = days(s[i - 1].date, s[i].date), x = -s[i - 1].amount, y = -s[i].amount; if (gap >= 330 && gap <= 400 && Math.abs(x - y) / Math.max(x, y) <= 0.15) { yearly.push({ key: k, name: s[i].description, amount: y, last: s[i].date, nextAbout: new Date(Date.parse(s[i].date) + 365 * 864e5).toISOString().slice(0, 10) }); break; } }
    for (let i = 1; i < s.length; i++) { const gap = days(s[i - 1].date, s[i].date); if (-s[i - 1].amount <= 1.99 && -s[i].amount >= 4.99 && gap >= 6 && gap <= 35) { trials.push({ key: k, name: s[i].description, trialCharge: -s[i - 1].amount, then: -s[i].amount, on: s[i].date }); break; } } }
  items.sort((x, y) => y.monthly - x.monthly);
  const tot = d => E.r2(items.filter(i => i.decision === d).reduce((s, i) => s + i.monthly, 0));
  const cancelMonthly = tot('cancel'), couldMonthly = tot('could');
  return { yearly, trials, items, cancelMonthly, cancelYearly: E.r2(cancelMonthly * 12), couldMonthly, couldYearly: E.r2(couldMonthly * 12), keepMonthly: tot('keep'), unreviewed: items.filter(i => !i.decision).length };
}
function compute(db, uid, asOf = new Date().toISOString().slice(0, 10)) {
  const prof = {}; for (const r of db.prepare('SELECT * FROM profile WHERE user_id=?').all(uid)) if (!/_secret$/.test(r.key)) prof[r.key] = { value: r.value, provenance: r.provenance, source: r.source };
  const num = k => prof[k] && prof[k].value != null && prof[k].value !== '' ? Number(prof[k].value) : null;
  const txs = db.prepare("SELECT t.date,t.description,t.type,t.amount,t.category,t.debt_id,coalesce(a.type,'checking') AS acct_type FROM transactions t LEFT JOIN accounts a ON a.id=t.account_id WHERE t.user_id=? AND coalesce(t.xfer,'') NOT IN ('auto','yes','mark','maybe') ORDER BY t.date").all(uid);
  const isCashTx = t => AC.CASH_TYPES.includes(t.acct_type); // a card purchase is spending, but no cash leaves until the card is paid
  // waiting for your answer ("is this you moving your own money?"): shown separately, never counted as spending or income
  const unresolvedRows = db.prepare("SELECT amount FROM transactions WHERE user_id=? AND xfer='maybe'").all(uid);
  const unresolved = { count: unresolvedRows.length, out: E.r2(-unresolvedRows.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0)), in: E.r2(unresolvedRows.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0)) };
  const debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid);
  const bills = db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid);
  const goals = db.prepare('SELECT * FROM goals WHERE user_id=?').all(uid);
  const income = E.incomeProfile(txs);
  const statedIncome = num('monthly_income');
  // re-engineering Phase 2: the financial picture is the one source of income, obligations, spending and the margin
  const pic = PIC.build(db, uid, asOf);
  const incomeMonthly = pic.income.monthly;
  const incomeProv = statedIncome != null ? prof.monthly_income.provenance : incomeMonthly != null ? 'estimated' : 'missing';
  const mc = {}; txs.forEach(t => { const k = t.date.slice(0, 7); mc[k] = (mc[k] || 0) + 1; });
  const months = pic.monthsCovered; // the picture's months (stray carry-over days do not count as a month)
  const monthsN = Math.max(1, months.length);
  // card/loan payments linked to a debt are not spending
  const catAvg = pic.spending.purchasesByCategory; // re-engineering Phase 3: categories come from the picture (one definition of the months and of what counts)
  // payments toward cards and loans (with or without a known debt) are financing: cash leaves, but it is not spending
  const financingMonthlyAvg = Object.fromEntries(Object.entries(E.financingTotals(txs)).map(([k, v]) => [k, E.r2(v / monthsN)]));
  const debtMin = E.r2(debts.reduce((s, d) => s + (d.min_payment || 0), 0));
  // Subscription review: anything marked "cancel" stops counting in the forward plan (bills and flexible spending).
  const subs = subscriptions(db, uid, txs, bills, months);
  const cancelled = new Set(subs.items.filter(s => s.decision === 'cancel').map(s => s.key));
  for (const b of bills) b.cancelled = cancelled.has(subKey(b.name)) || subs.items.some(s => s.decision === 'cancel' && s.billId === b.id);
  const billsActive = bills.filter(b => !b.cancelled);
  // a yearly bill is 1/12 of its amount per month, a weekly bill 52/12 of it, and so on
  const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, quarterly: 4, semiannual: 2, yearly: 1, once: 0 }; const monthlyOf = b => b.amount * (PER_YEAR[b.frequency || 'monthly'] ?? 12) / 12;
  const billTotal = E.r2(billsActive.reduce((s, b) => s + monthlyOf(b), 0));
  // A bill you entered is already counted once as a fixed cost. Payments that match it (same name word, or the same
  // amount within 2%) are left out of "flexible" spending so rent paid from checking is not counted twice.
  const billWords = bills.map(b => ({ amt: b.amount, words: String(b.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly'].includes(w)) }));
  const isBillPayment = t => t.amount < 0 && billWords.some(b => b.words.some(w => t.description.toLowerCase().includes(w)) || (b.amt > 20 && Math.abs(-t.amount - b.amt) <= b.amt * 0.02));
  // Flexible = every outflow category except fixed obligations (so categories you create count too).
  const fixedCats = ['Housing', 'Utilities', 'Phone/Internet', 'Insurance', 'Debt payment', 'Car loan', 'Savings transfer', 'Refund', 'Income', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement'];
  const flexTx = txs.filter(t => t.amount < 0 && !t.debt_id && !fixedCats.includes(t.category) && months.includes(t.date.slice(0, 7)) && !isBillPayment(t) && !cancelled.has(subKey(t.description)));
  const flexAvg = E.r2(flexTx.reduce((s, t) => s - t.amount, 0) / monthsN);
  const outAvg = E.r2(txs.filter(t => t.amount < 0 && isCashTx(t) && t.category !== 'Savings transfer' && months.includes(t.date.slice(0, 7))).reduce((a, t) => a - t.amount, 0) / monthsN);
  const observed = months.length ? { incomeAvg: income.avg, outflowAvg: outAvg, netAvg: E.r2(income.avg - outAvg), months: months.length } : null;
  // the monthly flow comes from the picture: income from the pay schedule, confirmed bills, minimums, and flexible spending from
  // cash accounts (own transfers, debt payments and obligations left out). Held (null) whenever an integrity check suspends margins.
  const marginsHeld = pic.integrity.suspend.margins; const picFlex = pic.spending.flexibleMonthly;
  const flow = incomeMonthly == null || !bills.length || marginsHeld || pic.obligations.debtMinimums == null ? null : E.monthlyCashFlow({ incomeMonthly, bills: billsActive.map(b => ({ ...b, amount: monthlyOf(b) })), debtMinimums: pic.obligations.debtMinimums, flexibleSpend: picFlex ?? flexAvg });
  if (observed && marginsHeld) { observed.netAvg = null; observed.held = marginsHeld; }
  const debtsReady = debts.filter(d => d.apr != null && d.balance != null && d.min_payment != null);
  const debtsNeedApr = debts.filter(d => d.apr == null).map(d => d.name);
  const budget = num('debt_budget');
  const payoff = debtsReady.length && budget != null ? E.compareStrategies(debtsReady.map(d => ({ name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment })), budget) : null;
  const saved = num('emergency_saved');
  // savings buckets are labels on money you already have: they must not add up to more than your savings
  // Each bucket draws on one pool: the savings account it is linked to (its latest balance), or else the savings you told me about.
  const savAccts = AC.balances(db.prepare("SELECT * FROM accounts WHERE user_id=? AND type='savings'").all(uid), db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), debts).filter(a => a.balance != null);
  const savingsVerified = savAccts.some(a => a.source === 'statement') ? E.r2(savAccts.filter(a => a.source === 'statement').reduce((s, a) => s + a.balance, 0)) : null;
  const pools = {}; for (const g of goals) { const k = g.account_id ? 'acct:' + g.account_id : 'self'; (pools[k] ||= { key: k, accountId: g.account_id || null, goals: [], inBuckets: 0 }); pools[k].goals.push(g.id); pools[k].inBuckets = E.r2(pools[k].inBuckets + (g.saved || 0)); }
  for (const p of Object.values(pools)) { const a = p.accountId ? savAccts.find(x => x.id === p.accountId) : null; p.available = p.accountId ? (a ? a.balance : 0) : (saved ?? 0); p.over = p.inBuckets > p.available + 0.005 ? E.r2(p.inBuckets - p.available) : 0; p.name = p.accountId ? (a ? a.name : 'linked account') : 'the savings you told me about'; }
  const bucketsTotal = E.r2(goals.reduce((s, g) => s + (g.saved || 0), 0)); const bucketsOver = E.r2(Object.values(pools).reduce((s, p) => s + p.over, 0)); const bucketPools = Object.values(pools);
  const essentials = pic.essentialsMonthly; // re-engineering Phase 3: one definition of essentials (bills, minimums, essential day-to-day spending)
  const ef = saved != null ? E.emergencyFund({ saved, monthlyEssentials: essentials || 1 }) : null;
  const cards = debts.filter(d => d.card_limit != null);
  const util = cards.length ? E.utilization(cards.map(d => ({ name: d.name, balance: d.balance, limit: d.card_limit }))) : null;
  // cash on hand: latest balance of each active cash account (statement or typed, with dates); the old single 'checking balance' field only when no account balance is known
  const accRows = AC.balances(db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid), db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), debts).filter(a => AC.CASH_TYPES.includes(a.type || 'checking') && a.active !== 0 && a.balance != null);
  const cashOnHand = accRows.length ? E.r2(accRows.reduce((s, a) => s + a.balance, 0)) : num('checking_balance'); const cashSource = accRows.length ? 'accounts' : num('checking_balance') != null ? 'you entered it (Checking balance now)' : null;
  const lastBal = cashOnHand;
  // net worth = cash you have minus what you owe (only when both are known; savings buckets are labels, not extra money)
  const owed = debts.every(d => d.balance != null) ? E.r2(debts.reduce((s, d) => s + (d.balance || 0), 0)) : null;
  const netWorth = cashOnHand != null && owed != null ? { cash: cashOnHand, owed, value: E.r2(cashOnHand - owed), note: 'Cash in your accounts minus balances owed. Investments and property are not included.' } : null;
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
  if (statedIncome == null) missingPrompts.push(income.months ? 'Confirm your monthly take-home income (I estimated it from deposits).' : 'What is your monthly take-home income? (No paychecks uploaded yet.)');
  if (!prof.pay_schedule) missingPrompts.push('When do you get paid (weekly / biweekly / semi-monthly)? Needed to split bills by payday.');
  if (saved == null) missingPrompts.push('How much do you have in savings / emergency fund right now?');
  if (debtsNeedApr.length) missingPrompts.push('Add the APR for: ' + debtsNeedApr.join(', ') + ' (find it on each statement). Payoff optimization stays off until then.');
  if ((catAvg['Cash App (unclassified)'] || 0) > 100) missingPrompts.push(`About $${Math.round(catAvg['Cash App (unclassified)'])}/month leaves through Cash App under your own name - your biggest outflow. What is it (rent, bills, sending to family, savings)? I won't guess, and it changes your whole budget.`);
  if (bucketsOver > 0) missingPrompts.push(`Your savings buckets add up to $${bucketsOver.toFixed(2)} more than the savings they draw on. Tell me which bucket the money came out of, or update your savings.`);
  if (!bills.length) missingPrompts.push('Add your bills (rent, utilities, phone, insurance) with due days so I can plan around them.');
  const onboarding = [
    { key: 'statements', label: 'Upload a bank statement', done: txs.length > 0, tab: 'docs' },
    { key: 'pay', label: 'Set up your pay (how often, take-home, next payday)', done: !!(prof.pay_schedule && prof.paycheck_amount && prof.next_payday), tab: 'payday' },
    { key: 'bills', label: 'Add your bills with due days (rent first)', done: bills.length > 0, tab: 'plan' },
    { key: 'debts', label: 'Add your debts with APR, minimum and due day', done: debts.length > 0 && debts.every(d => d.apr != null && d.min_payment), tab: 'plan' },
    { key: 'about', label: 'Tell me about you (what you will never cut, how stable your income is)', done: !!prof.disc_stability, tab: 'insights' },
    { key: 'savings', label: 'Enter your current savings', done: prof.emergency_saved != null, tab: 'plan' }
  ];
  const confirmedMonthly = E.r2(Object.values(catAvg).reduce((s, v) => s + v, 0)); const unresolvedMonthly = E.r2(unresolved.out / monthsN);
  const spendingBounds = { confirmedMonthly, unresolvedMonthly, upperMonthly: E.r2(confirmedMonthly + unresolvedMonthly), note: unresolved.count ? 'Confirmed spending, and the most it could be if every unanswered item turns out to be spending.' : null };
  return { picture: { asOf: pic.asOf, monthsCovered: pic.monthsCovered, behaviour: pic.behaviour, income: { monthly: pic.income.monthly, source: pic.income.source, basis: pic.income.basis, frequency: pic.income.frequency, nextPayday: pic.income.nextPayday, perPaycheck: pic.income.perPaycheck, payDays: pic.income.payDays, weekday: pic.income.weekday, streams: pic.income.streams, calendarAvg: pic.income.calendarAvg, mismatch: pic.income.mismatch }, obligations: { state: pic.obligations.state, proposals: pic.obligations.proposals.length, monthly: pic.obligations.monthly, billsMonthly: pic.obligations.billsMonthly, debtMinimums: pic.obligations.debtMinimums, bills: pic.obligations.bills }, debts: pic.debts, accounts: pic.accounts, cash: pic.cash, spending: { flexibleMonthly: pic.spending.flexibleMonthly, low: pic.spending.low, high: pic.spending.high, essentials: pic.spending.essentials, essentialsMonthly: pic.spending.essentialsMonthly, byCategory: pic.spending.byCategory, flexByMonth: pic.spending.flexByMonth }, essentialsMonthly: pic.essentialsMonthly, margin: pic.margin, questions: pic.questions.length }, flowHeld: marginsHeld || null, financingMonthlyAvg, asOf, savingsVerified, bucketPools, netWorth, cashOnHand, cashSource, spendingBounds, unresolved, bucketsTotal, bucketsOver, onboarding, profile: prof, completeness, income: { ...income, monthly: incomeMonthly, provenance: incomeProv }, monthsOfData: months, subscriptions: subs, transactionCount: txs.length + unresolved.count, categoryMonthlyAvg: catAvg, flow, observed, flexAvg, essentials, debts, bills, goals, payoff, debtsNeedApr, emergency: ef, roadmap, week, recurring, util, opportunities: opps, missingPrompts };
}
module.exports = { compute, REQUIRED, subKey, subscriptions };
