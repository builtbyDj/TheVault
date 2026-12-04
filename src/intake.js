'use strict';
// Phase 1 intake: what kind of document is this, what is still needed, how complete and current the data is, and the
// eighteen spending analyses of the 90-day assessment - each shown only once there is enough history to be honest.
const r2 = x => Math.round(x * 100) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const dDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

// ---------- P1-10: document classification (deterministic keyword evidence; never guesses silently) ----------
const KINDS = [
  ['credit_report', 'Credit report', [/credit report/i, /(experian|equifax|transunion)/i, /(inquir(y|ies)|tradeline|account history|payment history)/i], 2],
  ['credit_score', 'Credit score', [/(fico|vantagescore|credit score)/i, /\b(300|[3-8]\d\d)\b/, /(experian|equifax|transunion|credit karma|score)/i], 2],
  ['card_statement', 'Credit card statement', [/(credit card|card ending|account ending)/i, /minimum payment/i, /(credit limit|new balance|previous balance)/i], 2],
  ['student_loan', 'Student loan statement', [/student loan|federal student aid|nelnet|mohela|aidvantage|edfinancial|navient|sallie mae/i, /(principal|interest rate|loan)/i], 2],
  ['auto_loan', 'Auto loan statement', [/(auto|vehicle|car) loan|vin\b|ally auto|vw credit|toyota financial|honda financial|santander consumer/i, /(payoff|principal|maturity|remaining term|payment)/i], 2],
  ['paystub', 'Paystub', [/(pay stub|paystub|earnings statement|pay statement)/i, /(gross pay|net pay|ytd|year to date)/i, /(federal|fica|social security|medicare|withholding)/i], 2],
  ['lease', 'Lease agreement', [/(lease agreement|residential lease|rental agreement)/i, /(landlord|tenant|lessor|lessee)/i, /(monthly rent|security deposit|term of)/i], 2],
  ['insurance', 'Insurance document', [/(policy number|declarations page|insured)/i, /(premium|deductible|coverage)/i], 2],
  ['retirement', 'Retirement statement', [/(401\s?\(?k\)?|403\s?\(?b\)?|\bira\b|retirement plan)/i, /(vested|contribution|allocation|fund)/i], 2],
  ['job_offer', 'Job offer letter', [/(offer letter|pleased to offer|offer of employment)/i, /(salary|compensation|annual base|start date)/i], 2],
  ['utility_bill', 'Utility bill', [/(electric|water|natural gas|utility|kwh|energy)/i, /(amount due|due date|service address|account number)/i], 2],
  ['bank_statement', 'Bank statement', [/(checking|savings|statement period|account summary)/i, /(beginning balance|ending balance|deposits|withdrawals)/i], 2],
];
function classifyDoc(text, name = '') {
  const t = String(text || '').slice(0, 20000), n = String(name || '');
  if (/^[^\n]*,[^\n]*\n/.test(t) && /date/i.test(t.split('\n')[0]) && /(amount|debit|credit)/i.test(t.split('\n')[0])) return { type: 'csv_export', label: 'Bank or card export (CSV)', confidence: 'high', signals: ['CSV header with date and amount'] };
  // statements are identified from their own structure (re-engineering RE-10): header and summary only, never payee names
  const idn = require('./identify').identify(t, n); const MAP = { bank_statement: 'Bank statement', card_statement: 'Credit card statement', wallet_statement: 'Wallet statement', loan_statement: 'Loan statement', paystub: 'Paystub' };
  if (MAP[idn.kind] && idn.kind !== 'loan_statement') return { type: idn.kind, label: MAP[idn.kind], confidence: idn.confidence, signals: idn.evidence, role: idn.role, layout: idn.layout, institution: idn.institution, alternatives: idn.alternatives || [] };
  const scored = KINDS.map(([type, label, res, need]) => { const hits = res.filter(re => re.test(t) || re.test(n)); return { type, label, score: hits.length, need, signals: hits.map(re => (t.match(re) || n.match(re) || [''])[0].trim().slice(0, 30)) }; })
    .filter(k => k.score >= k.need).sort((a, b) => b.score - a.score || KINDS.findIndex(k => k[0] === a.type) - KINDS.findIndex(k => k[0] === b.type));
  if (!scored.length) return idn.kind === 'loan_statement' ? { type: 'loan_statement', label: 'Loan statement', confidence: idn.confidence, signals: idn.evidence, role: 'liability' } : { type: 'unknown', label: 'Not recognized', confidence: 'none', signals: [] };
  const top = scored[0], tie = scored[1] && scored[1].score === top.score;
  // a tie is never broken by list order: the person chooses
  if (tie) return { type: 'unknown', label: 'Not sure - it fits more than one kind', confidence: 'none', signals: top.signals, alternatives: scored.filter(s => s.score === top.score).map(s => s.label) };
  return { type: top.type, label: top.label, confidence: top.score >= 3 ? 'high' : 'medium', signals: top.signals, alternatives: scored.slice(1, 3).map(s => s.label) };
}
const ROUTE = { bank_statement: 'import', csv_export: 'import', card_statement: 'import', paystub: 'extract' };
const READER_PHASE = { credit_report: 2, credit_score: 2, student_loan: 2, auto_loan: 2, lease: 2, insurance: 2, retirement: 2, job_offer: 2, utility_bill: 2 };
function routeFor(type) { return ROUTE[type] || (READER_PHASE[type] ? 'store' : 'unknown'); }

