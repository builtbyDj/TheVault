'use strict';
// Owner requirements REQ-DNA-1 (90-day Financial DNA Assessment) and REQ-DNA-2 (intelligent intake, profile auto-fill,
// credit intelligence), one row per requirement. Mock-up figures from the owner's messages are illustrations only.
const { R } = require('./data-core');
const D1 = 'Owner REQ-DNA-1: 90-day Financial DNA Assessment', D2 = 'Owner REQ-DNA-2: intelligent intake and profile auto-fill';
const d = (src, id, ref, title, detail, existing, phase, via, status = 'NOT BUILT', accept = 'See build item', evidence = 'none yet') => R(id, src, ref, title, detail, existing, '', String(phase), status, accept, evidence, via);

const steps = [
  ['01', 'Financial discovery: who the person is, their work and what they want', 'disc_* form', 2, 'P2-11'],
  ['02', '90-day intake of checking, savings, card and loan statements; 3 months recommended, not required; one month gives a lower-confidence assessment', 'Add a month', 1, 'P1-12'],
  ['03', 'Reconciliation: accounts, transfers, income, expenses, missing information', 'accounts, transfers, questions', 1, 'P1-12'],
  ['04', 'Spending intelligence: patterns, recurring expenses, frequency, habits', 'intel.spendingPatterns', 1, 'P1-13'],
  ['05', 'Personal discovery interview with questions generated from what the statements show', 'questions.build', 2, 'P2-11'],
  ['06', 'Financial behaviour assessment: patterns, strengths, vulnerabilities', 'game.mri', 2, 'P2-09'],
  ['07', 'Root-cause diagnosis: why the person is struggling or not progressing', 'intel.pivots', 2, 'P2-10'],
  ['08', 'Personalized roadmap: budget, debt strategy, goals, calendar, action plan', 'payday, debt, goals', 3, 'P3-16'],
  ['09', 'Continuous adaptation from new statements, conversations and confirmed life changes', 'pivotDetector', 4, 'P4-01'],
].map(([n, t, ex, ph, via]) => d(D1, 'DNA1-S' + n, 'onboarding step ' + n, t, t, ex, ph, via));
const flow = [
  d(D1, 'DNA1-S10', 'owner decision DEC-05', 'Assessment is the recommended entry point but skippable; straight to payday planning allowed', 'First run offers the assessment; a clear "skip to payday planning" path; reminder later.', 'Home onboarding checklist', 2, 'P2-09'),
  d(D1, 'DNA1-S11', 'owner message', 'First experience is an assessment, not a dashboard of empty categories', 'New users see the intake/assessment flow instead of empty widgets.', 'Home', 2, 'P2-09'),
];

const analyses = [
  ['01', 'Income intelligence: average income, pay frequency, stability', '1 month (stability 3)'], ['02', 'Spending frequency', '1 month'], ['03', 'Merchant intelligence: repeated spending places', '1 month'],
  ['04', 'Payday behaviour: how quickly money is spent after pay', '2 full pay periods'], ['05', 'Weekend behaviour', '1 month'], ['06', 'Debt dependency: credit, overdrafts, short-term borrowing', '1 month'],
  ['07', 'Convenience spending: delivery, dining, convenience purchases', '1 month'], ['08', 'Recurring expenses: bills, subscriptions, memberships', '2 occurrences'], ['09', 'Savings consistency', '3 months'],
  ['10', 'Savings reversals: savings withdrawn back to checking', '3 months'], ['11', 'Cash-flow timing: when the person runs short', '2 pay cycles'], ['12', 'Financial leakage: fees, unnecessary interest, small repeats', '1 month'],
  ['13', 'Expense volatility', '3 months'], ['14', 'Fixed-cost burden: obligations as a share of income', '1 month + bills'], ['15', 'Financial resilience: ability to absorb an unexpected expense', 'balances + 1 month'],
  ['16', 'Debt cycling: balances rising again after repayment', '3+ months of card statements'], ['17', 'Lifestyle inflation (and annual expenses)', '6-12+ months; otherwise "not enough history"'], ['18', 'Account behaviour: how money moves between accounts', '1 month, 2+ accounts'],
].map(([n, t, h]) => d(D1, 'DNA1-A' + n, '§2 analyses', t, `${t}. Minimum history before shown: ${h}. Below it the result says "not enough history yet".`, n === '08' ? 'engine.detectRecurring' : n === '04' ? 'intel.spendingPatterns (payday timing)' : n === '07' ? 'spendingPatterns convenienceMonthly' : n === '18' ? 'transfers.detect' : 'partial pieces or none', 1, 'P1-13', ['04', '07', '08', '18'].includes(n) ? 'PARTIAL' : 'NOT BUILT', 'Gated by history; evidence shown'));

