# The Vault — Visual Financial Challenge Engine

## Implementation addendum for Claude Code

**Scope:** Extend the existing Vault application with interactive visual savings, debt and spending challenges, personalized recommendations and financial literacy mastery rubrics. This addendum supplements the master product specification; it does not replace any approved requirement or authorize a redesign, deployment, bank connection or external AI activation.

**Timing:** Finish the currently authorized development work before implementing this addendum. Inspect the actual repository, master tracker and working UI first. Reuse existing challenge, quest, savings, debt, payday, education and outcome components. Do not interrupt work in progress or create a parallel financial ledger. Assign stable IDs to the requirements below in the canonical specification source and regenerate its CSV/Markdown using the existing build process. Do not edit generated files by hand. Report overlaps and gaps, dependencies and evidence. Phase placements below are recommendations, subject to the existing dependency gates.

**Explicit exclusion:** The proposed section connecting challenges to pig avatars and introducing new avatar accessories, environments, animations, badges, trophies or certificates is removed from this addendum. Do not implement new avatar-linked rewards as part of this work. Preserve existing avatars, XP, quests, streaks, achievements and other approved gamification; removal of a proposed expansion is not authorization to delete existing functionality.

## 1. Existing functionality to inspect and preserve

The last master specification reported the following; these are historical status claims, not fresh verification.

| Capability | Last reported status |
|---|---|
| 31 selectable pig avatars | Built |
| XP, financial quests, streaks, boss challenges, achievements, Financial Weather | Built |
| Financial challenges | Basic version built |
| Financial MRI | Partial |
| Sinking funds, emergency fund planner, debt payoff tracker | Built |
| Index fund and investment education | Partial |
| Personalized behavioral challenges, verified milestones | Expansion pending |
| Interactive coloring-style savings trackers and credit card payoff visuals | Not explicitly documented |
| Custom no-spend calendars | Not explicitly verified |

VFC-01: Inspect actual source, screens, persistence, tests and master requirements; report each item as verified, partial, absent or blocked. Do not mark a feature done because a related screen or test exists.

## 2. Product experience and visual requirements

VFC-02: Provide a dedicated **The Vault Challenges** destination within existing navigation, with contextual entry points from savings, debt, payday, Learn and Financial DNA. Show recommended and active challenges, progress, next action, target date, completed/paused history and a custom challenge option. Avoid displaying all templates at once. Keep the black-and-white product design; offer optional tracker colors and patterns. Use original visual assets inspired by paper savings grids, not copies of third-party branded worksheets. Support mobile, keyboard, screen readers, textual totals and non-color progress cues.

### VFC-03 — Sinking fund visual trackers

Create automatically generated, interactive columns of segmented blocks for each linked goal or upcoming expense. Display target, saved, remaining, percentage, due date, value per block, required per-paycheck reservation and funding status. Select a column to inspect details. Partial blocks reflect actual progress; changing a target must not change existing savings. Planned reservations are not confirmed deposits. Link to existing sinking funds, accounts, calendar and Goal Architect.

Illustrative fixture (not production defaults):

| Fund | Target | Allocated | Remaining | Progress | Each of 10 blocks |
|---|---:|---:|---:|---:|---:|
| Car insurance | $600 | $240 | $360 | 40% | $60 |
| Dog care | $300 | $180 | $120 | 60% | $30 |
| Vacation | $1,500 | $450 | $1,050 | 30% | $150 |
| Christmas | $800 | $160 | $640 | 20% | $80 |
| Car repairs | $500 | $350 | $150 | 70% | $50 |
| Total | $3,700 | $1,380 | $2,320 | | |

Per-paycheck funding must use eligible paydays before the due date and the actual forecast, not a universal contribution schedule. Show funding gaps and trade-offs if money is insufficient. Support linked annual expenses (insurance, pet care, registration, gifts, holidays), one-time goals, custom amounts and dates. Provide printable/exportable tracker views.

### VFC-04 — Credit card and all-debt payoff visual trackers

Show a grid of original credit-card icons or blocks, with each cell representing a defined amount of balance reduction. Provide individual card and combined debt views (student, auto and other supported loans) with baseline, current balance, reduction, remaining amount, percentage, as-of date and source. Track partial cells and distinguish current progress from historical milestones.

