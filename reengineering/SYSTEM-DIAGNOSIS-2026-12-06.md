# The Vault: system diagnosis, dependency map and corrective plan (2026-12-06)

This document diagnoses the system. It does not report a fix.
- No application code was changed to write it.
- Nothing was deployed. The live build stays `e3757f0`.
- Nothing will be changed until the owner approves the plan in section 7.

**Sources:**
- the owner's Claude in Chrome test report of 2026-12-06 (58 numbered findings);
- the code on branch `claude/hopeful-bohr-ohz0ox`;
- a reproduction of the failures with **synthetic** documents only. No personal data was used or committed.

**Naming in this document.** Accounts are named only by type and last four digits. Merchants, lenders and people are named only by role ("the car lender", "the utility").

---

## 1. Summary

The Vault does not fail in 58 separate places. It fails in **ten** places, and each failure spreads to every screen that depends on it.

The deepest problem is architectural. In 2026-11 a single **financial picture** (`src/picture.js`) was added as "the one source of income, obligations, spending and the margin". But nothing forces the rest of the app to use it. Most screens still read three other things:
- the typed profile fields;
- the raw `bills`/`debts` tables;
- their own averages.

So when a document is misread or left waiting, each screen fills the gap in its own way. Several fill it with **zero**, and a zero then reads as a fact: "no debt", "no fees", "$0.00 saved", "$0 obligations".

Two smaller design faults feed this:
- **"Held" is a flag beside a number, not the absence of a number.** A held figure still carries its value, and any screen that forgets to check the flag shows it or draws a conclusion from it.
- **Statement readers expect one layout per kind of document and give up entirely on any other**, so one unfamiliar layout removes a whole institution from the picture.

Most of these failures reproduce with made-up documents for a made-up person (section 2). They are faults in the code, not in the owner's data, and they would affect any customer.

---

## 2. How this was diagnosed

1. **Every finding was read and traced to the code** that produces the figure or text (file and line below).
2. **A synthetic customer was built**, "Jordan Tester", with seven documents:
   - three monthly checking statements, including two rows dated the last day of the previous month, a biweekly paycheck, P2P transfers to the person's own wallet, a car-loan direct debit, card payments and a utility;
   - four card statements in three layouts:
     - **card-a**: a standard layout;
     - **card-b**: the issuer named only in a header, and the period written with month names;
     - **card-c**: the summary as a table, with labels on one line and values on the next.
3. **The synthetic customer was run through the real server code** (the same code the website build runs in the browser). Every screen's data source was queried:
   - picture, evidence, payday, DNA and MRI, Coach, Before I Buy, achievements, assessment, questions.
   Script: `scratchpad/diag/probe.js`, not committed.

**Reproduced with synthetic data:**

| Finding | Reproduced as |
|---|---|
| 3, 19 | Waiting card statements shown as "3 duplicate", "1 duplicate" |
| 5 | Evidence Center margin shows 2,733.41 while marked "held: OBLIGATIONS_INCOMPLETE" |
| 7 | MRI Debt management 100, formula "no debt", with a car-loan direct debit and card payments in the checking rows and four card statements waiting |
| 9 | DNA strength "No fees or interest charges on your accounts." while every card statement is unfiled |
| 10 | Payday allocates essentials and a cushion first. The status is "ok" with 1,652.67 unallocated while the plan is held. No bills or minimums are in the plan. |
| 16 | card-c: `reconciles: null` ("not checked"), and no issuer |
| 17, 27 | card-b: issuer read as "Secured Visa Credit". The period falls back to the only transaction date: one day, 2026-09-21 to 2026-09-21. |
| 21, 42 | The P2P transfers to the person's own wallet (about 2,683/month) are asked about as "What is it mostly for?". They are never asked about as "Is this your own account?". |
| 22 | Coach: "How much do I take home each month?", "How much is left each month after my bills?", "What is my checking balance?" and "How much do I owe?" all answer "I did not understand that question". |
| 23 | Before I Buy: `incomeKnown: false`, "Your pay schedule and take-home pay are not set". The picture has the biweekly paycheck stream at the same moment. |
| 26 | "First month within budget" and "30 days of tracking" awarded, with no budget set and margins held |

**Confirmed in code but not reproduced** (the exact real layouts are unknown):
- the wallet reader rejecting a real wallet statement (14);
- a card statement that adds up being marked "did NOT reconcile" (15);
- one account split into two groups (2);
- the per-statement row counts (4);
- a utility not proposed as a bill (20).

