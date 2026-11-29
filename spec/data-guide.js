'use strict';
// Requirements from The Vault Complete Build Guide (version 3), the multi-account specification and the earlier owner
// requests, as recorded in the guide and the independent audit. Personal figures from the guide are deliberately left out.
const { R } = require('./data-core');
const G = 'Complete Build Guide v3';
const g = (id, ref, title, detail, existing, phase, status, via, accept = 'See build item', evidence = '-') => R(id, G, ref, title, detail, existing, '', phase, status, accept, evidence, via);

const systems = [
  ['01', 'Document ingestion + unified profile', 'Upload screenshots, pay stubs, bank, card statements, credit reports, utility/loan/collection/investment/insurance/subscription bills; extract income, expenses, balances, APRs, due dates; one profile; flag missing/conflicting; user corrects anything; remember everything; verified/estimated/missing; never connect to a bank.', 'statement.js, csv.js, card.js, extract.js, brain.js', 'PARTIAL', 'P1-10, P1-11, P2-07, P2-08'],
  ['02', 'Discovery interview', 'Conversational, progressive discovery (today a form): employment, stability, pay frequency, goals, triggers, struggles, lifestyle, never-cut items; answers should change the math, not only be stored.', 'disc_* profile fields', 'PARTIAL', 'P2-05, P2-11'],
  ['03', 'Seven-day spending intelligence', 'Spending study over the first week including daily receipt/screenshot uploads; impulse detection labelled "possible".', 'engine.sevenDayAssessment, intel.spendingPatterns', 'PARTIAL', 'P1-10, P1-13'],
  ['04', 'Personalized budget', 'Budget from real history with a monthly budget-vs-actual tracker (not only per paycheck); shortfall detection.', '/api/budget, payday plans', 'PARTIAL', 'P1-09'],
  ['05', 'Payday budgeting', 'A separate budget every paycheck, any frequency, bills reserved across paychecks, planned vs actual, Payday Mode button.', 'payday.js', 'DONE', ''],
  ['06', 'Debt elimination', 'Avalanche, snowball, hybrid, cash-flow, promo, custom; simulator; never skip minimums; ask instead of inventing APR; integrated with payday; user approves; never pays anything; balance-transfer screen.', 'debt.js', 'PARTIAL', 'P1-19, P2-01'],
  ['07', 'Credit improvement', 'Utilization, closing-day timing, letters, credit report analysis, score tracking, personalized score-raising sequence.', 'engine.utilization, intel.letter', 'PARTIAL', 'P2-02'],
  ['08', 'Savings and loophole discovery', 'Legitimate savings programs and opportunities, each with source and date checked; live research where possible.', 'intel.savingsDiscovery (static)', 'PARTIAL', 'GD-ACC-12'],
  ['09', 'Income growth', 'Realistic income strategies beyond what-ifs.', 'runScenario raise/second_job', 'PARTIAL', 'P2-12'],
  ['10', 'Multiple income streams', 'Track employment, freelance and business income; invoices with an entry screen.', 'income_entries, invoices', 'PARTIAL', 'P1-19, P2-12'],
  ['11', 'Emergency fund', '1/3/6-month targets by income stability; starter fund ladder.', 'engine.emergencyFund', 'DONE', ''],
  ['12', 'Goals', 'Goals with needed-per-month and completion dates.', 'goals, intel.goalPlan', 'DONE', 'P3-12'],
  ['13', 'Investing education', 'Readiness and education; no advice by design.', 'intel.investingReadiness', 'PARTIAL', 'P2-13, P2-17'],
  ['14', 'Monitoring', 'Proactive alerts beyond in-app and calendar export (push/email).', 'briefing, calendar.ics', 'PARTIAL', 'P4-06, P4-07'],
  ['15', 'Pivot detection', 'Detect when plans must change.', 'engine.pivotDetector, intel.pivots', 'DONE', 'P4-01'],
  ['16', 'Progress intelligence', 'Baseline vs now, including credit tracking.', 'transform.successMetrics', 'PARTIAL', 'P2-02, P6-01'],
  ['17', 'Scenario / decision simulator', 'What-if and decision simulation.', 'intel.runScenario', 'DONE', 'P3-01'],
  ['18', 'Bill negotiation', 'Scripts and tracking; provider comparison.', 'intel.negotiationScript', 'PARTIAL', 'FLI-9.15'],
  ['19', 'Deadlines and documents', 'Deadlines with alert delivery; document manager.', 'deadlines, documents', 'PARTIAL', 'P4-04, P4-07'],
  ['20', 'Security and privacy', 'Encryption at rest, isolation, deletion, export; MFA and HTTPS before any hosting with a server.', 'browser encryption; server off', 'PARTIAL', 'RULE-06, DEC-02'],
].map(([n, t, d, ex, st, via]) => g('GD-SYS-' + n, 'file 13, system ' + Number(n), t, d, ex, via ? 'per via' : '0', st, via));

