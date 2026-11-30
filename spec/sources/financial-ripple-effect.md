# The Vault — Financial Ripple Effect
## Additive implementation specification for Claude Code

### 0. Authorization, boundaries and baseline

Build the previously discussed Financial Ripple Effect as a signature experience of The Vault, with **Before I Buy** as its primary entry point and **Run It Through The Vault** as the eventual sharing experience. Extend the existing application; do not rebuild it, create a second ledger, remove approved features or redesign unrelated screens. Preserve the Visual Financial Challenge Engine, all original avatars, Home's three-action limit and full menu access. Owner reports commit `3248032` published; independently identify the actual starting branch/hash and record rollback point before editing. The reported deployment is not evidence that this feature already exists.

Current owner decisions: upload-first; no bank connectivity, money movement, SMS, email or external push notifications; in-app reminders only; external AI disabled; no production keys in browser; no paid services authorized. Do not activate external processing or publish without explicit owner approval. Use synthetic fixtures in repository; never commit actual financial records.

**Known critical dependency:** the owner reported a failed real-world intake of 16 financial documents, including a possible incorrect obligation associated with a positive-balance Chime checking account. Independent investigation is pending. Do not infer the cause, silently repair unrelated ingestion code, or claim this expansion resolves that failure. Build against validated synthetic snapshots; gate real-user forecasts and recommendations on sufficient, reconciled, correctly classified, current data. Missing or unreliable inputs must produce limited results or clarification, not false reassurance. After this expansion, freeze new feature development for the independent investigation and foundation repairs.

## 1. Product intent

The user may already know a purchase is impulsive, hesitate, and still make it because its immediate benefit feels more concrete than distant financial goals. The product must connect the decision to today's available cash, upcoming bills, next paycheck, debt, borrowing dependency and the life the user wants in five months or beyond. It must also help after the purchase, without judgment. A single $30 lunch and a repeated $30 lunch five days per week are different scenarios. Show both, against the user's own commitments and realistic alternatives. Do not equate spending with moral failure or imply every discretionary purchase is harmful.

Success means a user can quickly understand the marginal effect of a purchase, choose an alternative or proceed knowingly, and recover their plan if necessary. This is a financial decision-support experience, not transaction blocking, a guaranteed behavior-change intervention or a new financial calculator stack.

## 2. Existing system integration and traceability

FRE-01 — Inspect repository and actual UI first. Map overlaps with P1-05 safe-to-spend, P1-08 affordability/cooling-off, P3-02 scenario results, P3-04 document/listing input, P3-12 Goal Architect, FLI-9.06 opportunity cost, P6-02 Decision Journal and P6-01 Outcome Intelligence. These identifiers are historical references; verify their current meanings. Also inspect account ledger, cash forecast, Payday, recovery, credit/debt/loan models, BNPL, Life Calendar, Living Profile, Financial DNA, Financial Memory, Coach, challenge engine and Home. Reuse verified functions and identifiers; report missing dependencies rather than duplicating them.

Assign stable FRE IDs to canonical spec sources and regenerate generated tracker files using existing build process. Record source, dependencies, status, code locations, UI paths, evidence and acceptance criteria. Do not count already implemented functions twice. No unsupported status upgrades.

## 3. Fifteen capabilities

### FRE-02 — Before I Buy (single-purchase preview)

Prominent, quick entry from Home and relevant spending/goal screens. Preserve existing Home action limit. Provide amount, purchase description/category, date, account/payment method, one-time vs recurring, planned vs unplanned, and optional fees/taxes/shipping. Only request fields needed for a reliable result. Use confirmed profile defaults visibly; never silently assume a payment method. Allow quick manual entry and existing screenshot/listing intake. Show checking/available cash with timestamp, budget allowance, safe-to-spend, projected lowest balance, next paycheck, affected obligations and goal/debt impact. Separate affordability from preference: within allowance is not a guarantee of future affordability. Show assumptions and sources, confidence and missing fields. Allow exit without recording a purchase.

### FRE-03 — Financial Ripple Effect (connected consequences)

