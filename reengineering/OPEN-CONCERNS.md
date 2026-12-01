# Financial Intelligence Re-engineering and Product Validation: starting record

This file was recorded on 2026-12-01 at the owner's direction. It is a record, not a plan of work. No repair is started from it. The next phase begins from the owner's independent investigation findings (Claude in Chrome comparing the original documents with the app's behaviour).

## Baseline

- **Development baseline:** commit `08aab62`, which is on `main` and deployed to GitHub Pages on 2026-11-30.
- **Tag:** the commit hash itself is the reference. A tag `baseline-2026-12-01` was created in the working session but could not be pushed to GitHub (the connection was cut on every attempt). The owner can add it on GitHub if wanted.
- **Tests at the baseline:** 379 automated tests pass. The browser journeys pass in the hosted and single-file builds.
- **Tracker at the baseline:** 1,002 requirements, `npm run spec`:

  | Status | Count |
  |---|---|
  | DONE (developer-tested) | 928 |
  | NEEDS OWNER | 30 |
  | NOT INDEPENDENTLY VERIFIED | 15 |
  | PARTIAL | 12 |
  | EXCLUDED | 9 |
  | CONTAINED | 5 |
  | NEEDS INFRA | 3 |
  | NOT BUILT | 0 |

- **What the numbers mean:** "developer-tested" is requirement coverage. It is not independently verified product readiness.
- **Feature freeze:** in force. No new features, and no speculative repairs.

## Standing restrictions

- External AI stays disabled.
- No bank connectivity.
- Reminders are in-app only: no SMS, email or external push notifications.
- No paid infrastructure.
- Real documents stay out of the repository (`private-fixtures/` is git-ignored and is never committed or printed).
- Account numbers are masked to the last 4 digits.
- All current functionality and development evidence are kept.

## Open architectural concerns

### 1. Payday funds only one goal per paycheck

- **Where:** `src/payday.js`, `generatePlans`, at the `const goal = ...` line.
  - Payday picks a single goal: the first one with a confirmed contribution, otherwise the first open goal.
  - It gives that one goal a `goal` line. The line key is also single.
- **The gap:** Goal Architect and the Ripple Effect build each goal's timeline from that goal's own confirmed contribution. So what Goal Architect promises can differ from what Payday funds.
- **Owner example:** Apartment $400, Emergency fund $150, Vacation $100, Vehicle maintenance $50.
  - That is $700 a month in confirmed commitments.
  - Payday should account for all $700 (subject to what each paycheck can afford, after bills, essentials and minimums), not only the Apartment's $400.
- **Related:** the emergency fund also has its own Payday line (`emergency`), weighted separately from goals. How that interacts with an "Emergency fund" goal needs the same review.

### 2. Document interpretation and semantic validation are not sufficiently verified

- **What exists:** extraction, classification and reconciliation are developer-tested on synthetic fixtures. That includes:
  - the statement parsers and readers
  - the inbox classifier
  - the conflict detector
  - data confidence
- **The gap:** they are not verified against a real person's mixed set of documents. There is no general layer that checks whether an interpreted value makes financial sense in context, for example:
  - a liability that mirrors a cash balance
  - a payment counted as income
  - one account read as two

### 3. The Chime quarantine is a narrow rule, not general understanding

- **Where:** `src/phase8.js`, `gate()`.
- **What it does:** it holds back a liability that is:
  - linked to a positive cash account, or
  - named like a positive cash account and has no APR or limit, or
  - carrying an open conflict.
- **The gap:** it catches one known contradiction. It does not establish what each record means, and other misclassifications pass through.
- **What is needed:** a general financial understanding and validation architecture, not one patch per bank or per mistake.

### 4. The Coach's validation is lexical

- **Where:** `src/coach2.js`, `validate()`.
- **What it does:** it checks that the figures in an answer appear among the engine's facts.
- **The gap:** it does not check the meaning of a figure: which account, which period, which basis. The Ripple Effect's typed metric contract (`ripple.metric` / `validateClaims`) is not used by the Coach.

### 5. The real 16-document intake failure is unresolved

- **Tracker row:** FRE-RW, NEEDS OWNER.
- **What happened:** the owner's real onboarding with 16 documents failed. That includes a possible obligation invented from a positive Chime checking balance.
- **Status:** not diagnosed. It is the first input to the next phase.

## Next phase (owner's stages)

1. Independent investigation: Claude in Chrome reviews all 16 documents and the existing profile.
2. Financial truth audit: what the documents say vs what The Vault interpreted.
3. Architecture assessment: repair, replace or integrate.
4. Re-engineering of the intelligence and data flow.
5. Full-system integration audit: every engine works from the same reconciled information. Concern 1 is an example of this kind of inconsistency.
6. Independent financial testing: calculations, classifications, recommendations and edge cases.
7. Customer experience testing.
8. Competitive assessment against Origin and Cleo.
9. Financial outcome validation.

The six product layers depend on layer 1, Financial Understanding. It is the main unresolved problem.

Still pending and not marked verified:
- native iPhone sharing (blocked)
- the web share target on a phone
- human screen-reader testing
- real-user validation
- security validation