const accept = [
  ['01', 'Create an account', 'DONE', ''], ['02', 'Upload financial documents', 'PARTIAL', 'P1-10, P2-08'], ['03', 'Extract financial information', 'PARTIAL', 'P2-08'],
  ['04', 'Verify and correct extracted information', 'PARTIAL', 'P2-07'], ['05', 'Unified financial profile', 'DONE', 'P2-03'], ['06', 'Personalized discovery', 'PARTIAL', 'P2-11'],
  ['07', 'Seven-day spending assessment', 'PARTIAL', 'P1-13'], ['08', 'Personalized budget', 'PARTIAL', 'P1-09'], ['09', 'Paycheck-level allocations', 'DONE', ''],
  ['10', 'Correct debt projections', 'PARTIAL', 'P2-01'], ['11', 'Credit intelligence finds legitimate opportunities', 'PARTIAL', 'P2-02'],
  ['12', 'Opportunity engine researches savings (sourced, dated; live research needs a network adapter)', 'NEEDS OWNER/INFRA', 'RULE-18'],
  ['13', 'Income engine generates realistic strategies (job/business search needs external data)', 'PARTIAL', 'P2-12'],
  ['14', 'Track multiple income streams', 'PARTIAL', 'P2-12'], ['15', 'Emergency fund projections', 'DONE', ''], ['16', 'Goals tracked', 'DONE', ''],
  ['17', 'Plans adapt when information changes', 'DONE', 'P4-01'], ['18', 'Proactive reminders and reports', 'PARTIAL', 'P4-06, P4-07'],
  ['19', 'Delete documents and personal data', 'DONE', ''], ['20', 'No bank access or transaction execution', 'DONE', 'RULE-01'],
].map(([n, t, st, via]) => g('GD-ACC-' + n, 'file 13, master spec §20 item ' + Number(n), t, t, '-', '-', st, via));

const cards = [
  ['1.1', 'Help me budget my money', 'DONE', ''], ['1.2', 'Here are all my bills', 'DONE', ''], ['1.3', 'Review my spending habits from bank statements', 'PARTIAL', 'P1-13, P2-09'],
  ['1.4', 'My age (used by retirement and investing logic)', 'NOT BUILT', 'P2-03'], ['1.5', 'Debit cards tracked', 'DONE', 'Phase 0 alias_of'], ['1.6', 'My credit (score/report entry and tracking)', 'PARTIAL', 'P2-02'],
  ['1.7', 'Credit cards', 'DONE', ''], ['1.8', 'Sinking funds', 'DONE', 'Phase 0 set-asides'], ['1.9', 'Create ideal emergency fund', 'DONE', ''],
  ['2.1', 'Budget sheets for each sinking fund (printable/exportable)', 'NOT BUILT', 'P1-18'], ['2.2', 'Get all retirement funds from previous jobs', 'NOT BUILT', 'P2-15'], ['2.3', 'Loan snowball based on my finances', 'DONE', ''],
  ['3.1', 'Ideal investment plan: when to start', 'PARTIAL', 'P2-17'], ['3.2', 'Strategic steps: how to start, amounts per paycheck', 'NOT BUILT', 'P2-17'],
  ['3.3', 'How much and when to pay each credit card (incl. closing-day timing)', 'PARTIAL', 'P2-02'], ['3.4', 'Entrepreneur mode: taxes by state and amount', 'NOT BUILT', 'P2-16'],
  ['4.1', 'Chrome extension reading bank/Credit Karma pages', 'NEEDS OWNER/INFRA', 'owner chose import route'], ['4.2', 'Import all info into the website', 'PARTIAL', 'P1-10, P2-08'], ['4.3', 'How to raise credit score (personalized sequence, tracking)', 'PARTIAL', 'P2-02'],
  ['5.1', 'Core brain: federal and each state\'s tax laws', 'NOT BUILT', 'P2-13, P2-16'], ['5.2', '401(k)', 'PARTIAL', 'P2-13'], ['5.3', 'Roth IRA', 'PARTIAL', 'P2-13'], ['5.4', 'HYSA', 'PARTIAL', 'P2-13'],
  ['5.5', 'Insurance', 'PARTIAL', 'P2-13'], ['5.6', 'Stocks, bonds, mutual funds', 'NOT BUILT', 'P2-13'], ['5.7', 'ETFs', 'PARTIAL', 'P2-13'], ['5.8', 'REITs', 'NOT BUILT', 'P2-13'],
].map(([n, t, st, via]) => g('GD-CARD-' + n, 'file 15, handwritten card ' + n.split('.')[0], t, t, '-', '-', st, via));

