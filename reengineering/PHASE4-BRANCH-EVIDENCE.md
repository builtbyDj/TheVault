# Phase 4: corrections on the work branch during the real-world test

**Status:** deployed on 2026-12-04 at your request, before you began the real-world test. See the deployment record at the end of this document. Everything below is developer testing on synthetic data; it is not real-world or independent verification.

## One defect found in e7b6c8e (F-61), fixed in f561bf3

Found on 2026-12-04 while checking history with stale balances. **It is present in the deployed build e7b6c8e.**

- **The cause:** three analyses looked for "NSF" (non-sufficient funds) anywhere in a description, and "NSF" sits inside "traNSFer".
- **The effect:** every transfer was counted as an overdraft fee. On the replica, nine savings transfers became "overdraft fees: 9 times, $265". That alone assigned the profile "Breaking the Debt Cycle". The fees analysis counted transfers as fees for the same reason.
- **In your test:** if your Financial DNA or fees figures look inflated by transfers, or "Breaking the Debt Cycle" appears without any borrowing, this is the cause. Record it as F-61, not as a new finding.
- **The fix (branch):** whole-word matching, and your own transfers are never counted as fees or borrowing. Test P4-06.

## What changed on the branch

| Finding / requirement | Change | Tests |
|---|---|---|
| **F-60 / RE-28: time periods** | **The defect:** the Coach answered "what's due this week" with the next 14 days.<br><br>**The fix:** one period resolver, `src/periods.js`, with weeks running Monday to Sunday.<br>- **this week:** today to Sunday<br>- **next week:** Monday to Sunday<br>- **next N days / next two weeks:** today plus N-1 days<br>- **this month:** today to the end of the month<br>- **next month:** the whole of next month<br>- **before my next paycheck:** today to the day before the next payday; if payday is unknown, it asks<br><br>Every answer names its period and dates. A question with no period gets "the next 14 days", stated. | P4-01 (fixed dates, including a Sunday, a Monday and month ends); P4-02 (through the API on any date: a bill due after Sunday is never "this week") |
| **Corrected tests** | Three existing Coach tests had been written for the wrong meaning: "this week" expected "Due in the next 14 days". They now expect the right meaning. Their fixture puts a bill due today, which is always inside "this week". No expectation was loosened. | Coach suites pass with the clock at 8 dates |
| **RE-23: Coach validation** | `src/claims.js` binds each money figure to its kind (take-home, left each month, spending, bills, minimum, balance), its account, its month and its period, by sentence structure rather than by a 40-character window.<br><br>**When a label binds to a figure:**<br>- it comes before the figure with no other amount, sentence break or named account in between, or<br>- it directly follows the figure, within four words and with no punctuation in between.<br><br>**What is then checked:**<br>- A named account's figure must be that account's.<br>- A named month's figure must be that month's.<br>- "per paycheck" and "a month" must match.<br>- A held margin is never stated.<br>- A bill name next to an amount is not an account (so "Rent $250.00 now" in a recovery plan is a payment, not Rent's balance). | P4-03: 20 sentence shapes, correct and wrong. The account-only shape is checked in the probe, and every Coach suite passes. |
| **RE-15: one documented annual payment** | **Proposing it:** a single payment whose description says it is annual or six-monthly ("annual", "yearly", "renewal", "registration", "12-month", "6-month", "semi-annual") is proposed with its next due month and monthly share. Items under $20 and one-off purchases are not proposed.<br><br>**Confirming it:** the review screen now has "How often" and "Next due month", so a documented annual bill can be confirmed or corrected without a year of statements. A yearly or six-monthly bill must have its month. | P4-04 (detector; then in the app: one statement month, confirmed as yearly, stored with its month) |
| **INV-9: thresholds per pattern** | Months of statements each records-based pattern needs:<br>- income against necessities: 1<br>- spending right after payday: 1<br>- a debt cycle: 2<br>- money short before payday: 2<br>- savings habits and security: 3<br>- lifestyle growth: 6<br><br>A profile below its threshold is held, with what it needs. What you tell the app needs no statements. | P4-05 |
| **History with stale balances** | Every record shifted 60 days back:<br>- **Still available:** the margin, months covered, overdraft and savings patterns, Financial DNA (3 months), the MRI, the money-health analyses and the first-look patterns.<br>- **Held:** only "safe to spend now" and recommendations.<br>- **Asked for:** "Enter today's balances" appears as a priority.<br>- **Fixed:** Financial DNA now counts the same months as the picture (it said 4 where the picture said 3). | P4-06 |

**Automated tests:**
- 431 pass: 425 plus 6 Phase 4 tests.
- The full suite passes with the clock set to several dates.

**Browser (branch build, both builds):**
- p2-ui still matches the hand-computed baseline exactly, and the MRI is identical on both screens.
- p3-ui completes all 7 first-look steps, and both paystub proposals are reviewed.
- 0 page errors, 0 outside requests.

## Tracker reconciliation (all 1,044 requirements)

The tracker now has 1,044 requirements: the 1,042 before plus RE-28 and RE-29. **Every requirement is in exactly one status:**

| Status | Count | What it means |
|---|---|---|
| DONE | 883 | Built and developer-tested |
| NOT INDEPENDENTLY VERIFIED | 91 | Built and developer-tested; real-world or independent evidence still needed |
| PARTIAL | 17 | Part built; the remainder is stated in each row |
| DEFECTIVE | 4 | P2-07, DNA2-F02, GD-SYS-01, GD-CARD-4.2: the real mixed-upload failures. They stay defective until your re-test passes the whole experience. |
| NOT BUILT | 2 | DNA2-U4, DNA2-F03 |
| **Subtotal** | **997** | |
| NEEDS OWNER | 30 | Your decision or your action; see the first list below |
| NEEDS INFRA | 3 | Infrastructure we don't have; see the second list |
| CONTAINED | 5 | A risk kept switched off; see the third list |
| EXCLUDED | 9 | Excluded by your decisions; see the fourth list |
| **Total** | **1,044** | |

**The 47 that were missing from my earlier totals:**

- **NEEDS OWNER (30):**
  - **Business, market and validation:** RISK-1.07 and RISK-1.09 (usability testing), RISK-2.07 (professional review of the calculations), RISK-3.01 and RISK-3.04 to RISK-3.09 (market and partnerships), RISK-4.10 and RISK-4.11 (incident response, legal and privacy review), RISK-6.12, RISK-7.06, RISK-7.07 and RISK-7.09 to RISK-7.11 (measurement, benchmarking, reputation, trademarks).
  - **Pricing and launch:** P6-06 (pilot gates), P6-12 and GD-OTHER-02 (freemium model), GD-OTHER-01 (validation before spending), GD-OTHER-03 (compliance counsel).
  - **External AI, which you have kept off:** COACH-D01, P5-05, FLI-10.04, AUD-C20.
  - **Product framing:** DEC-08.
  - **Real-user testing:** VFC-11b (challenges) and FRE-RW (your real-world document test, which is under way now).
- **NEEDS INFRA (3):**
  - GD-SYS-08 and GD-ACC-12 (live research for savings opportunities).
  - FRE-16c (native iPhone share sheet).
- **CONTAINED (5):**
  - GD-FORGOT-01 (AI advisor), AUD-T21 and DEF-10 (AI output handling): all switched off with external AI disabled.
  - R-HR-5 (encrypted storage).
  - DEF-17 (server mode stores data in plain text): contained by using the browser edition only.
- **EXCLUDED (9):**
  - P4-07, GD-OTHER-04, FLI-7.05, FLI-7.06 and FLI-13.16: SMS, email and push delivery. Reminders are in-app only.
  - GD-CARD-4.1: a browser extension reading bank pages.
  - RISK-4.12 and RISK-6.10: bank connectivity, which is excluded.
  - VFC-EX1: avatar-linked challenge rewards.

## Findings register

- **F-60 added:** the time-period error, fixed on the branch.
- **F-61 added:** "NSF" matching inside "transfer". Fixed on the branch; present in e7b6c8e.
- The register now has F-01 to F-61.

## What I have not done

- **Deployment:** these corrections were held on the branch until you asked for them; they are now live as f561bf3 (see the record below). Nothing else has been deployed.
- **Real documents** are still untested by me, and held-out documents are still pending.
- **Coach limits remaining:**
  - A figure with no label at all is checked only for existing somewhere in your records.
  - The older entity check still splits clauses at commas inside amounts.
- **No expansion work** on the Ripple Effect or Challenges.

## Deployment (2026-12-04, at your request)

- **Request:** you asked for the newest version with all the fixes before starting your test, then said "go ahead".
- **Published:** main was fast-forwarded from e7b6c8e to **f561bf3**.
- **What f561bf3 contains:** the app code of 787d66d plus the audit-prompt document. No app code differs from 787d66d.
- **Before publishing:** 431 tests passed.
- **Publish run:** "Test and publish" run 47380803804 succeeded. The test job finished at 16:53:08Z and the deploy job at 16:53:36Z.
- **Live version:** the GitHub Pages deployment record is for commit f561bf3 (2026-12-04T16:53:09Z). In the app, Me > Privacy, backup & account > Version should show f561bf3.
- **Rollback:** fast-forward main back to e7b6c8e if needed.
- **Status:** this is not a declaration that the re-engineering is complete.

## After the deployment: your Step 1 result (F-62) and two requests

**What your audit found:**
- Of 15 documents, 1 was read into an account and 14 into nothing.
- No reason was shown anywhere.
- "Your first look" still marked step 1 as done.

**Why the reasons were lost:** what each file was, and why it was not filed, lived only on the upload report, and so did the statements waiting for you to confirm their account. Once the report closed, nothing remained. PDFs are kept only as originals, so nothing could read them again.

**The fix (work branch, then published at your request):**

| Change | Tests |
|---|---|
| The server keeps how each document was read and why (filed, waiting for its account, values to review, not read, set aside). | P4-07 to P4-10 |
| **Add statements** opens with "Your documents: how each was read": every document, its status and its reason. | docs-ui, both builds |
| "Read the unread documents again" opens each stored original (a PDF is read in your browser, as on upload), reads it again, and goes to the same one confirmation pass. | docs-ui: a PDF and a card statement, report closed, read again, filed |
| A document with no transactions says what the reader saw (pages, lines of text, lines starting with a date) without repeating any of its words or amounts. | P4-08 |
| A document that is not a statement can be set aside, and brought back. | P4-08 |
| Step 1 of "Your first look" is done only when no document is left unread. | P4-07 |

**Not yet known:** why your real files were not read. Your documents never leave your device, so the reason will show on your screen when you tap "Read again". That reason is the next piece of evidence.

**F-63, raised and not changed:** your first readable document was a card statement. By the approved rule P0-04 it took over the starting account, which became "Main account (credit card)". I tried changing the rule so a card always waits for confirmation, but P0-04 says otherwise, so I put it back. It is your decision.

**Your two requests:**
- **"Delete my account"** is now at the bottom of **Me**, with the backup button next to it. You type the Vault's name to confirm; a wrong name deletes nothing. Only that Vault is deleted.
- **Reminders by email or phone** work through your own calendar: a reminders file (3 or 12 months) goes into Google, Apple or Outlook calendar, which alerts you or emails you. The Vault sends nothing. Amounts are left out unless you turn them on under Reminders. Alerts follow your lead-days and topic settings. Test P4-11 and acct-ui, both builds.

**Tests:** 436 automated tests pass. The browser runs had 0 page errors and 0 outside requests.
