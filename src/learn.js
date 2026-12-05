'use strict';
// Financial education, knowledge assessment, and the deterministic coach. Numbers come from the engines.
const { r2 } = require('./engine'); const money = n => '$' + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const LESSONS = {
  apr: { term: 'APR', plain: 'APR is the yearly interest rate on money you borrow. On a credit card it is charged on any balance you carry past the due date.', why: 'The higher the APR, the more every unpaid dollar costs you each month.', personal: c => { const d = c.debts.filter(x => x.apr != null && x.balance > 0).sort((a, b) => b.apr - a.apr)[0]; return d ? `Your ${d.name} charges ${d.apr}%: about ${money(d.balance * d.apr / 1200)} in interest every month on a ${money(d.balance)} balance.` : null; }, when: c => c.debts.some(d => (d.apr ?? 0) >= 15) ? 90 : c.debts.length ? 50 : 0 },
  utilization: { term: 'Credit utilization', plain: 'Utilization is how much of your credit limit you are using. $500 owed on a $1,000 limit is 50%.', why: 'Scoring models generally view lower utilization more favorably. Balances are often reported at your statement closing date.', personal: c => c.util ? `You are using ${c.util.overall}% of your total limits.` : null, when: c => c.util && c.util.overall >= 30 ? 85 : 0 },
  compound_interest: { term: 'Compound interest', plain: 'Interest on interest. Unpaid interest is added to the balance, and next month you pay interest on the bigger balance.', why: 'It works against you on debt and for you on savings and investments.', personal: c => null, when: c => c.debts.length ? 40 : 30 },
  emergency_fund: { term: 'Emergency fund', plain: 'Cash kept only for surprises - a car repair, a lost shift. Not for vacations or sales.', why: 'Without one, surprises go on credit cards at high APR, which makes the next month harder.', personal: c => `You have ${money(c.saved)} saved, about ${c.emergencyMonths} months of essentials.`, when: c => c.saved < 1000 ? 95 : c.emergencyMonths < 3 ? 70 : 20 },
  employer_match: { term: 'Employer match', plain: 'Some employers add money to your 401(k) when you put money in, up to a limit. It is part of your pay.', why: 'Skipping it means turning down free compensation. But cover your bills first.', personal: c => c.retirement && c.retirement.unusedMatchYear > 0 ? `You may be leaving about ${money(c.retirement.unusedMatchYear)} a year of match unclaimed.` : null, when: c => c.retirement && c.retirement.unusedMatchYear > 0 ? 80 : 25 },
  avalanche: { term: 'Avalanche vs snowball', plain: 'Avalanche pays the highest-interest debt first (cheapest). Snowball pays the smallest balance first (quick wins, more motivation).', why: 'Both work; the best is the one you will stick with. The app shows what the difference costs you.', personal: c => c.payoffNote || null, when: c => c.debts.length > 1 ? 65 : 0 },
  cash_flow: { term: 'Cash flow', plain: 'Money in minus money out each month. Positive means you can save; negative means you are borrowing or falling behind.', why: 'Every goal depends on it.', personal: c => c.surplus != null ? (c.surplus >= 0 ? `Your plan leaves about ${money(c.surplus)} a month.` : `Your plan is short about ${money(-c.surplus)} a month.`) : null, when: c => c.surplus != null && c.surplus < 0 ? 100 : 35 },
  hysa: { term: 'High-yield savings', plain: 'A savings account paying a higher rate than a standard one, usually online. Rates change and are not guaranteed.', why: 'Money you are saving anyway can earn more. Check fees, minimums and that deposits are FDIC/NCUA insured.', personal: c => null, when: c => c.saved >= 500 ? 60 : 15 },
  credit_score: { term: 'Credit score', plain: 'A number lenders use to guess how reliably you repay. Biggest factors: paying on time and how much of your limits you use.', why: 'It affects loan rates, insurance, and sometimes housing.', personal: c => null, when: c => 30 },
  minimum_trap: { term: 'The minimum-payment trap', plain: 'Paying only the minimum keeps you in debt a long time because most of it covers interest.', why: 'Small extra payments shorten payoff a lot.', personal: c => c.minOnlyNote || null, when: c => c.debts.length ? 55 : 0 },
  roth_vs_traditional: { term: 'Roth vs Traditional', plain: 'Traditional: tax break now, taxed when you withdraw. Roth: no break now, qualified withdrawals are tax-free.', why: 'Which is better depends on your tax situation now versus later; limits change yearly.', personal: c => null, when: c => 10 },
  index_funds: { term: 'Index funds and diversification', plain: 'An index fund holds many companies at once, so one company failing does not sink you. Fees matter: low is better.', why: 'Spreading risk is the basic rule of investing. Stocks can lose value; money needed within ~5 years is not for stocks.', personal: c => null, when: c => c.saved >= 3000 ? 50 : 10 },
  insurance: { term: 'Insurance basics', plain: 'You pay a small amount to avoid a huge unexpected cost. A higher deductible lowers the premium but raises what you pay in a claim.', why: 'Renewal time is the best time to compare quotes.', personal: c => c.insuranceSoon ? 'Your insurance renewal is coming up - a good time to compare.' : null, when: c => c.insuranceSoon ? 75 : 12 },
  taxes: { term: 'Taxes and withholding', plain: 'Your employer withholds tax from each paycheck. Self-employed income usually has no withholding, so you set money aside.', why: 'Side income surprises at tax time are avoidable.', personal: c => c.hasSideIncome ? 'You log side income: set aside a share for taxes (your planning rate is on the Insights tab).' : null, when: c => c.hasSideIncome ? 70 : 12 },
  income_diversification: { term: 'More than one income source', plain: 'A second source of income means one lost job does not wipe out your budget.', why: 'It speeds up debt payoff and savings too.', personal: c => null, when: c => 20 }
};
function lessons(c, level = 'beginner') {
  return Object.entries(LESSONS).map(([id, l]) => ({ id, term: l.term, plain: l.plain, why: l.why, personal: l.personal(c), relevance: l.when(c), expanded: level === 'beginner' })).filter(l => l.relevance > 0).sort((a, b) => b.relevance - a.relevance);
}
// ---- knowledge assessment (supportive, never shaming) -----------------------
const QUIZ = [
  { id: 'b1', topic: 'Budgeting', q: 'A budget is best described as...', o: ['A list of things you cannot buy', 'A plan for giving each dollar a job before you spend it', 'A report of what you spent last year'], a: 1 },
  { id: 'b2', topic: 'Budgeting', q: 'Your paycheck is $1,000 and bills due before the next one total $1,100. This means...', o: ['You have a shortfall to solve', 'You are fine if you skip groceries', 'The bills can be ignored'], a: 0 },
  { id: 'c1', topic: 'Credit', q: 'Which habit most helps a credit score?', o: ['Paying on time every month', 'Closing old cards often', 'Maxing out cards then paying them'], a: 0 },
  { id: 'c2', topic: 'Credit', q: 'A $300 balance on a $1,000 limit is utilization of...', o: ['3%', '30%', '300%'], a: 1 },
  { id: 'd1', topic: 'Debt', q: 'Which debt is usually the most expensive to carry?', o: ['A 4% car loan', 'A 29% credit card', 'A 6% student loan'], a: 1 },
  { id: 'd2', topic: 'Debt', q: 'Paying only the minimum on a credit card mostly...', o: ['Pays down the balance quickly', 'Covers interest and keeps you in debt longer', 'Lowers your APR'], a: 1 },
  { id: 's1', topic: 'Savings', q: 'An emergency fund is meant for...', o: ['Sales and vacations', 'Unexpected costs like repairs or lost income', 'Investing in stocks'], a: 1 },
  { id: 's2', topic: 'Savings', q: 'Savings accounts at FDIC-insured banks are generally protected up to...', o: ['Nothing', 'A set limit per depositor, per bank (check fdic.gov)', 'Unlimited amounts'], a: 1 },
  { id: 'i1', topic: 'Interest', q: 'Compound interest means...', o: ['Interest is only on your original amount', 'Interest is earned on interest too', 'Interest is always zero'], a: 1 },
  { id: 'i2', topic: 'Interest', q: 'APR stands for...', o: ['Annual percentage rate', 'Average payment rate', 'Account protection rule'], a: 0 },
  { id: 'r1', topic: 'Retirement', q: 'An employer 401(k) match is...', o: ['A loan from your employer', 'Money your employer adds when you contribute', 'A tax you pay'], a: 1 },
  { id: 'r2', topic: 'Retirement', q: 'Roth contributions are generally...', o: ['Made with after-tax money', 'Always tax-deductible now', 'Only for people over 60'], a: 0 },
  { id: 'n1', topic: 'Investing', q: 'Diversification means...', o: ['Putting everything in one great stock', 'Spreading money across many investments', 'Only holding cash'], a: 1 },
  { id: 'n2', topic: 'Investing', q: 'Money you need in 2 years is generally best...', o: ['In stocks for higher returns', 'In safer places like savings', 'Lent to a friend'], a: 1 },
  { id: 'p1', topic: 'Planning', q: 'Which usually comes first?', o: ['A small starter fund before big investing', 'Investing before any savings', 'Buying a car on credit'], a: 0 },
  { id: 'p2', topic: 'Planning', q: 'If bills exceed income, the best first step is...', o: ['Open a new credit card', 'Find where income can rise or costs can fall', 'Ignore it'], a: 1 }
];
const quizPublic = () => QUIZ.map(({ id, topic, q, o }) => ({ id, topic, q, o }));
function scoreQuiz(answers) {
  const by = {}; let right = 0, n = 0; for (const q of QUIZ) { if (answers[q.id] == null) continue; const t = (by[q.topic] ||= { right: 0, total: 0 }); t.total++; n++; if (Number(answers[q.id]) === q.a) { t.right++; right++; } }
  const scores = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v.right / v.total * 100)])); const overall = n ? Math.round(right / n * 100) : null;
  const weak = Object.entries(scores).filter(([, v]) => v < 60).map(([k]) => k); const level = overall == null ? 'beginner' : overall < 50 ? 'beginner' : overall < 80 ? 'intermediate' : 'advanced';
  return { scores, overall, level, focus: weak, message: overall == null ? 'Answer a few questions to personalize your lessons.' : `There are no wrong answers here - this just tells me where to start.${weak.length ? ' We will begin with ' + weak.join(', ') + '.' : ' You have a strong base.'}` };
}
// ---- deterministic coach -----------------------------------------------------
function coachCore(q, c) {
  const t = String(q || '').toLowerCase(); const out = (answer, extra = {}) => ({ answer, ...extra });
  const mAmt = t.match(/\$?\s*(\d[\d,]*(?:\.\d+)?)/); const amt = mAmt ? Number(mAmt[1].replace(/,/g, '')) : null;
  const stale = c.dataAgeDays != null && c.dataAgeDays > 45 ? ` Note: your newest statement ends ${c.lastTxDate} (${c.dataAgeDays} days ago), so this may be out of date - add your latest month for a current answer.` : '';
  if (/which (card|debt|loan).*(first|pay)|pay .*first|what.*(card|debt).*first/.test(t) && c.debts.length) {
    const ord = c.cmp && c.cmp.results && (c.cmp.results[c.strategy] || c.cmp.results.avalanche); const first = ord && ord.order && ord.order[0]; const d = c.debts.find(x => x.name === first);
    return out(d ? `Pay every minimum first, then put any extra toward ${d.name}${d.apr != null ? ` (${d.apr}% APR)` : ''}. That is the ${c.strategy === 'avalanche' ? 'avalanche order (highest interest first, cheapest overall)' : c.strategy + ' order you chose'}.${c.flowShortfall > 0 ? ` But your plan is short ${money(c.flowShortfall)} a month, so cover bills before any extra payment.` : ''}` : 'I need each debt\'s APR, balance and minimum to put them in order. Add them on the Plan tab.', { learn: ['avalanche'] });
  }
  if (/extra|spare|left ?over|windfall|bonus|tax refund/.test(t) && amt) {
    const hi = c.debts.filter(d => (d.apr ?? 0) >= 15 && d.balance > 0).sort((a, b) => b.apr - a.apr)[0]; const rec = []; let left = amt;
    if (c.flowShortfall > 0) { const x = Math.min(left, c.flowShortfall); rec.push([`this month's bills your plan can't cover (you are short ${money(c.flowShortfall)} a month)`, x]); left -= x; }
    if (c.saved < 1000) { const x = Math.min(left, 1000 - c.saved); rec.push([`Starter fund`, x]); left -= x; }
    if (hi && left > 0) { const x = hi ? Math.min(left, hi.balance) : 0; rec.push([`Extra on ${hi.name} (${hi.apr}% APR)`, x]); left -= x; }
    if (left > 0) rec.push([c.emergencyMonths < 3 ? 'Emergency fund' : 'Your top goal', left]);
    const saved = hi && c.interestSavedIfExtra ? c.interestSavedIfExtra(rec.find(r => r[0].startsWith('Extra'))?.[1] || 0) : null;
    return out(`With ${money(amt)}: ${rec.map(([n, v]) => `${money(v)} to ${n}`).join(', ')}. ${hi ? `Why: ${hi.name} costs ${hi.apr}% a year, which no savings account beats - but a starter fund keeps surprises off your card.` : 'You have no high-interest debt, so building your safety net comes first.'}${saved ? ` That extra debt payment saves about ${money(saved)} in interest.` : ''}`, { next: rec[0] ? `Do this first: ${money(rec[0][1])} to ${rec[0][0]}.` : null, learn: ['emergency_fund', 'apr'] });
  }
  if (/(save|savings).*(or|vs).*(pay|credit|debt)|(pay|debt).*(or).*(save)/.test(t)) { const hi = c.debts.filter(d => (d.apr ?? 0) >= 15 && d.balance > 0).sort((a, b) => b.apr - a.apr)[0]; return out(c.saved < 1000 ? `Start with a $1,000 starter fund (you have ${money(c.saved)}), then attack debt. Without a cushion, one surprise puts you back on the card.` : hi ? `With at least $1,000 saved, pay down ${hi.name} (${hi.apr}% APR) before growing savings past 3 months - each dollar paid off stops a ${hi.apr}% charge, which savings rates do not come close to.` : 'You have no high-interest debt, so grow savings.', { learn: ['emergency_fund', 'apr'] }); }
  if (/debt.?free|how long.*(debt|pay)|when.*(paid off|debt)/.test(t)) return out(c.debtFree ? `At your current payments you are debt-free ${c.debtFree.date}, paying about ${money(c.debtFree.interest)} in interest. ${c.debtFree.betterNote || ''}` : 'I need each debt\'s APR, balance and minimum to calculate that. Add them on the Plan tab.', { learn: ['avalanche'] });
  if (/broke before payday|run out|always broke|no money/.test(t)) return out((c.spending ? `${c.spending.spendingWithin2DaysOfPayday}% of your spending lands within 2 days of payday, and your largest outflow categories are ${Object.entries(c.spending.byCategoryMonthly).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${money(v)}/mo)`).join(', ')}. ${c.surplus != null && c.surplus < 0 ? `Your plan is also short ${money(-c.surplus)} a month, which is the real reason.` : 'Splitting each paycheck by what is due before the next one (see Payday) usually fixes this.'}` : 'Upload a few statements and I can show where it goes.') + (c.spending ? stale : ''), { learn: ['cash_flow'] });
  if (/retire|401|match|ira/.test(t)) return out(c.retirement && !c.retirement.needs ? `You contribute ${c.retirement.contribPct}% and your employer matches up to ${c.retirement.matchCapPct}%. ${c.retirement.unusedMatchYear > 0 ? `You may be leaving ${money(c.retirement.unusedMatchYear)} a year unclaimed (about ${money(c.retirement.extraPerMonthForMatch)}/month more from you). ${c.retirement.safeToIncrease && !(c.flowShortfall > 0) ? '' : 'But cover essential bills first.'}` : 'You are capturing your full match.'}` : 'Tell me your salary, your contribution %, and your employer match on the Future tab and I will calculate it.', { learn: ['employer_match'] });
  if (/move|apartment|rent/.test(t)) return out(`To judge whether you can afford to move I need the new rent, the deposit, and moving costs. For reference your monthly surplus is ${c.surplus != null ? money(c.surplus) : 'unknown'} and you have ${money(c.saved)} saved. A move typically needs a deposit plus first month, so I would want that saved without touching your starter fund.`, { learn: ['cash_flow'] });
  if (/business|startup|start a/.test(t)) return out(`Before starting a business, the numbers to check: ${c.emergencyMonths >= 3 ? 'you have 3+ months of cushion' : `you have ${c.emergencyMonths} months of cushion (3 is safer)`}, ${c.debts.some(d => (d.apr ?? 0) >= 15) ? 'you carry high-interest debt that keeps costing you' : 'no high-interest debt'}, and you need startup costs and expected revenue. Try it as a side income stream first and log it on Insights to see real profit and hours.`, { learn: ['income_diversification', 'taxes'] });
  if (/credit score|utilization/.test(t)) return out(c.util ? `You are using ${c.util.overall}% of your limits. Lower is generally better; ${money(c.utilGap || 0)} of paydown reaches 30%. Paying before the statement closing date can lower the reported balance. No exact score change can be promised.` : 'Add credit limits on the Plan tab and I can calculate utilization.', { learn: ['utilization', 'credit_score'] });
  if (/what.*(apr|interest)|explain/.test(t)) { const l = Object.values(LESSONS).find(x => t.includes(x.term.toLowerCase().split(' ')[0])); if (l) return out(`${l.plain} ${l.why}`, {}); }
  const general = !t.trim() || /how am i doing|what should i do|next|help|where do i start|advice/.test(t);
  if (!general) return out(`I can't answer that one${/tax|irs|legal|lawyer|sue|court/.test(t) ? ' - taxes and legal questions need a tax professional or the official source (irs.gov, your state)' : ''}. I can help with: an extra amount of money, which debt to pay first, when you'll be debt-free, why money runs out before payday, retirement match, credit utilization, or saving vs. paying a card.${c.nextMove ? ` Right now your best move is: ${c.nextMove.title}.` : ''}`, { next: c.nextMove ? c.nextMove.title : null });
  return out(c.nextMove ? `The single best move right now: ${c.nextMove.title}. ${c.nextMove.what} Why: ${c.nextMove.why}` : 'Ask me things like "I have an extra $200", "how long until I am debt-free?", "why am I always broke before payday?", "am I contributing enough to retirement?", or "save or pay the card?".', { next: c.nextMove ? c.nextMove.title : null });
}
// Which kind of question this is (same order as coachCore), so the shared safety policy can guard the answer.
function intentOf(q, c) {
  const t = String(q || '').toLowerCase(); const amt = /\$?\s*(\d[\d,]*(?:\.\d+)?)/.test(t);
  if (/which (card|debt|loan).*(first|pay)|pay .*first|what.*(card|debt).*first/.test(t) && c.debts.length) return 'which';
  if (/extra|spare|left ?over|windfall|bonus|tax refund/.test(t) && amt) return 'windfall';
  if (/(save|savings).*(or|vs).*(pay|credit|debt)|(pay|debt).*(or).*(save)/.test(t)) return 'saveorpay';
  if (/debt.?free|how long.*(debt|pay)|when.*(paid off|debt)/.test(t)) return 'debtfree';
  if (/broke before payday|run out|always broke|no money/.test(t)) return 'broke';
  if (/retire|401|match|ira/.test(t)) return 'retire';
  if (/move|apartment|rent/.test(t)) return 'move';
  if (/business|startup|start a/.test(t)) return 'business';
  if (/credit score|utilization/.test(t)) return 'credit';
  if (/invest|stock|crypto|etf/.test(t)) return 'invest';
  return 'other';
}
const SAFETY = require('./safety');
function coach(q, c) { const intent = intentOf(q, c); return { ...SAFETY.guard(coachCore(q, c), intent, c), intent }; }
module.exports = { LESSONS, lessons, QUIZ, quizPublic, scoreQuiz, coach, coachCore, intentOf };
