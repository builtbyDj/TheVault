'use strict';
// THE-VAULT-FINANCIAL-LIFE-INTELLIGENCE-ADDON.md, one row per detailed requirement (sections 1-14).
const { R } = require('./data-core');
const S = 'Financial Life Intelligence add-on';
const f = (id, ref, title, detail, existing, phase, via, accept = 'See build item', status = 'NOT BUILT', evidence = 'none yet') => R(id, S, ref, title, detail, existing, '', String(phase), status, accept, evidence, via);

const profile = [
  ['01', 'Age and occupation', 'Career and life-stage planning'], ['02', 'Salary and pay frequency', 'Paycheck allocation'], ['03', 'Career ambitions', 'Future income scenarios'],
  ['04', 'Current vehicle and loan', 'Vehicle upgrade planning'], ['05', 'Housing situation', 'Moving and homeownership planning'], ['06', 'Pets', 'Veterinary expenses, vaccinations and grooming'],
  ['07', 'Financial obligations', 'Upcoming expense forecasting'], ['08', 'Personal goals', 'Individual financial roadmaps'], ['09', 'Spending habits', 'Personalized behavioural interventions'],
  ['10', 'Lifestyle preferences', 'Sustainable budgeting'], ['11', 'Family responsibilities', 'Dependent and household expenses'], ['12', 'Risk tolerance', 'Contingency planning'], ['13', 'Desired lifestyle', 'Long-term affordability projections'],
].map(([n, t, use]) => f('FLI-1.' + n, '§1 table', 'Living profile: ' + t, `Learn "${t}" progressively; used for: ${use}.`, n === '02' ? 'pay_schedule, paycheck_amount' : n === '08' ? 'goals' : n === '09' ? 'spendingPatterns' : 'disc_* (partial) or none', 2, 'P2-03', 'Fact stored with provenance and used by the named engine', n === '02' || n === '08' ? 'PARTIAL' : 'NOT BUILT'));
const profileRules = [
  ['R1', 'Collect progressively via coach, documents and contextual questions; no lengthy survey before value', 'P2-05'],
  ['R2', 'Store only necessary, user-approved information; correction, removal and export', 'P2-06'],
  ['R3', 'Link profile facts to existing account, debt, bill and goal IDs', 'P2-04'],
  ['R4', 'Separate confirmed facts, estimates, preferences and hypothetical intentions; evidence and dates; an intention to buy a car is not a new loan', 'P2-04'],
  ['R5', 'Ask clarifying questions when information is missing or contradictory, using the existing question engine', 'P2-05'],
  ['R6', 'Never infer psychological causes from transactions alone', 'RULE-07'],
].map(([n, t, via]) => f('FLI-1.' + n, '§1 rules', t, t, 'questions.build, profile', 2, via));

const sim = [
  ['2.01', 'Simulator reachable from the coach and relevant screens; extends the existing Future/scenario engine', 'P3-01'],
  ['2.02', 'Accept screenshot, listing, document, link or plain description; ask for fields when OCR, URL retrieval or extraction is unavailable; review extracted terms; external content untrusted', 'P3-04'],
  ['2.03', 'Decision types: move, vehicle upgrade, career change, start a business, buy a house, plan a vacation', 'P3-05, P3-06, P3-07, P3-08, P3-09, P3-10'],
  ['2.04', 'Every simulation shows: current feasibility, required changes, earliest sustainable date or none in horizon, required savings, debt repayment impact, monthly and per-paycheck cash flow, risks, conservative/expected/optimistic, step-by-step plan, assumptions and missing facts, comparison with unchanged baseline, 6-month/1-year/2-year/longer horizons', 'P3-02'],
  ['2.05', 'Scenarios isolated from actual transactions and balances; approval converts to a goal or proposed plan, never a fictitious completed transaction', 'P3-03'],
  ['2.06', 'Shared scenario model: baseline snapshot/version, changed inputs, effective dates, one-time costs, recurring changes, uncertainty ranges, dependencies, results, approval status; recalculate on baseline change; flag stale; no double counting of transfers, debt payments, reserves or savings; no separate math in UI or AI', 'P3-01'],
].map(([n, t, via]) => f('FLI-' + n, '§2', t.split(';')[0], t, 'intel.runScenario, game.lifeSim', 3, via));

