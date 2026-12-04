# Re-engineering Phase 3: behaviour, the one source, and the first look (gate evidence)

**Status:** built on the work branch, **not deployed**. The live site stays at build 65a5fa5 (Phases 0 to 2). Public deployment needs your approval.

**Kind of evidence:** developer testing on synthetic replica statements, with expected figures worked out from the replica's own lists. This is not real-world testing, held-out testing or independent verification, and the app is not declared repaired. Phase 4 (verification on your real documents) is still to come.

## 1. The financial picture is now the one source

Figures that were worked out separately now read the picture:

| Before | Now | Where |
|---|---|---|
| Payday's grocery, fuel and utility lines came from separate category averages, filtered by bill names | The picture's essential spending: cash spending by category, with rows that pay a bill left out | `src/server.js` paydayBuild |
| Budgets and spending trends came from their own category totals and months | The picture's purchases by category, over the picture's months | `src/brain.js` |
| The summary's "essentials" came from its own formula | The picture's essentials: bills, minimums, and essential day-to-day spending | `src/picture.js`, `src/brain.js` |
| Financial DNA had its own necessities, discretionary spending and minimums | The picture's figures | `src/phase2.js` dnaCtx |
| The money-health analyses had their own months and their own "essentials", and income averaged by calendar month | The picture's months, essentials and pay-schedule income | `src/intake.js`, `src/phase1.js` |
| The DNA root cause used a raw net of every row | The picture's margin and behaviour | `src/dna.js` |

**Checked:**
- P3-01: Payday's grocery and fuel lines equal the picture's monthly figures x 12 / 26, and the summary and budget categories equal the picture's.
- INV-6 browser pass: 14 further screens opened on a confirmed replica profile with no figure that conflicts with the picture.

## 2. Behaviour analyses (RE-19, AT-10)

These are patterns with their rows, never judgments. With too little evidence, an analysis says what it needs. Code: `src/behaviour.js`.

### Overdraft use

Worked out from each statement's opening balance and its rows. It reports:
- days below zero, and episodes (one that runs across two statements counts once)
- the deepest point, and what ended it (usually a paycheck)
- statements that ended below zero, and overdraft fees

A statement that never goes below zero gives "not seen".

### Short-term borrowing

Money that comes in labelled as a borrow or advance (or from a provider in a data list), then a payment back of at least as much within 35 days. It reports the cost, whether repayment fell on a payday, and whether it repeats in two or more months. A refund or a gift is not a draw.

### Saving and taking it back out

It reports money moved to savings, what came back, what came back within two weeks, and what stayed. More than half coming back reads as "round trips".

### On the replica household (worked by hand)

- **Overdraft:** one episode, Sep 1 to Sep 4. A $1,200 top-up left before the first paycheck ($412.35 - $1,200.00 = -$787.65), and the paycheck ended it.
- **Savings:** $175 in and $90 back (51%), both times within two weeks.
- **Borrowing:** none.
- **The earlier case replica:** 3 overdraft episodes (one carries across two statements), and 2 borrowing draws costing $3.75, both repaid on paydays.

## 3. Obligations that are not monthly

- Quarterly, six-monthly and yearly payments are proposed with their next due month, worked out from the gaps between at least two payments.
- An amount that varies is accepted only for metered services.
- A new "every 6 months" bill schedule runs through Payday (set aside from each paycheck), the bill form, the life calendar and every monthly conversion.

On test data: a $612 six-monthly premium, a quarterly water bill that varies, and a $145 yearly registration are all proposed. Two different purchases at the same shop six months apart are not. Code: `src/obligations.js`, `src/payday.js`.

## 4. Financial DNA needs evidence (INV-9)

- A profile from your records needs two months of statements and a repeating pattern:
  - advances repaid and taken again in two or more months, or
  - short-term credit used three or more times, or of two or more kinds, or
  - a card paid down and run up again together with other borrowing.
- One balance movement assigns nothing; such profiles are recorded as held.
- Repeating overdrafts that each end when a paycheck lands suggest the cash-flow profile.
- Root causes now include repeating advances, the balance dipping below zero before payday, and savings round trips, each with its evidence.

Code: `src/dna.js`.

## 5. Coach claims checked by meaning (RE-23, partial)

- A figure in a Coach answer is read with the label next to it: take-home, left each month, spending, bills, minimum, or balance. It must be that figure in the picture.
- Income presented as "left each month" is withheld, and so is day-to-day spending called "bills".
- A margin the picture is holding can't be stated at all.
- Colons and brackets now end a clause, and the label must sit within 40 characters of the figure. This prevents false alarms on correct answers, for example a paycheck line that lists bills.
- **Not yet:** every figure's account and period, and the older entity check still splits clauses at commas inside amounts (a pre-existing weakness).

Code: `src/coach2.js` (typedMetrics), `src/phase5.js`.

## 6. The first look (F-36)