Use one immutable baseline snapshot and a hypothetical scenario overlay. Compare baseline to proposed purchase across account-level cash flow, combined cash, dated obligations, minimum payments, reserves, debt balances, credit utilization, interest where known, and goal funding. Show chronological changes today, before next payday, next payday, next bill dates, 7/30/90 days and relevant goal dates. Identify first shortfall, amount, affected account, obligation and date when supported. Show no material change when that is the result. Do not presume an overdraft, missed bill or new loan; present conditional downstream paths only if inputs support them. No automatic plan changes. Keep future estimates distinct from observed facts.

### FRE-04 — Spending Pattern Projection

Show actual historical category/merchant patterns when supported by reconciled coverage; let the user model a repeated purchase independently of history. Capture intended daily/weekly allowance, actual or proposed amount, recurrence days, work schedule, start/end dates and exceptions. Compare daily, weekly, average monthly, calendar-period and annual totals; distinguish total spending from excess over budget. Show one-time deviation separately from continuing pattern. Respect holidays and changed schedules when supplied. Average monthly = weekly × 52/12 only when explicitly using that approximation; exact dated forecasts use actual scheduled days. Never treat one purchase as proof of a habit. Exclude transfers, duplicate imports and credit card repayments from consumption; handle refunds and partial coverage.

Example: $35 × 5 = $175/week vs $15 × 5 = $75/week; excess $100/week, about $433.33 average month, $5,200/year and $2,166.67 over five average months. $30 × 5 = $150/week or $7,800/year; against $15/day, excess $3,900/year. These are illustrative projections, not guaranteed savings.

### FRE-05 — Life Cost

Translate purchase costs into personally meaningful alternatives: take-home work hours if net pay and hours are known, equivalent planned debt principal contribution, eligible goal funding, annual subscription commitment, or estimated additional net income needed to sustain a recurring cost. Show the calculation basis. A dollar cannot fund multiple goals at once. Label mutually exclusive alternatives as such; never sum their benefits. The amount preserved by skipping a purchase is hypothetical until actually available and allocated. If spending is already budgeted, model the marginal change versus that baseline, not the entire cost as overspending.

### FRE-06 — Goal Delay Calculator

Use Goal Architect and dated contributions to recompute target dates for each affected goal. Support multiple priorities, deadlines, funding constraints and one-dollar-once allocation. If priority controls are missing, provide a minimal explicit priority/allocation review for this decision or ask the user to choose; do not silently invent priorities. Show baseline target date, scenario target date, difference, contribution gap and possible recovery alternatives. A goal with no feasible funding path has no projected date. Distinguish desired move date from estimated funded date. Example: $1,000 saved of $3,000, $400/month → five months; $200/month → ten months, assuming unchanged conditions and no interest. A single $30 overspend reducing one $400 contribution creates $30 gap at month five, not an automatic five-month delay. Do not confuse one-time with recurring impacts.

### FRE-07 — Debt Impact Calculator

Use individual and portfolio debt engines to compare balances, planned payment allocations, payoff date, total interest and minimum-payment feasibility. Identify whether a purchase adds principal, reduces an extra payment, or simply uses budgeted cash. Product-specific terms, payment dates, interest and promotional/deferred-interest rules must be respected; unknown terms yield bounded or incomplete estimates, not invented APR or payoff dates. Distinguish payment amount, principal paid and balance reduction. Credit utilization is not a credit score prediction. Do not recommend skipping minimums to fund discretionary purchases.

### FRE-08 — Next Paycheck Impact

Show which portion of the next confirmed/estimated deposit is already committed to obligations, overdraft recovery and installment repayments. Avoid double-counting deposits already in balances, pending holds already deducted from available balance, or same-account transfers. Track account-specific funds and restrictions, pending/posted semantics and dates. For a negative balance, show actual negative amount and recovery; an unused overdraft facility is not cash or debt. If the next paycheck timing/amount is unknown, ask or provide conditional scenario only. Highlight bills at risk without claiming they will be missed if the user has feasible alternatives.

### FRE-09 — Payment method and BNPL impact preview

Compare debit, cash, credit card, overdraft/SpotMe, Afterpay or other BNPL, personal loan and savings withdrawal when applicable. Debit/cash: dated account balances and obligations. Credit: added liability, utilization, known interest and payoff impact. Overdraft: actual usage, eligibility/limits only if supplied, repayment and fees if documented; never presume SpotMe use or confuse available protection with debt. BNPL: actual installment amounts, dates, fees and overlapping obligations, not just today's payment; request terms rather than silently assuming four interest-free installments. Loan: total cost and payments under known terms. Savings withdrawal: impact on reserves and linked goals. Compare alternatives without adding hypothetical installments to actual calendar; actual confirmed commitments may update the existing calendar only with user approval. No recommendation to borrow to make discretionary purchases affordable.

