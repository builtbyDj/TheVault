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
3. Where does it start: the end of Phase 1, so the ledger it reads is already trustworthy, or its own phase after Phase 2? (Recommendation: intake, reconciliation and spending intelligence at the end of Phase 1; profile, MRI and root cause in Phase 2.)