Fixture: baseline $500, current $185, reduction $315, 63% progress, 50 cells worth $10 each; 31 full cells and one half cell. For a $100 payment with $15 interest and no other changes, balance reduction is $85, not $100. Use reconciled debt engine outputs; do not conflate payment amount, principal paid, net balance reduction, fees, write-offs or newly discovered debt. If borrowing resumes, the current progress decreases; retain historical evidence. Corrections or deleted accounts cannot create verified milestones. If loan terms are unknown, show the existing incomplete-estimate policy. No invented payoff dates or credit score predictions.

### VFC-05 — Personalized no-spend calendar

Allow a user to select a date range, target number of qualifying days (e.g. 15 within 30), categories to restrict and exceptions. Display a daily calendar with qualifying, nonqualifying, self-reported, verified, pending/unknown and future states. Permit recording or correcting past/current days; future days cannot count as completed. A missed day does not erase earlier valid progress. A 15-day goal within a 30-day window need not be consecutive unless the user explicitly chooses that rule.

Examples of permitted expenses: rent, utilities, groceries, gas, medication, medical care, pet care and required bills. Examples of optional restrictions: unplanned shopping, food delivery, discretionary subscriptions and impulse purchases. Users define rules; essential spending never causes a penalty. Do not restrict safe or necessary care. Match manual entries to imported activity once; incomplete account coverage must not be represented as verified no-spend. A credit purchase counts according to its purchase date, not later card payment; transfers and refunds follow ledger semantics. Show 8/15 completed as an illustrative fixture, not a default. Allow reset, pause, resume and adjustment while retaining prior history. Do not estimate money saved as if it were a confirmed deposit.

### VFC-06 — Emergency fund visual challenge

Create a jar-style or segmented progress visualization tied to existing emergency savings and reserves. Display confirmed and self-reported amounts separately, remaining target, percentage, date, required contributions and next affordable action. Example targets $500, $1,000 and $3,000 are selectable examples only; actual target should reflect essential costs, income stability and existing obligations. Fixture: $350 saved against $1,000 = 35%, $650 remaining. Changing the target must not reduce the recorded $350 or any existing balance. Emergency withdrawals are legitimate; update progress and offer recovery without shame. No investment balances or unavailable credit count as emergency cash.

## 3. Challenge catalog — all 22 requested templates

Each template must be individually traceable, with configurable rules, eligibility, source data, measurable success criteria and tests. Suggested amounts and durations are optional starting points, not mandatory prescriptions. Where evidence is incomplete use self-reported or unknown states; no fake verified completion.

| ID | Challenge | Purpose / completion basis |
|---|---|---|
| VFC-C01 | 7-day spending awareness | Review and classify spending for seven days; show coverage and observations |
| VFC-C02 | 15-day no-spend | Meet user-selected discretionary spending rules on 15 eligible days |
| VFC-C03 | 30-day intentional spending | Practice planned purchases and review decisions across 30 days |
| VFC-C04 | $100 savings challenge | Build a small confirmed savings cushion |
| VFC-C05 | $500 emergency challenge | Reach an affordable initial reserve target |
| VFC-C06 | $1,000 emergency challenge | Reach a higher reserve target when appropriate |
| VFC-C07 | 52-week savings challenge | Flexible weekly contribution schedule; track actual deposits, not promises |
| VFC-C08 | 26-paycheck savings challenge | Savings aligned with actual biweekly paydays; handle changed schedules and 27-paycheck years without inventing pay |
| VFC-C09 | Credit card elimination | Verified reduction and eventual confirmed zero balance on selected card |
| VFC-C10 | Debt-free journey | Track all included liabilities and confirmed payoff, not deleted accounts |
| VFC-C11 | Overdraft escape | Reduce overdraft reliance and fees; use Recovery Mode and verified balance history |
| VFC-C12 | Subscription cleanup | Review recurring charges; confirm cancellation and subsequent absence of charges separately |
| VFC-C13 | Dining-out reset | User-approved spending target and comparable-period actuals |
| VFC-C14 | Savings protection | Reduce unnecessary withdrawals; permit legitimate emergencies |
| VFC-C15 | Vacation challenge | Fund a trip through the linked goal without relying on new debt |
| VFC-C16 | Dream vehicle challenge | Fund an affordable vehicle plan through the existing simulator and goal |
| VFC-C17 | Apartment challenge | Prepare confirmed deposits and moving expenses |
| VFC-C18 | First investment challenge | Learn investing concepts and assess readiness; never require investment purchases |
| VFC-C19 | Retirement contribution challenge | Track sustainable user-approved contributions and learning; never sacrifice essentials |
| VFC-C20 | Financial literacy challenge | Demonstrate knowledge and application using mastery rubrics |
| VFC-C21 | Credit rebuilding journey | Track confirmed credit-related actions and reported score history; no guaranteed score increase |
| VFC-C22 | Custom challenge | User-defined objective, duration, target, allowed rules, linked goal and measurable completion criteria |

