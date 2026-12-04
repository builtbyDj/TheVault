# The Vault: corrective engineering plan

Written on 2026-12-01, in response to the independent real-world investigation (25 pages, read in full).

**Status: proposal for owner approval. No code has been changed.**

This file holds no personal figures. The investigation's real balances, names, employer and landlord stay out of the repository. Here the diagnostic case is called **"the case"**, and all test material described is synthetic.

---

## 1. My understanding of the investigation

### What happened

A real person uploaded 15 statements into an existing Vault profile:
- 3 months of a neobank checking account (Chime)
- 3 months of a P2P wallet (Cash App)
- 3 statements each from three credit cards (Capital One, Credit One, Self secured Visa)

The report says 16 documents were expected; 15 were in the email. Every statement reconciled to the cent when the investigator read it.

The Vault produced the following:
- **0 of 15** documents ended up on the right kind of account with correct balances.
- About 3 of 15 gave usable rows (the checking statements).
- **1 of 6** debt-level facts was partly right, and it was filed under the wrong name.

The financial reality was a structural squeeze:
- Fixed obligations are about two thirds of take-home pay.
- Rent and the car payment alone take nearly half.
- The cards are at about 96% utilization: one over its limit and past due, one past due, one current.
- The checking account goes into overdraft before paydays, and a revolving P2P "Borrow" facility is repaid every payday.
- Automatic savings deposits come back out within one or two days.

The app showed none of this. Instead it showed:
- a false "checking minimum due" reminder
- "spend up to $X on whatever you want" while rent and the car payment were unfunded
- a monthly surplus larger than the person's real margin, and a five-year savings projection of six figures
- two MRIs that disagree
- "not enough history" with three months of data stored

### The single trigger

1. A card statement with no recognized bank name and no last 4 digits was matched to "your only account" (the checking account) at medium confidence.
2. It was committed to that account **automatically**.
3. `syncCardDebt` then:
   - changed the checking account's type to `credit card`
   - created a debt named after the checking account
   - later took in the other cards' statements as the same debt
4. Every engine that only reads cash accounts (coverage, DNA, the 18 analyses, safe-to-spend, Payday cash) then had no cash data. None of them failed loudly.

### Independent failures that would hurt even without the trigger

- The P2P wallet and month-name card statement layouts have no reader. 6 files were not stored.
- The Chime parser takes each row's detail from the next line.
- Classification is by keyword voting, and payee names get votes.
- No recurring obligations become bills.
- A category rule filed transfers to the person's own wallet as Housing.
- Monthly income is a calendar-month average, which overstates biweekly pay.
- Overdraft use, short-term borrowing and savings round-trips are not modelled.
- Debt provenance says "verified" when there is no value.
- Stale data is not flagged.
- There is no per-file upload report.

### The structural diagnosis, which I agree with

There is **no single, checked financial picture**. Each engine rebuilds income, obligations and debts from raw rows and trusts the account types. Import writes mutate existing records in place. Nothing reconciles across documents. Nothing checks the whole picture before engines run.

### What the report says to keep, which I also agree with

- deterministic money math
- evidence-required extraction
- statement-level reconciliation
- encrypted on-device storage
- provenance labels

### My own code checks of the report's claims

The report's root causes are confirmed in the source at `08aab62`:
- `src/server.js:111` changes the account type unconditionally.
- `:116` names the debt after the account (`a.name`).
- `:118` refreshes only the balance.
- `src/accounts.js:32` is the single-account fallback, which ignores role.
- `src/parse.js:18` takes `detail` from `lines[i + 1]`.
- `src/intake.js:26-27` is keyword scoring with a list-order tie-break.
- `src/card.js:34` only accepts numeric `m/d` dates.
- `src/intake.js:38` is the cash-only coverage filter.
- `src/engine.js:102` averages income by calendar month.