// ---------- P1-12: data confidence and the recommended-documents checklist ----------
function coverage({ today, accounts, statements, txs, debts, profile }) {
  const cash = accounts.filter(a => require('./accounts').CASH_TYPES.includes(a.type || 'checking') && a.active !== 0 && !a.alias_of);
  const monthsOf = id => { const set = new Set(); for (const s of statements.filter(s => s.account_id === id && s.period_start && s.period_end)) { let d = s.period_start.slice(0, 7); for (let k = 0; k < 24 && d <= s.period_end.slice(0, 7); k++) { set.add(d); const [y, m] = d.split('-').map(Number); d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; } }
    for (const t of txs.filter(t => t.account_id === id)) set.add(t.date.slice(0, 7)); return [...set].sort(); };
  const per = cash.map(a => { const ms = monthsOf(a.id); const last = txs.filter(t => t.account_id === a.id).reduce((m, t) => (t.date > m ? t.date : m), ''); return { id: a.id, name: a.name, months: ms.length, monthList: ms, latest: last || null, ageDays: last ? dDiff(last, today) : null }; });
  const allMonths = new Set(per.flatMap(p => p.monthList)); const withData = per.filter(p => p.months > 0);
  const freshness = withData.length ? Math.min(...withData.map(p => p.ageDays)) : null;
  const minMonths = withData.length ? Math.min(...withData.map(p => p.months)) : 0;
  const level = !withData.length ? 'none' : minMonths >= 3 && withData.length === per.length && freshness <= 35 ? 'high' : allMonths.size >= 2 && freshness <= 45 ? 'medium' : 'low';
  const cards = debts.filter(d => /card|visa|master|amex|discover|capital one|credit/i.test(d.name) || d.card_limit != null);
  const cardAcctIds = accounts.filter(a => a.type === 'credit card').map(a => a.id);
  const recentCardStmt = statements.some(s => cardAcctIds.includes(s.account_id) && s.period_end && dDiff(s.period_end, today) <= 45);
  const loans = debts.filter(d => !cards.includes(d));
  const src = k => (profile[k] || {}).source || ''; const paystub = /paystub/i.test(src('paycheck_amount'));
  const checklist = [
    { key: 'bank', label: 'Last 3 months of bank statements', status: minMonths >= 3 && withData.length === per.length ? 'received' : withData.length ? 'partial' : 'needed', detail: per.map(p => `${p.name}: ${p.months} of 3 months`).join('; ') || 'No accounts yet' },
    { key: 'cards', label: 'Credit card statements', status: !cards.length ? 'optional' : recentCardStmt ? 'received' : 'needed', detail: cards.length ? `${cards.length} card${cards.length === 1 ? '' : 's'} on file` : 'Add one if you have a card' },
    { key: 'paystub', label: 'Current paystub', status: paystub ? 'received' : 'needed', detail: paystub ? 'Take-home confirmed from a paystub' : 'Confirms take-home pay, taxes and deductions' },
    { key: 'loans', label: 'Car and student loan statements', status: !loans.length ? 'optional' : 'needed', detail: loans.length ? `${loans.map(l => l.name).join(', ')}: reading loan statements arrives in Phase 2 - enter balance, APR and payment by hand for now` : 'Only if you have loans' },
    { key: 'score', label: 'Current credit score', status: 'optional', detail: 'Screenshot reading arrives in Phase 2 - you can type it on Plan meanwhile' },
    { key: 'savings', label: 'Savings and retirement statements', status: cash.some(a => a.type === 'savings') && per.some(p => p.months && cash.find(a => a.id === p.id).type === 'savings') ? 'received' : 'optional', detail: 'Optional' },
  ];
  const done = checklist.filter(c => c.status === 'received').length + 0.5 * checklist.filter(c => c.status === 'partial').length, needed = checklist.filter(c => ['received', 'partial', 'needed'].includes(c.status)).length;
  return { level, monthsCovered: allMonths.size, perAccount: per.map(({ monthList, ...p }) => p), freshnessDays: freshness, checklist, completeness: needed ? Math.round((done / needed) * 100) : 0,
    completenessFormula: '(received + half of partly received) ÷ (received + partly received + still needed) recommended documents; optional items are not counted',
    note: level === 'high' ? 'Three months or more for every account, and current.' : level === 'none' ? 'Add a statement to start your assessment.' : `This assessment is ${level} confidence - ${minMonths < 3 ? 'three months per account makes it more reliable' : 'add your latest month to make it current'}. You can still use everything.` };
}

