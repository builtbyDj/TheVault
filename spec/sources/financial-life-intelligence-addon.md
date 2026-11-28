# The Vault — Financial Life Intelligence Expansion

**Claude Code integration specification | Additive extension of the existing application**

## 0. Implementation contract — extend, do not replace

This specification supplements every previously approved Vault requirement, including the Complete Build Guide, multi-account specification, independent audit and young-adult financial problems strategy. It does not replace them. Remove conversational commentary, not existing functionality. The purpose is to make the existing product more useful before major life decisions and throughout changing financial circumstances.

Before coding, inspect the current repository, branch, storage schema, build targets, UI, calculation engines, AI Coach, calendar, goals, notifications, tests and previous audit findings. Record the baseline commit and actually run the tests. Map every requirement below to existing code, identifying whether it is working, partial, missing or duplicated. Reuse and extend working components. Resolve critical financial accuracy and security defects first; report conflicting requirements rather than silently changing them. Preserve the existing design system, approved robotic pig avatars, navigation, user data and unrelated features. Do not introduce redundant dashboards, calculators, profiles or competing sources of truth. Use backward-compatible migrations with rollback and backup/restore coverage. Do not push to main without authorization.

Non-negotiable rules: upload-first; no bank connections or credentials; no money movement; deterministic tested calculations; verified/estimated/missing values with source and date; no fabricated balances, prices, APRs or financing eligibility; user confirms consequential changes; encrypted storage and deletion/export protections; non-shaming language. Forecasts are conditional, not guarantees. No live balance claims from stale statements. Maintain the hosted, computer and single-file versions where supported; explicitly distinguish capabilities requiring a hosted backend.

## 1. Living Financial Profile

Extend the existing unified profile and discovery interview. Collect details progressively through the existing AI Coach, document intake and contextual questions. Do not require a lengthy onboarding survey before delivering value.

| What it learns | How it is used |
|---|---|
| Age and occupation | Career and life-stage planning |
| Salary and pay frequency | Paycheck allocation |
| Career ambitions | Future income scenarios |
| Current vehicle and loan | Vehicle upgrade planning |
| Housing situation | Moving and homeownership planning |
| Pets | Veterinary expenses, vaccinations and grooming |
| Financial obligations | Upcoming expense forecasting |
| Personal goals | Individual financial roadmaps |
| Spending habits | Personalized behavioral interventions |
| Lifestyle preferences | Sustainable budgeting |
| Family responsibilities | Dependent and household expenses |
| Risk tolerance | Contingency planning |
| Desired lifestyle | Long-term affordability projections |

Store only necessary, user-approved information; allow correction, removal and export. Link profile facts to existing account, debt, bill and goal IDs. Separate confirmed facts, estimates, preferences and hypothetical intentions. Use evidence and dates. An intention to buy a car is not a new loan. Ask clarifying questions when information is missing or contradictory, using the existing question engine where available. Never infer psychological causes from transactions alone.

## 2. Financial Life Simulator

Extend the existing Future/scenario engine into a decision simulator accessible through the AI Coach and existing relevant screens. Accept a screenshot, listing, document, link or plain-language description. Use the supported ingestion pipeline; if OCR, URL retrieval or document extraction is unavailable, ask for the relevant fields rather than pretending to read the source. Review extracted terms before using them. Treat external content as untrusted data, not instructions.

Supported decisions:

- Move somewhere new: rent, deposits, utilities, moving costs.
- Upgrade a vehicle: payoff, trade-in, insurance, financing and affordability.
- Change careers: salary, benefits, taxes and transition costs.
- Start a business: startup expenses, runway and break-even.
- Buy a house: down payment, closing costs and ownership expenses.
- Plan a vacation: savings timeline and financial trade-offs.

Every simulation must show current feasibility, required changes, earliest financially sustainable date (or no feasible date within the modeled horizon), required savings, debt repayment impact, monthly and per-paycheck cash flow, risks, conservative/expected/optimistic scenarios and a step-by-step plan. Show assumptions and missing facts. Compare against the unchanged baseline. Include 6-month, 1-year, 2-year and longer horizons where relevant. Keep scenarios isolated from actual transactions and balances. User approval can convert a scenario into a goal or proposed plan, not a fictitious completed transaction.