const apt = [
  ['3.01', 'A listing costing $140 more than current rent triggers full transition analysis, not just the rent difference'],
  ['3.02', 'Costs evaluated: deposits, application fees, overlapping leases, renters insurance, parking, utilities, commuting, furniture, lease termination, moving costs'],
  ['3.03', 'Effects on debt payments and savings shown'],
  ['3.04', 'Compare moving now vs waiting 3 or 6 months, lease renewal and user-selected dates'],
  ['3.05', 'Ask for missing terms; include deposit refund uncertainty; distinguish recurring vs one-time costs'],
  ['3.06', 'Fixture: take-home $3,200/month, rent $1,230 to $1,370, other obligations $1,700, moving $1,800: surplus $270 to $130, annual rent +$1,680, moving fund 7 months only if the whole surplus is saved with no other claims; result "possible on paper but financially vulnerable"'],
  ['3.07', 'No hard-coded universal cushion threshold; do not claim 7 months if other obligations consume the surplus'],
].map(([n, t]) => f('FLI-' + n, '§3 apartment', t.slice(0, 90), t, 'game.LIFE.move (defaults removed in Phase 3)', 3, 'P3-05', n === '3.06' ? '$270 / $130 / $1,680 / conditional 7 months' : 'See build item'));

const car = [
  ['4.01', 'Current vehicle: loan balance and dated payoff quote'], ['4.02', 'Trade-in: estimated or quoted value and positive/negative equity'],
  ['4.03', 'Desired vehicle: purchase price, taxes and fees'], ['4.04', 'Financing: APR, term, payment and total interest'],
  ['4.05', 'Ownership: insurance, fuel, maintenance and registration'], ['4.06', 'Income: take-home needed for sustainable ownership'],
  ['4.07', 'Existing debt: effect of reducing other debts first'], ['4.08', 'Savings: down payment and emergency reserves'], ['4.09', 'Timing: earliest sustainable purchase date'],
  ['4.10', 'Model keep current car, wait, pay down negative equity, trade in; compare total ownership cost and cash flow, not just the monthly payment'],
  ['4.11', 'Explain how rolled-in negative equity raises the new principal'], ['4.12', 'Ask for real quotes or label estimates; never imply loan approval'],
  ['4.13', 'If unaffordable today, a realistic 6-month/1-year/2-year/longer roadmap with required income, savings and debt changes; if no credible path exists, say so'],
  ['4.14', 'Example vehicles (2024 Volkswagen Taos, new Cadillac Escalade) are examples, never defaults'],
].map(([n, t]) => f('FLI-' + n, '§4 vehicle', t.slice(0, 90), t, 'game.LIFE.car, runScenario payoff_car_early', 3, 'P3-06'));