`src/journey.js`, `/api/journey`, `public/vault-pic.js`. Seven steps, each saying what is done, what is left and where to go:
1. Add your documents
2. What I found
3. Confirm in one pass
4. Where you stand
5. What needs attention first
6. Patterns in your money
7. Your plan, paycheck by paycheck

**Priorities** are ranked from your own records:
1. contradictory records
2. accounts below zero
3. unconfirmed regular payments
4. a monthly gap
5. repeating advances or overdrafts
6. unknown debt balances
7. stale data
8. savings round trips

**Start** now opens this path instead of the older one-month flow. Home shows the start card, then "Your first look: N of 7 done" until the steps are done.

## 7. Investigations

| ID | Result |
|---|---|
| INV-1 (files missing) | **Reproduced on the baseline code (08aab62) with the replica batch.**<br>- All 15 files' rows went into one account, which was retyped to a credit card.<br>- The 3 month-name card statements produced no rows and only a proposal of extracted values each.<br>- The upload screen kept only the **last** proposal and re-rendered before any file's status line was shown, so files disappeared silently.<br><br>**Fixed:** every file has a status line ("values to review" for these), and every proposal is reviewed in turn ("Document 1 of 2"). Checked in both builds with two paystubs in one upload. |
| INV-3 (second card's rows on checking) | The card parser read the second card correctly (format "card", reconciled). The account resolver attached it to the only account. Fixed in Phase 0 (role-aware matching). |
| INV-5 (bank statement read as a utility bill or auto loan) | **Reproduced:** with utility-sounding or auto-loan payees, the baseline classifier said "utility_bill" or "auto_loan". The current classifier says "bank_statement" (rows never vote, Phase 1). |
| INV-6 (screens not exercised) | 14 screens opened on a confirmed replica profile in both builds: budget and spending, Goal Architect, life calendar, Memory, Decision Journal, Monthly review, Me/settings, Before I Buy, Challenges, Forecast, Progress, Roadmap, Simulator, Dashboard. No page error and no outside request. No figure conflicts with the picture. The one figure near take-home ($3,818.27) is "safe to spend now", a different figure. |
| INV-9 (profile from one balance movement) | Thresholds set (section 4). |
| INV-2 | Settled in Phase 2. |
| INV-7 | Needs you: whether a 16th document exists. |

Evidence:
- `reengineering/evidence/scripts/inv-baseline-replay.test.js` (run against a worktree of 08aab62)
- `reengineering/evidence/out/inv-baseline-replay.json`
- `reengineering/evidence/out/inv6-ui-{hosted,single}.json`
- screenshots in `reengineering/evidence/screenshots/inv6/`

## 8. Test evidence

### Automated tests

**425 tests, 0 failures** (`npm test`): the 418 from Phase 2 plus 7 in `test/reeng-phase3.test.js`.

| Test | Covers |
|---|---|
| P3-01 | Payday essentials, the budget categories and the summary all read the picture; the income analysis is the pay-schedule income |
| P3-02 | Overdraft: 3 episodes on the case replica, deepest -$178.80, a negative month-end counts as use (AT-10). Opposite: a statement never below zero gives "not seen". The household dips once (Sep 1 to 4, -$787.65, ended by a paycheck). No statement means no claim. |
| P3-03 | Borrowing: 2 draws, $75 borrowed, $3.75 cost, both repaid on paydays; "occasional" within one month, "repeating" across two. A refund and a gift are not draws. |
| P3-04 | Savings on the household: $175 in, $90 back (51%), 2 quick returns, "round trips" |
| P3-05 | Six-monthly, quarterly and yearly payments proposed with their next due month; different purchases not proposed; Payday sets aside $102 a month for the $612 six-monthly bill |
| P3-06 | INV-9 thresholds: no profile from one balance movement; repeated advances do assign one; one month of statements is held; root causes from the picture |
| P3-07 | The Coach: income given as "left each month" is withheld; spending called "bills" is withheld; a held margin is withheld; correct statements pass |

### Browser, both builds

| Check | Hosted | Single file |
|---|---|---|
| **p3-ui:** Home start card, then Start opens the first look | yes | yes |
| **p3-ui:** 12 statements + 2 paystubs in one upload; both paystubs say "values to review"; both proposals reviewed in turn | yes | yes |
| **p3-ui:** after one confirmation pass, 7 of 7 steps | yes | yes |
| **p3-ui:** priorities | the unknown car-loan balance; save an amount that can stay | same |
| **p3-ui:** patterns | overdraft (occasional), savings round trips, no borrowing | same |
| **p3-ui:** plan | next payday 2026-12-11 | same |
| **inv6-ui:** 14 screens, errors / outside requests | 0 / 0 | 0 / 0 |
| **p2-ui, after Phase 3:** hand-computed baseline (income, bills, minimums, spending, margin and range, flow, months, Friday paydays) | all 8 match | all 8 match |
| Page errors / outside requests | 0 / 0 | 0 / 0 |

**Screenshots:**
- `reengineering/evidence/screenshots/p3-{hosted,single}-01..07.png`: Home start, first look at the start, the review queue, after upload, confirmed, plan by paycheck, Home
- `inv6/` for the 14 screens

### Regression, re-run after Phase 3

| Check | Result |
|---|---|
| Phase 0, Phase 1 and Phase 2 journeys, both builds | no errors; same results as after Phase 2 |
| Ripple Effect and corrections journeys | no difference from the committed output |
| Challenges | pass |
| Home focus | at most 3 actions, nothing removed |
| `npm run test:e2e` | pass |
| Coach suites | pass |

**Existing tests changed:**
- The household replica's grocery merchant was renamed "Fresh Market Grocery" so the category rules recognise it. No totals change.
- `test/reeng-phase2.test.js` was updated to match.

## 9. Tracker

`npm run spec` gives 1,042 requirements:

| Status | Count | After Phase 2 |
|---|---|---|
| DONE (developer-tested) | 879 | 876 |
| NOT INDEPENDENTLY VERIFIED | 91 | 52 |
| PARTIAL | 19 | 31 |
| DEFECTIVE | 4 | 17 |
| NOT BUILT | 2 | 19 |
| NEEDS OWNER | 30 | 30 |
| NEEDS INFRA | 3 | 3 |
| CONTAINED | 5 | 5 |
| EXCLUDED | 9 | 9 |

- **Done:** RE-15 (extended), RE-16, RE-19, RE-20 (with the review queue), and AT-10.
- **Still partial:**
  - RE-23: the remaining parts of the Coach checks.
  - RE-25: held-out documents still pending.
  - RE-27: INV-7 needs you.
- **Moved from DEFECTIVE to NOT INDEPENDENTLY VERIFIED:** 13 items (DNA months, spending on the picture, overdraft and borrowing detection, profile thresholds, one MRI, coverage, the spending review). The behaviour profiles and MRI areas they cover moved with them. Built and developer-tested; not real-world verified.
- **Stay DEFECTIVE until your real-world re-test:** P2-07, DNA2-F02, GD-SYS-01, GD-CARD-4.2. Each is a failure on the real mixed upload.
- **Findings register updated:** F-07, F-21, F-22, F-23, F-24, F-26, F-36, F-42, F-43.

## 10. Limitations

- **Synthetic layouts only.** Real PDFs and held-out documents are untested; that verification stays pending (D5).
- **Behaviour depends on what the statements show.** Without an opening balance, overdraft use can't be worked out. A borrowing provider that writes neither "advance", "borrow" nor "repay", and isn't in the data list, is recognised only when the repayment names the same payee.
- **Six-monthly and yearly detection needs two payments,** so up to a year of statements for yearly bills. Otherwise they are added by hand.
- **The Coach checks are partial** (RE-23, section 5).
- **Your first look is a guided path, not a new engine.** Its priorities order what the picture, the integrity checks and Payday already say.
- **No deployment.** Phase 3 is on the work branch only. Phase 4 is your real-world re-test, compared with the original Claude in Chrome investigation.

## Deployment (owner-approved 2026-12-04 for controlled real-world testing)

- **Approval:** Phase 3 was approved for your real-world re-test. It is not the completion of the re-engineering, and the app is not production-ready.
- **Published:** main was fast-forwarded from 65a5fa5 (Phase 2) to **e7b6c8e**.
- **What e7b6c8e contains:** commit 01830be plus one commit (e7b6c8e) that only changes tests, the tracker and documents. No app code changed since 01830be (`git diff 01830be e7b6c8e -- src public scripts web` is empty).
- **Why that extra commit was needed:** on 2026-12-04 three tests depended on the date:
  - Two Coach conversations assumed which bills fall in the 14-day "due soon" window. They also failed that day on the already-deployed 65a5fa5, so the cause was the tests, not Phase 3.
  - The overdraft-coverage test assumed the paycheck in view always has enough optional money.
  - Their due days are now relative to today, and the overdraft test accepts a stated shortfall. The full suite passes with the clock set to 2026-12-01, 12-28, 2027-01-30, 03-31, 05-15 and 07-01, and today.
- **Publish run:** "Test and publish" run 47373710803 succeeded. The test job finished at 2026-12-04T16:15:05Z; the deploy job, which needs the tests to pass, finished at 16:15:21Z.
- **Live version:** the GitHub Pages deployment record is for commit e7b6c8e (2026-12-04T16:15:06Z).
- **Not checked from here:** this environment's network does not reach builtbydj.github.io. In the app, check **Me > Privacy, backup & account > Version**: it should show build e7b6c8e.
- **No schema change:** profiles and backups from 08aab62, 43f08d1 and 65a5fa5 open as before.
- **Rollback:** fast-forward main back to 65a5fa5 (Phase 2) if needed.
- **INV-7 closed:** you confirmed there were 15 documents and no 16th. RE-27 is done.
- **Tracker after this commit:** DONE 880, PARTIAL 18, DEFECTIVE 4, NOT BUILT 2, NOT INDEPENDENTLY VERIFIED 91.
- **Re-test protocol:** `reengineering/PHASE4-RETEST.md`.