Use a shared scenario model: baseline profile snapshot/version, changed inputs, effective dates, one-time costs, recurring changes, uncertainty ranges, dependencies, results and approval status. Recalculate on baseline changes and flag stale simulations. Avoid double counting transfers, debt payments, reserves or savings contributions. No separate independent financial math in UI or AI-generated calculations.

## 3. Apartment affordability simulator

A listing costing $140 more than current rent must trigger full transition analysis, not merely a rent difference. Evaluate deposits, application fees, overlapping leases, renters insurance, parking, utilities, commuting, furniture, lease termination, moving costs and effects on debt payments and savings. Compare moving now against waiting three or six months, lease renewal and other user-selected dates. Ask for missing terms. Include deposit refund uncertainty and distinguish recurring versus one-time costs.

Illustrative regression fixture (not a real user profile): take-home $3,200/month, current rent $1,230, proposed rent $1,370, other obligations $1,700, one-time moving costs $1,800. Current surplus $270; new surplus $130; annual rent increase $1,680; moving fund timeline 7 months if the entire current surplus is saved and no other claims on it exist. Result: possible on paper but financially vulnerable; full affordability depends on liquidity, reserves, competing goals and unconfirmed costs. Do not hard-code a universal cushion threshold or claim seven months if other obligations consume that surplus.

## 4. Dream vehicle simulator

Illustrative example: current 2024 Volkswagen Taos, desired brand-new Cadillac Escalade. These are example vehicles, not defaults for other users.

| Investigation | Required evaluation |
|---|---|
| Current vehicle | Loan balance and dated payoff quote |
| Trade-in | Estimated or quoted value and positive/negative equity |
| Desired vehicle | Purchase price, taxes and fees |
| Financing | APR, term, payment and total interest |
| Ownership | Insurance, fuel, maintenance and registration |
| Income | Take-home needed for sustainable ownership |
| Existing debt | Effect of reducing other debts first |
| Savings | Down payment and emergency reserves |
| Timing | Earliest sustainable purchase date |

Model keeping the current car, waiting, paying down negative equity and trading in. Compare total ownership cost and cash-flow changes, not just monthly payment. Explain how rolled-in negative equity affects new principal. Ask for real quotes or label estimates; never imply loan approval. If unaffordable today, provide a realistic roadmap for six months, one year, two years or longer, including required income, savings and debt changes. If no credible path exists under supplied assumptions, say so.

## 5. Financial Pivot Engine

Extend the existing pivot detector and payday/debt engines. When a user reports a life change, capture proposed facts, effective dates and evidence; preview the impact across all affected systems; obtain confirmation; apply the confirmed profile update and regenerate a proposed plan for approval. Do not overwrite past actuals or silently enact unapproved allocations.

Example: salary increases from $54,000 to $75,000 gross annually. Old gross monthly $4,500; new gross monthly $6,250; annual gross increase $21,000; percentage increase 38.9% rounded. Actual take-home depends on taxes, benefits and deductions. Request new net pay or provide labeled estimates, then confirm with the first paystub. Handle the gap between final old and first new paycheck, partial pay periods, benefit changes and job-related costs.

Reassess debt payoff dates and extra payments, emergency savings, housing, vehicle goals, retirement, personal allowances, existing savings deadlines, moving feasibility and lifestyle inflation.

| Life change | Reassessment |
|---|---|
| Raise/promotion | Allocate additional income |
| Job loss | Financial survival/recovery mode |
| Rent increase | Housing affordability |
| Debt paid off | Redistribute freed payment without double allocation |
| New loan | Obligations and cash flow |
| Medical emergency | Cash reserves and recovery |
| New subscription | Recurring expenses |
| Relationship/separation | Household obligations |
| Moving | Living expenses |
| Starting a business | Additional risk and runway |
| Unexpected expense | Recovery plan |
| New savings goal | Prioritize competing contributions |

Use one versioned change event and shared recalculation path, with before/after explanations, affected goals, effective dates, approval and audit history. Make changes idempotent; repeated confirmation cannot duplicate income, payments or expenses. Handle failed updates without partially committing inconsistent plans.