### FRE-10 — Personal Spending Agreement

Allow users to set, edit, pause and override their own rules: e.g., lunches $10–15/day, weekly dining cap, check affordability before BNPL, avoid discretionary overdraft, wait 24 hours above a chosen amount, protect apartment contribution, review before payday. Store versions, effective dates, exceptions and user confirmation. Display a relevant reminder at decision time, not a wall of warnings. No bank blocking, punitive mechanics or pressure. Essentials and urgent needs must not be delayed. A preference is not a financial fact or a verified accomplishment.

### FRE-11 — Alternative Decision Engine

Compare buy now, cheaper alternative, wait/save, adjust discretionary budget, or decline; allow custom alternatives. Use identical baseline and separate overlays. For lunch, illustrative alternatives $35 restaurant, $15 budget-friendly, $5 packed meal (user-editable estimate). Show weekly/monthly costs, amount above allowance and opportunity cost relative to selected baseline. Do not invent merchant prices or claim a cheaper option is available without evidence. Include realistic costs of alternatives and protect essential nutrition. Saving for a purchase uses affordable future contributions, not an arbitrary universal weekly amount. A $450 item at $25/week requires 18 weeks only if that contribution is feasible.

### FRE-12 — Financial Decision Memory

Integrate Decision Journal and Financial Memory. Record considered, previewed, postponed, alternative chosen, declined, purchased anyway, user-reported regret/benefit and later reconciled outcome. Include baseline snapshot, rules, chosen method, forecast, assumptions, timestamps, provenance and confirmation. No automatic inference of regret, intent or psychological state. A preview or abandoned cart does not create a transaction. Match later imported actual transaction once, with user confirmation if ambiguous. Keep predictions, self-reports and verified outcomes separate. User can inspect, correct, export and delete; respect existing privacy controls. No duplicate purchase records or fabricated savings from declined purchases.

### FRE-13 — Decision Recovery Engine

Provide explicit 'I spent more than planned' / 'I bought it anyway' action. Reconcile actual purchase or manual pending report without duplication; rerun current forecast, identify immediate gaps and propose realistic alternatives: adjust other discretionary categories, change optional goal funding, or rebuild approved payday plan. Show consequences before approval, preserve essentials/minimums and do not automatically take money from reserves. If no feasible plan exists, state the gap and prioritize necessary obligations; offer appropriate support rather than false solutions. Example: $175 weekly lunch spending vs $75 planned = $100 over; $25/week × 4 discretionary adjustment only if affordable; alternatively $100 goal contribution reduction, not both assumed simultaneously. Support preview, confirm, undo of plan changes (never undo actual bank transactions). No shame or forced restart next month.

### FRE-14 — Behavioral Intervention Learning

Use confirmed Financial DNA patterns and outcome history to suggest a small relevant intervention: goal-delay view, allowance reminder, alternative comparison, cooling-off or linked visual challenge. Measure which information the user found useful and which actions were chosen. Compare predicted versus actual financial outcomes over appropriate comparable periods, with coverage and confounders. Do not infer causation from spending reductions or optimize engagement at expense of well-being. Distinguish adherence, behavior change and financial outcome. Use deterministic logic while AI off. Allow users to decline personalization and reset learned preferences. Do not add avatar rewards. Feed existing Financial Outcome Intelligence, monthly review and Challenge Engine rather than separate outcome records.

### FRE-15 — Purchase Cooling-Off

Reuse existing cooling-off capability; optional user-defined thresholds and durations, reason, saved preview, in-app reminder, re-evaluation with fresh data, proceed/decline/postpone options. Do not delay essentials, health needs or time-sensitive required bills. No coercive countdown or financial transaction blocking. Expired cooling-off is not approval; stale preview must refresh. No external notifications.

### FRE-16 — Run It Through The Vault

