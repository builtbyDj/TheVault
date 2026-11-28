# The Vault - master implementation tracker

**Product:** The Vault - Financial Intelligence for the Life You Want. It is one interconnected system. Every addition extends the existing profile, ledger, engines, coach and screens; nothing becomes a parallel app, tab stack or second source of truth.

## Sources covered (all are kept; none replaces another)

| Source | Where it lands here |
|---|---|
| The Vault Complete Build Guide (version _1 supplied; **version 3 still needed**) and the original multi-account specification | Inventory (section 2), and the regression requirement in G-08 |
| Independent audit (`VAULT-REPOSITORY-AUDIT.md`) | Phase 0 (done, `phase0/`) |
| Young-adult financial problems list (68 rows, features F1-F13) | Deferred-feature register (section 7), mapped into phases |
| THE-VAULT-POST-AUDIT-INTEGRATION-PLAN.md (phases 0-6) | Phase sections 4.1-4.6 |
| THE-VAULT-FINANCIAL-LIFE-INTELLIGENCE-ADDON.md (sections 0-14) | IDs prefixed `FLI-`; full crosswalk in section 5 |
| Owner requirement: 90-day Financial DNA Assessment | REQ-DNA-1 (bottom of this file) |
| Owner requirement: intelligent intake and profile auto-fill, credit intelligence | REQ-DNA-2 (bottom of this file) |

## Status

| Phase | Scope | Status |
|---|---|---|
| 0 | Repair the audit defects | **Done**; waiting for owner/ChatGPT review (`phase0/`, commit `6c5d109`) |
| 1 | Shared money truth and stability | Not started (blocked on Phase 0 review) |
| 2 | Loans, commitments, Living Financial Profile, intake auto-fill, credit, DNA assessment | Not started |
| 3 | Financial Life Simulator, Goal Architect, 15 shared concepts, Financial Inbox | Not started |
| 4 | Pivot Engine, Financial Life Calendar, reminders | Not started |
| 5 | Coach 2.0 and Financial Memory | Not started |
| 6 | Outcomes, release, verification | Not started |

Phases are sequential. Each ends with owner review, and a gate needs zero known critical financial or privacy defects in the released scope.

Action words used in the tables:
- **Reuse:** works as is.
- **Repair:** exists but conflicts with a rule.
- **Extend:** exists in part.
- **New:** nothing exists.
- **Infra:** needs a backend or owner decision.

---

## 1. Rules that apply to every phase

Sources: add-on §0, the plan, and the earlier owner rules. These are acceptance criteria for every item below.

| ID | Rule |
|---|---|
| G-01 | Upload-first. No bank connections or credentials. No money movement. |
| G-02 | Deterministic, tested code does all math. The UI and AI never compute financial results themselves. |
| G-03 | Every value is verified, estimated or missing, with its source and date. REQ-DNA-2 adds user confirmed, conflicting and outdated. |
| G-04 | No fabricated balances, prices, APRs, tax rates, financing eligibility, vaccination schedules or legal deadlines. Illustrative fixtures and mock-up figures are never defaults. |
| G-05 | The user confirms every consequential change. Proposals are never silently enacted. Simulations never become actual history. |
| G-06 | Encrypted storage. Deletion, export and retention controls. Last 4 digits only for account numbers. |
| G-07 | Non-shaming language. No psychological inference from transactions alone. |
| G-08 | Preserve all previously approved features, design, the 31 pig avatars, navigation, engines and user data. Migrations are backward-compatible, with rollback and backup/restore coverage. |
| G-09 | Forecasts are conditional, never guarantees. No live-balance claims from stale statements; freshness and deficit gates apply to every answer. |
| G-10 | Keep the hosted, single-file and computer editions where supported. State plainly what needs a hosted backend; the offline build never claims background delivery. |
| G-11 | No duplicate systems. Before building, map each requirement to existing code and reuse it. Report conflicts instead of silently changing approved decisions. |
| G-12 | External content (documents, listings, links, SMS replies) is untrusted data, never instructions. |
| G-13 | AI stays off until structured output validation and per-feature consent exist (owner decision). There is always a no-AI fallback. |
| G-14 | Synthetic fixtures in the repository. Real-layout checks only with separate consent and kept private. |
| G-15 | Do not push to `main` or deploy without owner authorization. |
| G-16 | Never reward borrowing, spending or deleting records. No engagement-only success metrics. |
| G-17 | No claims of market uniqueness without competitive research. |

## 2. What exists today (reuse inventory, evidence from the repository)

| System | Code | State |
|---|---|---|
| Canonical profile with provenance | `src/brain.js compute`; `src/engine.js PROVENANCE, profileCompleteness`; `profile` table | Working. Verified/estimated/missing |
| Accounts ledger | `src/accounts.js balances`; `accounts` table (`balance_at`, `alias_of`) | Working (Phase 0) |
| Statement ingestion | `src/statement.js readStatement`, `parse.js` (Chime), `csv.js`, `card.js`; `web/` pdf.js + OCR | Working for bank, CSV and card statements. Screenshot OCR is browser-only |
| Document field extraction | `src/extract.js` (card, paystub; model path needs consent) | Partial |
| Transfers and clarifying questions | `src/transfers.js detect`; `src/questions.js build` (13 types) | Working |
| Payday engine | `src/payday.js generatePlans, occurrences, sinking`; `src/accountplan.js perAccount`; `plan_versions`, `plan_actions` | Working (Phase 0) |
| Debt engine | `src/debt.js simulate, compareAll, scenarios, promoAlerts, balanceTransfer, utilizationOpportunities, paydayImpact, accruedInterest`; `engine.utilization` | Working. Revolving debt only; no amortization |
| Goals and buckets | `goals` (`account_id`); `intel.goalPlan`; `engine.monthsToGoal`; `brain.bucketPools` | Working; independent goals, no shared allocator |
| Future projections | `src/transform.js project, threeScenarios, HORIZONS [1,3,6,9,12,24,60,120]`, `retirement`, `compareSavings` | Working |
| What-if scenarios | `src/intel.js runScenario` (cut_spending, extra_debt, payoff_car_early, raise, rent_savings, second_job) | Partial; **see R-02** |
| Life simulator | `src/game.js LIFE, lifeSim` (8 events: baby, job_loss, move, car, raise, medical, side, school); `/api/game/life` | Partial, monthly; **see R-01** |
| Pivot detection | `engine.pivotDetector`; `intel.pivots` | Detects only; no event model |
| Calendar | `/api/calendar.ics` (`src/server.js`); `intel.deadlines`; `deadlines` table; bill due days | Export only; **see R-03** |
| Alerts | `/api/x/briefing`, money weather (`game.weather`), budget alerts | In-app only; no background reminders |
| Coach | `src/learn.js coach` (deterministic, wrapped by `src/safety.js guard`); `/api/council` (AI, off) | Working, single-turn; **see R-04** |
| Spending intelligence | `intel.spendingPatterns, weeklyReview`; `engine.detectRecurring`; subscriptions; `/api/budget`, `/api/trends` | Working |
| Income | `engine.incomeProfile, sideIncome`; `intel.incomeStreams`; `income_entries`, `invoices` | Partial |
| Emergency fund | `engine.emergencyFund`; `intel.emergencyIntel` | Working |
| Negotiation and letters | `intel.negotiationScript, negotiables, savingsFromNegotiations, letter`; `negotiations` table | Working (scripts and letters) |
| Education | `learn.LESSONS` (15), `QUIZ` (16); `intel.EDUCATION, investingReadiness, compound, savingsDiscovery` | Working; knowledge record not stored (T29) |
| Progress and outcomes | `transform.successMetrics, makeBaseline`; `baselines`, `baseline_history`, `snapshots`; `intel.progress`; `game.recap, mri`; `/api/report/monthly` | Partial |
| Notes to future you | `capsules` table | Working |
| Game layer | `src/game.js` (XP, quests, bosses, streaks, avatars); `transform.achievements` (verified basis) | Working |
| Privacy | encrypted IndexedDB, backup/restore v3, retention deletes, CSP | Working (Phase 0) |