const profiles = [
  ['01', 'Impulsive Spender', 'Intentional Spending Journey', 'Frequent unplanned purchases', 'Cooling-off periods and affordability checks'],
  ['02', 'Financial Survivor', 'Building Financial Stability', 'Most income goes to necessities', 'Recovery Mode, assistance discovery, income planning'],
  ['03', 'Debt Cycler', 'Breaking the Debt Cycle', 'Pays down cards and borrows again', 'Debt prevention, cash buffers, borrowing awareness'],
  ['04', 'Lifestyle Expander', 'Balancing Income and Lifestyle', 'Spending rises with income', 'Raise allocation and lifestyle-inflation monitoring'],
  ['05', 'Financial Avoider', 'Building Financial Confidence', 'Avoids reviewing bills and balances (self-reported only)', 'Simple action plans and supportive reminders'],
  ['06', 'Ambitious Builder', 'Ambitious Builder', 'Big career/business/lifestyle goals without a coordinated funding plan', 'Goal Architect, business simulations, income planning'],
  ['07', 'Security Seeker', 'Security Seeker', 'Prioritizes safety and emergency preparation', 'Reserve optimization and stress testing'],
  ['08', 'Intentional Planner', 'Intentional Planner', 'Plans expenses, keeps savings, works toward goals', 'Long-term wealth building and optimization'],
  ['09', 'Financial Beginner', 'Financial Explorer', 'Limited experience with financial products', 'Personalized literacy and guided decisions'],
  ['10', 'Cash-Flow Struggler', 'Cash-Flow Optimizer', 'Earns enough overall but struggles with timing', 'Dated cash forecasting and paycheck reservations'],
].map(([n, orig, shown, pat, iv]) => d(D1, 'DNA1-P' + n, '§3 behaviour profile', `Profile shown as "${shown}" (internal: ${orig})`, `Pattern: ${pat}. Intervention: ${iv}. Several profiles can apply and change over time; evidence, strengths and recommended actions shown; user can dispute; never a psychological diagnosis or character judgment.`, '-', 2, 'P2-09', 'NOT BUILT', 'Triggered only by its stated evidence; display name used on screen'));

const mri = [
  ['01', 'Income stability'], ['02', 'Cash-flow management'], ['03', 'Debt management'], ['04', 'Emergency preparedness'], ['05', 'Spending consistency'],
  ['06', 'Savings consistency'], ['07', 'Financial knowledge (from quiz and conversations only)'], ['08', 'Goal readiness'], ['09', 'Credit score: "Not provided" unless supplied'],
].map(([n, t]) => d(D1, 'DNA1-M' + n, '§6 Financial MRI', 'MRI dimension: ' + t, `${t}. Published formula, supporting evidence, "unknown" when data is insufficient; no single overall score; never penalizes low income itself. Illustrative scores in the owner's mock-up (85, 42, 31...) are not defaults.`, 'game.mri (basic)', 2, 'P2-09', 'PARTIAL', 'Formula shown; unknown state; income-neutral', 'existing basic MRI'));

const rc = [
  d(D1, 'DNA1-RC1', '§7 root cause', 'Root cause before prescription', 'Rank primary causes by urgency, impact and feasibility; Person A ($3,200 income, $3,400 necessities) = structural shortage; Person B ($3,200, $2,000 necessities) = discretionary; no one-size 50/30/20.', 'intel.pivots', 2, 'P2-10', 'NOT BUILT', 'A and B fixtures classified correctly'),
];
const amb = ['Career: what you do and want to earn', 'Housing: satisfied with where you live?', 'Transportation: keep or upgrade the vehicle?', 'Debt: when do you want to be debt-free?', 'Business: planning to start one?', 'Family: supporting anyone financially?', 'Pets: recurring and annual costs to prepare for', 'Lifestyle: experiences or purchases that matter', 'Retirement: age for more financial freedom', 'Financial behaviour: habits to change', 'Non-negotiables: expenses you will not eliminate']
  .map((t, i) => d(D1, 'DNA1-Q' + String(i + 1).padStart(2, '0'), '§8 ambitions interview', 'Ambition question: ' + t, t + '. Answers feed the Living Financial Profile, Life Simulator, Goal Architect and Pivot Engine.', i === 10 ? 'disc_protected (never-cut)' : 'disc_goals (free text)', 2, 'P2-11', i === 10 ? 'PARTIAL' : 'NOT BUILT'));
