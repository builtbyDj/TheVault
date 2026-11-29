# Phase 2 - loans, credit, Living Financial Profile, auto-fill and Financial DNA: report

Branch `claude/hopeful-bohr-ohz0ox`; `main` is untouched. Synthetic data only. Spec items P2-01 to P2-17: **16 DONE, 1 PARTIAL** (P2-12, with the remaining part moved to P4-01).

## What a person gets

| Item | What it does | Where |
|---|---|---|
| P2-01 Loan intelligence | Payoff schedule (monthly or daily interest, variable-rate scenario); refinance and consolidation with fees, break-even month and a "lower payment is not cheaper" warning; car equity and what rolling negative equity into a new loan does; true cost of payday loans and BNPL; federal vs private student loans with the official source. Debt payoff projections now follow each lender's interest method; debts with no method are named as estimates (OC-01) | `src/loans.js`, `src/debt.js`; Loan math screen |
| P2-02 Credit intelligence | Utilization per card and overall; paydown to 30%; two honest payoff orders (least interest, fastest utilization relief); pay-before-closing-date timing; reported (statement) vs current balance; payment history, collections, inquiries and age factors; score history only from real sources. **Never predicts a score** | `src/credit.js`; Credit screen |
| P2-03 to P2-06 Living Financial Profile | 24 optional facts (all 13 add-on items plus non-negotiables, retirement age, debt-free date and more). Each is kept as a fact, estimate, preference or intention: "plan to buy a car" is never a loan. Facts link to debts and accounts, and can be edited, deleted and exported | `facts` table; Your living profile |
| P2-07 What I've learned | Every value with one of six statuses: source verified, user confirmed, estimated, missing, conflicting, outdated. Lists what is still needed (for example, "upload the car loan statement - I will not estimate a balance without evidence"). Completeness with its formula | What I've learned |
| P2-08 Document readers | Credit score screenshot, credit report, student loan, auto loan, lease, insurance, retirement statement, job offer, utility bill, paystub breakdown. A value is shown only with the text it came from; you review before saving; saving goes through the conflict detector | `src/readers.js`; Add a month review card |
| P2-09 Financial DNA | Ten behaviour profiles shown with behaviour-first names ("Intentional Spending Journey", "Building Financial Stability", and so on). Each appears only with its evidence and is confirmed or set aside by you. Strengths. MRI with 8 dimensions, each with its formula and an "unknown" state; doubling income and costs leaves every score unchanged (no low-income penalty); knowledge only from the knowledge check; credit "Not provided" | `src/dna.js`; Your Financial DNA |
| P2-10 Root cause | Structural, income, spending, timing, debt, emergency, behaviour and knowledge causes, ranked by urgency, money at stake and feasibility, with evidence and the matching tool. Person A ($3,200 income, $3,400 necessities) comes out structural; Person B ($3,200, $2,000) comes out spending | DNA screen |
| P2-11 Interview | Questions generated from your records (delivery spending, savings taken back out, borrowing, payday spending), blind spots (car insurance, registration, pet costs, yearly subscriptions) and the 12 ambition questions. Answers are saved as profile facts | A few questions |
| P2-12 Income tools (partial) | Income Center, job-offer comparison ($54,000 to $75,000 = +$21,000, +38.9%; take-home only when entered), raise allocator, irregular-income smoothing, lifestyle-creep check, behaviour experiments, a second job counted in the forecast. **Not yet:** payday plans that combine two paycheck schedules (moved to P4-01) | Income center |
| P2-13 Academy | 26 lessons covering every topic gap, each with a quick check and an official source; spaced review. No yearly figures restated - the lesson links where to check | Learn |
| P2-14 No default tax rates | The invented 22% (scenarios) and 25% (side income) rates are gone; you are asked | `src/intel.js` |
| P2-15 Old retirement accounts | Guided search checklist and a tracker | Old retirement accounts |
| P2-16 Self-employment set-aside | Self-employment tax per IRS Schedule SE (15.3% on 92.35% of profit); income-tax rates only as you enter them | Income > tax set-aside |
| P2-17 Investing steps | Bills, cushion, match, high-interest debt, basics, an amount per paycheck - education, not advice | Start investing |
| First run (owner decision DEC-05) | A new person sees "Let's understand your money" with **Start** or **Skip to payday planning**. It stays available under Me > Your Financial DNA | Home |

## Evidence

| Check | Result |
|---|---|
| `npm test` | **238 tests, all pass**. Phase 2 adds `test/phase2.test.js` (19 tests) and `test/ui-names.test.js` |
| Browser, Phase 2 screens, single file | first run with start/skip; lease and credit-score screenshot reviewed and saved through Add a month; DNA, learned, interview, profile, credit, loans, income, old 401(k), set-aside, investing, academy. 0 errors, 0 external requests, **0 accessibility findings on 12 screens** |
| Hosted build and Phase 0/1 regressions | Phase 0 browser audit, Phase 0 UI, Phase 1 UI and Phase 2 UI all pass on the single file and the hosted build; e2e 13/13. Results in `phase2/evidence/out/` |

## Problems found and fixed during Phase 2

- A reader misread "Hard inquiries in the last 12 months: 3" as 12. Fixed, and covered by a test.
- The set-aside sentence said $1,412.95 while the value was $1,412.96. It now rounds once.
- A new script reused a global name (`STU`) and failed to load. Phase 1 had also silently replaced the original invoice and balance-transfer functions with duplicates; those duplicates are removed and the menu links to the originals. `test/ui-names.test.js` now fails on any new collision.

## Changed test assertions

| Test | Old | New | Why |
|---|---|---|---|
| `intel.test.js` scenarios | a raise used an assumed 22% tax | asks for take-home or a rate; with 22% entered, it works | P2-14: no invented tax rates |
| `intel.test.js` income streams | 25% set-aside assumed | none without a rate; with 25% entered, $225 | P2-14 |
| `intel-api.test.js` | raise scenario without take-home | take-home given | P2-14 |

## Data

- Schema version 6 (additive): `facts`, `credit_scores`, `credit_factors`, `old_accounts`, `experiments`, `lesson_progress`.
- All of these are in backups (IDs remapped on restore) and in profile deletion.
- An older build refuses version-6 data rather than misreading it.

## Requirements coverage

`npm run spec`: **787 requirements - DONE 464 · PARTIAL 113 · NOT BUILT 190 · CONTAINED 5 · NEEDS OWNER/INFRA 15** (after Phase 1: DONE 287).