## 3. Existing code that conflicts with the add-on (repairs to schedule; not changed in Phase 0)

| ID | Finding | Rule broken | Fix and phase |
|---|---|---|---|
| R-01 | `game.LIFE` fills **made-up default costs** when the person gives none, for example baby $1,100/month, car payment $450, moving $1,500. T30 showed job loss runs with defaults | G-04 | Phase 3: no silent defaults. Missing inputs become questions; examples are labelled as examples |
| R-02 | `intel.runScenario` assumes **22% tax** on added income unless told otherwise; it is labelled, but it is still an invented rate | G-04, FLI-9.3 | Phase 2: confirmed net pay, or dated sourced assumptions the person accepts |
| R-03 | `deadlines` table and `bills` are two stores for dated obligations | G-11 | Phase 4: one calendar model over bills, deadlines and events |
| R-04 | Coach (`learn.coach`) and Council (`/api/council`) are two coach systems | G-11 | Phase 5: one orchestration layer; old routes kept for compatibility |
| R-05 | `transform.HORIZONS` lacks 36 months; `runScenario` and `lifeSim` do not share the payday/debt forecast | FLI-2.4, FLI-8.2 | Phase 3: shared scenario overlay on the dated forecast |
| R-06 | Goals are independent; the same surplus can be shown funding several goals | FLI-8.4 | Phase 3: Goal Architect single allocation |

---

## 4. Requirements by phase

Every requirement from the plan, the add-on and REQ-DNA-1/2 is listed once, in the phase where it is built. Later phases reference it by ID.

### 4.1 Phase 1: shared money truth and stability

| ID | Requirement (full) | Source | Existing | Action | Acceptance |
|---|---|---|---|---|---|
| P1-01 | One versioned financial snapshot: dated balances, obligations, income events, liabilities, transfers, reservations and actuals. Source/version IDs so every projection traces to its data | Plan P1; FLI-10 | `brain.compute` (recomputed, unversioned); `snapshots` table | Extend | Snapshot ID on every plan and scenario; trace test |
| P1-02 | Integer cents or exact decimals at money boundaries; cents conserved in splits; rounding independently verified | Plan P1; FLI-8 | `E.r2` floats | Repair | Property test: splits sum exactly |
| P1-03 | Keep consumption, cash flow, financing, net worth and earmarks distinct. A positive monthly average never implies cash is available | Plan P1 | Phase 0 netWorth, spendingBounds | Extend | Fixture tests |
| P1-04 | Dated forecast per account and combined over 7/30/90 days and the scenario horizon. Includes pending holds, payment dates, transfer timing and fees, income confidence, annual/irregular costs, reserves and arrears. Shows the first shortage date, amount and cause | Plan P1; F2 | `payday.generatePlans`, `accountplan` (per paycheck) | Extend | Shortage-date fixture |
| P1-05 | Safe-to-spend: the most that can go out on a date and account while keeping required obligations and agreed reserves through the horizon. Missing or stale data gives a conditional answer or blocks it. Expected income is never counted as received. Test: $75 safe vs a $120 purchase means $45 over | Plan P1; F2; T09 | none | New | T09 + $75/$120 fixture |
| P1-06 | Quick balance and transaction entry, matched to later imports. Covers manual cash spending (T25 gap) | Plan P1 | typed balance only | Extend | Import matches manual row once |
| P1-07 | Recovery mode: overdraft exit, missed-obligation carry-forward, essentials and contracts first. If infeasible, show competing consequences and qualified support, never a command to default | Plan P1; F4, F6; FLI-9.8 (Recovery Planner) | shortfall lines, Phase 0 arrears, hardship letters | Extend | T26 to PASS |
| P1-08 | Purchase affordability for cash, card and BNPL, plus a cooling-off list. Preview only | Plan P1; F3; FLI-9.9 (Cooling-Off) | none | New | Affordability fixtures |
| P1-09 | Category and monthly budget vs actual; prioritized action center with deadlines and evidence | Plan P1 | `/api/budget`, `/api/trends`, nextBestMove | Extend | - |
| P1-10 | Smart Document Inbox (stage 1): accept many files at once, classify each type, route to the right review | REQ-DNA-2; FLI-9.12 | per-file upload, `isExtractDoc` | Extend | Mixed-batch fixture |
| P1-11 | Document conflict detector: an older document never overwrites newer confirmed data in any field | REQ-DNA-2 | Phase 0 `cardbal` (card balance only) | Extend | Per-field conflict tests |
| P1-12 | 90-day intake and reconciliation: 3 months recommended, not required, with confidence by months and accounts covered | REQ-DNA-1 steps 2-3 | Add a month, accounts, transfers | Extend | 1-month vs 3-month confidence test |
| P1-13 | Spending intelligence for the DNA analyses, each with a minimum-history rule (table in REQ-DNA-1) | REQ-DNA-1 step 4 | `intel.spendingPatterns`, `detectRecurring` | Extend | Each analysis says "not enough history" below its minimum |