const later = [
  d(D1, 'DNA1-T1', '§9 transformation plan', '6-month, 1-year and 2-year transformation plan', 'Built from the assessment; projections include interest, income, expenses and competing goals; shows what is possible now and what must change. The illustrative chart is not a forecast.', 'transform.project', 3, 'P3-16', 'PARTIAL', 'See build item', 'baseline projections exist'),
  ...['Compare spending with the baseline', 'Detect improvement or regression', 'Update confirmed information', 'Reassess priorities', 'Recalculate payoff dates', 'Track and adjust goal timelines', 'Assess what the person has learned', 'Determine whether interventions helped']
    .map((t, i) => d(D1, 'DNA1-N' + (i + 1), '§10 each new month', 'Monthly reassessment: ' + t, t + '.', i === 4 ? 'debt engine' : '/api/report/monthly (basic)', 6, 'P6-03', i === 4 ? 'PARTIAL' : 'NOT BUILT')),
  ...['Am I making better financial decisions than three months ago?', 'Am I becoming less dependent on credit?', 'Have my spending habits actually changed?', 'Is my income growing faster than my expenses?', 'Am I getting closer to the lifestyle I want?', 'Is the strategy I\'m following actually working?']
    .map((t, i) => d(D1, 'DNA1-W' + (i + 1), '§10 questions answered', 'Answer from data: ' + t, t + ' Answered from verified data only, with "not enough history" when needed.', '-', 6, 'P6-03')),
];
const extras1 = [
  ['01', 'Financial Autobiography: timeline of major decisions and life changes', 'P6-02'], ['02', 'Financial Habit Fingerprint: recurring spending and saving patterns', 'P2-09'],
  ['03', 'Financial Intervention Engine: test personalized strategies to improve behaviour', 'P2-12'], ['04', 'Financial Data Confidence: completeness and age of the assessment', 'P1-12'],
  ['05', 'Financial Blind Spot Interview: obligations missing from statements', 'P2-11'], ['06', 'Financial Relapse Detection: renewed debt, overdrafts or abandoned goals', 'P6-03'],
  ['07', 'Financial Strength Identification: successful habits worth keeping', 'P2-09'], ['08', 'Financial Milestone History: verified improvements', 'P6-01'],
  ['09', 'Monthly Financial Performance Review: what changed, why, what to adjust', 'P6-03'], ['10', 'Personal Financial Operating Manual: continuously updated guide to the person\'s own situation', 'P6-03'],
].map(([n, t, via]) => d(D1, 'DNA1-X' + n, '§11 additional features', t.split(':')[0], t, '-', Number(via[1]), via));