// ---------- P1-13: the eighteen spending analyses ----------
const CONSUMPTION_SKIP = ['Income', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement', 'Savings transfer', 'Refund', 'Card payment', 'Debt payment', 'Car loan', 'Cash advance'];
const merchantKey = d => String(d || '').toLowerCase().replace(/[#*]\S*|\d{3,}|\b(pos|debit|purchase|card|ach|online|payment|pmt|www|com|inc|llc)\b/g, ' ').replace(/[^a-z& ]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
const CONVENIENCE = /doordash|uber ?eats|grubhub|postmates|instacart|seamless|caviar|7-?eleven|wawa|sheetz|circle k|quiktrip|starbucks|dunkin|mcdonald|taco bell|chick-?fil|wendy|burger king|chipotle|domino|pizza hut/i;
// whole words only: "nsf" sits inside "traNSFer" (re-engineering Phase 4, F-61)
const SHORT_TERM = [[/overdraft|\bnsf\b|insufficient funds|\bod fee\b/i, 'overdraft fees'], [/cash advance/i, 'cash advances'], [/advance america|check ?n ?go|ace cash|speedy cash|payday loan/i, 'payday loans'], [/dave\b|earnin|brigit|moneylion|cleo|klover|floatme/i, 'cash-advance apps'], [/afterpay|klarna|affirm|sezzle|zip ?pay|quadpay/i, 'buy now, pay later']];
function analyses({ today, txs, accounts, statements, bills, debts, incomeMonthly, cashOnHand, essentialsMonthly, monthsCovered = null }) {
  const acctType = id => (accounts.find(a => a.id === id) || {}).type || 'checking';
  // re-engineering Phase 3: the picture's months (full months of statements) when given, so every analysis covers the same period as the picture
  const inMonths = t => !monthsCovered || !monthsCovered.length || monthsCovered.includes(t.date.slice(0, 7));
  const cash = txs.filter(t => require('./accounts').CASH_TYPES.includes(acctType(t.account_id)) && inMonths(t));
  const own = t => ['auto', 'yes', 'mark'].includes(t.xfer);
  const spend = cash.filter(t => t.amount < 0 && !own(t) && t.xfer !== 'maybe' && !t.debt_id && !CONSUMPTION_SKIP.includes(t.category));
  const income = cash.filter(t => t.amount > 0 && t.category === 'Income');
  const months = [...new Set(cash.map(t => t.date.slice(0, 7)))].sort(); const nM = months.length;
  const first = cash.length ? cash.reduce((m, t) => (t.date < m ? t.date : m), cash[0].date) : null, last = cash.length ? cash.reduce((m, t) => (t.date > m ? t.date : m), cash[0].date) : null;
  const spanDays = first ? dDiff(first, last) + 1 : 0, weeks = Math.max(1, spanDays / 7);
  const byMonth = (rows, f = t => -t.amount) => Object.fromEntries(months.map(m => [m, r2(rows.filter(t => t.date.startsWith(m)).reduce((s, t) => s + f(t), 0))]));
  const cv = arr => { const v = arr.filter(x => x != null); if (v.length < 2) return null; const mu = v.reduce((a, b) => a + b, 0) / v.length; if (!mu) return null; const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length); return Math.round((sd / mu) * 100); };
  const A = []; const add = (key, label, ok, need, value, text, evidence) => A.push(ok ? { key, label, status: 'ok', value, text, evidence } : { key, label, status: 'not_enough_history', need, text: `Not enough history yet (needs ${need}).` });
  const payDates = [...new Set(income.map(t => t.date))].sort();
  // 1 income
  { const inc = byMonth(income, t => t.amount); const calAvg = nM ? r2(Object.values(inc).reduce((a, b) => a + b, 0) / nM) : 0; const avg = incomeMonthly > 0 ? r2(incomeMonthly) : calAvg; /* re-engineering Phase 3: the picture's income (pay schedule first) */ const gaps = payDates.slice(1).map((d, i) => dDiff(payDates[i], d)); const g = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : null;
    const freq = g == null ? null : g <= 8 ? 'weekly' : g <= 16 ? (g >= 13 ? 'every 2 weeks' : 'twice a month') : g <= 35 ? 'monthly' : 'irregular'; const stab = nM >= 3 ? cv(Object.values(inc)) : null;
    add('income', 'Income', nM >= 1 && income.length > 0, '1 month with a paycheck', { monthlyAverage: avg, frequency: freq, variationPct: stab }, `Take-home about ${money(avg)} a month${freq ? `, usually ${freq}` : ''}.${stab != null ? ` Month-to-month they vary about ${stab}%${stab <= 10 ? ' (stable)' : stab <= 25 ? ' (somewhat variable)' : ' (variable)'}.` : ' Stability needs 3 months.'}`, `${income.length} income deposits over ${nM} month(s)`); }
  // 2 spending frequency
  add('frequency', 'Spending frequency', spanDays >= 21, 'about 3 weeks of transactions', { perWeek: r2(spend.length / weeks) }, `About ${spend.length / weeks < 3 ? (Math.round((spend.length / weeks) * 10) / 10) : Math.round(spend.length / weeks)} purchases a week.`, `${spend.length} purchases over ${spanDays} days`);
  // 3 merchants
  { const by = {}; for (const t of spend) { const k = merchantKey(t.description) || 'other'; by[k] = by[k] || { name: t.description.slice(0, 28), n: 0, total: 0 }; by[k].n++; by[k].total = r2(by[k].total - t.amount); }
    const top = Object.values(by).sort((a, b) => b.n - a.n || b.total - a.total).slice(0, 5); add('merchants', 'Where you spend most often', spanDays >= 21 && top.length > 0, 'about 3 weeks of transactions', top, top.length ? `Most frequent: ${top.slice(0, 3).map(m => `${m.name} (${m.n}x, ${money(m.total)})`).join(', ')}.` : '', `${Object.keys(by).length} places`); }
  // 4 payday behaviour
  { const cyc = payDates.slice(0, -1).map((d, i) => { const nxt = payDates[i + 1]; const win = spend.filter(t => t.date >= d && t.date < nxt); const early = win.filter(t => dDiff(d, t.date) <= 3); const tot = win.reduce((s, t) => s - t.amount, 0); return tot > 0 ? early.reduce((s, t) => s - t.amount, 0) / tot : null; }).filter(x => x != null);
    const pct = cyc.length ? Math.round((cyc.reduce((a, b) => a + b, 0) / cyc.length) * 100) : null;
    add('payday', 'Spending right after payday', cyc.length >= 2, '2 full pay periods', { shareFirst3Days: pct }, `About ${pct}% of each pay period's spending happens in the first 3 days after payday.`, `${cyc.length} pay periods`); }
  // 5 weekends
  { const dow = d => new Date(d + 'T00:00:00Z').getUTCDay(); const we = spend.filter(t => [0, 6].includes(dow(t.date))), wd = spend.filter(t => ![0, 6].includes(dow(t.date))); const days = { we: Math.max(1, Math.round(spanDays * 2 / 7)), wd: Math.max(1, Math.round(spanDays * 5 / 7)) };
    const a = r2(we.reduce((s, t) => s - t.amount, 0) / days.we), b = r2(wd.reduce((s, t) => s - t.amount, 0) / days.wd);
    add('weekend', 'Weekend spending', spanDays >= 21, 'about 3 weeks of transactions', { weekendPerDay: a, weekdayPerDay: b }, `Weekend days average ${money(a)}, weekdays ${money(b)}${b ? ` (${a > b ? Math.round((a / b - 1) * 100) + '% more on weekends' : 'not higher on weekends'})` : ''}.`, `${we.length} weekend and ${wd.length} weekday purchases`); }
  // 6 debt dependency
  { const hits = SHORT_TERM.map(([re, label]) => ({ label, rows: cash.filter(t => !own(t) && t.xfer !== 'maybe' && re.test(t.description)) })).filter(h => h.rows.length);
    add('dependency', 'Reliance on credit and short-term borrowing', spanDays >= 21, 'about 3 weeks of transactions', hits.map(h => ({ kind: h.label, count: h.rows.length, total: r2(h.rows.reduce((s, t) => s + Math.abs(t.amount), 0)) })), hits.length ? `Seen: ${hits.map(h => `${h.label} (${h.rows.length}x)`).join(', ')}.` : 'No overdraft fees, payday loans, cash advances or buy-now-pay-later seen.', 'descriptions of every cash transaction'); }
  // 7 convenience
  { const conv = spend.filter(t => t.category === 'Dining' || CONVENIENCE.test(t.description)); const pm = nM ? r2(conv.reduce((s, t) => s - t.amount, 0) / nM) : 0;
    add('convenience', 'Delivery, dining and convenience', spanDays >= 21, 'about 3 weeks of transactions', { monthly: pm, count: conv.length }, `About ${money(pm)} a month on delivery, dining and convenience purchases (${conv.length} purchases).`, 'Dining category + delivery/convenience merchants'); }
  // 8 recurring
  { const groups = {}; for (const t of spend) { const k = merchantKey(t.description) + '|' + Math.round(-t.amount); (groups[k] = groups[k] || []).push(t); }
    const rec = Object.values(groups).filter(g => g.length >= 2 && new Set(g.map(t => t.date.slice(0, 7))).size >= 2).map(g => ({ name: g[0].description.slice(0, 28), amount: -g[0].amount, times: g.length }));
    add('recurring', 'Recurring charges', nM >= 2, '2 months (to see a repeat)', rec, rec.length ? `${rec.length} charges repeat: ${rec.slice(0, 4).map(r => `${r.name} ${money(r.amount)}`).join(', ')}${rec.length > 4 ? '...' : ''}.` : 'No repeating charges found yet.', 'same merchant and amount in 2+ months'); }
  // 9-10 savings consistency and reversals
  { const sav = accounts.filter(a => a.type === 'savings').map(a => a.id); const into = txs.filter(t => sav.includes(t.account_id) && t.amount > 0), out = txs.filter(t => sav.includes(t.account_id) && t.amount < 0);
    const mWith = months.filter(m => into.some(t => t.date.startsWith(m))).length;
    add('savings', 'Saving consistency', nM >= 3 && sav.length > 0, '3 months and a savings account statement', { monthsWithDeposit: mWith, months: nM }, `Money went into savings in ${mWith} of ${nM} months.`, `${into.length} deposits to savings`);
    const rev = out.filter(o => into.some(i => i.date <= o.date && dDiff(i.date, o.date) <= 30));
    add('reversals', 'Savings taken back out', nM >= 3 && sav.length > 0, '3 months and a savings account statement', { withdrawals: out.length, within30DaysOfDeposit: rev.length }, out.length ? `${out.length} withdrawals from savings; ${rev.length} came within 30 days of putting money in.` : 'No withdrawals from savings.', 'savings account rows'); }
  // 11 cash-flow timing
  { const lows = payDates.slice(0, -1).map((d, i) => { const nxt = payDates[i + 1]; let run = 0, minDay = 0, min = 0; for (const t of cash.filter(t => t.date >= d && t.date < nxt && !own(t)).sort((a, b) => a.date.localeCompare(b.date))) { run += t.amount; if (run < min) { min = run; minDay = dDiff(d, t.date); } } return dDiff(d, nxt) ? minDay / dDiff(d, nxt) : null; }).filter(x => x != null);
    const share = lows.length ? Math.round((lows.reduce((a, b) => a + b, 0) / lows.length) * 100) : null;
    add('timing', 'When money runs short', lows.length >= 2, '2 full pay periods', { lowPointPctIntoCycle: share }, `Money is usually lowest about ${share}% of the way to the next payday.`, `${lows.length} pay periods`); }
  // 12 leakage
  { const fees = cash.filter(t => t.amount < 0 && !own(t) && t.xfer !== 'maybe' && (t.category === 'Fees & interest' || /\bfee\b|overdraft|\bnsf\b|late charge|interest charge|service charge|\batm (?:fee|withdrawal fee|surcharge)\b/i.test(t.description))); const pm = nM ? r2(fees.reduce((s, t) => s - t.amount, 0) / nM) : 0;
    add('leakage', 'Fees and avoidable interest', spanDays >= 21, 'about 3 weeks of transactions', { monthly: pm, count: fees.length }, fees.length ? `About ${money(pm)} a month in fees and interest charges (${fees.length} charges).` : 'No fees or interest charges seen.', 'fee/interest descriptions and the Fees & interest category'); }
  // 13 volatility
  { const sm = byMonth(spend); const v = nM >= 3 ? cv(Object.values(sm)) : null; add('volatility', 'How much spending changes month to month', nM >= 3, '3 months', { variationPct: v, byMonth: sm }, `Spending varies about ${v}% from month to month.`, `${nM} months`); }
  // 14 fixed-cost burden
  { const fixed = r2(bills.reduce((s, b) => s + (b.frequency === 'yearly' ? b.amount / 12 : b.frequency === 'semiannual' ? b.amount / 6 : b.frequency === 'quarterly' ? b.amount / 3 : b.frequency === 'weekly' ? b.amount * 52 / 12 : b.frequency === 'biweekly' ? b.amount * 26 / 12 : b.frequency === 'semimonthly' ? b.amount * 2 : b.frequency === 'once' ? 0 : b.amount), 0) + debts.reduce((s, d) => s + (d.min_payment || 0), 0));
    add('fixed', 'Share of income already committed', incomeMonthly > 0 && bills.length > 0, 'your take-home income and bills', { fixedMonthly: fixed, pct: incomeMonthly ? Math.round((fixed / incomeMonthly) * 100) : null }, `Bills and minimum payments take ${Math.round((fixed / incomeMonthly) * 100)}% of take-home pay (${money(fixed)} of ${money(incomeMonthly)} a month).`, `${bills.length} bills, ${debts.length} debts`); }
  // 15 resilience
  { const months0 = essentialsMonthly > 0 && cashOnHand != null ? r2(Math.max(0, cashOnHand) / essentialsMonthly) : null;
    add('resilience', 'Ability to absorb a surprise expense', cashOnHand != null && essentialsMonthly > 0, 'current balances and a month of spending', { monthsCovered: months0 }, `Cash on hand covers about ${months0} month(s) of essential costs${months0 < 0.5 ? ' - a surprise bill would likely go on credit' : ''}.`, 'current balances / monthly essentials'); }
  // 16 debt cycling
  { const cardIds = accounts.filter(a => a.type === 'credit card').map(a => a.id); const series = cardIds.map(id => statements.filter(s => s.account_id === id && s.closing != null).sort((a, b) => a.period_end.localeCompare(b.period_end)).map(s => -s.closing));
    const longest = Math.max(0, ...series.map(s => s.length)); const cycles = series.filter(s => s.some((v, i) => i >= 2 && s[i - 1] < s[i - 2] && v > s[i - 1]));
    add('cycling', 'Paying cards down and borrowing again', longest >= 3, '3 or more statements for a card', { cardsCycling: cycles.length }, cycles.length ? `${cycles.length} card${cycles.length === 1 ? '' : 's'} went down and then back up.` : 'No pay-down-then-borrow-again pattern seen.', `${cardIds.length} card account(s)`); }
  // 17 lifestyle inflation (and annual expenses)
  { const inc = byMonth(income, t => t.amount), sm = byMonth(spend); const a = months.slice(0, 3), b = months.slice(-3); const avg = (o, ks) => ks.reduce((s, k) => s + o[k], 0) / ks.length;
    const di = nM >= 6 ? Math.round((avg(inc, b) / Math.max(1, avg(inc, a)) - 1) * 100) : null, ds = nM >= 6 ? Math.round((avg(sm, b) / Math.max(1, avg(sm, a)) - 1) * 100) : null;
    add('lifestyle', 'Spending rising with income', nM >= 6, '6 months (12 for yearly costs)', { incomeChangePct: di, spendingChangePct: ds }, `Over ${nM} months income changed ${di}% and spending ${ds}%${di > 5 && ds >= di ? ' - spending is keeping pace with the raise' : ''}.`, 'first 3 vs last 3 months'); }
  // 18 account behaviour
  { const legs = txs.filter(t => own(t) && t.amount < 0); const flows = {}; for (const t of legs) { const k = (accounts.find(a => a.id === t.account_id) || {}).name || 'account'; flows[k] = (flows[k] || 0) + 1; }
    add('accounts', 'How money moves between your accounts', accounts.filter(a => a.type !== 'credit card' && a.type !== 'loan').length >= 2 && spanDays >= 21, 'two accounts and about 3 weeks', { transfersOut: flows, perMonth: nM ? r2(legs.length / nM) : 0 }, legs.length ? `About ${Math.round(legs.length / Math.max(1, nM))} transfers a month between your own accounts.` : 'No transfers between your accounts seen.', 'linked transfer legs'); }
  return { analyses: A, months: nM, spanDays, note: 'These describe patterns in your records - not why they happen and not a judgment. Ask yourself what fits your life.' };
}

module.exports = { classifyDoc, routeFor, READER_PHASE, coverage, analyses, merchantKey };