### 4.2 Phase 2: loans, commitments, Living Financial Profile, intake auto-fill, credit, DNA

| ID | Requirement (full) | Source | Existing | Action | Acceptance |
|---|---|---|---|---|---|
| P2-01 | Debt engine: installment amortization, daily interest where supported, revolving statement cycles, fees, promo/deferred interest, variable-rate scenarios, refinance/consolidation break-even, car equity, BNPL, payday-loan cost, federal vs private student loans. Unsupported contracts are blocked or estimated with disclosed inputs; official dated sources for rules; no eligibility guarantees | Plan P2; F5; T15 | `debt.js` revolving + Phase 0 interest | Extend | T15 to PASS; amortization reference tests |
| P2-02 | Credit intelligence: score history with bureau, model and date (manual or document); reported vs current utilization; utilization per card and overall; amount needed to reach 30%; closing vs due dates; late payments; collections; possible reporting errors; inquiries; account age; debt-cycling prevention; evidence-based letters. **Never predict a score** | Plan P2; REQ-DNA-2 §5 | `engine.utilization`, `intel.letter`, `CREDIT_RULES` | Extend + New | Utilization fixture; no prediction text anywhere |
| **Living Financial Profile (FLI-1)** | | | | | |
| P2-03 | Progressive, optional fields with their uses (FLI-1 table): age/life stage and occupation (career and life-stage planning); salary and pay frequency (paycheck allocation); career ambitions (future income scenarios); current vehicle and loan (upgrade planning); housing and lease (moving and homeownership); pets and recurring care (vet, vaccinations, grooming); financial obligations (expense forecasting); personal goals (roadmaps); spending habits (behavioural interventions); lifestyle preferences (sustainable budgeting); family responsibilities and dependants (household costs); risk tolerance (contingency); desired lifestyle (long-term affordability) | FLI-1; Plan P2 | `profile` table, discovery fields (`disc_*`) | Extend | Migration keeps all existing answers |
| P2-04 | Each fact stores provenance, effective date, last confirmed date, scope and confidence. It links to account, debt, bill and goal IDs. Confirmed facts, estimates, preferences and hypothetical intentions are kept separate: an intention to buy a car is not a loan | FLI-1; Plan P2 | provenance on profile keys only | Extend | "Intention != loan" test |
| P2-05 | Collected progressively through the coach, document intake and contextual questions. No long survey before value. Asked only when relevant; contradictions trigger the question engine. No inference of emotions, identity or relationships | FLI-1 | `questions.build` | Extend | - |
| P2-06 | Store only necessary, approved facts. The user can inspect, correct, delete and export them | FLI-1; G-06 | export/restore | Extend | Backup round-trip includes facts |
| **Intake auto-fill and DNA** | | | | | |
| P2-07 | Profile auto-fill from documents with a "Here's what we've learned" review. Statuses: source verified / user confirmed / estimated / missing / conflicting / outdated. Missing information detector; profile freshness; completeness % with its formula | REQ-DNA-2 | `extract.js`, `profileCompleteness` | Extend | Older doc cannot overwrite; missing stays missing |
| P2-08 | Document types to build: credit score screenshot, credit report, student loan, auto loan, lease, insurance, retirement statement, job offer, utility bill, paystub deductions, app screenshots. Deterministic first; model path only after G-13 | REQ-DNA-2 table | card/paystub partial | New | One synthetic fixture per type |
| P2-09 | Financial DNA assessment: behaviour profiles (multiple, changing, evidence shown, disputable, never a diagnosis); Financial MRI dimensions (formula, evidence, unknown state; knowledge only from quiz and conversation; no low-income penalty); data confidence | REQ-DNA-1 §3, §6 | `game.mri` | Extend | Unknown state; equal-ratio test for low vs high income |
| P2-10 | Root-cause diagnostic (income, spending, debt, timing, knowledge, behaviour, emergency, structural) with evidence, multiple causes, ranked by urgency, impact and feasibility. Person A/B fixture | Plan P2; F9; REQ-DNA-1 §7 | `intel.pivots` | New | A = structural, B = discretionary |
| P2-11 | Personalized discovery interview from the evidence (deterministic question engine while AI is off). Ambitions interview: career, housing, transport, debt-free date, business, dependants, pets, lifestyle, retirement, habits, non-negotiables. Blind-spot questions for obligations missing from statements | REQ-DNA-1 §5, §8; FLI-9.10 | `questions.build`, `disc_*` | Extend | Questions cite the record that triggered them |
| P2-12 | Income tools: multiple payrolls, irregular income, job-offer comparison, take-home estimate with dated tax assumptions, raise allocator, behaviour experiments | Plan P2; F7, F8 | `incomeProfile`, `sideIncome` | Extend | Gross != net test |
| P2-13 | Education: decision-time lessons, spaced review, taxes, retirement, banking, risk, plus all F10 topics (APR vs APY, statement vs due date, amortization, net worth, inflation, investing basics, CDs, insurance coverage, crypto/speculation, fear of investing, wealth on a normal salary). Sourced and dated. Store the knowledge record (T29) | Plan P2; F10 | `learn.LESSONS`, `QUIZ` | Extend | T29 to PASS |
| P2-14 | Repair R-02 (no default tax rate) | §3 | `intel.runScenario` | Repair | - |

### 4.3 Phase 3: Financial Life Simulator, Goal Architect and shared concepts