The fix for these needs **format-only skeletons** of the real layouts (section 9).

---

## 3. The system as built: dependency map

```
DOCUMENT (PDF / image / text, read in the browser)
  |
  v
IDENTIFY  src/identify.js, src/layout.js
  kind (bank / card / wallet / paystub / bill), issuer, last 4
  issuer comes from a fixed list, then printed-label heuristics (R2)
  |
  v
READ      src/statement.js -> card.js | wallet.js | parse.js | tableread.js
  rows, period, opening/closing, reconciliation
  one layout per kind; all-or-nothing (R1)
  |
  v
GROUP / FILE   import session, upload plan  (src/server.js /api/upload, /api/import/*)
  groups by proposed account (issuer string + last 4) (R2)
  card statements wait until an account of that kind exists
  |
  v
LEDGER    accounts, transactions, statements (sql.js / SQLite)
  |                                   \
  v                                    \  DOCUMENT OUTCOMES (profile.doc_outcomes JSON)
CLASSIFY  parse.js categories, reconcile.js (own-account pairs),   \  upload report reads this
  brain.js / intel.js rules                                       \  Evidence Center re-derives its own (R3)
  provider names as categories; own-account question only for
  "savings"/"checking" mentions (R4)
  |
  v
PICTURE   src/picture.js  income, obligations, spending, margin, accounts, debts, behaviour
  + INTEGRITY src/integrity.js  issues with codes and `suspends`
  margin.monthly is computed even when held (R6)
  |
  +--> read by:      Money picture, Evidence Center (partly), Payday held-lines,
  |                  DNA cash-flow profile (partly), Future roadmap
  |
  x--> BYPASSED by:  (R7, these read profile fields, raw tables or their own averages)
       Before I Buy (profile.pay_schedule, profile.paycheck_amount)    src/phase8.js:26
       Plan & numbers (profile fields)                                 src/server.js
       Payday allocation (st.bills, st.debts only; no proposals)       src/phase2.js
       MRI debt (st.debts: none -> "no debt" 100)                      src/dna.js:59, src/phase2.js:129
       DNA strengths (checking-only fee analysis)                      src/dna.js:73, src/intake.js:130
       Assessment coverage (statement periods + every transaction month) src/intake.js:43-44
       Spending & budget (own category averages)                        src/server.js
       Achievements (any month with net >= 0)                           src/transform.js:84
       Coach (intents for plans and debts; none for "my figures")       src/coachparse.js
       Home shortage (last statement balance treated as today's)        src/forecast.js:52-53
```

How often each data source is read across `src/`:

| Source | Reads |
|---|---|
| `profile.pay_schedule` | about 19 (server ×14; brain, phase1, phase3, phase6, phase7) |
| `profile.paycheck_amount` | 11 or more (server ×8, phase2 ×3, others) |
| `picture.income` | 2 files (phase1, server) |
| `picture.margin` | 1 file (phase2) |
| `st.debts` | about 50 |
| `st.bills` | about 40 |

The picture is the documented single source, but in practice it is a minority source.

---

## 4. Root causes

Each root cause lists the code, the mechanism, and the findings it produces. The numbers are the Chrome report's own.

### R1. Statement readers are single-layout and all-or-nothing

**Code:**
- `src/wallet.js` `parseWallet` needs two things:
  - two or more `balance on <Mon d, yyyy>` lines and a `money in` line;
  - every row on one line, in the form `Mon d  description  details  fee  amount`.
- `src/statement.js`: a wallet that does not match this exactly, or does not reconcile, returns **no rows at all**.
- `src/card.js` `parseCard`:
  - The period is recognised only as `mm/dd/yy - mm/dd/yy`, `Mon d, yyyy - Mon d, yyyy` or `closing date`. Otherwise it **falls back to the first and last transaction dates**.
  - The previous and new balances are matched only when the value is **on the same line** as its label. A summary table (labels on one row, values below) gives `reconciles: null`.
  - Rows must end in an amount.

**Mechanism:** a layout the reader was not written for gives no rows, a wrong period, or "not checked". Nothing tries a second strategy, and nothing reports which part failed.

**Findings:** 14 (wallet not read), 15 (adds up but "did NOT reconcile"), 16 ("not checked"), 18 ("no statement period", "Opening/Closing unknown"), 27 (period = first fee date), 4 (1 row read of 3/10/2), 47's period part.

