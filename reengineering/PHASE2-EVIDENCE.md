# Re-engineering Phase 2: one picture (gate evidence)

**Status:** built on the work branch, **not deployed**. Public deployment needs your approval.

**Kind of evidence:** developer testing on synthetic replica statements that I wrote. The expected figures were worked out by hand from the replica's own lists (`test/replica-hand.js`), never by calling the app's code. None of this is real-world testing, held-out testing or independent verification.

**What this phase is and isn't:** Phase 2 is one stage of the corrective plan. It is not the completion of the re-engineering, and the app is not declared repaired.

## What Phase 2 adds

| Requirement | Change | Where |
|---|---|---|
| RE-14 | **Transfers between your own accounts are paired across documents.** A pair needs all of these:<br>- opposite sides<br>- the same amount<br>- a few days apart<br>- two of your accounts<br>- a description that names the other account (its provider, name or last four digits) or says "transfer"<br><br>Pairs are never spending or income, whatever a category rule says. A payment to another person is never paired. A same-amount coincidence with no evidence waits for your answer. | `src/reconcile.js`, `src/transfers.js` |
| RE-14 / AT-01 | **Accounts that appear only in transfer descriptions** (a savings account with no statements here) are proposed once. One confirmation adds the account, and its transfers then count as moving your own money. Its balance stays unknown, not $0. | `/api/reconcile`, `/api/reconcile/mentioned` |
| RE-17 | **Income is worked out from the pay schedule first.**<br>- The schedule (weekly, biweekly, semi-monthly or monthly) comes from the gaps between paychecks.<br>- Monthly income = average paycheck x paychecks a year / 12.<br>- The next payday comes from when your pay actually landed.<br>- No schedule means no invented income.<br>- Reimbursements and transfers are not pay. | `src/income.js` |
| INV-2 | **Paydays a day late:** not reproduced. The mechanism found in the code: the payday anchor came only from typed or paystub dates, never from when pay lands. A bank that posts pay early makes every projection late. Payday now uses the deposits when nothing was typed, and names any typed date that is off. | `src/server.js` paydayBuild |
| RE-15 | **Regular payments are proposed from every cash account**, by payee, amount band and timing. Each proposal comes with its rows.<br>- Rent paid from a wallet counts once; the top-up that funded the wallet never counts.<br>- Amounts that vary qualify only for metered services, or for payments of $25 or more that land once a month on about the same day.<br>- Groceries, dining, fuel, small purchases and subscriptions are never proposed.<br>- Nothing becomes a bill without your confirmation, and a loan becomes a debt with an unknown balance.<br>- While proposals are pending, the margin and free-to-spend money are held. | `src/obligations.js`, `/api/obligations`, `/api/obligations/confirm` |
| F-56 | **Four states for bills:** on file, you confirmed none, unknown, and incomplete. Incomplete means the statements show regular payments that aren't on file. Saying "no bills" does not hide rent the statements show. | `src/obligations.js` state, `src/integrity.js` OBLIGATIONS_INCOMPLETE |
| RE-16 / RE-07 | **The financial picture.** One object, rebuilt from evidence every time. It holds:<br>- accounts and balances with their dates<br>- income<br>- obligations<br>- debts<br>- day-to-day spending from cash accounts<br>- transfers<br>- the integrity checks<br>- open questions<br>- the monthly margin as a range<br><br>The monthly flow (read by Future, Coach, Goal Architect and Home), Payday income, Debt and the MRI all read it. The margin is held whenever an integrity check suspends margins, including when bills are unknown. | `src/picture.js`, `src/brain.js`, `/api/picture` |
| RE-18 | **One MRI.** Financial DNA and the game screen show the same eight areas with identical scores. The overall figure is the plain average of the known areas, labelled as such. | `src/mri.js` |
| RE-22 | **Payday funds every confirmed goal contribution** in goal order, each up to what is left. Any shortfall is stated per goal and as a warning. | `src/payday.js` |
| Generalisation | **A layout no longer implies a bank's name.** Bank statements in the neobank layout were named "Chime" even when the statement never says so. An unnamed bank now stays unnamed, and the account keeps your name for it. | `src/statement.js`, `src/accounts.js` |
| Generalisation | **A wallet's provider comes from its own header.** The first header line is used when no known name is printed, so the wallet is "Pocketpay wallet" instead of "Wallet 1". | `src/identify.js` |
| Experience | **Your money picture screen** has four parts:<br>- position, take-home and its basis, next payday, bills, spending, and what is left as a range or "held"<br>- one confirmation pass for regular payments, with editable amount and due day, and an untick to dismiss<br>- accounts mentioned in transfers<br>- what is still to answer<br><br>The upload report links to it, and the integrity banner's fix opens it. | `public/vault-pic.js` |

## Test evidence

### Automated tests