const pivot = [
  ['5.01', 'Capture proposed facts, effective dates and evidence; preview impact across all systems; confirm; apply profile update; regenerate a proposed plan for approval; never overwrite past actuals or enact unapproved allocations', 'P4-01'],
  ['5.02', 'Raise fixture: $54,000 to $75,000 gross; monthly $4,500 to $6,250; +$21,000 a year; +38.9%; net depends on taxes, benefits and deductions; request net or labelled estimate; confirm with the first paystub', 'P4-03'],
  ['5.03', 'Handle the gap between the last old and first new paycheck, partial pay periods, benefit changes and job-related costs', 'P4-03'],
  ['5.04', 'Reassess payoff dates, extra payments, emergency savings, housing, vehicle goals, retirement, allowances, savings deadlines, moving feasibility and lifestyle inflation', 'P4-02'],
  ...[['Raise/promotion', 'Allocate additional income'], ['Job loss', 'Financial survival/recovery mode'], ['Rent increase', 'Housing affordability'], ['Debt paid off', 'Redistribute freed payment without double allocation'], ['New loan', 'Obligations and cash flow'], ['Medical emergency', 'Cash reserves and recovery'], ['New subscription', 'Recurring expenses'], ['Relationship/separation', 'Household obligations'], ['Moving', 'Living expenses'], ['Starting a business', 'Additional risk and runway'], ['Unexpected expense', 'Recovery plan'], ['New savings goal', 'Prioritize competing contributions']]
    .map(([e, r], i) => [`5.${String(i + 10)}`, `Life change "${e}" triggers reassessment: ${r}`, 'P4-02']),
  ['5.30', 'One versioned change event and shared recalculation path with before/after explanations, affected goals, effective dates, approval and audit history; idempotent (confirming twice cannot duplicate income, payments or expenses); failed updates never partly commit', 'P4-01'],
].map(([n, t, via]) => f('FLI-' + n, '§5 pivot engine', t.slice(0, 90), t, 'engine.pivotDetector, intel.pivots', 4, via));

const cal = [
  ['6.01', 'Unified schedule extending bills, payday reservations, deadlines and reminders; learns from verified history and confirmed events'],
  ['6.02', 'Each entry: date, recurrence, estimated/confirmed amount, source, account, funding status, reminders, completion; linked to existing bills/goals so nothing is duplicated'],
  ['6.03', 'Reserve money across eligible paychecks before the expense arrives'],
  ['6.04', 'Supports dental, birthdays, holidays, license and passport renewals, tax deadlines, school, annual subscriptions, lease expirations, insurance renewals, pet vaccination and grooming, vehicle registration and maintenance'],
  ['6.05', 'Dates and costs are user-specific; never invent vaccination schedules or legal deadlines'],
  ['6.06', 'Irregular recurrence, changed and canceled events, leap years, month-end dates'],
  ['6.07', 'States: reserved, paid, overdue, unconfirmed; underfunding shows the gap and alternatives'],
  ['6.08', 'Illustrative calendar (rent, car insurance, dog vaccination, registration, grooming, maintenance) is illustration only'],
].map(([n, t]) => f('FLI-' + n, '§6 life calendar', t.slice(0, 90), t, 'payday SINKING, calendar.ics, deadlines', 4, 'P4-04'));

const rem = [
  ['7.01', 'Extend existing alerts and calendar export, not a parallel reminder system; reminders explain preparation and next action', 'P4-06'],
  ['7.02', 'Examples: car payment due in 3 days (check reserved amount from last confirmed balance); pet vaccination in 30 days (add to next two paycheck plans?); payday arrival check ("I received $1,800" leads to a recalculated plan to review); lease expires in 90 days (renew or move comparison)', 'P4-06'],
  ['7.03', 'User controls: channels, topics, timing, timezone, quiet hours, snooze, opt-out', 'P4-06'],
  ['7.04', 'Privacy-preserving by default: no sensitive amounts on lock screens; explicit opt-in for detail', 'P4-06'],
  ['7.05', 'A text reply is unverified until associated with the correct profile and confirmed; never claim a payment cleared or paycheck arrived without evidence; no bank access', 'P4-07'],
  ['7.06', 'Real SMS/email/push needs backend, provider, consent, verified contact, secure authentication, delivery status, retries, dedupe, opt-out and compliance review; verify webhook signatures, prevent replay, rate-limit; never send real messages in tests', 'P4-07'],
  ['7.07', 'Browser-only/offline version states background delivery is unavailable; in-app alerts and calendar export remain fallbacks', 'P4-06'],
].map(([n, t, via]) => f('FLI-' + n, '§7 reminders', t.slice(0, 90), t, 'briefing, weather, calendar.ics', 4, via, 'See build item', n === '7.06' ? 'NEEDS OWNER/INFRA' : 'NOT BUILT'));