| ID | Requirement (full) | Source | Existing | Action | Acceptance (add-on §13) |
|---|---|---|---|---|---|
| P3-01 | **Shared scenario model:** baseline snapshot/version ID, changed inputs with provenance, effective dates, one-time costs, recurring changes, uncertainty ranges, dependencies, results, approval status. Stale baseline flags or recomputes. No double counting of transfers, debt payments, reserves or savings. No separate math in UI or AI | FLI-2; Plan P3 | `runScenario`, `lifeSim`, `threeScenarios` | Extend (merge into one) | Scenario isolation; stale after raise |
| P3-02 | Every result shows: feasibility (feasible / conditional / not feasible / insufficient data); earliest sustainable date as a constrained forecast search, or "none within the horizon"; required savings; debt repayment impact; monthly and per-paycheck cash flow; risks; conservative/expected/optimistic; step-by-step plan; assumptions and missing facts; comparison to the unchanged baseline; horizons of 6 months, 1, 2 years and longer (now, 3, 6, 12, 24, 36+) | FLI-2; Plan P3 | partial three-scenario projection | Extend | - |
| P3-03 | Scenarios never mutate actuals. Approval creates a goal or a proposed plan/future event, never a completed transaction or received salary | FLI-2 | - | New | Scenario isolation |
| P3-04 | Input by screenshot, listing, document, link or plain description through the supported pipeline. Without OCR, URL fetch or extraction, ask for the fields; never claim a link was read. Review extracted terms first. Untrusted content | FLI-2; Plan P3 | OCR (browser), parsers | Extend | External input security |
| P3-05 | **Apartment/move:** full transition, not just the rent difference: deposits, application fees, overlapping leases, renters insurance, parking, utilities, commute, furniture, lease termination, moving costs, debt and savings effects, deposit refund uncertainty, recurring vs one-time. Compare now vs waiting 3/6 months, renewal and chosen dates. Fixture: $3,200 net, $1,230 to $1,370 rent, $1,700 other, $1,800 moving costs, giving $270 to $130 surplus, $1,680/year, a conditional 7-month timeline (only if all the surplus is free), and "possible on paper but vulnerable". No hard-coded cushion threshold | FLI-3; Plan P3 | `LIFE.move` (defaults: R-01) | Extend + Repair | Apartment fixture; move with missing costs flags unknowns |
| P3-06 | **Vehicle:** current loan and dated payoff quote; trade-in (estimate or quote) and positive/negative equity; price, taxes, fees; APR, term, payment, total interest; insurance, fuel, maintenance, registration; take-home needed; effect of paying other debt first; down payment and reserves; earliest sustainable date. Models keep / wait / pay down negative equity / trade in. Compares total cost of ownership; explains rolled-in negative equity. Real quotes or labelled estimates; never implies approval. A 6-month to 2-year+ roadmap, or says no credible path exists. Taos and Escalade are examples only | FLI-4; Plan P3 | `LIFE.car`, `runScenario payoff_car_early` | Extend + Repair | Negative-equity principal test |
| P3-07 | **Career change:** salary, benefits, taxes, transition costs; gap between jobs; benefit waiting; vesting and match; relocation | FLI-2; Plan P3 | `runScenario raise` | Extend | Career $21,000 gross; no gross-to-net substitution |
| P3-08 | **Business:** startup costs, working capital, tax reserve, downside, break-even, runway. Projected revenue is never income | FLI-2; Plan P3 | `LIFE.side` | Extend | - |
| P3-09 | **Home purchase:** down payment, closing, mortgage terms, taxes, insurance, HOA, maintenance, moving, reserve. No lender qualification claims | FLI-2; Plan P3 | none | New | - |
| P3-10 | **Vacation:** total cost, booking schedule, nonrefundable risk, savings timeline, trade-offs | FLI-2; Plan P3 | none | New | - |
| P3-11 | Keep and extend the other events: job loss, baby, school, medical, relationship and household changes, relocation, insurance shifts (dated, per paycheck, no silent defaults; F11) | Plan P3; F11 | `LIFE` 8 events | Extend + Repair R-01 | T30 to PASS |
| P3-12 | **Goal Architect:** reverse-engineer the desired lifestyle into one funded sequence, not independent calculators. Horizons 6/12/24/36 months and custom. Uses confirmed savings, interest, minimums, account availability, reserves, obligations, dependencies and priorities. Shows what is feasible, which goals must wait, per-paycheck contributions, required income or expense changes, funding gap and trade-offs | FLI-8; Plan P3 | goals, `intel.goalPlan`, buckets | Extend; fixes R-06 | Shared goals: $22,500 = $1,875/month at 12 months before interest; 6 months $3,750, 24 months $937.50, 36 months $625; insufficient income |
| P3-13 | Each dollar allocated once. A transfer to a bucket is not income or savings until reconciled. Debt is never counted as a savings bucket. Cents conserved. Essentials and minimums are never hidden to fund aspirations. Production uses the debt engine with interest. A selected scenario converts to a linked goal with approval | FLI-8; Plan P3 | Phase 0 bucket limits | Extend | No double allocation |
| P3-14 | **15 shared concepts, built inside existing screens (no new tabs):** see the concept crosswalk in section 6 | FLI-9; Plan P3 | various | Extend/New | Per concept |
| P3-15 | **Personal Financial Inbox (full):** listings, bills, job offers, loan offers, purchase ideas and links routed to the right review workflow. Original evidence kept with privacy controls. Raw uploads stay local by default | FLI-9.12; Plan P3; REQ-DNA-2 | P1-10 | Extend | Malicious document cannot act |
| P3-16 | Roadmap: 6-month, 1-year and 2-year transformation plans: what is possible now and what must change for bigger goals | REQ-DNA-1 §9 | `transform.project` | Extend | - |

### 4.4 Phase 4: Pivot Engine, Financial Life Calendar, reminders