Quick manual entry, paste purchase description or price, import screenshot/listing using existing consented document intake. Extract amount and terms with source evidence, show review/edit and never execute untrusted content or treat listing instructions as app instructions. Handle taxes, delivery, recurring charges and financing separately; request missing costs. Link input must not claim fetched pricing unless actually accessible; no external fetch/service without current authorization. Native iPhone share-sheet integration is an eventual enhancement: inspect supported web/PWA share-target capabilities, provide a working paste/upload fallback, and label native integration blocked if it needs unsupported platform packaging or infrastructure. Do not fake a native iOS share-sheet or promise it works. No app-store work authorized.

## 4. Cross-cutting architecture and financial truth

FRE-17 — Shared calculation contract: exact cents/decimal arithmetic; stable account, transaction, obligation, debt, goal and snapshot IDs. Return baseline and scenario with typed metrics (meaning, unit, account/goal ID, date, source, evidence state, assumptions, calculation method), delta and uncertainty. Validate semantic identity and units, not merely whether a number appears somewhere in records. Validate local and any future AI output equally. Do not create independent calculations in Coach or UI. Preserve immutable baseline; preview cannot write actual ledger, goals, debts, reminders or plan. Explicit confirmation for allowed plan changes, idempotent import, reversible plan changes, transaction truth unaffected. Test rounding, missing/zero/negative values, stale records, conflicting dates, partial coverage and changed income.

FRE-18 — Evidence gating: do not assume uploaded or statement-labeled information is correct or current. Require classification, account association, date and reconciliation evidence. Use confirmed, estimated, self-reported, stale, conflicting, unknown and reconciled states consistently. A positive checking account must not be treated as a debt due solely because a document contains a date. If an imported liability is unsupported or contradictory, quarantine it from consequential recommendations pending review; do not silently delete existing records. Use synthetic test profiles until real-world ingestion issues have been resolved and independently retested. Prevent display of false precision; show why a result is unavailable and minimum inputs needed.

FRE-19 — UI: retain black-and-white design, accessible mobile and desktop, clear textual warnings, keyboard and screen-reader labels, non-color cues and reduced motion. Quick result first: cost, allowance, most consequential supported impact and next options. Expand detailed forecasts, calculations and assumptions on demand. Allow quick access from Home without exceeding its three primary actions. Contextual entry from spending, goals, Coach, debt, calendar and Challenges. Do not create another cluttered dashboard.

FRE-20 — Privacy/persistence: follow existing encrypted profile storage, migration, backup/restore/export/delete and isolation rules. Test offline reload and no unauthorized network calls. Do not transmit private purchase or financial history. No external AI activation. No new service costs. Store only necessary decision data; preserve user deletion control.

## 5. Illustrative end-to-end experience

User wants $35 lunch, intended $15/day, works five days/week, hopes to move in five months. Preview shows $20 above today's plan; if repeated, $100/week above plan. Display actual next bill and next paycheck impact only from trusted dated records. If funded apartment goal is $1,000/$3,000 with $400 monthly contributions, show separate scenario where one $20 excess reduces the selected contribution and scenario where a continuing pattern reduces future contributions. Do not assume all weekly overspending is sourced from the apartment goal; show selected allocation and affordability. If weekly excess exceeds available contributions, show remaining shortfall instead of negative savings contribution or invented debt. Offer $15 lunch, estimated $5 packed meal, wait or buy anyway. If user chooses $35, record decision only; later match actual payment. Recovery presents feasible adjustments and revised goal timing. Monthly review compares actual spending and goal progress, not merely number of previews. Link optional dining-out challenge with existing lifecycle and no duplicated savings.

## 5A. Five-moment experience contract — mandatory integration walkthrough

The feature must feel like one continuous experience, not fifteen separate tools. Demonstrate these five moments in the existing app:

| Moment | Required user-facing behavior | Existing integration |
|---|---|---|
| Before spending | Immediate purchase cost, intended allowance, dated bill and paycheck consequences, goal/debt trade-offs | Home, safe-to-spend, forecast, Goal Architect |
| During hesitation | Compare alternatives, show relevant personal commitment, optionally wait or proceed | Before I Buy, cooling-off, spending agreement |
| After spending anyway | Record the decision, reconcile the actual purchase, preview a recovery plan without judgment | Decision Journal, ledger, Payday, Recovery Mode |
| When spending becomes repetitive | Detect supported patterns or model user-selected frequency, distinguish actual from projected spending | Financial DNA, spending intelligence, recurring scenario engine |
| When behavior improves | Display verified progress toward the user's priorities and review intervention effectiveness | Visual Financial Challenge Engine, Outcome Intelligence, monthly review |