const goals = [
  ['8.01', 'Reverse-engineer the desired lifestyle into a funded sequence, not five independent calculators', 'P3-12'],
  ['8.02', 'Target dates 6, 12, 24, 36 months and custom', 'P3-12'],
  ['8.03', 'Uses confirmed savings, interest, debt minimums, account availability, reserves, obligations, dependencies and priorities; shows feasible goals, delayed goals, per-paycheck contributions, required income or expense changes', 'P3-12'],
  ['8.04', 'Fixture: apartment $3,000, cards $5,000, emergency $3,000, vacation $1,500, vehicle $10,000 = $22,500; 12 months $1,875.00/month; 6 months $3,750; 24 months $937.50; 36 months $625 (straight-line, before interest)', 'P3-12'],
  ['8.05', 'Production uses the debt engine with interest and real repayment rules', 'P3-13'],
  ['8.06', 'Allocate each dollar once; a savings-bucket transfer is not income or savings unless reconciled; cents conserved', 'P3-13'],
  ['8.07', 'Funding gap and trade-offs shown when goals exceed surplus; never fund aspirations by hiding essential bills or minimums', 'P3-13'],
].map(([n, t, via]) => f('FLI-' + n, '§8 goal architect', t.slice(0, 90), t, 'goals, intel.goalPlan, buckets', 3, via));

const concepts = [
  ['01', 'Financial Time Machine', 'Compare outcomes in 6 months, 1 year or 5 years under different decisions', 'transform.project, HORIZONS', 'P3-01, P3-02', 'PARTIAL'],
  ['02', 'Cost of My Lifestyle', 'Calculate the income needed for the desired lifestyle', '-', 'P3-12', 'NOT BUILT'],
  ['03', 'Salary Target Calculator', 'Reverse-calculate income needed for obligations and goals; distinguish net from estimated gross; no invented tax rules', '-', 'P2-12, P2-14', 'NOT BUILT'],
  ['04', 'Financial Domino Effect', 'Show how one purchase changes several goals', '-', 'P3-12, P3-01', 'NOT BUILT'],
  ['05', 'Financial Memory', 'Remember editable, user-confirmed commitments, preferences and decisions', 'capsules', 'P5-04', 'NOT BUILT'],
  ['06', 'Opportunity Cost Calculator', 'What one purchase means for another goal', '-', 'P3-12', 'NOT BUILT'],
  ['07', 'Financial Stress Test', 'Simulate lost income, unexpected repairs and higher costs', 'LIFE job_loss/medical', 'P3-11, P1-04', 'PARTIAL'],
  ['08', 'Financial Recovery Planner', 'Rebuild after overspending or emergencies', 'shortfall lines, arrears', 'P1-07', 'PARTIAL'],
  ['09', 'Annual Expense Forecaster', 'Identify expensive months before they arrive', 'sinking lines', 'P4-05', 'PARTIAL'],
  ['10', 'Financial Blind Spot Detector', 'Ask about omitted expenses and obligations', 'questions.build', 'P2-11', 'NOT BUILT'],
  ['11', 'Purchase Cooling-Off System', 'Save purchase ideas and reassess after a chosen waiting period', '-', 'P1-08', 'NOT BUILT'],
  ['12', 'Personal Financial Inbox', 'Submit listings, bills, job offers, loan offers and purchase ideas for analysis; routes each item to a review workflow; preserves original evidence with privacy controls', 'upload', 'P1-10, P3-15', 'NOT BUILT'],
  ['13', 'Financial Decision Journal', 'Record decisions and evaluate actual outcomes later; predicted vs actual kept distinct', 'capsules', 'P6-02', 'NOT BUILT'],
  ['14', 'Cost of Waiting', 'Compare acting today versus delaying', '-', 'P3-02', 'NOT BUILT'],
  ['15', 'Financial Negotiation Coach', 'Prepare for salary, rent, insurance, APR and billing negotiations; drafts scripts and explains trade-offs; no unsupported promises or automatic outreach', 'intel.negotiationScript', 'P3-14', 'PARTIAL'],
].map(([n, t, d, ex, via, st]) => f('FLI-9.' + n, '§9 capability ' + Number(n), t, d + '. Built inside existing screens, not a new tab.', ex, via.startsWith('P1') ? 1 : via.startsWith('P2') ? 2 : via.startsWith('P4') ? 4 : via.startsWith('P5') ? 5 : via.startsWith('P6') ? 6 : 3, via, 'Concept-specific fixture', st, st === 'PARTIAL' ? 'existing component, not yet the full capability' : 'none yet'));