VFC-07: Support create, preview, approve, activate, pause, resume, adjust, complete, restart and archive. Keep effective dates, rule versions, historical results and reasons for changes. No direct money movement. Multiple challenges may refer to one goal but must not claim the same dollar as separate allocated savings or aggregate it twice.

## 4. VFC-08 — Financial literacy mastery rubrics

Extend Learn and the existing knowledge record into a visual competency tracker, not a duplicate learning system. Display four progress segments and five levels: 0 Not started, 1 Learning, 2 Understanding, 3 Applying, 4 Proficient. Distinguish missing assessment evidence from demonstrated low mastery. Provide an accessible rubric, evidence, last assessment date, next learning action and spaced review. Completion of a lesson alone does not demonstrate proficiency.

| Topic | Example level (fictional UI fixture) |
|---|---|
| Budgeting | Proficient |
| Credit management | Applying |
| Debt and interest | Understanding |
| Emergency funds | Proficient |
| Sinking funds | Applying |
| Index funds and ETFs | Learning |
| Retirement accounts | Understanding |
| Taxes and income | Learning |
| Insurance | Understanding |

Proposed measurable rubric: Learning = introductory activity attempted; Understanding = correct explanation or quiz evidence against documented criteria; Applying = correct scenario-based use of the concept; Proficient = repeated independent application and retained knowledge on a later assessment. Define topic-specific criteria and retest rather than assuming mastery. Simulated application is acceptable; spending or investing real money must never be a requirement. Preserve existing educational topics and source/date rules, including investment risk and the distinction between sinking funds, emergency cash and index funds.

## 5. VFC-09 — Personalized challenge recommendations

Use the Financial DNA, confirmed preferences, financial forecast and current goals to recommend a small number of relevant challenges, showing evidence, purpose, feasibility and expected review date. Users can accept, decline or modify. Use deterministic rules while external AI is disabled. Statements establish observed behavior, not psychological causes. Ask the user before labeling a purchase impulsive or a withdrawal unnecessary.

| Confirmed pattern / circumstance | Recommended intervention |
|---|---|
| Frequent overdrafts | Overdraft escape |
| High food delivery spending | Dining-out reset |
| High revolving utilization | Credit card elimination |
| No emergency savings | First $100 challenge, if affordable |
| Repeated savings withdrawals | Savings protection, with exceptions |
| Self-confirmed impulsive online purchases | Intentional spending challenge |
| Upcoming vehicle expenses | Vehicle maintenance sinking fund |
| Limited investment knowledge | Investment literacy challenge |
| Multiple financial goals | Goal Architect savings challenge |
| Budget abandonment | Financial restart/recovery challenge |

Vehicle maintenance, shared-goal and restart challenges can be parameterizations of the catalog and existing goal/recovery systems, not duplicate engines. Missing income or structural shortfalls trigger clarification or recovery before savings prescriptions. Do not encourage borrowing to complete a challenge.

## 6. VFC-10 — Shared architecture, financial truth and safety

Use existing Financial DNA, Goal Architect, Payday Engine and gamification as inputs to the Visual Financial Challenge Engine; feed results into Financial Outcome Intelligence. Integrate with canonical account, obligation, goal, debt, transaction, knowledge and snapshot IDs. A challenge is a view and intervention over existing records, not a second balance store.

- Visual progress must reflect actual reconciled financial progress when labeled verified. Manual/self-reported updates remain distinct from statement-verified updates, with source and as-of date.
- Planned contributions are not saved money; transfers between owned accounts do not create new wealth. Reservations cannot exceed eligible funds or be double allocated.
- Use exact money arithmetic; preserve cents and partial cells. Handle zero, negative, missing, stale and conflicting data safely. No division by zero or misleading percentage when the baseline is unknown.
- Respect essentials, bills, minimum payments, existing reserves and dated account-level cash forecast. Do not override an approved plan without preview and user approval.
- Keep challenge records encrypted, exportable and deletable under existing privacy rules; no new external data sharing. Preserve local/offline support and existing AI-off policy.
- Use accessible text, patterns, contrast, keyboard navigation and reduced-motion preferences. Printable/exportable sheets include goal, dates, unit value, totals and evidence labels; never expose unnecessary financial identifiers.
- Pausing, changing, restarting or deleting a challenge must not alter actual transactions or duplicate contributions. Historical outcomes remain separate from current progress, subject to user deletion controls.
- Never shame users, encourage deprivation, reward spending or borrowing, or treat an emergency as a moral failure.

