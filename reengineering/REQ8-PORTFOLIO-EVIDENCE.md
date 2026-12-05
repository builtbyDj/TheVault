# Requirement 8: from uploaded documents to a financial plan

**Date:** 2026-12-05. **Branch:** `claude/hopeful-bohr-ohz0ox`. **Not deployed:** the live site is still 630f1c7. Nothing goes to `main` without your approval.

**The real-world test is still FAILED.** RE-10, RE-16, RE-20, AT-01 and FRE-RW stay DEFECTIVE in the tracker. Everything here is developer testing on invented documents. Your own documents, read on your own device, decide it.

**Restrictions kept:**
- External AI stayed off.
- No bank connectivity.
- Reminders are in-app only.
- No hosted infrastructure.
- No private document or figure is in GitHub: every institution, name, number and amount below is invented.
- No new features: the work was reading, filing and the engines' existing definitions.

## 1. What was tested

**The household.** One invented household over three months (September to November 2026), drawn as **19 real PDF files** in five different layouts. The files are read by `web/pdf.js`, the same code the browser runs. Money moves between the documents the way it does in life: each payday sends $60 to savings, checking funds the wallet, and checking pays both cards on the day the card statements show the payment.

| Documents | Layout |
|---|---|
| Checking ******5521, 3 statements | Separate Withdrawals and Deposits columns, running balance, two pages |
| Savings ******5539, 3 statements | Signed amounts, balance rows inside the table |
| Wallet, 3 statements | "Balance on" lines, + and - amounts, a Details column |
| Juniper card ending 6114, 3 statements | Labels above values, "-$" credits |
| Copperline card ending 0937, 3 statements | Leader dots, "CR" credits |
| Paystubs, 3 | Gross and net in boxes |
| Car loan statement, 1 | Balance, rate, payment, due date, months remaining |

**The expected values.** `test/pdfcorpus/household.js` `expected()` works out every figure from the lists used to draw the PDFs. It uses plain arithmetic and the published definitions, and never calls the app's code. Examples:
- income = mean paycheck × 26 / 12
- margin = income − bills − minimums − flexible spending
- each MRI area by its published formula
- the debt plan simulated month by month: interest at APR/12, then the minimums, then extra to the highest rate
- safe to spend = the lowest combined cash balance over 30 days, with bills and minimums on their due dates and paychecks counted

**Where it runs:**
- **API:** `test/reeng-portfolio.test.js`, PF-01 to PF-14.
- **Browser, both builds:** `reengineering/evidence/scripts/portfolio-ui.js`. It uses the real upload screen: choose the 19 PDFs, File these, the values review, Confirm these on regular payments. Then it reads every figure from the app and compares it with `expected()`.

## 2. First runs, before any fix

| Run | Result |
|---|---|
| Household PDFs, reading only | 139 of 151 checks; 16 of 19 documents fully read |
| Household, downstream (API) | Several figures wrong, each traced to a finding below |
| Browser, household | 55 of 63: the internet bill disappeared (F-73) |
| Second held-out set, reading | **39 of 62 checks; 3 of 9 documents** (`pdfcorpus-heldout2/FIRST-RUN-before-fixes.txt`) |

Every fix is a general rule, never a rule for one document or institution.

## 3. Findings fixed (F-67 to F-76, all in `FINDINGS-REGISTER.md`)

| F | What was wrong | Fix |
|---|---|---|
| F-67 | The older ledger reader's rows were filed even when they did not reconcile | The older reader is kept only when it reconciles |
| F-68 | A loan statement's payment list was filed as rows (double-counting the bank's payments); loan rows counted as card purchases | A loan statement becomes the debt through review; only card accounts count purchases |
| F-69 | Two purchases $3.75 apart became one "fixed bill"; common merchants left in Other | A fixed bill repeats within $1 or 2%; categories for markets, medical, phone words |
| F-70 | A grocery purchase near a bill's amount and day was taken as the bill | A discretionary purchase is never a bill by coincidence |
| F-71 | Payday funded only the first five essentials (Medical got nothing) | Every essential the picture counts |
| F-72 | Safe to spend counted no paychecks unless a schedule was typed | It uses the schedule Payday reads from the deposits |
| F-73 | "NETWAVE INTERNET AUTOPAY" was taken as a car-loan payment ("auto") | A debt matches only on a whole, distinctive word of its name |
| F-74 | An investment statement the Vault cannot identify was filed as "Account 1", a new checking account | It is left stored, not filed, by default; never an invented account; never the starting account |
| F-75 | The Coach used the typed savings ($0), not the savings statement; its wording was then withheld for "guaranteed" | Verified savings first; no promise in the wording |
| F-76 | Cards uploaded first got their own accounts, but the bank statement then made a second checking account beside the empty starting one | The first bank statement still claims the untouched starting account when every other account is a card or loan |

## 4. Credit card statements and checking accounts (F-63, your decision)