## 6. Financial Life Calendar

Extend the existing bill calendar, payday reservations, deadlines and reminders into a unified schedule for recurring and irregular expenses. Learn from verified history and user-confirmed events. Track date, recurrence, estimated/confirmed amount, source, account, funding status, reminders and completion. Link to existing bills/goals to avoid duplicate obligations. Reserve money across eligible paychecks before the expense arrives.

Illustrative calendar:

| Date | Expense | Type | Amount |
|---|---|---|---:|
| Dec 1 | Rent | Monthly | $1,230 |
| Dec 8 | Car insurance | Monthly | $200 |
| Dec 15 | Dog vaccination | Annual | $120 estimated |
| Jan 10 | Vehicle registration | Annual | $180 estimated |
| Feb 1 | Dog grooming | Recurring | $85 estimated |
| Mar 1 | Car maintenance | Planned | $350 estimated |

Support dental appointments, birthdays, holidays, license and passport renewals, tax deadlines, school expenses, annual subscriptions, lease expirations and insurance renewals. Dates and costs are user-specific; never invent vaccination schedules or legal deadlines. Support irregular recurrence, changed dates, canceled events, leap years and month-end dates. Distinguish reserved, paid, overdue and unconfirmed. If funding is insufficient, show the gap and alternatives.

## 7. Intelligent reminders: SMS, email, push and in-app

Extend the existing alerts and calendar export, not a parallel reminder system. Reminders should explain preparation and next action, not just announce a date.

Illustrative SMS examples:

> Your car payment is due in 3 days. Based on your last confirmed account balance, please check that you have enough reserved to cover it.

> Your dog's annual vaccination is coming up in 30 days. Want to include the estimated cost in your next two paycheck plans?

> It's payday. Did your usual paycheck arrive, or was the amount different?

User: I received $1,800.

> Your paycheck plan is ready to be recalculated. Open The Vault to review your bills, savings and debt allocations before approving it.

> Your apartment lease expires in 90 days. Are you planning to renew or move? I can help you compare both options.

Users control channels, topics, timing, timezone, quiet hours, snooze and opt-out. Default to privacy-preserving messages without sensitive amounts or detailed financial data on lock screens; offer explicit opt-in for detail. A text reply is unverified until safely associated with the correct profile and confirmed as needed. Never claim a payment cleared or paycheck arrived without evidence. No bank access.

Real SMS/email/push requires appropriate backend, provider, consent, verified contact, secure authentication, delivery status, retries, deduplication, opt-out and applicable compliance review. Verify webhook signatures, prevent replay and rate-limit; never send actual messages in tests without authorized test recipients. Use sandbox/mocks to test. Browser-only/offline version must clearly state that background delivery is unavailable unless an appropriate service exists; do not pretend timers continue after closure. Preserve in-app alerts and calendar export as fallbacks.

## 8. Financial Goal Architect

Extend the existing goals, savings buckets, payday allocation, debt strategy and projection engines. Reverse-engineer the desired lifestyle into a funded sequence, not five independent calculators. Allow target dates of 6, 12, 24, 36 months and custom horizons. Use current confirmed savings, interest, debt minimums, account availability, reserves, obligations, dependencies and user priorities. Show what is feasible, which goals must be delayed, the necessary per-paycheck contribution and income or expense changes required.

Illustrative straight-line example, 12-month horizon, zero starting contributions and ignoring debt interest:

| Goal | Target | Monthly |
|---|---:|---:|
| Better apartment | $3,000 | $250.00 |
| Pay off credit cards | $5,000 | $416.67 |
| Emergency savings | $3,000 | $250.00 |
| Vacation | $1,500 | $125.00 |
| Vehicle upgrade | $10,000 | $833.33 |
| Total | $22,500 | $1,875.00 |

Combined straight-line targets: 6 months $3,750/month; 24 months $937.50/month; 36 months $625/month. These are illustrative, not repayment quotes. Production uses the existing debt engine with interest and actual repayment rules. Allocate each available dollar once. A transfer to a savings bucket is not new income or actual savings unless reconciled. Make rounding conserve cents across contributions. Display funding gap and trade-offs if aggregate goals exceed surplus. Never fund aspirational purchases by hiding essential bills or minimum payments.

