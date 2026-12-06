# Completion report: Financial Intelligence (2026-12-05)

**Workstream:** Financial Intelligence. It is reported separately from Product DNA (`docs/product-dna/COMPLETION-2026-12-05.md`).

**Branch:** `claude/hopeful-bohr-ohz0ox`, commits `bf23afb` (bill matching) and `9e3485f` (test waits).

**Live build:** 1743ce6, unchanged. Nothing was deployed.

**Data:** synthetic fixtures only.

## The owner's requirements (2026-12-05)

1. "Approve the F-85 bill-matching correction on the development branch. Prevent ambiguous merchant matching, preserve confirmed payee relationships and request confirmation when necessary. Verify all downstream financial calculations affected by the correction."
2. "Correct the remaining five browser test scripts with the same upload-completion weakness."
3. "Keep live build 1743ce6 unchanged during my real-world testing. Any subsequent release must be reverified against the corrected financial calculations."

## 1. Fixed

### F-85: bill matching (`src/billmatch.js`, one rule used everywhere)

**Before.** A bill claimed any withdrawal whose description contained any one word of 4+ letters from the bill's name, even inside another word. For example, "Market Street Parking" took four grocery purchases out of spending.

The older flexible-spending figure (`brain.flexAvg`, used by the income tools) had a second copy of the rule. That copy had no due-day window and no category protection.

**Now.** A withdrawal counts as a bill's payment by name only in one of these cases:

| Case | Example |
|---|---|
| You said so | "Yes, it is that bill", or the bill was confirmed from that payee's regular payments |
| The payee is the bill's own name | a bill created from CITY POWER AND WATER |
| Every distinctive word of the bill's name appears as a whole word, and no other payee qualifies | "Netwave Internet" and NETWAVE INTERNET AUTOPAY |

**Ambiguous matches are asked about, never guessed.** This applies to:
- a payee that shares only some words with the bill
- two payees that both qualify, such as "Depot" with HOMEWARE DEPOT and OFFICE DEPOT

Until the person answers, the payment counts as spending. The question appears in three places:
- "Still to answer" on Regular payments, with **Yes, it is that bill** and **No, it is not**
- the Evidence Center, under figures to confirm
- the money picture's questions

**Confirmed payees are kept.** Each answer is stored with its bill (profile key `bill_links`, no schema change, so the rollback to schema 15 still works).
- Confirming a bill from regular payments records its payee automatically.
- "No" ends any match to that bill, by name or by amount.

**The amount rule is unchanged** (about the amount within 2%, within 3 days of the due day, not discretionary, not in a month already paid by name: F-70, F-81). Each payment it takes is now listed for confirmation.

**One rule everywhere.** The money picture, the regular-payments detector and `brain.flexAvg` all call `src/billmatch.js`.

**New route.** `POST /api/bills/match {billId, payee, answer}`:
- 404 for an unknown bill
- 400 for an answer other than yes or no
- each answer is written to the audit log

### F-86: test waits (no app change)

`reengineering/evidence/scripts/upload-wait.js` holds the waits proven in `portfolio-ui.js`:

| Step | Ends when |
|---|---|
| Upload | a **new** upload report lists this batch, and the app's own counters show nothing running |
| "File these" | its filing call has returned |

The time of each step is recorded in the results.

**Scripts corrected:** `pdf-batch-ui.js`, `docs-ui.js`, `p1-ui.js`, `p2-ui.js`, `p3-ui.js` and `inv6-ui.js`.

A sweep found the same weakness in two more scripts, which I also corrected:
- `rollback-ui.js`
- `validation-ui.js`, which used fixed 6-second pauses

No browser script now waits for `#upreport` alone, or for a fixed pause after an upload or filing.

## 2. Tested

### Bill-matching probe (`bill-match-probe.js`)

One synthetic September statement, ten bills a person could plausibly enter.