**418 tests, 0 failures** (`npm test`): the 411 from Phase 1 plus 7 Phase 2 tests in `test/reeng-phase2.test.js`.

| Test | What it covers |
|---|---|
| P2-01 | Three checking-to-wallet top-ups pair 1:1, even with a "Housing" category rule in place. Housing comes out at $1,180 (the rent alone). A payment to another person is not paired. |
| P2-02 | The savings account ending 4410 is proposed once, with 9 rows ($175 out, $90 back). It is never added without confirmation. Its balance stays unknown. Sweeps are not income or subscriptions. It is not re-proposed after a re-import. |
| P2-03 | 7 biweekly paychecks give $3,792.80 a month, exactly mean x 26 / 12. The old calendar average said $4,084.55. The next payday falls on a Friday, and a reimbursement is not pay. Opposite cases:<br>- semi-monthly pay on the 1st and 15th<br>- monthly pay<br>- weekly pay<br>- irregular deposits, which give no invented income |
| P2-04 | Exactly five proposals: rent from the wallet ($1,180), the car loan, power (varying, $95.53), phone and insurance. Six things are not proposed: groceries, dining, fuel, a deli, a payment to a person, and a subscription on a card. Further checks:<br>- nothing is added before confirmation<br>- confirm 4 and dismiss 1: the loan's balance stays unknown, and the dismissed payment stays dismissed<br>- a backup restored into a new profile keeps the same state<br>- the four bill states |
| P2-05 | **Hand-computed baseline, end to end.** Before confirmation, the margin is held and there is no personal allowance. After the one confirmation pass:<br>- 3 months covered<br>- income, bills, minimums, spending by month, and the margin with its low and high all match the hand figures to the cent<br>- the monthly flow is $1,303.64 (the picture's margin)<br>- Payday takes the schedule from the deposits ($1,750.52 per Friday paycheck)<br>- the MRI is identical on DNA and the game screen<br>- Debt shows the same minimums<br>- a personal allowance appears only on paychecks where every bill and minimum is funded |
| P2-06 | Other wording and providers:<br>- a wallet top-up is paired because the description names the provider<br>- a payment to a person is never paired, even when the same amount comes back<br>- a same-amount coincidence is not auto-paired<br>- a transfer to an unknown account ending 9921 waits for your answer |
| P2-07 | Four contributions ($400, $150, $100 and $50) make four lines in goal order, totalling $700, after bills. When the paycheck can't cover them, the shortfall is stated and bills stay funded. |

### The hand-computed baseline (replica household, Sep-Nov 2026)

| Figure | Hand-computed | App (API, hosted, single file) |
|---|---|---|
| Take-home a month | 7 paychecks averaging $1,750.52, x 26 / 12 = **$3,792.80** (the calendar average would say $4,084.55) | $3,792.80 |
| Bills | rent $1,180 + power $95.53 + phone $82.10 + insurance $128 = **$1,485.63** | $1,485.63 |
| Minimums | Northwind $38 + Lumen $52 + car $410.60 = **$500.60** | $500.60 |
| Day-to-day spending | Sep $461.30, Oct $584.20, Nov $463.30; average **$502.93** | same |
| Left each month | **$1,303.64** (range $1,222.37 to $1,345.27) | same; held until obligations were confirmed |
| Next payday | Friday 2026-12-11 | 2026-12-11 |

### Browser, both builds

`reengineering/evidence/scripts/p2-ui.js`; outputs in `reengineering/evidence/out/p2-ui-{hosted,single}.json`. The 12 household files were selected together and filed in one confirmation pass. Then, on the money picture screen, the savings account was added and the regular payments were confirmed.

| Check | Hosted | Single file |
|---|---|---|
| Held before confirmation | OBLIGATIONS_INCOMPLETE | same |
| Income, bills, minimums, spending, margin and range, monthly flow, 3 months, Friday paydays match the hand figures | all 8 true | all 8 true |
| Payday's schedule from deposits | pay_schedule, paycheck_amount, next_payday | same |
| One MRI on DNA and the game screen | identical | identical |
| Page errors / outside requests | 0 / 0 | 0 / 0 |

**Screenshots:** `reengineering/evidence/screenshots/p2-{hosted,single}-01..04.png`:
- 01: picture held
- 02: picture after confirming
- 03: Payday
- 04: Home

### Regression, re-run after Phase 2

| Check | Result |
|---|---|
| Phase 0 journey (both builds) | No errors, no outside requests. The only differences from the committed Phase 0 output: the checking account is no longer guessed to be "Chime" (it is "Main account"), and one held-reason sentence now also says margins are held. |
| Phase 1 journey (both builds) | All 15 files identified; no account changed type. Differences:<br>- the wallet is named "Pocketpay wallet", from its header<br>- the checking account is not named "Chime"<br>- the integrity issue is now "incomplete" (the replica statements show rent, car and other regular payments), not "unknown" |
| Ripple Effect and corrections journeys (both builds) | No difference from the committed output |
| Challenges | Pass |
| Home focus | Pass: at most 3 actions, nothing removed |
| `npm run test:e2e` | Pass |

**Existing tests changed (expectations, not weakened):**
- `test/accounts.test.js`: a statement that names no bank now has no bank name.
- `test/v3-api.test.js`:
  - The sample data shows insurance, utilities, phone, internet and two card payments that the test never entered as bills. The flow is now held until they are confirmed, so the test confirms them the way a person would.
  - Payday's first action is a correct shortfall note, so the giving action is looked for anywhere in the list.
- `test/game-api.test.js`: the game screen's MRI has the same eight areas as Financial DNA, and is checked to be equal to it.

### Backup compatibility

- No schema change (still version 15) and no new tables.
- A dismissed proposal is stored as a profile value. Confirmed proposals are ordinary bills and debts.
- An export restored into a new profile reproduces the same state (P2-04).

## Tracker

`npm run spec` gives 1,042 requirements:

| Status | Count | After Phase 1 |
|---|---|---|
| DONE (developer-tested) | 876 | 863 |
| NOT INDEPENDENTLY VERIFIED | 52 | 44 |
| PARTIAL | 31 | 34 |
| DEFECTIVE | 17 | 25 |
| NOT BUILT | 19 | 29 |
| NEEDS OWNER | 30 | 30 |
| NEEDS INFRA | 3 | 3 |
| CONTAINED | 5 | 5 |
| EXCLUDED | 9 | 9 |

- **Done in Phase 2:** RE-07, RE-14, RE-15, RE-17, RE-18, RE-22, and AT-01, AT-05, AT-06, AT-07, AT-08, AT-09, AT-11.
- **RE-16 stays PARTIAL.** Payday's essentials lines and the DNA pattern analyses still read their own category averages (Phase 3).
- **Moved from DEFECTIVE to NOT INDEPENDENTLY VERIFIED:** EX-04, R-MA-2, DNA1-S03, DNA1-A08, EX-10, GD-FORGOT-02, EX-05, DNA2-U9. They work on replica text but have not been tested on real documents.
- **Findings register updated:** F-09, F-11, F-12, F-14, F-16, F-20, F-22, F-23, F-26, F-28, F-45, F-50, F-56.

## Limitations

- **Replica only.** Real PDFs read with pdf.js are untested, and no held-out (unseen) documents exist yet, so that verification stays pending (D5).
- **Pairing needs evidence in the description.** Transfers whose descriptions name neither account and don't say "transfer" wait for your answer. That is safe, but it means another question.
- **The detector needs at least two months** and roughly one payment a month. Quarterly, yearly or brand-new bills are not proposed; they are added by hand.
- **Margins with no statements.** For a profile with typed income and bills but no statements, day-to-day spending is unknown. The margin is then shown as the most it could be, labelled, as before.
- **RE-16 remainder:** Payday essentials and the DNA analyses (Phase 3).
- **Not built yet:**
  - the facility analyses (overdraft use, short-term borrowing, savings round trips), RE-19 / AT-10
  - DNA confidence on real inputs (INV-9)
  - the Coach's typed claim checks (RE-23)
  - the full onboarding journey (Phase 3)
- **Account naming.** A checking account whose bank isn't printed keeps the starting name ("Main account") until you rename it.
- **Open investigations:** INV-1, INV-3, INV-5 and INV-9; INV-7 needs you.

## Deployment (owner-approved 2026-12-01 for controlled real-world testing)

- **Approval:** you approved Phases 1 and 2 for controlled real-world testing, not as completion of the re-engineering.
- **Published:** main was fast-forwarded from 43f08d1 (Phase 0.1) to **65a5fa5**, with no other changes.
- **Publish run:** "Test and publish" run 46750029320 succeeded. The test job finished at 2026-12-01T21:33:20Z; the deploy job, which needs the tests to pass, finished at 21:33:36Z.
- **Live version:** the GitHub Pages deployment record is for commit 65a5fa5 (2026-12-01T21:33:21Z).
- **Not checked from here:** this environment's network does not reach builtbydj.github.io, so the live `version.json` was not fetched. In the app, check **Me > Privacy, backup & account > Version**: it should show build 65a5fa5.
- **Phase 0 protections are in this build:** integrity checks, held free-to-spend money, no account retyping, and repair with undo. The Phase 0, Phase 1 and regression journeys above ran on it.
- **No schema change:** existing profiles open as before, and backups from 08aab62 and 43f08d1 restore as before.
- **Rollback:** fast-forward main back to 43f08d1 (Phase 0.1) if needed.
- **Re-upload:** follow `reengineering/REUPLOAD-INSTRUCTIONS.md` (back up first, then test in a separate Vault).