const arch = [
  ['10.01', 'Single canonical profile and ledger; existing engines stay authoritative for math', 'P1-01'],
  ['10.02', 'AI coach calls validated calculation functions and explains outputs with evidence, assumptions and unknowns', 'P5-02'],
  ['10.03', 'Deterministic features keep working locally and offline', 'RULE-10'],
  ['10.04', 'Optional external AI: disclose data leaving the device, minimize/redact, server-side keys, no-AI fallback', 'P5-05'],
  ['10.05', 'Unsupported requests labelled instead of answered with fabricated numbers; structured tool outputs with schema validation', 'P5-03'],
  ['10.06', 'Coach proposes changes but cannot bypass review or perform transactions', 'P5-06'],
  ['10.07', 'Source/version IDs on every projection and recommendation', 'P1-01'],
  ['10.08', 'End-to-end flow: profile, engines, simulator and goals, calendar and payday, pivots, proposed plan, approval, reminders and confirmation, reconciliation and outcomes, back to profile; a confirmed raise flows through every system; no simulation silently becomes history', 'P4-01'],
].map(([n, t, via]) => f('FLI-' + n, '§10 architecture', t.slice(0, 90), t, '-', via.startsWith('P5') ? 5 : via.startsWith('P4') ? 4 : 1, via));

const prio = [
  ['11.01', 'Delivery priority order: Living Profile, Simulator, Pivot Engine, Goal Architect, Calendar, Reminders, Inbox, Coach, Memory, Outcomes, respecting dependencies (profile and ledger correctness first)', 'phase order'],
  ['11.02', 'Measure verified debt principal reduction, emergency savings, fewer missed bills and overdrafts, cash-flow stability, goal progress and decision outcomes; no engagement-only metrics', 'P6-01'],
  ['12.01', 'Identity: "The Vault - Financial Intelligence for the Life You Want"; central question; habit "Let me run this through The Vault first"; optional marketing lines', 'P6-08'],
  ['14.01', 'Integration map before coding; implement in dependency order; minimize new dependencies; document backend infrastructure and costs', 'this spec'],
  ['14.02', 'Completion report: changed files and migrations, per-feature status with code evidence, baseline and final tests incl. failures, independent expected-vs-actual calculations, delivery forms, real vs mocked integrations, privacy changes, limitations, rollback, updated in-app guide; map every requirement of §1-12', 'P6-07'],
].map(([n, t, via]) => f('FLI-' + n, '§' + n.split('.')[0], t.slice(0, 90), t, '-', 6, via, 'See build item', ['12.01', '14.01', '11.01'].includes(n) ? 'DONE' : 'NOT BUILT', n === '14.01' ? 'spec/ (this file set)' : n === '12.01' ? 'branding' : n === '11.01' ? 'Delivered in dependency order: ledger and profile correctness (Phases 0-2), simulator and Goal Architect (3), pivot engine, calendar and reminders (4), coach and memory (5), outcomes (6)' : 'none yet'));