I also found five things the report did not:
1. **The match is not just pre-selected; it is committed silently.** `src/server.js:100` commits any `medium` match when there is one active account, without asking. `src/accounts.js:29` also treats an unused first account as a `high` match. So a card statement uploaded first into a new profile fills in, and then retypes, the default checking account.
2. **The checking parser runs first on every document** (`src/statement.js:107`). Any document whose rows have the checking layout is labelled with that bank, and `detectAccount` then uses that bank as the institution (`src/accounts.js:13`). This may be how one card's interest rows landed on the checking account. Unconfirmed.
3. **"Verified" is hard-coded on new debts** even when the balance is null (`src/phase2.js:85`, `src/server.js:116`). This is the likely root of VLT-018. The question-flow path (`src/server.js:412`) correctly says `missing`.
4. **My own Ripple Effect safeguard is blind to this failure.** The gate (`src/phase8.js` `gate()`) quarantines a liability *linked to a cash account*. Once the cash account has been retyped, there is no cash account left to compare against.
5. **Transfers to your own accounts are matched only by name** (`ownNames` is the display name plus `own_names`). A profile nickname never matches the full legal name a wallet prints, so transfers to one's own wallet fall through to category rules.

### Count discrepancy, for the record

The handoff message says "289 passing tests and 748 completed requirements". Those were earlier figures. At `08aab62` there are 379 passing tests in 34 files, and 928 of 1,002 requirements are DONE, which the report itself also cites. Either way, the conclusion is the same: those tests passed on inputs built to match the code.

---

## 2. Confirmed defects and architectural weaknesses

Severity scale, from the report:
- **S1:** wrong money advice or a false obligation
- **S2:** major data loss or misreading
- **S3:** degraded insight
- **S4:** minor