## 7. VFC-11 — Outcome measurement

Track challenge baseline, selected strategy, timeframe, approved changes, actual outcome, data coverage, completion, review and next intervention. Distinguish adherence from financial improvement. Compare comparable periods and flag missing records, changes in income, irregular expenses and other confounders. Do not claim a challenge caused savings or behavior change solely because spending fell. Offer a revised strategy when the challenge is ineffective or no longer affordable. Keep verified outcomes separate from self-report and predictions. Evaluate the feature in consented usability and financial outcome testing; do not claim proven life improvement before evidence exists.

## 8. Integration order and verification

Recommended placement: visual savings and debt views after reliable ledger/payday and goal dependencies; behavioral recommendations and mastery after Financial DNA and Learn; multi-goal challenge funding after Goal Architect; longitudinal measurement after Outcome Intelligence. Reuse earlier working components where available. These placements are proposed, not authorization to reorder the current build.

Acceptance tests (minimum; expected results independently calculated before running):

| Test | Expected result |
|---|---|
| VFC-T01 Sinking funds fixture | $3,700 total target, $1,380 allocated, $2,320 remaining; each column matches table |
| VFC-T02 Debt grid | $315 reduction, $185 remaining, 63%, 31 full and one half cell |
| VFC-T03 Interest and renewed borrowing | $100 payment with $15 interest reduces balance by $85; new borrowing reduces current net progress; historical records remain |
| VFC-T04 No-spend calendar | Essential purchase allowed; restricted purchase fails that day; future day cannot complete; unknown coverage cannot verify |
| VFC-T05 Emergency target change | $350/$1,000 = 35%; switching target preserves actual amount; withdrawal updates progress |
| VFC-T06 Shared funding | Two challenges linked to same $100 savings cannot report $200 allocated |
| VFC-T07 Shortfall | Unaffordable contribution is blocked or presented as a gap; required bills protected |
| VFC-T08 Manual and import matching | Manual entry and matching statement row count once; evidence upgraded only when reconciled |
| VFC-T09 Lifecycle | Pause, resume, adjust and restart preserve actual ledger and history; repeated confirmation is idempotent |
| VFC-T10 Mastery | Lesson completion alone cannot confer proficiency; scenario and later assessment can establish levels |
| VFC-T11 Recommendation | Confirmed overdraft recommends recovery; insufficient evidence asks a question; no unsupported psychological label |
| VFC-T12 Catalog | All 22 templates have individual behavior tests, configurable rules and reachable UI |
| VFC-T13 Accessibility and export | Mobile and desktop, keyboard, screen reader labels, monochrome/pattern mode; exported totals agree |
| VFC-T14 Persistence and privacy | Reload, offline supported mode, encrypted backup/restore, profile isolation and deletion work; no new unauthorized external requests |
| VFC-T15 Regression | Existing approved workflows and all original avatars remain intact; no new avatar-linked reward expansion |
| VFC-T16 Outcome review | Actual versus planned and self-reported versus verified stay distinct; missing coverage and confounders disclosed |

Test partial blocks, overfunded goals, zero targets, rounding, duplicate imports, new debt, stale balances, refunds, partial months, changed pay schedules and cancelled events. Run existing baseline suite plus new unit, property and browser tests in supported editions. Inspect actual working screens, not just API outputs. Use synthetic data for repository fixtures.

## 9. Required completion evidence

Return an updated canonical requirements inventory and generated master tracker with each VFC ID, source, dependencies, phase, status, implementation file/function, UI location, acceptance criteria and evidence. Include changed files, migration details, independent expected-versus-actual results, test commands and counts, screenshots of the actual interactive trackers, mobile/keyboard checks, offline and backup checks, known gaps and rollback instructions. Mark unsupported features partial or blocked, never done. Provide current commit hash and distinguish branch/preview from deployed version. No merge or deployment without owner authorization.

The product goal is tangible, engaging financial progress that helps users understand and act on their own financial circumstances. These proposed visuals are not evidence of existing implementation or proven behavior change.