| ID | Requirement (full) | Source | Existing | Action | Acceptance |
|---|---|---|---|---|---|
| P4-01 | **One versioned change event:** typed, effective-dated, proposed / confirmed / reverted, idempotency key, evidence, impact preview across all systems, confirmation, before/after explanation, affected goals, audit history. A failed update never partly commits. Past actuals are never overwritten. A hypothetical event is never marked actual automatically | FLI-5; Plan P4 | `pivotDetector`, `intel.pivots` | Extend | Confirm twice: no duplicates |
| P4-02 | Event types and their reassessment: raise/promotion (allocate extra), job loss (survival/recovery), rent increase (housing), debt paid off (redistribute without double allocation), new loan, medical emergency (reserves and recovery), new subscription, relationship/separation (household), moving, starting a business (risk and runway), unexpected expense (recovery), new savings goal (competing contributions) | FLI-5 | - | New | One test per type |
| P4-03 | **Raise fixture:** $54,000 to $75,000 = +$21,000, +38.9% (38.8889%), $4,500 to $6,250 gross monthly. Net needs the new paystub or labelled estimates, confirmed by the first paystub. Handles the last-old/first-new pay gap, partial periods, benefits and job costs. Only approved, confirmed increases are reallocated. Reassesses payoff dates, extra payments, emergency savings, housing, vehicle goals, retirement, allowances, savings deadlines, moving feasibility and lifestyle inflation | FLI-5; Plan P3/P4 | - | New | Effective-date gap: no invented paycheck |
| P4-04 | **Financial Life Calendar:** one schedule over bills, deadlines and events (fixes R-03): date, recurrence, estimated/confirmed amount, source, account, funding status, reminders, completion. Learns from verified history and confirmed events. Reserves across eligible paychecks once. Types: pet vaccination and grooming, registration, maintenance, insurance renewals, birthdays, holidays, dental, taxes, school, license/passport renewals, lease expiry, annual subscriptions. Irregular recurrence, changed and canceled dates, leap years, month ends, time zone. States: reserved, paid, overdue, unconfirmed. Appointment vs payment; a reminder is not proof. Shows the gap and alternatives when underfunded. Never invents schedules or legal deadlines. ICS export kept | FLI-6; Plan P4 | `payday` SINKING (Phase 0), `/api/calendar.ics`, `deadlines` | Extend + Repair R-03 | Calendar reserve: pet expense once, no duplicate bill |
| P4-05 | **Annual Expense Forecaster** (expensive months ahead) | FLI-9.9 | sinking lines | Extend | - |
| P4-06 | **Intelligent reminders (in-app first):** explain the preparation and next action. Channel, topic, timing, timezone, quiet hours, snooze and opt-out controls. Privacy-preserving by default, with no amounts on lock screens unless opted in. Never claims a payment cleared or a paycheck arrived without evidence | FLI-7; Plan P4 | briefing, weather, alerts | Extend | - |
| P4-07 | **SMS/email/push (Infra, owner decision):** backend scheduler storing only the opted-in destination, an opaque event ID, time, a generic message, and consent/delivery metadata (no ledger). Verified contact, secure deep link, delivery receipts, retries, dedupe, STOP/HELP, DST, rate limits, webhook signatures, replay protection, provider failure handling, costs and compliance review. Inbound replies (for example "I received $1,800") are unverified until matched to the profile and confirmed in the app. Sandbox/mocks only in tests. The offline build says background delivery is unavailable. No bank sync or cloud ledger as a side effect | FLI-7; Plan P4 | none | Infra | Reminder delivery; offline build makes no false claims |

### 4.5 Phase 5: Coach 2.0 and Financial Memory

| ID | Requirement (full) | Source | Existing | Action | Acceptance |
|---|---|---|---|---|---|
| P5-01 | One coach orchestration layer (fixes R-04), with a deterministic offline mode and optional consented model reasoning. Old routes kept | Plan P5; FLI-10 | `learn.coach`, `safety.guard`, `/api/council` | Extend + Repair | - |
| P5-02 | Allowlisted read-only tools: snapshot, missing fields, cash forecast, debt comparison, loan quote comparison, safe-to-spend, scenario preview, goal allocation, calendar, education. Tool schemas, scope, input validation, evidence IDs, snapshot versions, timeouts, cost budgets. No arbitrary execution or writes; drafts go through validated preview and explicit approval | Plan P5; FLI-10 | - | New | AI Coach grounding |
| P5-03 | Structured templates for numbers and dates. Validation checks meaning and attribution, not just whether a number string appears. Rejects invented guarantees even without numbers. Tests: altered units, swapped dates, wrong entity, prompt injection, inconsistent totals. Unsupported requests are labelled and answered with the deterministic tool result | Plan P5; FLI-10 | Phase 0 guard | New | C-T01-12 + new multi-turn cases |
| P5-04 | **Financial Memory:** persistent, encrypted, user-controlled memory of confirmed facts, commitments, preferences, decisions and conversation context. Resolves "that card" or asks. Keeps conversation, verified facts, inferred preferences and scenario assumptions separate. Delete and export | Plan P5; FLI-9.5 | `capsules`, profile | New | C-T07 to PASS |
| P5-05 | External AI only with disclosure of what leaves the device, minimization and redaction, server-side keys, consent logging without raw text, and a no-AI fallback. Live provider unverified until a consented synthetic test reports latency and cost | FLI-10; Plan P5 | `askClaude` guard, consent (Phase 0) | Extend | Provider timeout test |
| P5-06 | The coach explains every system with evidence, assumptions and unknowns; interviews from the records (REQ-DNA-1 §5); may propose but never bypass review or transact | FLI-10; REQ-DNA-1 | - | Extend | - |

### 4.6 Phase 6: outcomes, release and verification

| ID | Requirement (full) | Source | Existing | Action | Acceptance |
|---|---|---|---|---|---|
| P6-01 | **Outcome intelligence** from verified data only, kept apart from self-report and newly discovered balances: principal reduction, emergency savings, fewer missed bills and overdrafts, late fees, bills covered, cash-flow stability, forecast error, goal progress, plan completion, applied learning, behaviour experiments, decision outcomes | FLI-11; Plan P6 | `successMetrics`, baselines | Extend | - |
| P6-02 | **Decision Journal:** predicted vs actual kept distinct | FLI-9.13; Plan P6 | `capsules` | Extend | Actual vs projected |
| P6-03 | Monthly Financial Checkup / Performance Review: compare with the baseline, improvement or regression, relapse detection, strengths, verified milestone history, Personal Financial Operating Manual | REQ-DNA-1 §10-11 | `/api/report/monthly`, `game.recap` | Extend | - |
| P6-04 | All 31 avatars stay freely selectable. Premium progression is optional (owner decision) and never removes choices or rewards borrowing, spending or deleting | Plan P6 | game layer | Reuse | - |
| P6-05 | Reconcile 68 problem rows (including the repeated emergency fund), 21 headline features, 98 audit questions and 30 scenarios. Never claim 90% from feature counts | Plan P6 | `phase0/UPDATED-COVERAGE.md` | Extend | - |
| P6-06 | Consented pilot only after safety, professional/legal/privacy and accessibility review gates with agreed thresholds | Plan P6 | - | Infra | - |
| P6-07 | Completion report (FLI-14): changed files and migrations, per-feature status with code evidence, baseline and final tests including failures, independent expected-vs-actual calculations, supported delivery forms, actual vs mocked integrations, privacy changes, limitations, rollback, updated in-app guide. No personal records or secrets | FLI-14 | `phase0/` format | Reuse | - |
| P6-08 | Product identity: "Financial Intelligence for the Life You Want". Central question: "Given the life I have today and the life I want tomorrow, what financial decisions will get me there without putting me in a worse position?" Habit: "Let me run this through The Vault first." Optional marketing lines, no forced redesign. Complements daily budgeting and education | FLI-12 | branding | Reuse | - |