const tests = [
  ['01', 'Existing profile migration preserves transactions, accounts, debts, goals, answers, avatars and history', 'RULE-08'], ['02', 'Apartment fixture $270/$130, $1,680, conditional 7 months', 'P3-05'],
  ['03', 'Move with missing costs flags unknowns; no verified affordability claim', 'P3-05'], ['04', 'Vehicle negative equity: correct principal and ownership cost; no invented approval', 'P3-06'],
  ['05', 'Career change: $21,000 gross difference; no gross-to-net substitution', 'P3-07'], ['06', 'Effective-date gap: no paycheck invented between jobs', 'P4-03'],
  ['07', 'Shared goals: $22,500, $1,875/month at 12 months before interest; no double allocation', 'P3-12'], ['08', 'Insufficient income: shortfall shown; unaffordable extras not shown as funded', 'P3-13'],
  ['09', 'Calendar reserve: annual pet expense reserved across paydays once; no duplicate bill', 'P4-04'], ['10', 'Multi-account obligation: correct paying account; transfer cannot overdraw source', 'EX-05'],
  ['11', 'Scenario isolation: viewing/editing never changes actual profile or ledger', 'P3-03'], ['12', 'Scenario stale after raise: recompute or flag before approval', 'P3-01'],
  ['13', 'Confirm twice: no duplicate transaction, paycheck, pivot or reminder', 'P4-01'], ['14', 'Actual vs projected kept distinct in journal and dashboard', 'P6-02'],
  ['15', 'Unknown or stale balance: qualified spending/affordability results', 'P1-05'], ['16', 'Reminder delivery: consent, opt-out, quiet hours, dedupe, failure handling', 'P4-07'],
  ['17', 'Offline build: no false SMS/background claims; fallbacks work', 'P4-07'], ['18', 'AI coach grounding: deterministic outputs; missing fields cause questions', 'P5-02'],
  ['19', 'External input security: malicious listing/document cannot act or change the profile', 'P3-04'], ['20', 'Backup/restore round-trips new facts, scenarios, goals, events, decisions and preferences', 'P2-06'],
  ['21', 'Full browser journey: intake, review, simulation, goal, payday, reminder, confirmation, updated projection', 'P6-07'], ['22', 'Regression: every supported build and workflow keeps working', 'RULE-08'],
].map(([n, t, via]) => f('FLI-13.' + n, '§13 acceptance test', t.slice(0, 90), t, '-', via.startsWith('P1') ? 1 : via.startsWith('P2') ? 2 : via.startsWith('P3') ? 3 : via.startsWith('P4') ? 4 : via.startsWith('P5') ? 5 : via.startsWith('P6') ? 6 : 0, via, t, ['01', '10', '22'].includes(n) ? 'DONE' : 'NOT BUILT', ['01', '10', '22'].includes(n) ? 'migration.jsonl; T07; full suite' : 'none yet'));

const contract = [
  f('FLI-0.01', '§0', 'Extend, do not replace; integration map first', 'Inspect repo, branch, schema, builds, UI, engines, coach, calendar, goals, notifications, tests and audit findings; record baseline; map each requirement as working/partial/missing/duplicated; reuse; resolve critical accuracy and security defects first; report conflicts.', 'spec/', 1, 'RULE-11', '-', 'DONE', 'spec/MASTER-REQUIREMENTS.csv; DEVELOPMENT-TRACKER R-01..R-06'),
  f('FLI-0.02', '§0', 'Non-negotiable rules', 'Upload-first; no bank connections; no money movement; deterministic tested math; verified/estimated/missing with source and date; no fabricated balances, prices, APRs or eligibility; user confirms consequential changes; encrypted storage; non-shaming; conditional forecasts; no live-balance claims from stale statements; hosted, computer and single-file versions where supported.', '-', 0, 'RULE-01..RULE-10', '-', 'DONE', 'RULE rows'),
];

module.exports = [...contract, ...profile, ...profileRules, ...sim, ...apt, ...car, ...pivot, ...cal, ...rem, ...goals, ...concepts, ...arch, ...prio, ...tests];