| Bill entered | Before: flexible spending fell by | Now | Should fall by | Now asked |
|---|---|---|---|---|
| City Power and Water (control) | 92.18 | 92.18 | 92.18 | nothing |
| Netwave Internet (control) | 64.99 | 64.99 | 64.99 | nothing |
| Market Street Parking | **320.35** | 0.00 | 0 | GREENLEAF MARKET |
| Harbor Electric | 0 (refund lost its purchase) | 0.00 | 0 | HARBOR GOODS |
| Depot Self Storage | **37.49** | 0.00 | 0 | HOMEWARE DEPOT, OFFICE DEPOT |
| Home Insurance | **168.74** | 0.00 | 0 | GUARDPOINT AUTO INSURANCE ("home" no longer matches inside HOMEWARE) |
| Pronto Gym | **86.05** | 0.00 | 0 | PRONTO FUEL |
| Water Softener Rental | **92.18** | 0.00 | 0 | CITY POWER AND WATER |
| Kestrel Lawn Care, 86.00 due the 10th | 0 | 0.00 | 0 | OFFICE DEPOT 86.50, taken by the unchanged amount rule and now asked about. Its reimbursement waits under "Money back to confirm" until the answer |
| Kestrel Lawn Care, 41.50 due the 7th | 0 | 0.00 | 0 | nothing |

**Before: 7 of 10 cases wrong. Now: every figure right.** The one amount match is no longer silent.

Raw results:
- `reengineering/evidence/out/bill-match-probe.json` (before)
- `reengineering/evidence/out/bill-match-probe-after-f85.json` (after)

### Node tests (`test/billmatch.test.js`, 7 tests)

Expected values are worked out by hand from the statement. The tests cover:
- the controls
- one shared word never takes a payment
- two matching payees, so neither counts
- answers are kept: yes counts GREENLEAF MARKET's four payments (320.35), no puts them back, and the question is not asked again
- the amount rule is listed in the Evidence Center, and "no" ends it
- a bill confirmed from regular payments as "Wifi" keeps NETWAVE INTERNET for all three months, though the name shares no word
- whole-word and generic-word unit checks

**Full suite: 493 of 493.**

### In the built app (`bill-match-ui.js`), both builds: 14 of 14 each

- The question appears with two buttons, and spending is unchanged until it is answered.
- It is listed in the Evidence Center.
- "No" is answered with the keyboard (focus, Enter): the question goes, spending is unchanged and the answer is stored.
- "Depot" asks about both shops and counts neither. "Yes" for HOMEWARE DEPOT with the mouse counts its 37.49, and nothing more is asked.
- After reloading and signing in again, both answers still hold.
- 0 page errors, 0 outside requests.

### Downstream calculations: every value compared, old code against new

`f85-downstream.js` records every value of nine endpoints:
- picture
- state (including `flexAvg` and the cash flow)
- Payday
- forecast and safe-to-spend
- money flow
- DNA and the MRI
- income tools
- roadmap
- Evidence Center

`f85-downstream-compare.js` compares them value by value: `c9f670d` (before) against the corrected code, in 15 scenarios. Raw results: `reengineering/evidence/out/f85-downstream-compare.json`.

**Household portfolio (Requirement 8 documents), bills named as the statements name them** (confirmed from regular payments, or typed by hand):
- No figure on the picture, Payday, forecast, money flow, MRI, roadmap or Evidence Center changed.
- The only changed figure is `flexAvg` (income tools): 609.74 became **659.74** (confirmed), and 628.07 became **659.74** (typed by hand).
- The old copy had removed, by amount alone, GREENLEAF MARKET 95.02 (groceries, within 2% of the 95.08 power bill) and HOMEWARE DEPOT 54.99 (within 2% of the 55.00 phone bill). Rows listed in `reengineering/evidence/out/f85-flexavg-rows.json`.
- The income tools now use the same figure as the picture.

**Household with a bill whose name shares a word with a shop** (three current months, so Payday, safe-to-spend and the MRI compute):

| Figure | Old rule | Corrected | Note |
|---|---|---|---|
| Flexible spending per month ("Market Street Parking") | 165.59 | **510.52** | the old rule removed all groceries |
| Margin per month | 1,462.90 | **1,117.97** | overstated by 344.93 a month |
| Payday must-haves | 1,172.34 | **1,331.54** | the groceries line (159.20) is back |
| Payday extra toward debt per month | 278.44 | **176.97** | the old plan sent money that was needed for food |
| MRI dimension 4 score | 20 | **17** | |
| Flexible spending ("Home Insurance") | 479.70 | **510.52** | |
| Margin ("Home Insurance") | 1,113.79 | **1,082.97** | |