const forgot = [
  ['01', 'Council / AI Advisor reachable (reasoning across six specialist perspectives with a Conductor)', 'CONTAINED', 'P5-01'],
  ['02', 'Anchor MVP: Financial MRI six rings (Emergency Fund, Cash Flow, Savings Rate, Spending Consistency, Retirement Progress, Complexity; credit "Unknown" until real data)', 'PARTIAL', 'P2-09'],
  ['03', 'Financial Weather daily awareness line', 'DONE', 'EX-10'], ['04', 'Life Simulator as flagship ("I\'m having a baby" tradeoffs)', 'PARTIAL', 'P3-01, P3-11'],
  ['05', 'Financial Brain of 12 specialist modules with an orchestrator that cross-checks conflicts (spec §16)', 'PARTIAL', 'P5-01'],
  ['06', 'Every time-sensitive recommendation shows source and date checked', 'PARTIAL', 'RULE-18'],
  ['07', 'Financial Action Center on Home and an Income Center screen (spec §17)', 'NOT BUILT', 'P1-09'], ['08', 'Conversational progressive discovery', 'PARTIAL', 'P2-11'],
  ['09', 'Seven-day receipt uploads and CSV import', 'PARTIAL', 'P1-10'], ['10', 'Credit report upload and analysis; screenshots/OCR', 'PARTIAL', 'P2-08'],
  ['11', 'Invoice screen and balance-transfer screen', 'NOT BUILT', 'P1-19'], ['12', 'Data-use consent log and retention-policy screen', 'PARTIAL', 'P5-07'],
].map(([n, t, st, via]) => g('GD-FORGOT-' + n, 'file 13 "forgot" list', t, t, '-', '-', st, via));

const proto = [
  ['01', 'Money-flow diagram of where income goes', 'P1-18'], ['02', 'Subscriptions calendar', 'P4-04'], ['03', 'Lost-401(k) guided checklist', 'P2-15'],
  ['04', 'Council with six perspectives answering a life change', 'P5-01'], ['05', 'Image/PDF document reading', 'P2-08'],
].map(([n, t, via]) => g('GD-PROTO-' + n, 'file 16, vault-app.jsx prototype (simulated)', t, 'Exists only as a simulated prototype screen; bring it in wired to real numbers.', 'earlier-deliverables/vault-app.jsx', '-', 'NOT BUILT', via));

const shots = [
  ['01', 'Personalized budget you can download as a spreadsheet', 'P1-18'], ['02', 'Allocation flow, category budgets with progress, subscription cancel list, chat about spending', 'P1-09, P1-18'],
  ['03', 'Debt dashboard with falling balance chart and credit-factors view (utilization, payment history, derogatory marks, credit age, total accounts, hard inquiries) with score chart', 'P2-02'],
  ['04', 'Everyday account feel on Home', 'EX-12'],
].map(([n, t, via]) => g('GD-SHOT-' + n, 'file 15, reference screenshots', t, t, '-', '-', n === '04' ? 'DONE' : 'NOT BUILT', via));