---

## 5. Add-on crosswalk (sections 0-14)

| Add-on section | Tracker IDs |
|---|---|
| §0 Implementation contract | G-01 to G-17; inventory (section 2); R-01 to R-06 |
| §1 Living Financial Profile (13 facts and rules) | P2-03 to P2-06 |
| §2 Financial Life Simulator | P3-01 to P3-04, P3-07 to P3-11 |
| §3 Apartment simulator and fixture | P3-05 |
| §4 Dream vehicle simulator | P3-06 |
| §5 Pivot Engine (raise fixture, 12 event types) | P4-01 to P4-03 |
| §6 Financial Life Calendar | P4-04, P4-05 |
| §7 Reminders (SMS/email/push/in-app) | P4-06, P4-07 |
| §8 Goal Architect and fixture | P3-12, P3-13 |
| §9 Fifteen concepts | P3-14 (section 6) |
| §10 Architecture (one profile and ledger; engines authoritative; coach calls validated functions) | P1-01, P5-01 to P5-06 |
| §11 Delivery priorities and outcome measures | Phase order (dependencies: profile and ledger first, then simulations, then goal/pivot/calendar, then channels); P6-01 |
| §12 Product identity | P6-08 |
| §13 Acceptance tests (22) | Section 8 |
| §14 Handoff and completion report | Integration map = sections 2-6; P6-07 |

**Priority note.** The add-on's §11 order is Profile, Simulator, Pivot, Goal Architect, Calendar, Reminders, Inbox, Coach, Memory, Outcomes. The plan puts money truth (Phase 1) first, and §11 itself says "establish profile and ledger correctness before simulations". The phase order follows that dependency rule. No conflict is left unresolved.

## 6. The 15 shared concepts (add-on §9): where each lives (no new tabs)

| # | Concept | Built on | Phase | Note |
|---|---|---|---|---|
| 9.1 | Financial Time Machine (6 months / 1 year / 5 years under different decisions) | scenario overlay P3-01 + `transform.project` | 3 | - |
| 9.2 | Cost of My Lifestyle (income needed) | Goal Architect P3-12 | 3 | - |
| 9.3 | Salary Target Calculator (net vs estimated gross; no invented tax) | P2-12 income tools | 2-3 | needs R-02 fixed |
| 9.4 | Financial Domino Effect (one purchase across goals) | P3-12 + P3-01 | 3 | - |
| 9.5 | Financial Memory | P5-04 | 5 | Same as REQ-DNA "coach remembers confirmed answers" |
| 9.6 | Opportunity Cost | P3-12 | 3 | - |
| 9.7 | Financial Stress Test (lost income, repairs, higher costs) | P3-11 events + P1-04 forecast | 3 | Same as REQ-DNA "Security Seeker" intervention |
| 9.8 | Financial Recovery Planner | P1-07 recovery mode | 1 | - |
| 9.9 | Annual Expense Forecaster | P4-05 | 4 | - |
| 9.10 | Financial Blind Spot Detector | P2-11 interview | 2 | Same as REQ-DNA-1 "Blind Spot Interview" (one feature) |
| 9.11 | Purchase Cooling-Off | P1-08 | 1 | - |
| 9.12 | Personal Financial Inbox | P1-10, P3-15 | 1, 3 | Same as REQ-DNA-2 "Smart Document Inbox" (one feature) |
| 9.13 | Decision Journal | P6-02 | 6 | Same as REQ-DNA-1 "Financial Autobiography" timeline (one store) |
| 9.14 | Cost of Waiting | P3-02 comparisons | 3 | - |
| 9.15 | Negotiation Coach (salary, rent, insurance, APR, billing; scripts, no outreach) | `intel.negotiationScript` | 3 | Extend existing |

**Duplicates folded, so each is one feature:**
- Monthly Financial Checkup = Monthly Performance Review = `/api/report/monthly` (P6-03).
- Financial Life Calendar = Annual Expense Forecaster data source = existing bills/sinking (P4-04).
- Smart Document Inbox = Personal Financial Inbox.
- Blind Spot Interview = Blind Spot Detector.

## 7. Deferred-feature register (nothing dropped)

