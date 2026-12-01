# Re-engineering Phase 1: read every document (gate evidence)

**Status:** built on the branch. **Not deployed.** Public deployment needs your approval.

**What counts as evidence here:** developer testing on synthetic replica statements that I wrote, copying the layouts described in the investigation. None of it is real-world testing, held-out testing or independent verification.

## What Phase 1 adds

| Requirement | Change | Where |
|---|---|---|
| RE-10 | **Identification from structure.** Before any row is read, each document's kind, role (something you hold or something you owe), layout, issuer and masked number are decided. Only the header and what follows the transaction table are read, so a merchant's name never decides what a document is (tested with merchants called "Minimum Payment Store", "Power and Light" and "Auto Finance"). No structure, or a tie, gives "unknown" with the alternatives, never a guess by list order. The statement reader and the document classifier both use it now. | `src/identify.js`, `src/statement.js`, `src/intake.js` |
| RE-11 | **Wallet statements.** These print "Balance on" at the start and end, money in and money out, rows with a fee column, and a "+" for money in. A wallet statement is refused unless it reconciles to its own balances. | `src/wallet.js` |
| RE-12 | **Card statements with month-name dates.** For example "Sep 14 Sep 15 ... $12.34", with credits written "- $40.00". Returned payments and past-due fees count as fees; the period, APR table, minimum, due date and limit are read. A card statement in a layout I can't read is stored and reported, never read as bank rows. | `src/card.js` |
| RE-13 | **A row's detail is its own line.** The line below a row is taken as its detail only when that line isn't the next transaction. | `src/parse.js` |
| RE-20 | **Upload report and one confirmation pass.** Every file gets a line: what it was identified as, and whether it was filed, is waiting, or wasn't read, and why. Waiting files are grouped by issuer, last four, or balances that carry over from one statement to the next. Each group gets one proposed account, pre-filled, and one button files them all. Nothing is created or filed before that. | `/api/upload/plan`, `/api/upload/confirm`, `public/vault-re.js` |
| Integration | **One definition of "cash account."** Seven engines each had their own list of cash account types; they now share one, which includes the new `wallet` type. | `src/accounts.js` and 6 engines |
| Fix | **Documents with no readable rows are stored and reported, never offered to an account.** | `src/server.js` |

## Test evidence

### Automated tests

**411 tests, 0 failures** (`npm test`). That is the 402 from Phase 0 plus 9 Phase 1 tests in `test/reeng-phase1.test.js`.

| Test | What it covers | Kind |
|---|---|---|
| P1-01 | Each kind and role is identified. A bank statement with utility and car-finance payees is still a bank statement. A real utility bill is not a bank statement. A letter is "unknown". Merchants named "Minimum Payment Store" and "New Balance Shoes" don't turn a bank statement into a card statement. | original, opposite, payee text |
| P1-02 | Three wallet statements reconcile (worked by hand: $210.40 to $210.00 to $157.00 to $1,357.00). Fees are separate rows. A statement with a missing row is refused, and nothing is read from it. Another provider's statement with different spacing still reads. | original, opposite, equivalent |
| P1-03 | Month-name card: $535.00 to $588.40 reconciles. A payment is a credit; returned payments and past-due fees are fees. APR 29.24%, minimum $90, due 2026-12-14, limit $500. Numeric-date cards still read the same. | original, regression |
| P1-04 | A "Transfer to Savings" row right above a paycheck row keeps no detail and is not Income. The paycheck keeps its own detail line. | original (VLT-008) |
| P1-05, in 3 upload orders | **The mixed 15-file upload:** every file is identified, none is lost, all 15 reconcile, one confirmation pass, 2 cash and 3 card accounts, no account changes type, and 3 debts with the newest balance, APR, minimum and limit (A $590.25 at 28.24%, $37, $750; B $323.90 at 27.49%, $78, $450; C $588.40 at 29.24%, $90, $500). No debt is named after a cash account. Integrity is not critical. | AT-01 (partial), AT-02, AT-03, AT-04, whole workflow |
| P1-06 | Two wallets from different providers stay two accounts. An unrelated letter is stored and reported, never filed. | opposite |
| P1-07 | A waiting file says what it is (card statement ending 7720), why it waits, and the evidence. | report |