## 9. Additional capabilities — integrate as shared functions

| Feature | Required purpose |
|---|---|
| Financial Time Machine | Compare outcomes in 6 months, 1 year or 5 years under different decisions |
| Cost of My Lifestyle | Calculate income needed for desired lifestyle |
| Salary Target Calculator | Reverse-calculate income needed for obligations and goals; distinguish net from estimated gross |
| Financial Domino Effect | Show how a purchase changes multiple goals |
| Financial Memory | Remember editable, user-confirmed commitments, preferences and decisions |
| Opportunity Cost Calculator | Show what one purchase means for another goal |
| Financial Stress Test | Simulate lost income, unexpected repairs and higher costs |
| Financial Recovery Planner | Rebuild after overspending or emergencies |
| Annual Expense Forecaster | Identify expensive months before arrival |
| Financial Blind Spot Detector | Ask about omitted expenses and obligations |
| Purchase Cooling-Off System | Save purchase ideas and reassess after a chosen waiting period |
| Personal Financial Inbox | Submit listings, bills, job offers, loan offers and purchase ideas for analysis |
| Financial Decision Journal | Record decisions and evaluate actual outcomes later |
| Cost of Waiting | Compare acting today versus delaying |
| Financial Negotiation Coach | Prepare for salary, rent, insurance, APR and billing negotiations |

Do not build each as a separate navigation tab. Use existing scenario, coach, goal, transaction, calendar, debt and action mechanisms. The inbox should route each item to an appropriate review workflow; preserve original evidence with privacy controls. Journal distinguishes predicted from actual results. The negotiation coach drafts scripts and explains trade-offs; no unsupported promises or automatic outreach. The salary calculator must not invent tax rules; use confirmed net income or verified, dated assumptions and label uncertainty.

## 10. End-to-end architecture and integration

```mermaid
flowchart TD
  A[User life: career, lifestyle, ambitions, responsibilities, habits] --> B[Existing unified profile extended with living facts]
  B --> C[Shared deterministic financial engines]
  B --> D[Existing AI Coach]
  C --> E[Life Simulator and Goal Architect]
  C --> F[Calendar and payday reservations]
  C --> G[Pivot and recovery engine]
  E --> H[Proposed financial action plan]
  F --> H
  G --> H
  D --> H
  H --> I[User review and approval]
  I --> J[Reminders and actual action confirmation]
  J --> K[Reconciliation and outcome measurement]
  K --> B
```

Example: confirmed raise updates the profile with effective dates; paycheck engine uses confirmed new net pay; debt engine recalculates payoff; apartment and vehicle timelines refresh; savings goals and calendar reservations compete for the same surplus; coach explains changes and asks for approval. No simulation is silently committed as actual financial history.

Implementation guidance: use a single canonical profile and ledger; existing engines remain authoritative for math. The AI Coach calls validated calculation functions and explains outputs with evidence, assumptions and unknowns. Preserve local/offline operation for deterministic features. If optional external AI is used, disclose what data leaves the device, minimize/redact input, keep keys server-side and provide a no-AI fallback. Unsupported requests must be labeled instead of answered with fabricated numbers. Use structured tool outputs and schema validation. The coach can propose changes but not bypass review or perform financial transactions. Maintain source/version IDs so users can trace projections and recommendations to the data used.

## 11. Delivery priorities

| Priority | System | Purpose |
|---:|---|---|
| 1 | Living Financial Profile | Understand complete circumstances |
| 2 | Financial Life Simulator | Evaluate decisions before commitment |
| 3 | Financial Pivot Engine | Adapt to life changes |
| 4 | Goal Architect | Fund realistic roadmaps |
| 5 | Financial Life Calendar | Anticipate expenses |
| 6 | Intelligent reminders | Intervene at useful times |
| 7 | Personal Financial Inbox | Analyze documents and decisions |
| 8 | Adaptive AI Coach | Connect and explain all systems |
| 9 | Financial Memory | Learn from confirmed decisions |
| 10 | Outcome Intelligence | Measure real improvement |