| Item | From | Now tracked as |
|---|---|---|
| F2 safe-to-spend + dated forecast | coverage plan | P1-04, P1-05 |
| F3 Can I Afford It (BNPL, cooling-off) | coverage plan | P1-08 |
| F4 Recovery mode + budget recovery | coverage plan | P1-07 |
| F5 Loan intelligence | coverage plan | P2-01 |
| F6 Overdraft exit | coverage plan | P1-07 |
| F7 Income tools | coverage plan | P2-12 |
| F8 Behaviour loop (triggers, interventions, debt cycling, social comparison) | coverage plan | P2-09, P2-12, REQ-DNA-1 |
| F9 Root-cause diagnostic | coverage plan | P2-10 |
| F10 Literacy academy | coverage plan | P2-13 |
| F11 Life events 2.0 | coverage plan | P3-11 |
| F12 Action calendar with reminders | coverage plan | P4-04, P4-06 |
| F13 Linked buckets | coverage plan | Done in Phase 0 (#13); withdrawals in P3-13 |
| T09 safe-to-spend, T15 refinance | audit scenarios | P1-05, P2-01 |
| T12 projections use APR/12 for every debt | audit | P2-01 |
| T25 manual cash entry | audit | P1-06 |
| T26 recovery | audit | P1-07 |
| T29 knowledge record | audit | P2-13 |
| T30 life event defaults | audit | P3-11, R-01 |
| C-T07 multi-turn coach | audit | P5-04 |
| AI output validation (defect #10 is closed only by switching AI off) | Phase 0 | P5-03 |
| Consent metadata log | Phase 0 | P5-05 |
| Server-mode encryption (defect #17 is closed only by switching it off) | Phase 0 | Owner decision |
| Live-site verification (#20) | Phase 0 | Owner approval for `main` |
| Google sign-in | owner | Deferred by owner ("No go sign in") |
| Notifications backend | plan | P4-07 (owner decision) |
| 7-stage Survival-to-Independence path with monthly reassessment (the app has 5 stages) | problems doc §11 | P6-03 + REQ-DNA-1 |
| Guide version (3) | plan | Owner to supply |

## 8. Add-on §13 acceptance tests: owner and phase

| Test | Phase / ID |
|---|---|
| Existing profile migration preserves everything | Every phase (G-08); P2-03 |
| Apartment fixture $270/$130, $1,680, conditional 7 months | P3-05 |
| Move with missing costs flags unknowns | P3-05 |
| Vehicle negative equity; no invented approval | P3-06 |
| Career change $21,000; no gross-to-net substitution | P3-07, P4-03 |
| Effective-date gap: no invented paycheck | P4-03 |
| Shared goals $22,500 / $1,875; no double allocation | P3-12, P3-13 |
| Insufficient income: shortfall shown | P1-04, P3-12 |
| Calendar reserve: annual pet cost once | P4-04 |
| Multi-account obligation: correct account; no overdrawn source | Phase 0 (`accountplan`), re-run in P1 |
| Scenario isolation | P3-03 |
| Scenario stale after raise | P3-01, P4-01 |
| Confirm twice: no duplicates | P4-01 (Phase 0 covers plan actions) |
| Actual vs projected | P6-02 |
| Unknown or stale balance qualified | P1-05 (Phase 0 safety policy) |
| Reminder delivery | P4-07 |
| Offline build: no false SMS claims | P4-07 |
| AI coach grounding | P5-02, P5-03 |
| External input security | P3-04, P3-15 |
| Backup/restore round-trips new data | every phase |
| Full browser journey: intake, review, simulation, goal, payday, reminder, confirmation, updated projection | P6 (each phase adds its leg) |
| Regression of all builds | every phase |

## 9. Owner decisions still open

1. Approve Phase 0 and update `main`?
2. Server mode: stay disabled, or fund encryption?
3. Notifications backend (P4-07): architecture, provider, costs, compliance.
4. Premium progression (P6-04): yes or no.
5. REQ-DNA: can onboarding be skipped? Softer on-screen names for behaviour profiles?
6. Guide version (3).

---

## REQ-DNA-1: the 90-day Personal Financial Assessment is the entry point (owner requirement, added 2026-11-28)

The first experience is an assessment of how the person lives, earns, spends, borrows and decides, **not** a dashboard of empty categories. It builds on the existing systems; it is not a second system.

### Onboarding sequence

| Step | What it does | Built on (existing) | Phase |
|---|---|---|---|
| 01 Financial discovery | Who the person is, their work, what they want | "Tell me about you" discovery fields, profile | 2 (Living Financial Profile) |
| 02 90-day intake | Checking, savings, card and loan statements. **3 months recommended, not required.** One month still works, with lower confidence | Add a month, any-bank parser, card ledger (Phase 0) | 1 |
| 03 Reconciliation | Accounts, transfers, income, expenses, what is missing | Accounts, transfer pairing, unresolved bounds, question engine | 1 |
| 04 Spending intelligence | Patterns, recurring costs, frequency | `intel.js` spending patterns, subscriptions | 1-2 |
| 05 Discovery interview | Questions generated from what the statements show | Clarifying-question engine (deterministic first) | 2, then 5 |
| 06 Financial behaviour profile | Patterns, strengths, vulnerabilities | New, reading from the engines above | 2 |
| 07 Root-cause diagnosis | Why the person is struggling or not progressing | Root-cause diagnostic (F9) | 2 |
| 08 Personalized roadmap | Budget, debt strategy, goals, calendar, actions | Payday, debt, goals, Goal Architect, calendar | 3-4 |
| 09 Continuous adaptation | Re-assess on each new month and on confirmed life changes | Pivot engine, outcome intelligence | 4-6 |

### What 90 days of statements should reveal

| Analysis | Minimum history before it is shown |
|---|---|
| Income: average, pay frequency, stability | 1 month (stability needs 3) |
| Spending frequency; merchant intelligence; recurring expenses | 1 month (recurring needs 2+ occurrences) |
| Payday behaviour (share spent within N days of pay); weekend behaviour | 2 paydays |
| Debt dependency (credit, overdrafts, short-term borrowing) | 1 month |
| Convenience spending (delivery, dining, convenience) | 1 month |
| Savings consistency; savings reversals (savings back to checking) | 3 months |
| Cash-flow timing (when money runs short) | 2 pay cycles |
| Financial leakage (fees, avoidable interest, small repeats) | 1 month |
| Expense volatility | 3 months |
| Fixed-cost burden (obligations / income) | 1 month + bills |
| Resilience (could absorb an unexpected expense) | balances + 1 month |
| Debt cycling (balances rise again after paydown) | 3+ months of card statements |
| Lifestyle inflation; annual expenses | **6-12+ months**: shown as "not enough history yet" before that |
| Account behaviour (how money moves between accounts) | 1 month, 2+ accounts |

### Behaviour profile (classifications)

Profiles: Impulsive Spender, Financial Survivor, Debt Cycler, Lifestyle Expander, Financial Avoider (**self-reported only**), Ambitious Builder, Security Seeker, Intentional Planner, Financial Beginner, Cash-Flow Struggler. Each has the intervention the owner listed.

- A person can have **several** profiles, and profiles change as circumstances change.
- They describe **behaviour seen in records or stated by the person**: never a psychological diagnosis or a judgment of character. Statements show *what* was spent, not *why*.
- Every profile shows the evidence that triggered it, and the person can dispute it.

### Financial MRI (dimension scores)

Dimensions: income stability, cash-flow management, debt management, emergency preparedness, spending consistency, savings consistency, financial knowledge, goal readiness. Credit score shows "Not provided" unless the person enters it.

- Each score has a **published formula, its evidence, and an "unknown" state** when data is insufficient. There is no single overall health score.
- Financial knowledge comes from the quiz and conversations, **never** from spending records.
- Scores must **not penalize low income** itself: they measure management relative to the person's own income.

### Root cause before prescription

Rank causes by urgency, financial impact and feasibility. Example from the owner: two people both earn $3,200.
- Person A: necessities cost $3,400. That is a **structural shortage** (income growth or restructuring, not a budget template).
- Person B: necessities cost $2,000. That points to **discretionary spending** (behavioural interventions).

No one-size 50/30/20 budget.

### Ambitions interview

Covers career and target pay, housing, transport, debt-free date, business, dependants, pets (recurring and annual costs), lifestyle, retirement age, habits to change, and **non-negotiables**. Answers feed the Living Financial Profile, Life Simulator, Goal Architect and Pivot Engine.

### Transformation plan

6-month, 1-year and 2-year views. Projections must include interest, income, expenses and competing goals. They show what is possible now, and what would have to change for bigger goals.

### Each new month

Compare with the baseline and answer, from data:
- Am I making better decisions than 3 months ago?
- Am I less dependent on credit?
- Did my habits change?
- Is income growing faster than expenses?
- Am I closer to the life I want?
- Is the strategy working?

### Additional features (owner list)

- Financial Autobiography (timeline)
- Habit Fingerprint
- Intervention Engine (test strategies)
- **Data Confidence** (completeness and age shown everywhere)
- Blind Spot Interview (obligations missing from statements)
- Relapse Detection
- Strength Identification
- Verified Milestone History
- Monthly Performance Review
- Personal Financial Operating Manual

### Guardrails (carry over from Phase 0, non-negotiable)

- **No invented numbers.** The figures in the owner's mock-ups ($9,600 income, 65% fixed costs, MRI 85/100 and so on) are **illustrations only** and must never ship as defaults or examples presented as real.
- Every metric has an "unknown / not enough history" state and a confidence level tied to months of data and coverage of accounts.
- The interview runs on the **deterministic question engine** while AI is off. The model-led interview waits for Coach 2.0 output validation and per-feature consent.
- Confirmed answers are stored with provenance: what the person said, separate from what the records show.
- No bank connections, no credentials, no moving money; the person approves every plan; copy never shames.
- Sample data stays isolated from real data.

### Open owner decisions for this requirement

1. Should the assessment be skippable for someone who wants to go straight to payday planning? (Recommendation: yes, with a reminder.)
2. Profile names: keep labels like "Impulsive Spender", or use softer, behaviour-first wording on screen? (Recommendation: behaviour-first wording, with the label as a secondary tag.)
3. ~~Where does it start?~~ **Decided by the owner (2026-11-28):**
   - Phase 1 strengthens ingestion, reconciliation and forecasting.
   - Phase 2 adds automatic profile completion, credit intelligence, the Financial DNA Assessment and personalized discovery.

---

## REQ-DNA-2: intelligent document intake and automatic profile completion (owner requirement, added 2026-11-28)

Principle: **upload your financial life once; The Vault organizes it and asks only for what it cannot find.** This is additive and fills the existing profile; it is not a separate application. It is the front half of REQ-DNA-1.

### Phase placement (owner decision)

| Phase | Parts |
|---|---|
| 1 | Multi-file Smart Document Inbox (classify each file), stronger statement ingestion, reconciliation, Document Conflict Detector, forecasting |
| 2 | Profile Auto-Fill, Missing Information Detector, Credit Intelligence + Credit Score History, Financial DNA Assessment, intelligent onboarding interview, Profile Freshness |
| 3 | The completed profile feeds the Life Simulator and Goal Architect |
| 4 | Monthly Financial Checkup and plan/reminder adaptation |
| 5 | Conversational Coach across all systems (after output validation) |
| 6 | Measure actual transformation |

### Document types: what exists today vs. what must be built

The audit showed several of these are not implemented. Nothing below is assumed to work until it is built and tested.

| Document | Extracts | Today |
|---|---|---|
| Checking statements (PDF/CSV/text) | income, spending, bills, merchants, overdrafts, recurring | **Built** (any-bank parser, reconciled to statement totals) |
| Savings statements | balance, deposits, withdrawals, habits | **Built** as an account ledger; savings-habit analysis not built |
| Credit card statements | balance, limit, APR, minimum, due/closing dates, fees | **Built in Phase 0** (card ledger + review card) |
| Paystubs | gross, net, taxes, benefits, retirement deductions | **Partial**: gross/net/date only; deductions breakdown not built |
| Screenshots of statements or apps | visible figures, confirmed by the person | **Partial**: OCR, then the same parsers; general app screenshots not classified |
| Credit score screenshots | score, model, bureau, date | **Not built** |
| Credit reports | accounts, collections, inquiries, payment history, balances | **Not built** |
| Student loan statements | balances, rates, terms, servicer | **Not built** |
| Auto loan statements | balance, payment, APR, remaining term | **Not built** |
| Lease agreements | rent, expiry, fees, renewal | **Not built** |
| Insurance documents | premium, deductible, coverage, renewal | **Not built** |
| Retirement statements | balance, contributions, allocation | **Not built** |
| Job offer letters | salary, start date, benefits | **Not built** |
| Utility bills | amount, frequency, due date | **Not built** (can be entered as bills) |

### Extraction rules

- **Every value carries a status.** Today the profile has verified / estimated / missing. Still to add:

  | Status | Meaning |
  |---|---|
  | Source verified | Read from the document and checked against it |
  | User confirmed | The person reviewed and accepted it |
  | Estimated | Assumptions disclosed |
  | Missing | Not in the evidence |
  | Conflicting | Documents disagree; the person is asked |
  | Outdated | May no longer reflect current circumstances; age shown |

- Keep these distinctions:
  - statement balance vs. current balance;
  - card payment vs. purchase (Phase 0 ledger);
  - credit score vs. credit report.
- **An older document never overwrites newer confirmed information.** Phase 0 already does this for card balances: a newer typed balance triggers "Which is current?". This rule must apply to every field.
- Nothing extracted is used until the person sees it on a "Here's what we've learned" review and can correct it.
- **Missing stays missing.** Example: auto-loan payments are seen but the balance is unknown. The Vault asks for the statement and marks the balance missing; it never estimates a balance without evidence.
- Profile completeness % is computed from which evidence is present, with the formula shown. It is not a score of the person.
- Full account numbers are never stored or shown: last 4 only. Document originals stay encrypted, and the retention controls from Phase 0 apply.
- Model-based extraction (needed for unstructured documents such as leases) stays behind AI-off and per-upload consent until Coach 2.0 validation exists. Deterministic parsers come first.

### Credit intelligence

Part of the Living Financial Profile, with its own history.

- Utilization per card and overall, plus the amount needed to reach 30%. This is deterministic and partly built today: utilization exists when limits are known.
- Payoff sequencing for utilization and for interest.
- Statement closing dates vs. due dates.
- Late payments, collections and possible reporting errors. Dispute letters exist today.
- Inquiries and account age.
- Debt-cycling prevention.
- Recorded score history, from confirmed sources only.

Actions that may support improvement are shown; **a specific score increase is never predicted or guaranteed.** Charts show recorded scores only.

### Mock-up figures

All amounts in the owner's mock-ups are fictional and are **never shipped as defaults or presented as real**:
- score 580;
- $3,200 take-home;
- $58,750 total debt;
- four cards at $400-$480 of $500 limits, 87.5% utilization.