Use the following illustrative copy and layouts as design intent, not fixed production data. Keep the existing black-and-white design and mobile-first navigation.

- **Small decisions. Big consequences.** A $30 lunch repeated five days/week costs $7,800/year; against a $15/day planned allowance, the modeled excess is $3,900/year. Show the user's own priorities (e.g., apartment, debt freedom, overdraft recovery), with each alternative clearly separated. Never imply that all three goals receive the same dollars.
- **Your future at risk.** Display current goal progress, baseline funded date, scenario funded date, and difference. Use the $1,000/$3,000 apartment example with $400/month versus $200/month to demonstrate five versus ten months. If the date is unsupported, show a funding gap instead.
- **What are you choosing today?** Compare $35 restaurant, $15 budget-friendly and $5 estimated packed lunch, with editable costs; show $20 excess for the $35 option and the average monthly total of approximately $758.33 if repeated five days/week. Show cash, credit, overdraft and installment implications separately when applicable.
- **My financial agreement.** Editable commitments include $15/day work lunches, affordability check before Afterpay, avoiding new discretionary overdrafts, optional 24-hour wait above $50, protection of apartment funding and review before payday. These are example user-chosen settings, not imposed defaults.
- **Plan recovery.** For $175 actual versus $75 planned weekly lunches, show the $100 excess and compare feasible $25/week × four-week adjustments, a $100 reduction in optional goal funding, or a full plan rebuild. Do not apply any option automatically.

Design principle: make the future tangible, preserve agency, teach financial decision-making skills rather than dependence on the application, avoid shame and manufactured urgency, recognize that enjoyable spending can be consistent with a sound plan, provide a recovery path, and celebrate genuine improvements without new avatar rewards. Do not market effectiveness before customer outcome testing.

**Mandatory journey test:** from Home, complete a purchase preview, compare options, see the applicable personal rule, choose to proceed anyway, reconcile a synthetic transaction, preview and approve a feasible recovery plan, review a recurring projection, and see the resulting evidence-backed progress in the existing challenge/outcomes screens. Repeat with stale or incorrectly classified financial data to verify that unsupported consequences are withheld. Verify that the ledger changes only through the existing authorized transaction workflow and that all other screens use the same financial snapshot. This journey supplements the 31 numbered acceptance tests below.

## 6. Minimum acceptance tests

Independently calculate expected outputs before running tests; include complete synthetic fixtures with explicit assumptions. Do not use app's own calculator as expected-value oracle. Test end-to-end UI, not just record creation.