### Browser, both builds

`reengineering/evidence/scripts/p1-ui.js`; outputs in `reengineering/evidence/out/p1-ui-{hosted,single}.json`. All 15 files were selected together on the Add statements screen.

| Check | Hosted | Single file |
|---|---|---|
| Files identified | 15 of 15 | 15 of 15 |
| Waiting files filed in the one confirmation pass | 12 of 12, all reconciled | same |
| Accounts | checking, wallet, 3 cards | same |
| Debts | $323.90 / 27.49%; $588.40 / 29.24%; $590.25 / 28.24% (with minimums and limits) | same |
| Account types unchanged | yes | yes |
| Integrity | limited: data older than 21 days, the October overdraft, no bills on file (all true of the replica data) | same |
| Page errors / outside requests | 0 / 0 | 0 / 0 |

**Screenshots:** `reengineering/evidence/screenshots/p1-{hosted,single}-01..04.png`:
- 01: upload report
- 02: filed
- 03: accounts
- 04: debts

### Regression, re-run after Phase 1

| Check | Result |
|---|---|
| Phase 0 journey (both builds) | unchanged results |
| Ripple Effect journey (both builds) | passes |
| Corrections journey | passes |
| Challenges | passes |
| Home focus | at most 3 actions, nothing removed |
| Coach | 12 answered, 10 validated |
| `npm run test:e2e` | no console errors |

## Tracker

`npm run spec` gives 1,042 requirements:

| Status | Count |
|---|---|
| DONE (developer-tested) | 863 |
| NOT INDEPENDENTLY VERIFIED | 44 |
| PARTIAL | 34 |
| DEFECTIVE | 25 |
| NOT BUILT | 29 |
| NEEDS OWNER | 30 |
| NEEDS INFRA | 3 |
| CONTAINED | 5 |
| EXCLUDED | 9 |

- **Done in Phase 1:** RE-10, RE-11, RE-12, RE-13, RE-20, AT-02 and AT-04.
- **Still partial:** AT-01. The savings account that is only mentioned in transfers comes in Phase 2.
- **Moved from DEFECTIVE to NOT INDEPENDENTLY VERIFIED:** EX-03, R-V3-1, DNA2-D05, DNA2-D01 and P1-10. They work on replica text but have not been tested on real documents.
- The findings register is updated for F-01, F-04, F-06, F-07, F-08, F-10, F-30 and F-51.

## Supported layouts, stated plainly

| Layout | Read |
|---|---|
| Bank statements in the ledger-table layout | yes |
| Generic bank statements with beginning and ending balances | yes (the earlier generic reader) |
| CSV exports | yes |
| Wallet statements ("Balance on", money in and out, "+" for credits) | yes |
| Card statements with numeric dates | yes |
| Card statements with month-name dates | yes |
| Anything else | identified as "unknown" or as a statement whose rows can't be read; stored and reported, never filed or guessed |

Supporting these layouts is not proof of general compatibility.

## Limitations

- **The new readers follow the investigation's description of the layouts, not the real documents.** Real PDFs are read in the browser with pdf.js, whose text spacing differs from the replica text. The wallet reader relies on spacing between columns, so it may fail on real PDF text. If it does, the file is reported as unreadable, not misfiled. Testing that needs real or consented documents.
- **No held-out (unseen) documents were tested.** That stays pending until genuine held-out evidence exists (D5).
- **Wallets that print no recognisable provider name are suggested as "Wallet 1"** for the person to rename.
- **The savings account only mentioned in transfers, transfer pairing, recurring bills, income normalisation, the single financial picture and one MRI are Phase 2.**
- **INV-1** (how the six files went missing in the live app) is not reproduced. The new report makes that failure visible, though: every file now gets a status line.
