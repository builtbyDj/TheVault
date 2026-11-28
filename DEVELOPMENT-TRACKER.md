# The Vault - development tracker

Build order comes from THE-VAULT-POST-AUDIT-INTEGRATION-PLAN.md. Phases are sequential, and each one ends with owner review.

| Phase | Scope | Status |
|---|---|---|
| 0 | Repair the audit defects | Done on `claude/hopeful-bohr-ohz0ox`; **waiting for owner review** (`phase0/`) |
| 1 | Shared money truth and stability (safe-to-spend, dated cash forecast, recovery mode) | Not started |
| 2 | Loans, commitments, Living Financial Profile | Not started |
| 3 | Financial Life Simulator, Goal Architect | Not started |
| 4 | Event-driven pivots, life calendar | Not started |
| 5 | Coach 2.0 | Not started |
| 6 | Outcomes, release, verification | Not started |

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