**Downstream:** rent, a phone bill and a car payment exist only in the wallet statements. So obligations are understated (8, 10, 11, 20), and everything built on them is wrong.

### R2. Account identity comes from fragile label heuristics, and grouping depends on that label

**Code:**
- `src/identify.js` builds the institution from:
  - a fixed list of known institutions;
  - then `L.institution`;
  - then a **case-sensitive** issuer regex that ends in words such as "Credit", "Card" or "Bank". It accepts "Available Credit" and rejects "CREDIT ONE BANK".
- `src/layout.js:90-91`: `NOT_NAME` excludes "payment" but not "Payments". A repeated section header "Payments" becomes the issuer.
- The upload plan groups statements by **issuer string + last 4**. One statement whose issuer was read differently forms its own group, even with the same last 4 and a previous balance equal to the prior statement's closing balance.

**Findings:**
- 2: one card split into "Available Credit card ending 5031";
- 17: "Payments card ending 9421";
- the naming part of 48.

### R3. Document status is not one record; each screen recomputes it differently

**Code:**
- The upload report reads `profile.doc_outcomes`.
- The Evidence Center recomputes its own counts. `src/evidence.js:44` has `duplicates: Math.max(0, found - mine.length)`, so rows **waiting** to be filed count as "duplicate".
- The report header and the panel below it count different things ("3 filed, 9 waiting, 3 not read" against "3 read, 12 not read").
- Waiting documents store no "new of read" count.

**Findings:** 3 (every card row "duplicate"), 19 (no new/read count), 28 (counts disagree), and part of 4.

### R4. The meaning of money moved is lost in classification

**Code:**
- **A provider name is used as a spending category.** `src/parse.js:43` maps the P2P provider to "(unclassified)". The same mapping is in `brain.js:9,120`, `intel.js:91` and `server.js:520`. Those rows count as spending.
- **The own-account question is narrow.** `src/reconcile.js` (MENTION) asks "is this account yours?" only for rows that mention savings or checking (and round-ups). A transfer to a wallet in the person's **own name** is never asked about.
- **Recurring detection and "where you spend most" read raw outflow rows,** so a person's own transfers become "recurring charges" and "top spending".
- **Income streams take every deposit from a payer,** so reimbursements are counted alongside paychecks.

**Findings:** 1, 21, 42, 43, 49 (about 92% of spending "in the first 3 days", which is really moving rent money), 29 and 51 (reimbursements counted as deposits), 46 (two spending totals).

### R5. A missing record is treated as zero

| Code | Effect |
|---|---|
| `src/phase2.js:129` `noDebt: !st.debts.some(d => d.balance > 0)` and `src/dna.js:59` `ctx.noDebt ? 100 : ...` | No debt **records** means "no debt", score 100 |
| `src/dna.js:73` "No fees or interest charges on your accounts." when the fee analysis (`src/intake.js:130`, checking rows only) counts none | A negative claim from incomplete evidence |
| Evidence Center figures and the Coach's Learn text | Card purchases, obligations, savings, months to debt-free and interest default to `0` when their inputs are absent |
| `src/intake.js:56` | "Add one if you have a card", because the check reads the `debts` table, not the uploaded card statements |
| What if (exact line to be confirmed in Phase A) | "You have about $0.00/month available": a held margin is read as 0 |

**Findings:** 6, 7, 9, 11, 12, 48, 50, 52, and the "covers $525.93 of needs and minimums" part of 8.

### R6. "Held" is a flag next to a number, so conclusions continue

**Code:**
- **The number survives the hold.** `src/picture.js:112-113` computes `margin.monthly` whether or not it is held. `src/evidence.js:117` then prints that value with the source text `held: ${mg.held}`.
- **The hold is checked case by case.** Every consumer must remember to look at `held` or `integrity.suspends`. Some do (the money picture, the Payday held lines, the roadmap) and many do not:
  - DNA cash-flow text;
  - Future "No monthly surplus… closing the gap";
  - What if;
  - Payday "ok";
  - achievements;
  - money weather;
  - the Debt "Approve avalanche" with no debts.

**Findings:** 5, 6, 8, 10, 24, 26, 31, 38, 39, 53, 54.

### R7. There is no single source of truth in practice

The picture exists, but most screens read typed profile fields, the raw tables or their own averages (see the table in section 3).