| ID | Sev | Defect | Confirmed by |
|---|---|---|---|
| VLT-001 | S1 | Card statement retypes a cash account | report + `server.js:111` |
| VLT-002 | S1 | Account matcher ignores document role and institution | report + `accounts.js:32` |
| VLT-021 | S1 | Medium-confidence match committed without asking; unused first account matched "high" | code `server.js:100`, `accounts.js:29` |
| VLT-003 | S1 | Debt and reminder named after the account, not the creditor; no source document on obligations | report + `server.js:116` |
| VLT-004 | S1 | Payday shows free-to-spend while known obligations are unfunded | report |
| VLT-005 | S1 | Cash flow, Future and Coach margins ignore expenses (a surplus far above reality) | report |
| VLT-023 | S1 | Several cards collapse into one debt (name-word matching, newest-balance-only) | report + `server.js:115-118` |
| VLT-006 | S2 | P2P wallet statements: no reader, 0 rows, "unknown" | report (reproduced) |
| VLT-007 | S2 | Card statements with month-name dates fail the card parser, fall to "proposal only" and are lost | report + `card.js:34`, `server.js:842` |
| VLT-008 | S2 | Row detail taken from the next line | report + `parse.js:18` |
| VLT-009 | S2 | Bank statement classified as a utility bill or auto loan; payee words vote | report + `intake.js:26` |
| VLT-010 | S2 | Analyses report 0 months when stored rows exist but no cash account; no integrity error | report + `intake.js:38` |
| VLT-011 | S2 | Card APR, minimum, due date and limit are not refreshed from the newest statement | report + `server.js:118` |
| VLT-012 | S2 | Recurring obligations are never proposed as bills | report |
| VLT-013 | S2 | Transfers to your own P2P wallet are filed as Housing by a category rule | report + name-only own-account model |
| VLT-014 | S3 | Overdraft use and short-term borrowing are not detected | report + `intake.js:69` |
| VLT-015 | S3 | Monthly income is a calendar-month average, not frequency × paychecks | report + `engine.js:102` |
| VLT-017 | S3 | Two MRIs with different formulas | report (`dna.js` vs `game.js`) |
| VLT-018 | S3 | Debt with no value labelled "verified" | report + `phase2.js:85`, `server.js:116` |
| VLT-019 | S3 | No stale-data banner | report |
| VLT-020 | S4 | No per-file upload report | report |
| VLT-024 | S3 | The Ripple Effect gate cannot see a retyped cash account | code `phase8.js gate()` |
| VLT-026 | S2 | Payday funds one goal line; Goal Architect promises several | recorded concern (OPEN-CONCERNS #1) |
| VLT-027 | S3 | Coach validation checks that numbers appear, not what they mean (account, period, basis) | recorded concern (OPEN-CONCERNS #4) |

**Architectural weaknesses (confirmed):**

- **ARC-1. No document-understanding stage.** Institution, role (asset or liability), masked account id and period are not established, with evidence, before rows are read. The parser order is fixed instead of chosen by identification.
- **ARC-2. Import mutates records.** It retypes and renames accounts and edits debts in place. Derived records (debts, bills, reminders) are not rebuilt from evidence.
- **ARC-3. No cross-document reconciliation.** Transfers between your own accounts are not paired, card payments are not matched to card statements, and conflicts and stale periods are not raised.
- **ARC-4. No single financial picture.** Each engine re-derives income, obligations and debts (`brain.compute` is the closest thing, but Payday, Future/MRI and Coach each recompute parts).
- **ARC-5. No integrity checks or invariants** between ingestion and engine output.
- **ARC-6. No semantic model of cash-flow mechanics:** overdraft facilities, P2P borrowing facilities, savings round-trips, your own P2P accounts, earmarked balances.
- **ARC-7. No upload review gate.** A batch upload has no single point where a person confirms accounts and roles before anything is saved.

---

## 3. Findings needing further investigation

| ID | Question | How I will settle it |
|---|---|---|
| INV-1 | How exactly 6 files went missing in the live UI: dropped at the extraction-proposal preview, or failed silently? | Replay a synthetic replica batch through the browser upload flow and log each file's path |
| INV-2 | Why projected paydays are one day late. `payday.js` date math is UTC on both sides, so the report's UTC theory looks unlikely. The anchor (`next_payday`) may come from a posting date or the paystub projection (`server.js:565`) | Trace where `next_payday` was set in a replica profile |
| INV-3 | Whether the checking parser running first is what put a second card's rows on the checking account (finding 2 in section 1) | Replica of that card layout through `readStatement` |
| INV-4 | Which path created the car-loan debt with "verified" and a null balance | Replay the question and auto-fill paths on a replica |
| INV-5 | The bank statement classified as a utility bill or auto loan: confirm the tie-break order is the cause on a replica | Replica + `classifyDoc` |
| INV-6 | Screens not exercised: Settings, Budget, Goal Architect, Calendar, Memory, Decision Journal, Monthly review, plus the Ripple Effect and the Challenges, which read the same data | Run them on a replica profile after Phase 0 |
| INV-7 | Whether a 16th document exists (car-loan statement, savings statement, credit report) | **Closed 2026-12-04:** the owner confirmed there were 15 documents; no 16th exists. The car loan and the savings account appear only in the statements' own rows (the car payment is proposed as a loan payment with an unknown balance; the savings account is proposed from its transfers). |
| INV-8 | How profiles already damaged should be repaired (see decision D2) | Dry-run design on a replica of a damaged profile |
| INV-9 | The DNA profile "Breaking the Debt Cycle" came from one card balance moving. What evidence threshold should a profile need? | Review `dna.js` thresholds against the replica |

The report also lists four facts to confirm with the person:
- the savings balance
- whether the P2P payments to a relative recur
- the car-loan balance and payoff date
- whether the November card payments were made

These are profile data, not engineering. In the corrected design they become **open questions in the financial picture** that the app asks for itself.

---

## 4. Why previous testing failed to expose these problems

1. **One layout family.** `fixtures/` holds four Chime-style months, and `src/sample.js` writes Chime-style text. No P2P-wallet or month-name card layout exists in the repository. `private-fixtures.test.js` is skipped when that folder is absent, which is how CI runs.
2. **Units, not workflows.** Tests checked a classifier label or a parser total. No test uploads a mixed batch and checks the resulting accounts, debts, bills, reminders and plans.
3. **Existence, not meaning.** Tests asserted that a debt or reminder exists, not that it names the right creditor on the right account with the newest terms.
4. **No invariants.** Nothing asserted that:
   - a cash account never becomes a card
   - stored rows imply covered months
   - free-to-spend never exceeds income minus known obligations
   - "verified" always has a value
5. **The developer wrote both the code and the fixtures.** Fixtures were shaped by the parser, so they could not surprise it.
6. **The tracker graded real-world requirements on synthetic evidence.** EX-03 ("any-bank statement import"), P2-07 (profile auto-fill from documents), GD-SYS-01 (document ingestion and unified profile) and GD-CARD-4.2 are all DONE. Only P6-09 is honestly "not independently verified".
7. **Safeguards tested only their own scenario.** The Ripple gate was tested for "a liability linked to a positive cash account", not for "the cash account itself was retyped".

---

## 5. Preserve, repair, replace, re-engineer

| Action | Components |
|---|---|
| **Preserve** | Money math (`engine.js`, `debt.js`, `loans.js`); the Payday waterfall order; the evidence check (`extract.js verifyAgainstSource`); per-statement reconciliation; encryption and storage; provenance labels; `forecast.js` / `phase1.js` dated forecast; the game layer as display only; versioned plans; restore and backups; everything approved so far (Ripple Effect and Challenges stay in the code but get no new work) |
| **Repair** | `parse.js` detail bleed; `card.js` (month-name dates, payment sign, APR table, limit and past-due fields); debt provenance (null is `missing`); income normalization (frequency first); the `SHORT_TERM` patterns (as data, alongside the facility model); the payday anchor (after INV-2); the coverage integrity error; the Ripple gate (re-pointed at the picture) |
| **Replace** | `intake.classifyDoc` keyword voting → structure-first **document identification**. `accounts.matchAccount` fallback and the auto-commit at `server.js:100` → a **role-aware account resolver** behind the review gate. `syncCardDebt` in-place edits → **obligations rebuilt from evidence**. Two MRIs → **one MRI** module. Name-only own-account detection → **cross-document pairing** plus names |
| **Add** | **Layout adapters**: data-driven, each self-reconciling. Starting set: neobank checking (existing), P2P wallet, month-name card layouts, secured card, a no-bank-name card. **Cross-document reconciler.** **Financial picture** module with integrity checks. **Recurring-obligation detector.** **Upload report and confirmation gate.** **Stale-data banner.** **Semantic model** of overdraft and borrowing facilities, savings round-trips and your own P2P accounts. A **profile-repair** tool (decision D2) |

I will not grow `KINDS` or `BANKS` as the fix, special-case institution strings in code, or delete the Housing rule without the transfer model.

---

## 6. Proposed generalized corrective architecture

This is the report's staged pipeline, with one review gate. It sits on top of the existing deterministic engines, and I would evolve the current modules rather than start over.

```
Upload batch
  1 Identify      - for each file: institution, kind, role (asset/liability), masked id, period, evidence for each
  2 Read          - the adapter chosen by identification; must reconcile to the statement's own totals,
                    or report exactly where it is off
  3 Resolve       - account = institution + last 4 + role; a liability can never attach to a cash account;
                    unsure -> propose a new account
  ---- Upload report + one confirmation pass ("these 3 are cards, these 2 are cash; rent and car look monthly?")
  4 Reconcile     - across documents: pair own-account transfers, card payments <-> cards; link obligations to
                    payments; flag conflicts, gaps and stale periods
  5 Picture       - rebuilt from evidence every time (never edited in place): accounts and balances with as-of
                    dates, income schedule, obligations, debts and facilities, open questions; provenance on every field
  6 Integrity     - invariants checked; on failure, engines show "can't calculate this yet" plus the reason,
                    never a wrong number
  7 Engines       - Payday, Debt, DNA/MRI (one), Future, Simulator, Coach, Ripple and Challenges read only the picture
```

### Key design rules (all generic)

- **Identification is structure-first.** Signals come only from the header, the summary block and the footer: statement period, beginning and ending balance, running balance, new balance, minimum payment due, credit limit, APR table, the account-number pattern. Payee and description text never vote. Institution comes from header or legal-footer evidence, held in a data registry, not code branches. An unknown institution with a recognised role goes to a generic adapter for that role. If it doesn't reconcile, the file's status is "needs review", stated in the report.
- **Adapters are data plus small functions.** Each declares the layout signals it accepts and the fields it reads, and proves itself by reconciling. The neobank checking parser stops running first on every document.
- **Imports only add evidence.** An account's type changes only by an explicit user edit. Debts, bills and reminders are derived: each is rebuilt from the latest evidence, names the issuer, and carries its source document and statement date. The newest statement wins for balance, APR, minimum, due date and limit.
- **Own-account transfers are found by pairing,** with names as a supporting signal. An amount and date that match out of one account and into another of yours makes a pair, and pairs never count as spending or income. A category rule cannot override a confirmed pair.
- **Facilities are first-class:**
  - an overdraft or advance facility (negative balance covered by the bank)
  - a P2P borrowing facility (draws and repayments)
  - automatic savings sweeps (round-trips)

  The analyses report them as patterns, not judgments.
- **Income is derived from paychecks:** detect the frequency (weekly, biweekly, semi-monthly, monthly), then normalize (biweekly × 26 / 12). Reimbursements are not wages. The next payday is projected from the observed weekday and the cadence.
- **Planning rule (invariant):** free-to-spend is never shown while a known obligation or past-due minimum in the window is unfunded. Payday funds every confirmed goal contribution, subject to what's affordable (VLT-026).
- **Freshness:** if the newest data is older than 21 days, show a banner with the date and a one-tap "enter today's balances". Every figure keeps its as-of date.
- **Optional AI stays off.** If you later approve it, it would only propose identifications for unknown layouts, through the same evidence check and reconciliation gate.

### Implementation path

- **`brain.compute` becomes the financial-picture builder.** It already aggregates most of the picture.
- Engines that re-derive figures (Payday income and essentials, the `game.js` MRI, Coach margins, Future projections) are switched to read it.
- `P1.snapshotId` already versions the inputs, and is reused.

---

## 7. Prioritized implementation and verification plan

Each phase ends with a gate. Nothing is marked DONE without a passing **replica** or **held-out** test, and results are labelled developer-tested, real-world-tested or independently verified.

| Phase | Scope | Done when (evidence) |
|---|---|---|
| **0. Stop the harm** | VLT-001, 002, 021 (no retyping; role-aware matching; no silent commit); VLT-003 and 023 (issuer-named debts, one per card, source document); VLT-004 guard (no free-to-spend while obligations are unfunded or unknown); VLT-018 provenance; VLT-019 stale banner; VLT-010 integrity error; VLT-024 gate fix; profile repair (D2) | The replica batch gives no cash account retyped, no reminder or debt named after a cash account, no free-to-spend with unfunded obligations; invariant tests pass; full regression passes |
| **1. Read every document** | Identification (ARC-1); adapters: P2P wallet, month-name card, secured card, no-bank-name card, plus neobank fixes (VLT-008, 006, 007, 009, 011); the upload report (VLT-020, part of ARC-7); INV-1, 3, 5 | All 15 replica files are identified, reconcile to ±$0.01 and land on the right account; **held-out layouts** are identified correctly or reported as needing review, never misfiled |
| **2. One picture** | The cross-document reconciler (ARC-3, VLT-013); the financial picture plus integrity checks (ARC-4, ARC-5); the recurring-obligation detector (VLT-012); income normalization and payday anchor (VLT-015, INV-2); one MRI (VLT-017); every engine reads the picture (VLT-005); multi-goal Payday (VLT-026) | Payday, Debt, Future, MRI and Coach on the replica match a **hand-computed baseline** within tolerance, and every displayed figure traces to the picture; downstream checks across all engines |
| **3. Insight and experience** | Facility model and analyses: overdraft, borrowing, savings round-trips, fixed-cost burden (VLT-014, ARC-6); DNA on real inputs with evidence thresholds (INV-9); the upload review gate UI (ARC-7) with open questions; Coach semantic checks against the picture (VLT-027) | DNA confidence is "medium" or better on 3 months of replica data; each pattern cites its rows; browser journey of upload → report → confirm → position → priorities → plan by paycheck, in both builds |
| **4. Verification and re-grading** | Re-run the whole suite; re-grade the tracker (D6); retest your real profile, with consent, on your device | Per-document reconciliation report; AT-01 to AT-13 plus the extra tests below, with evidence; you confirm on real data |
| (5. Optional AI) | Not authorized | Only on your approval |

### Test strategy for every correction

1. **The original failure,** in synthetic replicas of each layout in the case.
2. **Equivalents:** other institutions, wording, amounts and formats for the same concept. For example: a different card issuer with no bank name and no last 4; a different neobank with an overdraft facility; a different P2P wallet.
3. **Opposites:** cases that must reach different conclusions. For example:
   - a card statement uploaded when a real card account exists must attach to it
   - a checking statement must never create a debt
   - a refund is not income
   - transfers to a *different* person's wallet are not own-account transfers
   - a genuinely irregular income is "irregular"
4. **Held-out documents:** layouts written by someone other than the developer, and not used while building (decision D5).
5. **Whole workflows:** upload a mixed batch → report → confirm → `/api/state`, `/accounts`, `/debts`, `/reminders`, `/payday`, `/dna`, and the Future, Coach, Ripple and Challenges output.
6. **Downstream effects:** one fact changed (for example a card's newest APR) must flow to Debt, Payday, Ripple and Coach identically.
7. **Invariants as property tests,** run on every fixture:
   - a cash account never becomes a card
   - rows imply covered months
   - free-to-spend ≤ income − known obligations
   - "verified" implies a value
   - every obligation has a source
   - no engine reads raw rows
8. **Regression:** all 379 existing tests and the browser journeys.

---

## 8. Findings-to-requirements register

Each row: ID / finding → root cause → affected systems → generalized correction → dependencies → acceptance criteria. New requirement IDs are `RE-*`. The status of every row is **NOT BUILT** until evidence exists.

| Req | Finding | Root cause | Affected systems | Generalized correction | Depends | Acceptance |
|---|---|---|---|---|---|---|
| RE-01 | VLT-001 | Unconditional type update on card commit | Accounts, every engine | Imports never change an account's type; a card document resolves to a card account or a new one | RE-03 | Checking then card (no institution, no last 4) → checking unchanged, new card account; invariant test |
| RE-02 | VLT-021 | Medium match auto-committed; unused first account "high" | Import | No commit without a high-confidence, role-compatible match or the person's confirmation in the upload report | RE-03, RE-20 | Single-account profile plus a card statement → nothing committed until confirmed |
| RE-03 | VLT-002 | Matcher ignores role and institution | Accounts | Role-aware resolver: institution + last 4 + role; a liability never matches a cash account; unsure → propose a new account with the reason | RE-10 | Card text vs one checking account → no match, reason names the role conflict; opposite: card vs an existing same-issuer card → match |
| RE-04 | VLT-003, VLT-023 | Debt named after the account; matched by name words; newest balance only | Debt, reminders, Home, Coach | Obligations derived per card account, named from the issuer, carrying their source document and statement date; never merged across accounts | RE-01, RE-03 | 3 card layouts → 3 debts, each named by issuer, each reminder shows its source file |
| RE-05 | VLT-011 | Only the balance refreshed | Debt, Ripple, Payday | Newest statement wins for balance, APR, minimum, due date, limit, past-due amount | RE-04 | Two statements with different APRs → newest wins in every engine |
| RE-06 | VLT-018 | "Verified" hard-coded on insert | Provenance everywhere | Provenance follows the value: null means `missing` | — | Null balance → `missing`; invariant test |
| RE-07 | VLT-004, VLT-005 | Engines compute their own margin; no obligation guard | Payday, Future, Coach, Home | Invariant: no free-to-spend while known obligations or past-due minimums in the window are unfunded or unknown; margins come from the picture and are shown as a range | RE-15, RE-16 | Replica → no allowance until rent, car and minimums are funded; margin within the hand-computed range |
| RE-08 | VLT-010 | Cash-only filter with no integrity error | Coverage, DNA, analyses | Integrity check: rows exist but no cash account means an integrity error, never "not enough history" | RE-16 | Stored rows + 0 cash accounts → integrity error surfaced |
| RE-09 | VLT-019 | No freshness rule | Home, all engines | Stale banner over 21 days, plus "enter today's balances"; as-of date on every figure | RE-16 | Data 31 days old → banner and prompt |
| RE-10 | VLT-009, ARC-1 | Keyword voting; payees vote; fixed parser order | Intake, import | Structure-first identification (institution, kind, role, masked id, period) from the header, summary and footer only, with evidence; chooses the adapter | — | Bank statement with utility and car-loan payees → bank statement; held-out layouts → correct or "needs review" |
| RE-11 | VLT-006 | No P2P-wallet reader | Import, cash flow | P2P-wallet adapter (balance-on lines, money in/out, fee column, signed credits), reconciling | RE-10 | Synthetic wallet statement reconciles to the cent; a held-out wallet layout is identified |
| RE-12 | VLT-007 | Numeric-date card regex; proposals dropped | Import, Debt | Card adapters: month-name dates, payment sign, APR table, limit, past due, returned payments, fees; a document never ends silently as an unsaved proposal | RE-10, RE-20 | Month-name card fixture → rows reconcile, newest APR read |
| RE-13 | VLT-008 | Detail from the next line | Categorisation, Income | Detail only from non-date lines before the next dated row | — | Transfer above a payroll line → "Savings transfer"; opposite: multi-line merchant detail kept |
| RE-14 | VLT-013, ARC-3 | Own-account detection by name only; rules override | Spending, Housing, Income | Cross-document pairing of transfers between your own accounts (amount, date window, opposite sides); pairs are never spending or income; a rule cannot override a pair | RE-11 | Checking → wallet out pairs 1:1 with the wallet's credit; opposite: a payment to another person is not paired |
| RE-15 | VLT-012 | No recurring-to-bill proposal | Bills, Payday, Calendar, Ripple | Recurring-obligation detector (payee, amount band, cadence) proposes bills for confirmation, carrying their source rows | RE-14 | Monthly rent ±$2 → bill proposed; opposite: irregular purchases not proposed |
| RE-16 | ARC-4, ARC-5 | No single picture; no invariants | All engines | Financial picture module (an evolved `brain.compute`) rebuilt from evidence, with provenance and as-of on every field, plus integrity checks; engines read only the picture | RE-01 to RE-15 | Payday, Debt, Future, MRI and Coach figures trace to the picture; invariant suite passes |
| RE-17 | VLT-015, INV-2 | Calendar-month average; payday anchor source | Income everywhere, Payday | Frequency-first income normalization; next payday from the observed weekday and cadence; reimbursements excluded | RE-16 | 7 biweekly paychecks → mean × 26 / 12 ± $5; next payday on the right weekday |
| RE-18 | VLT-017 | Two MRI formulas | DNA, Future | One MRI module on the picture; the game layer only displays it | RE-16 | `/api/dna` and the Future MRI return identical scores |
| RE-19 | VLT-014, ARC-6 | No facility semantics | DNA, analyses, Coach, Payday | Facility model: overdraft or advance, P2P borrowing, savings sweeps; analyses for overdraft use, short-term borrowing, savings round-trips, fixed-cost burden, convenience spending, spending around payday | RE-16 | Negative month-end balance → "overdraft used"; draws and repayments → "short-term borrowing"; opposite: no negative balance → none |
| RE-20 | VLT-020, ARC-7 | No batch report or gate | Onboarding, import | Upload report (each file: identified as, filed to, reconciled or not, why) and one confirmation pass before anything is saved; open questions raised | RE-10 | 15 files → 15 status lines; nothing saved before confirmation |
| RE-21 | VLT-024 | The gate assumes a cash account survives | Ripple | The gate reads the picture's integrity checks | RE-16 | A retyped-account replica is blocked |
| RE-22 | VLT-026 | One goal line per paycheck | Payday, Goal Architect, Ripple | Payday funds every confirmed contribution, by goal order, subject to affordability, and reports any shortfall | RE-16 | Contributions of $400, $150, $100 and $50 → four lines totalling $700 when affordable; a stated shortfall when not |
| RE-23 | VLT-027 | Lexical number check | Coach | Coach claims checked against the picture's typed metrics (account, period, basis) | RE-16 | A number from the wrong account or period is rejected |
| RE-24 | Damaged existing profiles | Earlier in-place mutation | Your current profile, others | Profile repair (D2): dry run, audit log and undo; or guided re-import | RE-01 to RE-04 | Damaged-profile replica → repaired dry run matches a clean import |
| RE-25 | Testing (section 4) | Single-layout, unit-only, existence tests | Whole suite | Replica corpus, held-out corpus, workflow end-to-end tests, invariant property tests, meaning-level assertions | — | AT-01 to AT-13 plus the RE acceptance tests above pass, with evidence per document |
| RE-26 | Tracker grading | Real-world items DONE on synthetic evidence | `spec/` | Re-grade EX-03, P2-07, GD-SYS-01, GD-CARD-4.2 and similar to "not independently verified" until real-world evidence exists (D6) | — | Tracker shows the honest status |
| RE-27 | INV-1 to INV-9 | Unknown | Various | Investigate as in section 3 before closing the linked requirements | — | Each has a written result |

### Report acceptance tests and where they land

| Test | Covered by |
|---|---|
| AT-01 | RE-01, RE-02, RE-03, RE-20 |
| AT-02 | RE-11, RE-12 and the neobank adapter |
| AT-03 | RE-04 |
| AT-04 | RE-04, RE-05 |
| AT-05 | RE-14 |
| AT-06 | RE-13, RE-14 |
| AT-07 | RE-17 |
| AT-08 | RE-15 |
| AT-09 | RE-07 |
| AT-10 | RE-19 |
| AT-11 | RE-16, RE-18 |
| AT-12 | RE-09 |
| AT-13 | RE-08 |

---

## 9. Remaining limitations and decisions for you

### Limitations

- **Adapters cover known layouts well; unfamiliar layouts will still need review.** The aim is that they are flagged, never misfiled. Truly broad coverage needs more layouts or the optional AI fallback.
- **I can't make "unseen" test documents myself.** Anything I write, I have seen.
- **Current balances after the newest statement can't be known from documents.** The app must ask for them.
- **Real-world retesting needs your device.** Your data never leaves it.

### Decisions requiring your approval

- **D1. The pipeline and review gate.** Approve the staged pipeline in section 6, including the one confirmation step after upload. This changes the upload experience: nothing is saved until you confirm.
- **D2. Repairing existing profiles.** Either:
  - (a) an automatic repair with a dry run, audit log and undo, or
  - (b) a guided "start the import again" into a clean profile, keeping goals and settings, or
  - both.

  **Recommendation: both.** (b) is the safe default, and (a) is for people who can't re-upload.
- **D3. Phase 0 deploy.** The live site can currently give harmful advice: free-to-spend with unfunded obligations, and false reminders. May I deploy Phase 0 alone once its tests and replica gate pass, before the deeper phases?
- **D4. The first adapter set.**
  - The layouts in the case: neobank checking, P2P wallet, three card layouts.
  - Hardening of the generic bank, card and CSV readers.
  - Anything else you want in the first set, such as other common banks or wallets.
- **D5. A held-out corpus.** Will you (or an independent reviewer) provide synthetic or consented-redacted layouts I haven't seen, so the held-out test is real?
- **D6. Tracker re-grading.** Re-grade real-world requirements now marked DONE on synthetic evidence to "not independently verified".
- **D7. The Ripple Effect and the Challenges.** You put them on hold. Should they stay visible while the foundation is repaired, or show a notice when the integrity check fails? **Recommendation:** keep them visible, and have them use the same integrity check as every other engine.
- **D8. Optional AI.** It stays disabled. Confirm you don't want it considered until Phase 5.
- **D9. This plan in the repository.** This file contains no personal data. The private investigation and my working register with real figures stay off GitHub. Confirm you're happy with that split.

**I have not started coding. I'll begin Phase 0 when you approve D1 to D3, or tell me what to change.**