**The rule:** a card statement never takes over the starting account or any checking account, even an empty one. A separate card account is proposed.

| Test | Result |
|---|---|
| P0-04: a new Vault whose first upload is a card statement | The starting account is not taken; a card account is proposed |
| PF-02: the whole household | 5 separate accounts; the checking account is the starting account; both cards are their own accounts |
| **PF-14 (new): both cards' six statements uploaded first, into an empty Vault** | The empty starting account is untouched: still not a card, 0 rows. Each card gets its own account. Then the other 13 documents: the same 5 accounts with the same balances and rows; the bank statement filled the starting account (F-76) |
| Browser, second held-out set on top of the household | Two more cards and two more checking accounts, each its own; the existing 5 accounts unchanged |
| Choosing a checking account for a card statement by hand | Refused |

## 5. Every downstream figure against its independent value

Browser figures read from the app on **2026-12-05**. The API suite pins "today" to 2026-12-04, so its dated figures (forecast end dates) are one day earlier.

**Accounts, from the statements**

| Account | Type | Expected balance | App | Rows expected / app |
|---|---|---|---|---|
| BRIGHTWATER FEDERAL BANK ******5521 | checking | $3,600.46 | $3,600.46 | 60 / 60 |
| BRIGHTWATER FEDERAL BANK ******5539 | savings | $1,081.14 | $1,081.14 | 10 / 10 |
| Tandem Wallet | wallet | $209.15 | $209.15 | 13 / 13 |
| Juniper Card Services ending 6114 | credit card | −$1,954.46 | −$1,954.46 | 12 / 12 |
| Copperline Bank ending 0937 | credit card | −$671.34 | −$671.34 | 9 / 9 |

**Debts** (balance, APR, minimum, limit)

| Debt | Expected | App |
|---|---|---|
| Juniper Card Services | $1,954.46, 22.99%, $57, $3,000 | same |
| Copperline Bank | $671.34, 29.24%, $35, $900 | same |
| Summit Auto Finance (from the loan statement) | $11,482.16, 6.9%, $318.44, due 2026-12-18, 38 months left | same |

**Recurring obligations:** 5 bills, proposed from the statements and confirmed in one pass.
- Rent $1,240.00 (day 1)
- Internet $64.99 (day 9)
- Wireless $55.00 (day 12, paid from the wallet)
- Insurance $131.25 (day 14)
- Power and water $95.08, the 3-month average of 92.18, 104.66 and 88.40 (day 23)

The car-loan payment is a debt, not a bill. Expected and app agree on all five, and on the total of **$1,586.32 a month**.

**Income and spending**

| Figure | Expected | App |
|---|---|---|
| Paychecks found | 6, biweekly, Fridays | same (API, PF-05; browser: biweekly) |
| Mean paycheck | $1,693.96 | used inside income (not shown on its own) |
| Income a month (× 26 / 12) | $3,670.25 | $3,670.25 |
| Next payday | 2026-12-18 | 2026-12-18 |
| Bills a month | $1,586.32 | $1,586.32 |
| Debt minimums a month | $410.44 | $410.44 |
| Flexible spending a month (486.54, 536.26, 508.77) | $510.52 | $510.52 |
| Margin (range) | $1,162.97 ($1,137.23 to $1,186.95) | same |
| Essentials: Groceries, Gas, Medical | $344.93, $87.80, $13.65 | same |
| Card purchases a month | $97.76 | $97.76 |
| Money-flow remaining | $1,162.97 | $1,162.97 |
| Credit utilization | 67.33% ($2,625.80 of $3,900) | 67.33% |

**Financial MRI and Financial DNA**

| MRI area | Expected | App |
|---|---|---|
| Income | 98 | 98 |
| Spending | 98 | 98 |
| Savings | 100 | 100 |
| Debt | 33 | 33 |
| Emergency fund (0.5 months) | 17 | 17 |
| Cash flow | 100 | 100 |

Financial DNA assigns **no pattern** to this household: it has no overdrafts, short-term borrowing or savings withdrawals, and the expected answer is none. A pattern without evidence would have failed the check.

**Debt plan** (avalanche, simulated independently month by month)

| Plan | Expected | App |
|---|---|---|
| Minimums only ($410.44 a month) | debt-free in 42 months (Jun 2030), $2,727.95 interest | same |
| Order | Copperline Mar 2029, car loan May 2030, Juniper Jun 2030 | same |
| +$100 a month | 31 months, $1,678.46 interest | same |

**Payday plan** (next paycheck 2026-12-18, $1,684.32, the latest paystub)

| Check | Expected | App |
|---|---|---|
| Every dollar assigned | $1,684.32 | $1,684.32 |
| The three minimums due before the following paycheck | $410.44 | $410.44 |
| Groceries / Gas / Medical per paycheck | $159.20 / $40.52 / $6.30 | same |
| Extra money to the highest rate | Copperline | Copperline |