**Findings:**
- **23:** Before I Buy says the pay is "not set" while Home, Payday and DNA show it.
- **47:** Plan & numbers shows take-home, balance and schedule as "missing".
- **32:** Payday "How often: Choose…" while the calendar uses every 14 days.
- **46:** spending 3,755.49 on one screen and 3,540.70 on another.
- **25:** an average next paycheck labelled as if exact.
- **10:** Payday allocation reads only the bills and debts tables, never the detected regular payments.
- **52, 57:** the Assessment disagrees with First look and DNA.

### R8. Dates and periods are not carried with figures

**Code:**
- `src/forecast.js:52-53` starts the forecast at `today`, using the last statement's closing balance. "Runs short $124.32 on 2026-12-06" is really the balance of 10/31.
- `src/intake.js:43-44` counts statement periods **plus the month of every transaction**. Two rows dated the last day of the prior month add a fourth month and a "July" budget month.
- The Activity log shows stored UTC times.

**Findings:** 13, 44, 45, 57, 40.

### R9. The Coach cannot answer questions about the person's own figures

**Code:** `src/coachparse.js` has intents for:
- extra money;
- which debt first;
- debt-free date;
- running out before payday;
- retirement;
- and similar.

It has none for:
- "how much do I take home";
- "how much is left after bills";
- "what is my balance";
- "how much do I owe".

These fall through to "I did not understand".

**Finding:** 22 (reproduced).

### R10. Presentation faults (each is local)

| # | Fault |
|---|---|
| 35 | Raw code "held: OBLIGATIONS_INCOMPLETE" (`src/evidence.js:117`) |
| 34 | "undefined" on the Debt strategy cards |
| 36 | The same profile as primary and "also seen" |
| 30 | A merchant description cut into nonsense |
| 33 | Grammar: "because of the account is already overdrawn" (`src/phase1.js:152` + `src/forecast.js:53`) |
| 56 | Stale "arrives in Phase 2" wording (`src/intake.js:59`) |
| 58 | Every transaction row lists the whole category list as text |
| 41 | Two names for one delete action |
| 31 | "Mostly clear" while overdrawn (`src/game.js:204` defines the labels; how the weather is chosen is confirmed in Phase E; also R6) |
| 37, 55 | Colours outside black, white and grey: **owner decision**, see section 9 |

---

## 5. Why the earlier re-engineering and 495 tests did not prevent this

1. **The picture was added, not substituted.** The re-engineering created the picture and moved some consumers onto it. The old paths were never removed, and no test fails when a screen bypasses the picture. "One source of truth" was a comment (`src/brain.js:46`), not a rule the code enforces.
2. **"Held" was modelled as an annotation.** Keeping the number made the hold optional for every consumer. Each new screen had to remember it, and several did not.
3. **The tests were circular.** The synthetic PDF corpus (48 documents) was produced by our own generator in the layouts our readers were written for. Passing it proved that the readers read our layouts, not that they read real-world ones. No corpus document had:
   - a tabular summary;
   - an issuer printed only in capitals or only in a header;
   - stray prior-month rows;
   - a P2P wallet in the person's own name.
4. **The tests checked modules and the picture, not the screens.** The 74 hand-computed Requirement 8 values were checked on the picture. No test compared take-home, obligations and left-each-month across Payday, Before I Buy, DNA, Future, the Evidence Center and the Coach, which is exactly where the owner found the contradictions.
5. **Partial states were never tested.** Every end-to-end test filed every document and answered every question before checking downstream figures. The owner's real state was:
   - 9 card statements waiting;
   - 3 wallet statements unread;
   - questions unanswered.

   That state was never tested, and it is where missing-means-zero appears.
6. **No negative claim was tested against missing evidence.** No test asserted that "No fees", "no debt", "$0 saved" or an achievement must not appear while evidence is incomplete.
7. **Coach tests used the question wording the parser was built for,** not the questions a person asks first.
8. **The release gate counted tests, not real-world journeys.** Requirement 8 and FRE-RW stayed DEFECTIVE because real-world verification was outstanding. The release was approved for controlled testing on that understanding, and that test is what found these failures.

---

## 6. The financial data contract (proposed)

Every figure the app shows or reasons with becomes one record:

```
Figure {
  key          'income.monthly', 'obligations.monthly', 'margin.monthly', 'balance', ...
  value        number | null           null whenever status is 'unknown' or 'held'
  status       'verified' | 'calculated' | 'estimated' | 'unknown' | 'held'
  meaning      one plain sentence ("take-home pay per month, from paychecks")
  account      account id, or null for whole-person figures
  period       { start, end }          or asOf for a point-in-time balance
  asOf         date of the newest document behind it (never "today" unless it is)
  source       { kind: 'statement' | 'typed' | 'derived', documents: [...], rows: [...] }
  basis        formula in words
  completeness { have: [...], missing: [...] }   which inputs are present and which are not
  holds        [ { code, reason in plain words, question id } ]
}
```

**Rules, each enforced by a test (section 8):**

1. **Unknown is never zero.** A value is 0 only if a document states 0, or the person confirms it ("I have no debt"). No records means `unknown`.
2. **Held and unknown carry no number.** One constructor builds every Figure and drops the value. A test walks every API response and fails on any numeric value with status held or unknown.
3. **Status is inherited.** A derived figure takes the weakest status of its inputs (held < unknown < estimated < calculated < verified). It also takes the union of their holds and missing inputs.
4. **Negative claims need complete evidence.** "No debt", "No fees", "no borrowing" and "nothing saved" may only be said when every relevant document is filed and read. Otherwise the claim is not made, or it says what is missing.
5. **Conclusions, scores and plans take Figures, not numbers.** Each of the following returns `held` with what it needs when any required input is held or unknown:
   - MRI scores;
   - DNA profiles;
   - achievements;
   - weather;
   - Future conclusions;
   - What if;
   - Before I Buy;
   - Payday allocation;
   - debt strategies;
   - Coach answers.
6. **Executable plans need known obligations.** A Payday plan or an "Approve" action is offered only when obligations are complete or calculated and no bill question is open. Payday order: past-due amounts, bills and minimums, essentials, cushion, goals.
7. **One reader per figure.** Screens read Figures from the picture. Typed profile values become **inputs** to the picture, with `source: typed`. No screen reads them directly.
8. **Balances carry their account and date.** A statement balance is shown "as of" its statement date. Forecasts start from that date, not from today.
9. **Every document has one status record:**
   - kind, issuer, last 4, period, opening and closing balances;
   - rows read, new, already on file, waiting;
   - reconciliation: reconciled, did not reconcile (by how much), or could not check (why);
   - state: filed, waiting (for what), or not read (why).

   The upload report, the Evidence Center and Accounts all read this one record.

**Generalisation rules (so that the fixes are not tuned to the owner):**
- **Readers detect structure, not institutions:**
  - column positions;
  - label-value pairs on the same line or the next;
  - date ranges in any common form;
  - a period stated as a closing date and a cycle length.
  No institution name appears in reader logic.