const docs = [
  ['01', 'Three months of checking statements', 'income, spending, bills, merchants, overdrafts, recurring expenses', 'DONE', 'statement.js, csv.js', 'P1-12'],
  ['02', 'Savings statements', 'current savings, deposits, withdrawals, savings habits', 'PARTIAL', 'statement.js (ledger only)', 'P1-13'],
  ['03', 'Credit score screenshots', 'score, scoring model if available, bureau, date', 'NOT BUILT', '-', 'P2-08'],
  ['04', 'Credit reports', 'open accounts, collections, inquiries, payment history, reported balances', 'NOT BUILT', '-', 'P2-08'],
  ['05', 'Credit card statements', 'current debt, limits, APR, minimums, due dates, fees', 'DONE', 'card.js, extract.js (synthetic layouts only)', 'P6-09'],
  ['06', 'Student loan statements', 'balances, rates, repayment terms, servicer', 'NOT BUILT', '-', 'P2-08'],
  ['07', 'Auto loan statements', 'balance, payment, APR, remaining term', 'NOT BUILT', '-', 'P2-08'],
  ['08', 'Paystubs', 'gross, take-home, taxes, benefits, retirement deductions', 'PARTIAL', 'extract.js (gross/net/date)', 'P2-08'],
  ['09', 'Lease agreements', 'rent, expiration, fees, renewal terms', 'NOT BUILT', '-', 'P2-08'],
  ['10', 'Insurance documents', 'premiums, deductibles, coverage, renewal dates', 'NOT BUILT', '-', 'P2-08'],
  ['11', 'Retirement statements', 'balances, contributions, allocations', 'NOT BUILT', '-', 'P2-08'],
  ['12', 'Screenshots of financial apps', 'visible information, subject to confirmation', 'PARTIAL', 'browser OCR + parsers', 'P2-08'],
  ['13', 'Job offer letters', 'proposed salary, start date, benefits', 'NOT BUILT', '-', 'P2-08'],
  ['14', 'Utility bills', 'amount, frequency, due dates', 'NOT BUILT', '-', 'P2-08'],
].map(([n, t, x, st, ex, via]) => d(D2, 'DNA2-D' + n, '§1 document type', 'Read ' + t, `${t}: extract ${x}; organize into the existing profile sections.`, ex, Number(via[1]), via, st, 'Synthetic fixture per type; values marked source-verified', st === 'DONE' ? 'npm test (synthetic)' : 'none yet'));
const intake = [
  ['U1', 'Accept multiple files at once and organize them into profile sections', 'P1-10', 1, 'PARTIAL'],
  ['U2', 'Upload screen lists recommended documents (3 months of bank statements, current credit score, card statements, current paystub, loan statements, savings and retirement optional) with what was received and what is still needed', 'P1-10', 1, 'NOT BUILT'],
  ['U3', 'Profile completeness % (formula shown; not a score of the person)', 'P2-07', 2, 'PARTIAL'],
  ['U4', '"Here\'s what we\'ve learned" review: reported credit score with source and items needing confirmation, monthly take-home, card debt, total debt, fixed obligations, emergency savings, average spending, per-card balance/limit/utilization and overall utilization; confirm before use', 'P2-07', 2, 'NOT BUILT'],
  ['U5', 'Coach asks only what is missing (e.g. auto lender payments seen but no balance: ask for the statement; if later, mark missing, never estimate without evidence); then asks about the top three goals and compares timelines', 'P2-11', 2, 'NOT BUILT'],
  ['U6', 'Value statuses: source verified, user confirmed, estimated, missing, conflicting, outdated', 'P2-07', 2, 'PARTIAL'],
  ['U7', 'Distinguish statement balance vs current balance, card payment vs purchase, credit score vs credit report', 'P2-07', 2, 'PARTIAL'],
  ['U8', 'An older statement never overwrites newer confirmed information', 'P1-11', 1, 'PARTIAL'],
  ['U9', 'Architecture: upload evidence, extraction, verification and reconciliation, auto-fill, DNA assessment, interview, roadmap, activate engines, continuous intelligence', 'P2-07', 2, 'NOT BUILT'],
].map(([n, t, via, ph, st]) => d(D2, 'DNA2-' + n, '§2-7 intake', t.slice(0, 90), t, n === 'U8' ? 'Phase 0 cardbal' : n === 'U6' ? 'verified/estimated/missing' : '-', ph, via, st));
const credit = ['Individual and overall credit utilization', 'Credit card payoff sequencing', 'Statement closing dates and payment deadlines', 'Late payment history', 'Collections and potential reporting errors', 'Credit rebuilding strategies', 'Credit inquiries and account age', 'Debt cycling prevention', 'Tracking actual credit score changes over time (recorded history only; never a predicted increase)']
  .map((t, i) => d(D2, 'DNA2-C' + (i + 1), '§5 credit intelligence', t, t + '. Score is part of the Living Financial Profile with its own history and improvement plan; actions that may help are shown, never a guaranteed score change. Example: $1,750 revolving on $2,000 limits = 87.5% utilization; $1,150 reduction reaches 30% (illustration).', i === 0 ? 'engine.utilization' : i === 5 ? 'intel.letter' : '-', 2, 'P2-02', i === 0 || i === 5 ? 'PARTIAL' : 'NOT BUILT', i === 0 ? '$1,750 / $2,000 = 87.5%; to 30% needs $1,150' : 'See build item'));
const feats2 = [
  ['01', 'Smart Document Inbox: identify document types automatically', 'P1-10'], ['02', 'Financial Profile Auto-Fill: no unnecessary manual entry', 'P2-07'],
  ['03', 'Missing Information Detector: exactly which documents or answers are needed', 'P2-07'], ['04', 'Document Conflict Detector: contradictory information', 'P1-11'],
  ['05', 'Credit Score History from confirmed sources', 'P2-02'], ['06', 'Financial DNA Assessment', 'P2-09'], ['07', 'Intelligent Onboarding Interview from uploaded evidence', 'P2-11'],
  ['08', 'Monthly Financial Checkup against previous months', 'P6-03'], ['09', 'Financial Profile Freshness: what needs updating', 'P2-07'], ['10', 'Document-to-Action Engine: uploaded information becomes proposed actions', 'P3-15'],
].map(([n, t, via]) => d(D2, 'DNA2-F' + n, '§8 additional features', t.split(':')[0], t, '-', Number(via[1]), via));
const place = d(D2, 'DNA2-PH', '§9 phase placement (owner decision)', 'Phase placement', 'Phase 1: ingestion, reconciliation, forecasting. Phase 2: auto-fill, credit intelligence, DNA assessment, discovery. Phase 3: simulations and goals use the profile. Phase 4: adaptation and reminders. Phase 5: conversational coach. Phase 6: measure transformation.', 'spec', 0, 'phase order', 'DONE', '-', 'this spec');

module.exports = [...steps, ...flow, ...analyses, ...profiles, ...mri, ...rc, ...amb, ...later, ...extras1, ...docs, ...intake, ...credit, ...feats2, place];