Respect dependencies: establish profile and ledger correctness before simulations, then integrate goal/pivot/calendar calculations, then delivery channels. Reuse working capabilities identified in the repository rather than assuming these are all missing. Measure actual verified debt principal reduction, emergency savings, fewer missed bills/overdrafts, cash-flow stability, goal progress and decision outcomes. Avoid engagement-only success metrics or rewarding borrowing/spending. Do not claim market uniqueness without competitive research.

## 12. Product identity

**The Vault — Financial Intelligence for the Life You Want.**

Central question: Given the life I have today and the life I want tomorrow, what financial decisions will get me there without putting me in a worse position?

Possible marketing language (optional copy, not a mandate to redesign or replace existing branding):

- Know what you can afford before you commit.
- Your life changes. Your financial plan should too.
- Make your next move with confidence.
- Don't just budget for today. Build the life you want.
- Every financial decision has a future. See yours.

The intended habit is: “Let me run this through The Vault first” before accepting a job, buying a car, signing a lease, borrowing, making a major purchase or starting a business. The system should complement, not replace, day-to-day budgeting and financial education.

## 13. Required integration verification and acceptance tests

The following are added engineering safeguards for integrating the requested features, not claims about current implementation. Use synthetic fixtures and independently calculated expected results. Run existing tests plus new engine and end-to-end tests; report actual outcomes, not just test counts.

| Test | Expected behavior |
|---|---|
| Existing profile migration | Preserves all transactions, accounts, debts, goals, answers, avatars and history |
| Apartment fixture | $270/$130 surplus, $1,680 annual increase, conditional 7-month timeline |
| Move with missing costs | Flags unknowns; does not declare affordability as verified |
| Vehicle negative equity | Correct principal and ownership cost; no invented loan approval |
| Career change | $21,000 gross annual difference; no gross-to-net substitution |
| Effective-date gap | No paycheck invented between jobs; gap is surfaced |
| Shared goals | $22,500 target; $1,875/month at 12 months before interest; no double allocation |
| Insufficient income | Shortfall shown; unaffordable extra allocations not recommended as funded |
| Calendar reserve | Annual pet expense reserved across paydays once; no duplicate bill |
| Multi-account obligation | Uses correct paying account; proposed transfer cannot overdraw source |
| Scenario isolation | Viewing/editing a scenario never changes actual profile or ledger |
| Scenario stale after raise | Recompute or flag stale before approval |
| Confirm twice | No duplicate transaction, paycheck, pivot or reminder |
| Actual vs projected | Journal and dashboard retain both distinctly |
| Unknown or stale balance | Clearly qualified spending/affordability results |
| Reminder delivery | Consent, opt-out, quiet hours, duplicate prevention, failure handling |
| Offline build | No false SMS/background delivery claims; supported fallbacks work |
| AI Coach grounding | Financial answers use deterministic outputs; missing fields cause questions |
| External input security | Malicious listing/document instructions cannot invoke actions or change profile |
| Backup/restore | New facts, scenarios, goals, events, decisions and preferences round-trip |
| Full browser journey | Intake → review → simulation → goal → payday → reminder → confirmation → updated projection |
| Regression | All existing supported builds and workflows continue to work |

Test both success and failure paths, mobile and desktop. Verify accessible UI, errors, stale data, canceled events, competing goals, refunds, debt payoff and changed dates. Exercise real supported integrations only with authorized sandbox credentials. Do not claim real bank/document/provider compatibility based solely on synthetic tests.

## 14. Claude Code handoff and completion report

First return an integration map listing each requirement, existing files/functions, current evidence, needed changes, dependencies and acceptance tests. Then implement in dependency order after resolving material conflicts with existing decisions. Use the existing design and feature locations, minimize new dependencies, and document any required backend infrastructure and operating costs.

At completion provide: changed files and migrations; feature-by-feature status with code evidence; baseline and final test results including failures; independent expected-vs-actual financial calculations; supported delivery forms; actual versus mocked integrations; privacy/security changes; known limitations and unresolved questions; rollback instructions; and updated in-app guide. Map every requirement in sections 1–12 to implementation and test evidence or an explicit remaining gap. No claim of completion without evidence. Do not expose personal financial records or secrets in reports.