const other = [
  g('GD-OTHER-01', 'file 12', 'Validation before heavy spending with kill criteria', 'Legal, user, technical (extraction accuracy), economic (cost per user) and market validation.', '-', '6', 'NEEDS OWNER/INFRA', 'P6-06'),
  g('GD-OTHER-02', 'file 12', 'Freemium: Free + $12 Premium', 'Monetization without paywalling safety.', '-', '6', 'NEEDS OWNER/INFRA', 'P6-12'),
  g('GD-OTHER-03', 'file 10', 'Compliance counsel review before public launch', 'Not a licensed advisor; disclaimers throughout.', 'disclaimers', '6', 'NEEDS OWNER/INFRA', 'P6-06, DEC-08'),
  g('GD-OTHER-04', 'file 12 roadmap', 'Email reminders; mobile app; MFA for any hosted server', 'Short/medium roadmap items.', '-', '4', 'NOT BUILT', 'P4-07, DEC-02'),
  g('GD-OTHER-05', 'file 03', 'Shortfall honesty: lead with "close the monthly gap" instead of inventing a surplus', 'Home leads with the gap when obligations exceed income.', 'nextBestMove', '0', 'DONE', ''),
  g('GD-OTHER-06', 'file 04', 'Payday: type the actual amount that arrived; plan rescales with bills and minimums protected', 'Planned vs actual per paycheck.', '/api/payday/adjust, confirm', '0', 'DONE', ''),
  g('GD-OTHER-07', 'master spec edge case', 'Run the $2,000 income vs $2,500 obligations case exactly', 'The guide notes it was never run as specified.', 'personas.test.js (2,000 vs 2,350)', '1', 'NOT BUILT', 'P1-07', 'Fixture: $2,000 vs $2,500 shows a $500 shortfall and recovery steps'),
];

const A = 'Multi-account specification / owner requests (as recorded by the audit)';
const orig = [
  ['R-MA-1', 'Accounts model; per-account import, dedupe and reconcile', 'DONE', 'T02, T03, e2e'], ['R-MA-2', 'Transfer detection: never double-pair, ask when unsure', 'DONE', 'phase0 #4, T04'],
  ['R-MA-3', 'Debt payments linked to debts and not counted as spending', 'DONE', 'phase0 #5, T05'], ['R-MA-4', 'Paid-from accounts and per-account payday plan with moves', 'DONE', 'T06, T07, e2e'],
  ['R-MA-5', 'Clarifying-question engine', 'DONE', 'questions.build (13 types)'], ['R-MA-6', 'Last 4 only, masking', 'DONE', 'S03'], ['R-MA-7', 'Combined and per-account totals agree', 'DONE', 'e2e'],
  ['R-MA-8', 'Single-file end-to-end test', 'DONE', 'npm run test:e2e 13/13'], ['R-V3-1', 'Any-bank statements + CSV', 'PARTIAL', 'synthetic layouts only (P6-09)'],
  ['R-V3-2', 'Guided Add a month', 'DONE', 'e2e'], ['R-V3-3', 'Subscription review feeding payday', 'DONE', 'v3-api tests'], ['R-V3-4', 'Category rename/merge + remembered rules', 'DONE', 'v3-api tests'],
  ['R-V3-5', 'Category budgets, trends and spike notes', 'DONE', 'v3-api tests'], ['R-V3-6', 'Giving % line in payday plan', 'DONE', 'properties'], ['R-V3-7', 'Standalone HTML export', 'DONE', 'browser-singlefile'],
  ['R-HR-1', 'No bank connections or credentials; never moves money', 'DONE', 'RULE-01'], ['R-HR-2', 'Deterministic code does all math', 'DONE', 'AI off (RULE-13)'],
  ['R-HR-3', 'Never invent a number, APR or balance', 'DONE', 'R-01 life-sim defaults removed (P3-11), R-02 tax default removed (P2-14)'], ['R-HR-4', 'User approves every plan', 'DONE', 'phase0 #16'],
  ['R-HR-5', 'Encrypted storage stays encrypted', 'CONTAINED', 'server mode off (DEC-02)'], ['R-HR-6', 'Disclaimers stay', 'DONE', 'screens'],
  ['R-G-1', 'Gamification rewards real progress, never spending/borrowing', 'DONE', 'phase0 #12'], ['R-G-2', '31 pig avatars selectable and persist', 'DONE', 'browser runs'],
  ['R-G-3', 'Unique profile names on a device (incl. restore)', 'DONE', 'P3 #26 test'], ['R-G-4', 'No emojis', 'DONE', 'text scan'], ['R-G-5', 'Black and white theme (WCAG AA)', 'DONE', 'p0-ui contrast 0'],
].map(([id, t, st, ev]) => R(id, A, 'audit §4 original requirements', t, t, '-', '', '0', st, 'Regression each phase', ev, st === 'PARTIAL' ? 'P2-14, P3-11' : ''));

module.exports = [...systems, ...accept, ...cards, ...forgot, ...proto, ...shots, ...other, ...orig];