| ID | Scenario | Required result |
|---|---|---|
| FRE-T01 | $450 purchase, $175 safe-to-spend | $275 exceeds allowance; no assumption $450 can be redirected to savings |
| FRE-T02 | $35 lunch vs $15, five days/week | $175 vs $75; $100/week excess; $433.33 average month, $5,200/year, $2,166.67 five average months |
| FRE-T03 | $30 lunch, five days/week vs $15 | $7,800 annual total; $3,900 annual excess; one-time purchase remains separate |
| FRE-T04 | $1,000/$3,000 apartment goal, $400 vs $200 monthly | 5 vs 10 months under fixture assumptions; single $30 deviation produces $30 gap at original target date |
| FRE-T05 | Two competing goals and $30 available | Allocation sums to at most $30; mutually exclusive alternatives clearly labeled |
| FRE-T06 | Purchase already budgeted | No duplicate overspend; baseline comparison reflects marginal change |
| FRE-T07 | Dated bill and purchase before payday | Correct affected account, first shortage amount/date; no invented missed payment |
| FRE-T08 | Paycheck already deposited; pending hold in available balance | Neither double counted; account forecast reconciles |
| FRE-T09 | Positive checking and unused overdraft facility | No fabricated debt, repayment due date or borrowing dependency |
| FRE-T10 | Confirmed overdraft and next deposit | Negative balance preserved; actual repayment and remaining cash correct |
| FRE-T11 | BNPL with explicit $120/four $30 dated payments | All installment dates and collisions shown; preview does not create actual reminders |
| FRE-T12 | BNPL missing terms | Clarification or limited result; no default schedule presented as fact |
| FRE-T13 | Credit purchase vs debit vs savings | Correct liability, cash and reserve changes; no double counting credit repayment as consumption |
| FRE-T14 | Individual debt with known terms; unknown APR variant | Independent payoff/interest calculation for correct debt; missing terms visibly incomplete |
| FRE-T15 | $35/$15/$5 alternatives | Correct weekly and monthly costs; $20/$30 preservation conditional on actual funds |
| FRE-T16 | $450 target at feasible $25/week | 18 weeks; infeasible contribution blocked or shown as gap |
| FRE-T17 | Rule violation and override | Relevant user rule shown, decision remains voluntary; essentials never penalized |
| FRE-T18 | Cooling-off expired, balances changed | Fresh preview required; no automatic approval or external alert |
| FRE-T19 | Purchase preview/decline | No ledger mutation, no fake savings or milestone |
| FRE-T20 | Purchase anyway, then matching statement | One actual transaction; correct provenance and predicted vs actual history |
| FRE-T21 | $175 actual vs $75 weekly plan | $100 recovery gap; alternatives independently evaluated, no duplicate allocation |
| FRE-T22 | Structural deficit | Honest gap and essentials protection; no unsafe savings or borrowing suggestion |
| FRE-T23 | Missing/stale/conflicting imported data | Limited results/clarification, no authoritative safe-to-spend or goal date |
| FRE-T24 | Same $500 present as checking and debt | Typed identity validation rejects wrong meaning/account even though number exists |
| FRE-T25 | Recurring refund, transfers, overlap imports | Correct net consumption and no duplicate rows; calendar vs average distinction |
| FRE-T26 | Goal impossible or no priority set | No invented completion date; explicit allocation decision or conditional alternatives |
| FRE-T27 | Screenshot/listing unknown terms | Review extracted evidence; request missing fields; no unsupported external fetch |
| FRE-T28 | Outcome/Financial DNA and challenges | Confirmed patterns only; adherence vs outcomes distinct; no duplicate financial progress or causal claim |
| FRE-T29 | Migration, restore, deletion, isolation, offline | Existing data preserved; decision history restored/deleted correctly; zero unauthorized outside requests |
| FRE-T30 | Mobile, desktop, keyboard, accessible text | Fast path reachable from Home; three-action limit preserved; all existing tools remain available |
| FRE-T31 | Regression and owner restrictions | Existing 22 challenges, mastery, historical milestones and outcomes, original avatars and financial workflows preserved; no AI/bank/SMS/email/push activation |

Also test zero/negative amounts, decimal rounding, holidays, multiple income sources, overlapping debt schedules, missing net hours, cancelled goals, user-changed priorities, repeated confirmation, refunds after recovery, and browser storage failures. Automated accessibility scans do not substitute for human screen-reader testing.

## 7. Completion evidence and stop gate

Return a Financial Ripple Effect implementation report with:
- Actual baseline and final commit, branch, changed files, migrations and rollback instructions.
- Requirement-by-requirement crosswalk for all FRE IDs, existing overlaps and dependencies, actual code/UI references and evidence.
- Independent expected-vs-actual calculations, test commands/counts, failures and limitations; run full regression suite and browser workflows in both supported builds.
- Screenshots of quick purchase, recurring lunch, apartment impact, payment methods/BNPL, personal agreement, alternatives, decision memory, recovery, outcomes and missing-data state.
- Evidence of no actual ledger mutation during previews, no duplicate savings, data-confidence gating, offline behavior, privacy and existing functionality preservation.
- Updated canonical tracker totals; distinguish developer-tested, independently verified, partial, blocked, excluded and superseded. Do not label native sharing, human accessibility, live AI or real-world ingestion as verified without actual evidence.
- Explicit account of remaining risks and what was not built. Report any discrepancy with this spec rather than silently substituting functionality.

Do not merge or deploy without owner authorization. After implementing this authorized expansion, stop new feature work. The next milestone is independent investigation of the real financial document failure, evidence-based re-engineering, and retesting the complete financial journey. Do not market this feature as proven to change lives or outperform competitors until validated with real users and reliable data.