Safe-to-spend (3,354.51) did not change in either case. It comes from balances and upcoming bills, and the bill itself is upcoming under both rules.

**Every direction of change is the safe one:**
- spending goes up, back to what the statements show
- margin and the planned extra debt payment come down

### The full regression on the committed build

Finished, with no failures: see §6.

## 3. Outstanding

1. **No deployment.** The correction is on the work branch only. Live 1743ce6 still uses the old rule.
2. **Any release after the owner's real-world test must be re-verified** against the corrected calculations, with:
   - `f85-downstream.js` and the compare
   - `bill-match-probe.js`
   - `bill-match-ui.js` on both builds
   - the full regression

   Figures from 1743ce6 and figures from this branch differ wherever a bill's name shares a word with a shop, and in `flexAvg`.
3. **A bill created before this change is treated by the new rule on first load.** A payee it took by one shared word becomes a question. Its spending is counted until the person answers. This is intended.
4. **The amount rule still takes a payment on its own.** It is now listed for confirmation, but it is counted as the bill until the person says "No". The owner approved keeping it (proposal point 6). *Superseded 2026-12-06: the owner asked for this rule to be clarified before release. A payment matched only by amount and date is no longer counted as the bill; see section 7.*
5. Requirement 8 is not complete. RE-10, RE-16, RE-20, AT-01 and FRE-RW stay DEFECTIVE.

## 4. Awaiting real-world verification

- **Real bills named the owner's way.** The probe uses plausible names. The owner's own bills and statements are the test that counts:
  - Which questions appear?
  - Are any right payments asked about unnecessarily?
  - Does any wrong payment still slip through?
- **The question wording and the two buttons on a phone,** used by the owner.
- **Whether "Yes, it is that bill" for a payee that changes its description month to month still matches every month.** The answer is stored by payee key (the first three meaningful words), and synthetic data does not exercise that drift.

## 5. Evidence files

**Scripts** (`reengineering/evidence/scripts/`):
- `bill-match-probe.js`
- `bill-match-ui.js`
- `f85-downstream.js`
- `f85-downstream-compare.js`
- `f85-flexavg-rows.js`
- `upload-wait.js`

**Results** (`reengineering/evidence/out/`):
- `bill-match-probe*.json`
- `f85-downstream-compare.json`
- `f85-flexavg-rows.json`
- `regression-c8ddb81-summary.txt` (one line per suite, §6)

**Tests:** `test/billmatch.test.js`

**Register:** `reengineering/FINDINGS-REGISTER.md` (F-85, F-86)

## 6. Regression on the committed build

Run on `c8ddb81`, the branch head that holds both workstreams. Both builds were made from it: the single file, and the website served locally. Synthetic data only. Every suite ended with exit code 0.

### Financial results

| Suite | Single file | Website |
|---|---|---|
| Household portfolio against independent values (`portfolio-ui.js`) | 74 of 74 | 74 of 74 |
| Bill matching in the app (`bill-match-ui.js`) | 14 of 14 | 14 of 14 |
| Validation (`validation-ui.js`, corrected waits) | 50 of 50 | 50 of 50 |
| One money picture on every screen (`inv6-ui.js`) | pass | pass |

`inv6-ui.js`: income 3,792.80 and 1,303.64 left over for September to November, the same on every screen.

The remaining browser scripts all completed on both builds with 0 page errors and 0 outside requests:
- `acct-ui.js`
- `p0-ui.js` to `p3-ui.js`
- `docs-ui.js`
- `pdf-batch-ui.js`

These five print their results instead of a pass count. Their results match the earlier run, except for the new timing records, and one difference that is evidence for F-86:
- **Earlier run (old wait), `pdf-batch-ui.js` on the single file:** the "held-out batch" report it recorded was still the **previous** batch's report.
- **Now:** it records the held-out files themselves, and each filing call returned (household 6 filed, held-out 4 filed, 0 failed).