**Safe to spend and the Coach**

| Question | Expected | App |
|---|---|---|
| Safe to spend (30 days) | $3,081.07, the low point on 2026-12-18 when the car payment leaves | $3,081.07 through 2027-01-04 |
| Coach: "When will I be debt-free?" | Jun 2030, $2,727.95 | same, with the payoff order |
| Coach: utilization | 67.33%, $1,455.80 to reach 30% | same |
| Coach: "Save or pay down my card?" | Pay Copperline (29.24%), savings counted from the statement | same (F-75) |
| Coach: "Can I afford $300?" | Yes; $2,781.07 left through the 45-day window | same |

## 6. A second, fresh set of unseen layouts (held-out set 2)

These nine documents were written **after** the readers were finished. They were scored on their first run before any change (39 of 62 checks, 3 of 9 documents). Each failure was then fixed with a general rule:

| Document | Layout never seen before | Now |
|---|---|---|
| Harborlight checking | "Money out / Money in", day-first dates ("01 Aug"), "Balance at start / end" | read, 42 rows |
| Pinecrest checking | Trailing minus signs, "Balance Forward" | read, 28 rows |
| Meridian card | Sections, unsigned amounts, "Statement Balance", due date written out, APR table | read, 15 rows |
| Clearwater savings | Newest row first | read, 5 rows |
| Nimbus wallet | Sign given only by a Type column, "Balance on Sep 1" with no year | read, 13 rows |
| Larkspur card | Reference-number column, CR credits | read, 12 rows |
| Kestrel paystub | "Total Gross", "Payment Date" | values to review |
| Bayside vehicle loan | A loan statement from another lender | values to review |
| Steadfast brokerage | A kind the Vault does not file | **left stored, not filed** (F-74) |

**Scores now:**
- held-out set 2: 62 of 62, 9 of 9
- held-out set 1: 45 of 45
- corpus: 65 of 65
- household: 152 of 152, 19 of 19

**In the browser,** the nine were uploaded on top of the household portfolio:
- each statement was filed to its own new account with the exact balance and row count
- the brokerage statement made no account and stayed stored
- the five existing accounts were unchanged

## 7. Browser results, both builds

| Build | Portfolio checks | Page errors | Outside requests |
|---|---|---|---|
| Single file (`dist/the-vault.html`) | **72 of 72** | 0 | 0 |
| Hosted (`dist/`, served locally) | **72 of 72** | 0 | 0 |

**Regression scripts on both builds:** p1-ui, p2-ui, p3-ui, docs-ui, acct-ui and pdf-batch-ui, all exit 0 with 0 page errors and 0 outside requests; pdf-batch-ui still matches 11 of 11 statements to the independent figures. p2-ui still matches the earlier hand-computed baseline in every figure.

**Where the results are:**
- Results: `evidence/out/portfolio-*.json` and `evidence/out/*-req8.json`.
- Screenshots: `evidence/screenshots/portfolio/`. Each build has 12: report, filed, loan review, regular payments, picture, accounts, Payday, debt plan, forecast, Home, held-out report, and accounts after the held-out set.

## 8. Automated tests

**464 pass, 0 fail.** New:
- PF-01 to PF-14: the portfolio, including the cards-first Vault
- the held-out-2 and household PDF texts, checked on every run in `reeng-pdf-layout.test.js`

**One existing assertion changed** (`accounts.test.js`). A document with no evidence at all no longer claims the starting account; it asks (F-74). A bank statement or a CSV export still claims it. No other expectation was loosened.

## 9. Limitations (honest)

- **Your documents are untested by me.** Two held-out sets are evidence that the rules are general, but they are still layouts I wrote.
- **Uncategorised places:** two restaurant and cinema names ("Noodle House", "Movie Palace") are categorised as Other. They still count in flexible spending; only the category label is wrong.
- **Two different paycheck figures, both by definition:** Payday plans the next paycheck from the latest paystub ($1,684.32). The monthly picture uses the average of all six paychecks ($1,693.96).
- **Safe to spend includes savings and does not subtract flexible spending.** That is its published definition (the lowest cash balance after bills and minimums), not a forecast of groceries.
- **The Coach answers only the questions it was built for.** A factual lookup it does not cover is refused; new question types wait for the feature freeze to lift.
- **Account name of the claimed starting account:** it is named "BRIGHTWATER FEDERAL BANK checking", without "ending 5521", while new accounts get their last four in the name. The last four is stored on the account and used for matching; only the display name lacks it.
- **Investment, insurance and other documents the Vault does not file** stay stored with the reason. They are not read into the picture.
- **Carried from the earlier report:**
  - One document holding two accounts is held, not split.
  - Scanned PDFs without a text layer are not read.

## 10. What I need from you

1. Approval to publish this branch for your re-test, or changes first.
2. After publishing: your own batch on a fresh Vault. The upload screen shows each document's stages and reasons on your device, without anything leaving it.