- **Readers degrade.** If the strict layout fails, a structural reader runs. Its rows are reported with a reason and, where the totals do not prove them, as "values to review". It never gives a silent "not read".
- **Account identity uses several signals:**
  - last 4 + document kind;
  - the balance chain (previous balance = the prior statement's closing balance);
  - issuer text as supporting evidence only.
- **No provider names in category tables.** A P2P transfer is classed as "to or from a person". When the counterparty matches the person's own name, or the money returns, the person is asked whether it is their own account.
- **Fixtures are not generated by the code under test.** Expected values come from scenario definitions written independently of the readers.

---

## 7. Corrective engineering plan

The phases are ordered so that each one removes a whole class of failure, and each has an exit gate. No feature is added. Nothing is deployed until the owner approves a release.

**Phase A. Contract and guards.**
- Build the Figure constructor and the status inheritance.
- Make held and unknown carry no number (`picture.margin`, Evidence Center, What if).
- Add the API-wide contract test.
- **Fixes:** R6, and the zero part of R5 (5, 6, 11, 12, 50, 54).
- **Exit gate:** the contract test is green on every scenario, including partial states.

**Phase B. Document layer.**
- Create the single document status record (R3).
- Generalise the readers with a structural fallback (R1):
  - wallet table detection;
  - next-line summary values;
  - period forms;
  - row continuation lines.
- Group accounts by last 4, kind and balance chain (R2).
- **Fixes:** 2, 3, 4, 14–19, 27, 28.
- **Exit gate:** at least five layout variants per document kind read correctly, including the four real layouts rebuilt from the owner's skeletons as synthetic fixtures. Re-running the identification tests changes no outcome for the existing corpus.

**Phase C. Meaning layer.**
- Remove provider categories.
- Ask the own-account question for P2P transfers.
- Separate paychecks from reimbursements.
- Feed recurring detection only with spending rows.
- Count months covered from statement periods only (R4, R8).
- **Fixes:** 1, 21, 29, 42–46, 49, 51, 57.
- **Exit gate:** the P2P-heavy and reimbursement scenarios pass.

**Phase D. The picture becomes the only source.**
- Move every consumer in the section 3 "bypassed by" list onto picture Figures.
- Make typed profile values inputs to the picture (R7).
- Feed Payday allocation from obligations, including proposed regular payments marked as unconfirmed.
- **Fixes:** 10, 23, 25, 32, 46, 47, 52.
- **Exit gate:** the cross-screen consistency test is green (section 8, T2).

**Phase E. Safety layer.**
- Gate conclusions, scores, achievements, weather, debt strategies and plans on Figures (R5, R6).
- Make MRI debt unknown without debt evidence.
- Make negative claims require complete evidence.
- Set the Payday order and the approval gating.
- **Fixes:** 7, 8, 9, 24, 26, 31, 38, 39, 48, 53.
- **Exit gate:** the negative-claim and partial-state tests are green.

**Phase F. Coach.**
- Add intents for the person's own figures (take-home, left after bills, balance by account, what is owed, what is due this week), answered only from picture Figures.
- These answers say "held" or "unknown" where the picture does.
- **Fixes:** 22.
- **Exit gate:** a question set written independently of the parser, with at least five phrasings each.

**Phase G. Presentation.**
- Plain words for hold codes.
- Remove "undefined".
- Remove the duplicate profile.
- Fix description truncation and grammar.
- Replace stale wording, including the known "screenshot reading needs internet" text.
- Show the category picker only on demand.
- One name for the delete action.
- Local time in the Activity log.
- Dates on shortages (R8, R10).
- **Fixes:** 13, 30, 33–36, 40, 41, 56, 58.
- **Not in this phase:** colours (37, 55) wait for the owner's decision.

**Phase H. Proof before the owner uploads again.**
- Run the whole test strategy in both builds.
- Then a Claude in Chrome session runs the same 15-file journey with a **synthetic** document set that mirrors the owner's mix of kinds and layouts.
- Only after that passes is the owner asked to test with real documents again.

**Preserved throughout:**
- the design;
- privacy: no outside requests, external AI off, no bank connection, reminders in-app only;
- offline use;
- the schema (a migration only if Phase B needs new document-record columns, with backup compatibility and rollback tested as for `e3757f0`);
- every check that passes today.

---

## 8. Test strategy (replaces the superficial tests)

| Test | What it proves |
|---|---|
| **T1 Contract** | After every scenario, every API response is walked. Any held or unknown field with a number fails. So does any shown figure without status, source and period. |
| **T2 Cross-screen** | Take-home, obligations, left each month and each balance are taken from every endpoint and from the rendered pages (Playwright). Each must equal the picture's Figure or show held/unknown. |
| **T3 Traceability** | Each figure's evidence rows recompute the figure. |
| **T4 Partial states** | The same scenarios are run with documents waiting, unread and partly answered. Nothing may become zero, "no debt", "no fees" or an achievement. |
| **T5 Reader generalisation** | At least five layout variants per kind. Mutation tests change issuer case, move summary values to the next line, add header-only issuers, add stray prior-month rows and wrap descriptions. Expected rows come from the scenario definition. |
| **T6 Many customers** | At least six synthetic people: no debt; debt with no statements; P2P-heavy with an own wallet; irregular income; reimbursements; overdraft-dependent. Every test runs for each. |
| **T7 Negative claims** | Every "No …" sentence in the app has a test that it does not appear while evidence is incomplete. |
| **T8 Journey** | Browser journey in both builds: upload, report, file, answer, then every screen. Run with a scenario that is entirely synthetic. |

The existing 495 tests stay. Where an existing test asserts behaviour this plan corrects (for example, "no debt" giving 100), it is changed in the same commit, with the reason recorded.

---

## 9. Needed from the owner

1. **Approval of this plan**, or changes to its order or scope.
2. **Format-only skeletons of four real layouts:**
   - the wallet statement;
   - the card ending 9421;
   - the card ending 5031;
   - the card ending 3135.

   Keep every label, heading, column header and line break exactly as printed. Replace every name, address, merchant and account number with X, and every amount with a made-up amount. Two or three transaction rows per statement are enough, plus the whole summary box. Claude in Chrome can do this from the PDFs with the prompt in Appendix A.

   These skeletons become synthetic test fixtures. Without them, Phase B can be built only against guessed layouts.
3. **Colours (findings 37 and 55).** The challenge tracker offers blue, green, rose and amber, and Spending & budget shows "over" amounts in red. Should these become greys to match the black-and-white design, or stay as they are? Product DNA protects the palette, so this is the owner's call.

---

## 10. Traceability register

Root causes: R1 readers, R2 identity, R3 document status, R4 meaning, R5 missing = zero, R6 held with a number, R7 no single source, R8 dates, R9 Coach, R10 presentation.

Status:
- **Repro**: reproduced with synthetic data.
- **Code**: the file and line producing it were read.
- **Report**: traced to its root cause from the owner's report and the shared mechanism. The exact line is confirmed when its phase starts.
- **Layout**: needs the owner's format skeleton to confirm.
- **Fixed (phase)** / **Part fixed (phase)**: a test that failed before the change now passes. See `reengineering/CORRECTIVE-PROGRESS-2026-12.md`.

| # | Sev | Finding (short) | Root cause | Phase | Status | Test |
|---|---|---|---|---|---|---|
| 1 | S1 | Own-wallet transfers counted as discretionary spending | R4 | C | Code | T6, T2 |
| 2 | S1 | Card 5031 split into "Available Credit" group | R2 | B | Fixed (B) | T5 |
| 3 | S1 | Every card row "duplicate" with no card account | R3 | B | Fixed (B) | T4 |
| 4 | S1 | Card 5031 "1 read" per statement, not 3/10/2 | R1, R3 | B | Part fixed (B) | T5 |
| 5 | S1 | Margin number shown while held | R6 | A | Fixed (A) | T1 |
| 6 | S1 | What if: "$0.00/month available" while held | R5, R6 | A | Fixed (A) | T1 |
| 7 | S1 | MRI Debt 100 "no debt" with cards and a car loan | R5 | E | Repro | T4, T7 |
| 8 | S1 | DNA "covers $525.93 of needs and minimums" | R1, R5, R6 | E | Report | T4 |
| 9 | S1 | "No fees or interest charges" | R5 | E | Repro | T7 |
| 10 | S1 | Payday budgets essentials before bills and minimums | R6, R7 | D, E | Repro | T2, T4 |
| 11 | S1 | Card purchases, obligations, debt-free and interest shown as $0 | R5 | A | Part fixed (A) | T1 |
| 12 | S1 | Coach Learn "You have $0.00 saved" | R5 | A | Fixed (A) | T7 |
| 13 | S1 | Shortage dated today, from a 10/31 balance | R8 | G | Code | T2 |
| 14 | S2 | Wallet statements "not read" | R1 | B | Part fixed (B) | T5 |
| 15 | S2 | Card 5031 "did NOT reconcile" though it adds up | R1 | B | Part fixed (B) | T5 |
| 16 | S2 | Five card statements "not checked" | R1 | B | Fixed (B) | T5 |
| 17 | S2 | Card 9421 issuer "Payments" | R2 | B | Fixed (B) | T5 |
| 18 | S2 | Card statements: no period, opening/closing unknown | R1, R3 | B | Fixed (B) | T5 |
| 19 | S2 | Waiting files show no new/read count | R3 | B | Fixed (B) | T4 |
| 20 | S2 | Utility paid every month not proposed | R1, R4 | C | Layout | T6 |
| 21 | S2 | Own wallet not asked about as own account | R4 | C | Repro | T6 |
| 22 | S2 | Coach does not understand basic questions | R9 | F | Repro | Coach set |
| 23 | S2 | Before I Buy says pay not set | R7 | D | Repro | T2 |
| 24 | S2 | Future concludes "no surplus" while held | R6 | E | Fixed (A) | T4 |
| 25 | S2 | Average paycheck shown as exact | R7 | D | Report | T2 |
| 26 | S2 | Achievements awarded on day 1 | R6 | E | Repro | T4, T7 |
| 27 | S3 | Card 9421 periods = first fee date | R1 | B | Fixed (B) | T5 |
| 28 | S3 | Upload counts disagree | R3 | B | Fixed (B) | T4 |
| 29 | S3 | Reimbursement counted among paychecks | R4 | C | Report | T6 |
| 30 | S3 | Description cut into nonsense | R10 | G | Report | T5 |
| 31 | S3 | "Mostly clear" while overdrawn | R6, R10 | E | Report | T4 |
| 32 | S3 | Payday "How often: Choose…" blank | R7 | D | Report | T2 |
| 33 | S3 | Grammar "because of the account is…" | R10 | G | Code | unit |
| 34 | S3 | "undefined" on Debt strategy cards | R10 | G | Report | T8 |
| 35 | S3 | Raw code "held: OBLIGATIONS_INCOMPLETE" | R10 | G | Repro | T1 |
| 36 | S3 | Same DNA profile shown twice | R10 | G | Report | unit |
| 37 | S3 | Tracker colours outside the palette | R10 | owner | Report | decision |
| 38 | S3 | DNA suggests challenges that Challenges pauses | R6 | E | Report | T2 |
| 39 | S3 | "Approve avalanche" with no debts | R6 | E | Report | T4 |
| 40 | S3 | Activity log in UTC | R8 | G | Report | unit |
| 41 | S3 | Two names for one delete action | R10 | G | Report | T8 |
| 42 | S1 | Own-wallet transfers listed as recurring charges | R4 | C | Report | T6 |
| 43 | S1 | Own-wallet transfers as top spending | R4 | C | Report | T6 |
| 44 | S2 | Months covered 4 of 3 | R8 | C | Code | T5 |
| 45 | S2 | A July budget month offered | R8 | C | Code | T5 |
| 46 | S2 | Two spending totals on two screens | R4, R7 | D | Report | T2 |
| 47 | S2 | Plan & numbers shows take-home, balance, schedule missing | R7 | D | Report | T2 |
| 48 | S2 | "Add one if you have a card" after 9 card statements | R5, R7 | E | Code | T7 |
| 49 | S2 | "92% of spending in the first 3 days" | R4 | C | Report | T6 |
| 50 | S2 | "Minimums are in your obligations" while minimums $0 | R5 | A | Fixed (A) | T1 |
| 51 | S3 | "7 deposits" but 9 rows behind the figure | R4 | C | Report | T3 |
| 52 | S3 | Assessment "not enough history" for savings pattern shown elsewhere | R7 | D | Report | T2 |
| 53 | S3 | "Spent $X of $Y planned" with no plan set | R6 | E | Report | T4 |
| 54 | S3 | Margin formula mentions a range that is not shown | R6 | A | Fixed (A) | T1 |
| 55 | S3 | Red "over" amounts and spikes | R10 | owner | Report | decision |
| 56 | S3 | "Screenshot reading arrives in Phase 2" | R10 | G | Code | unit |
| 57 | S3 | Assessment confidence says "add your latest month" with 4 months counted | R7, R8 | C | Report | T2 |
| 58 | S3 | Category list printed in every transaction row | R10 | G | Report | T8 |

---

## 11. What already works and must not regress

From the owner's report and the deployed verification:
- Checking statements read, reconciled and filed:
  - row counts correct;
  - overlapping rows counted once;
  - balances and "as of" dates right.
- Privacy:
  - no outside requests;
  - the console was clean;
  - external AI off;
  - no bank connection.
- The version stamp matches.
- The F-90 bill-question hold works where a bill is on file.
- The money picture shows "held" with reasons.
- Payday holds the emergency and personal lines until obligations are known.
- Offline use and the single-file build.

---

## Appendix A. Prompt for Claude in Chrome: format skeletons

> I need format-only copies of four of my statements so the developer can test the layout without seeing my data. For each of: the wallet statement for October, and one statement each for the cards ending 9421, 5031 and 3135:
> 1. Copy the text exactly as it appears, keeping every heading, label, column header, line break and the order of lines.
> 2. Replace every person's name, address, merchant name, phone number and account or card number with X (keep the last 4 digits of the card number only).
> 3. Replace every amount with a made-up amount of the same shape (keep the minus sign, dollar sign, commas and cents).
> 4. Keep all dates' format, but you may change the day.
> 5. Keep the whole summary box (previous balance, payments, purchases, fees, interest, new balance, minimum payment, due date, credit limit) with made-up amounts.
> 6. Keep only the first 3 transaction rows of each section.
> Show me each skeleton in a separate code block. Do not send anything to any website.