| Other suite | Result |
|---|---|
| Node tests (`npm test`) | 493 of 493 |
| PDF sets through the production reader: main set | 65 of 65 checks, 10 of 10 documents |
| PDF sets: held-out | 45 of 45, 7 of 7 |
| PDF sets: held-out 2 | 62 of 62, 9 of 9 |
| PDF sets: household | 152 of 152, 19 of 19 |
| PDF sets: scenarios | 21 of 21, 3 of 3 |
| Multi-account end to end (`e2e-accounts.js`) | pass, no console or page errors |
| Backup compatibility with live 1743ce6 | old backup restores equal; new backup round trip equal; old database opens with data equal; both schema 15 |
| Rollback, this build to 1743ce6 | 16 of 16 |
| Upgrade, 1743ce6 to this build | 15 of 15 |
| Bill-matching probe | identical to `bill-match-probe-after-f85.json` (§2) |

### Downstream values on the committed build

`f85-downstream.js` was rerun on `c8ddb81` and compared with the values reported in §2:
- In all 15 scenarios, the only differences are three time stamps: the upload time inside `doc_outcomes`, the upload time inside `upload_batches`, and the Evidence Center's `generated`.
- Every money figure is identical to the figures in §2.
- Compared against the old code (`c9f670d`), the difference counts match `f85-downstream-compare.json` scenario by scenario.

### Not run

- Safari and iPhone: no WebKit here.
- The owner's own documents: by design, they never enter this environment.

## 7. Addendum 2026-12-06: amount-only matches (F-90) and the release

### The owner's requirement

"Unconfirmed matches must not silently become verified obligations or produce misleading spending, surplus or safe-to-spend calculations."

### What the old rule did, and why neither silent choice is safe

A payment that matched a bill only by amount and date (within 2%, within 3 days of the due day) was counted as that bill's payment until the person said no. Two cases follow, and both mislead:

| If the payment is... | Counted as the bill (old rule) | Counted as spending instead |
|---|---|---|
| not the bill (OFFICE DEPOT 86.50 for an 86.00 lawn-care bill) | spending understated, margin overstated | right |
| the bill, under a name the statements never use (rent entered as "Landlord") | right | the bill counted twice |

The second case was measured on the household documents, with rent entered as "Landlord", 1,240 due on the 1st. Counting it as spending would have shown:
- a **77.03 monthly shortfall** instead of 1,162.97 left;
- the roadmap falling to "Stabilize";
- the root cause "spending beyond what is left";
- the debt-free date moving from Mar 2027 to Jul 2030.

### The correction (commit `03108db`)

1. **Amount and date alone never make a payment the bill.** It stays in spending and is asked about under "Still to answer", with "Yes, it is that bill" and "No, it is not". The question also appears in the Evidence Center.
2. **The figures say how much is waiting on an answer.**
   - The spending line reads: "Includes about $1240.00 a month that may be your bills' payments ... so this may be that much too high."
   - The margin line says the same.
3. **Monthly margins and the advice built on them are held until the person answers.** A new integrity check, BILL_PAYMENT_UNCONFIRMED, works the same way as the existing hold for unconfirmed regular payments. While it is held:
   - the money picture shows "Left each month: held", with the reason;
   - the cash-flow summary, roadmap and goal plans wait;
   - Before I Buy marks its answer "limited" (`src/phase8.js:29`), and challenge recommendations are withheld (`src/phase7.js:120`). These two follow from the existing hold mechanism and were not separately tested in the browser for this hold;
   - the roadmap says "I need: Answer the bill questions".
4. **Answers end the hold.** "Yes" counts the payment as the bill. "No" keeps it as spending. A payment refunded or reimbursed in full holds nothing.
5. **Safe-to-spend is not affected, and was not before.** It reserves every upcoming bill from the bill's own schedule and never looks for past payments. Measured: unchanged in all 16 scenarios.

### A fourth copy of the loose rule (F-91)

The life calendar marked a bill "paid" when a payment shared the first six letters of the bill's name and its amount was within 2%. For example, "Market Street Parking" was shown paid by a GREENLEAF MARKET purchase.

It now uses the bill-matching rule. The new test fails on the old code and passes on the new.

### Measured against the accepted build

`f85-downstream.js` now has 16 scenarios, including the rent-as-"Landlord" household. Both builds were run on the same day, `c8ddb81` against `03108db`, and compared value by value:

| Scenario | What changed |
|---|---|
| 13 of 16 | nothing, apart from two new fields that read 0 |
| household bills typed by hand; September statement with no bill | only the roadmap's wording of why it waits (F-93): "Review regular payments" or "Add your bills" instead of "Your take-home income and bills" |
| September + "Kestrel Lawn Care" 86.00 | OFFICE DEPOT 86.50 stays spending, and its reimbursement now cancels it, so flexible spending on the picture is unchanged. The income-tools figure (`flexAvg`) rises by 86.50 to 687.99, because it does not net reimbursements |
| household + rent as "Landlord" | margin, cash flow and roadmap **held** with the question shown, instead of reporting 1,162.97 left as though the rent's payee were confirmed. Payday, safe-to-spend, MRI and DNA are unchanged from the accepted build |

The bill-matching probe now gets **all ten bill names right**. The Kestrel case changed from "asked, its reimbursement waiting" to "right, 1 question".

**Node tests:** 495 of 495.
- Added: amount-only rent (asked, held, "yes" and "no" both end the hold), and the life calendar.
- Changed: the F-81 scenario, which asserted the old rule.
- Fixed: the date-dependent P1-12 test (F-92). It failed on 2026-12-06 on the unchanged code and would have blocked the release workflow, which runs the tests before publishing.

### Not changed

- A question about one shared word (for example, GREENLEAF MARKET for "Market Street Parking") still counts the payment as spending and does **not** hold margins. Such a payment is usually not the bill, so counting it as spending is the accurate default, and the question is still shown.
- `flexAvg` in the income tools still uses gross spending (no refund netting), as before.

### The amount-only hold in the built app (`hold-ui.js`)

This test uses one synthetic September statement. On it, OAKHAVEN PROPERTY MGMT RENT 1,240.00 is paid on 09/01. The rent is entered as "Landlord", 1,240 due on the 1st.

| Check | Single file | Website |
|---|---|---|
| Rent not taken out of spending by amount and date alone | pass | pass |
| "Left each month" shows **held**, with the payment, amount, date and bill named | pass | pass |
| Spending line says about $1240.00 a month may be the bill's payment | pass | pass |
| Asked under "Still to answer" with both buttons | pass | pass |
| "Yes, it is that bill": spending falls by 1,240.00, hold ends, question gone | pass | pass |
| Total | **11 of 11** | **11 of 11** |
| Page errors, outside requests | 0, 0 | 0, 0 |

Screenshots: `reengineering/evidence/screenshots/f90-hold/`.

The held box also listed the existing staleness notice: the statement is 67 days old, so safe-to-spend is not shown. After "Yes", "Left each month" showed 1,342.73.

### Full regression on the release candidate `03108db`

Both builds were made from `03108db`. All 40 suites ended with exit code 0. One line per suite is in `reengineering/evidence/out/regression-03108db-summary.txt`.

| Suite | Single file | Website |
|---|---|---|
| Portfolio (Requirement 8 hand-computed values) | 74 of 74 | 74 of 74 |
| Validation | 50 of 50 | 50 of 50 |
| Bill-question card (`bill-match-ui.js`) | 14 of 14 | 14 of 14 |
| Amount-only hold (`hold-ui.js`) | 11 of 11 | 11 of 11 |
| `acct`, `p0` to `p3`, `docs`, `inv6`, `pdf-batch` | exit 0, 0 page errors, 0 outside requests | the same |

| Other suite | Result |
|---|---|
| Node tests | 495 of 495 |
| PDF sets | all 5 passed (345 checks, 48 documents) |
| Multi-account end to end | pass |
| Bill-matching probe | 10 of 10 right |
| Downstream values (16 scenarios) | identical to the comparison in this section, apart from the Evidence Center's "generated" time stamp |
| Backup compatibility with live `1743ce6` | pass, both on schema 15 |
| Rollback, this build to `1743ce6` | 16 of 16 |
| Upgrade, `1743ce6` to this build | 15 of 15 |

`inv6` read the same picture on both builds: income 3,792.80, left 1,303.64, months 2026-09 to 2026-11.

**Not separately browser-tested:** Before I Buy marking its answer "limited", and challenge recommendations being withheld, while this hold is on (see item 3 of the correction above).
