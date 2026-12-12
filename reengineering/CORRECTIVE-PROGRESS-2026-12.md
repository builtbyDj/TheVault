# Corrective engineering: progress and phase gates

Plan: `reengineering/SYSTEM-DIAGNOSIS-2026-12-06.md`, sections 7 and 8. Phases A–H were approved on 2026-12-07.

Standing conditions:
- Branch only. Nothing is deployed.
- Requirement 8 stays open.
- No new features.
- External AI stays off.
- Synthetic data only. No owner data is committed or used to tune behaviour.

Each phase records the following:
- what changed;
- the checks run, with their real results;
- which findings in the register it closes;
- what it deliberately leaves to later phases.

A finding is marked **Fixed (phase)** only when a test that fails without the change now passes.

---

## Phase A. Contract and guards

### What changed

**One figure contract (`src/figure.js`).**
- Every money figure that crosses an engine boundary has a status. In order, the statuses are: held, unknown, estimated, calculated, verified.
- Held and unknown figures carry no number. A derived figure takes the weakest status of its inputs.
- `violations()` walks any API response and reports a number attached to a held or unknown figure.
- Hold reasons are plain words. No internal code reaches the screen.

**Debts that are seen but not on file are a new integrity condition (`src/integrity.js`, `DEBTS_INCOMPLETE`).**
- It is raised in two cases:
  - a card or loan statement is uploaded but not filed;
  - a cash account pays a lender that matches no debt on file.
- It suspends free-to-spend, margins, projections and recommendations.
- It is decided from the documents and the ledger, never from one person's lenders.

**The picture (`src/picture.js`).**
- Debt minimums are unknown, not $0, while debts are incomplete or any minimum is missing.
- While held, the margin has no monthly value and no low or high range. It carries the plain reason.
- `debtState` says one of the following:
  - incomplete;
  - on file;
  - none seen in your statements;
  - unknown.
- Each waiting document becomes a question.
- Months covered come from statement periods (a month counts at 25 or more covered days). It no longer depends on having 10 rows in a month.
- A `figures` block publishes income, obligations, flexible spending, margin, cash and debt minimums under the contract.

**Evidence Center (`src/evidence.js`).**
- The margin, the card spending and the payoff date are held or unknown, with no number.
- The minimums wording follows what is actually known.

**Engines and API (`src/transform.js`, `src/server.js`).** The projection and the allocation refuse to compute while what is left each month is held or unknown:
- they return `held: true`, the reason, no rows, and no extra amounts;
- the dashboard carries `surplusWhy`.

The refusal is enforced in the engine. The screen does not decide it.

**Unknown savings are not $0.**
- `savedKnown` is carried in the engine context.
- In the baseline, savings and emergency months are null when savings were never entered and no savings statement is filed.
- Learn, the Coach and the move and business answers say the savings are not on file. They do not say "$0.00 saved".

**Apply marks the document reviewed (`/api/extract/apply` with `docId`).** A statement filed through the review form no longer looks as if it is still waiting.

**Screens (`public/index.html`).**
- What if: when what is left each month is held, the screen says so with the reason and shows no projection.
- The Savings tile says "not on file".
- The design is unchanged.

### Architectural enforcement added

**`test/contract.test.js` runs through the real API.**
- It uses synthetic customers built with a fixed-column statement generator (`test/system/customers.js`):
  - a P2P-heavy earner with three cards waiting;
  - a saver with no debt;
  - a person paying a loan with no statement.
- A crawler (`test/system/harness.js`) discovers every GET route from the source, so new routes are covered automatically. It also calls the Coach questions, the ripple preview and the projection. It reaches at least 60 sources per customer.
- It asserts no contract violation in four states, plus tests A-1 to A-5 for the findings.

**`test/architecture.test.js` with `test/architecture-baseline.json` is a ratchet.**
- It counts direct reads of the following, in every file outside the allow-lists:
  - profile pay and income;
  - duplicated derivations (pay schedule, income profile, cash flow, financing totals, category totals, obligation detection);
  - income sums;
  - debt-presence shortcuts.
- Counts may only fall. A new bypass fails the build, and so does a change to an allow-list.
- Baseline: 90, 4, 5 and 3. The target is 0 at the Phase D gate.

### Checks run

| Check | Result |
|---|---|
| `npm test` (all suites) | 506 of 506 pass, 0 fail |
| `node --test test/contract.test.js` | 8 of 8 pass |
| `node --test test/architecture.test.js` | 3 of 3 pass; counts unchanged from baseline |
| `npm run build:web` | built, 67 files |
| Browser check `reengineering/evidence/scripts/phase-a-ui.js`, website build served locally | 7 of 7 checks; 0 page errors; 0 outside requests |
| The same check on the single-file edition `dist/the-vault.html` | 7 of 7 checks; 0 page errors; 0 outside requests |

How the browser check works:
- It creates a vault and uploads the P2P customer's seven synthetic documents through the real upload screen.
- It then reads the picture, Future, What if and the Evidence Center.
- Screenshots: `reengineering/evidence/screenshots/phase-a/`.
- Outputs: `reengineering/evidence/out/phase-a-hosted.json` and `phase-a-single.json`.

Before the API change, the first full run failed 12 existing tests. A loan statement filed through the review form still looked as if it were waiting. That was fixed at the source: the apply step marks the document reviewed, and a debt's source document counts as used. The tests were not loosened.

### Findings closed

| # | Finding | Proof |
|---|---|---|
| 5 | Margin number shown while held | A-1, T1 crawl, browser check |
| 6 | What if "$0.00/month available" while held | A-4, browser check |
| 12 | Coach Learn "You have $0.00 saved" | A-5 |
| 24 | Future concludes "no surplus" while held | A-4, browser check |
| 50 | "Minimums are in your obligations" while minimums are $0 | A-1 |
| 54 | Margin formula mentions a range that is not shown | A-1 (no low or high while held) |
| 11 (part) | Card purchases, obligations and debt-free date shown as $0 | A-1 (card spending, obligations, minimums, payoff date unknown) |

### Left for later phases, on purpose

- **#11, rest (interest on unknown debts): Phase E.**
- **#13, shortage dated today from an old balance: Phase G (dates).**
- **#26, achievements awarded on day 1: Phase E.** They are still awarded inside the dashboard.
- **Lender payments are not all classified as debt payments: Phase C.** Only one of four synthetic lender payments was categorised. The A-1 assertion asks for at least one until then.
- **Savings fallback in other engines: Phases D and E.** About 25 other places in the engines still read savings with a 0 fallback, among them goals, DNA, Payday and ripple. Phase D moves them onto the picture.
- **Provider-specific rules: Phase C.** Examples are the car-loan rule in `parse.js` and the "unclassified" wallet category.
- **Wording: Phase G.** The held message repeats "held" ("held. Held: ...").

### Gate

The contract test is green for every synthetic customer and partial state, in both builds.

**Phase A gate: passed.**

Requirement 8 is not complete. Nothing is deployed.

---

## Phase B. Documents, readers and account grouping

### What changed

**One record for every stored document (`src/docrecord.js`).**
- Every document belongs to exactly one group: filed, read and waiting for you, not read, or set aside.
- Its counts are read, filed, new, duplicates and waiting. A row is a duplicate only once its document is filed into an account. Rows read from a statement that waits for an account are counted as waiting, never as duplicates.
- The document list, the Documents screen headline, the upload report and the Evidence Center all use this record. They cannot disagree because they no longer count separately.
- A waiting document says how many rows were read from it and why it waits.

**Accounts are never put together on the last four digits and the balances alone (`src/repair.js`, `/api/upload/plan`, `/api/upload/confirm`).**
- `sameAccountDoubt` compares the identity each statement prints: issuer, last four digits and kind.
  - Different last four digits, or a card and a bank account: never one account.
  - The issuer printed two ways, or a statement that prints no number and no common issuer: one group, filed only after the person ticks "These statements are the same account".
- The plan and the confirm step read identity through the same function (`docIdentity`), so they cannot disagree.
- The rule is enforced in the API, before any account is made. An unconfirmed group is refused with its reason, and nothing is created. The screen's checkbox is not the control.
- A statement read as money you hold whose type it does not print (a bank or a wallet) never files itself into the starting account. It waits, and the confirm step offers the account type: checking, savings or wallet.
- Every result that is not filed names its file.

**The issuer is read from the document's own header (`src/identify.js`, `src/layout.js`).**
- It is matched in any letter case.
- A summary label, a section header or a product name is never the issuer. Examples are "Payments", "Available Credit", "Secured Visa" and "Purchases".
- With no issuer printed, none is invented.

**The readers are general, not fitted to one provider (`src/card.js`, `src/layout.js`, `src/tableread.js`, `src/identify.js`).**
- Balances are read beside their label or under it in a summary table.
- Money printed on one line is never joined to a number on the next line.
- The statement period is read in each printed form. Where only a closing date and the days in the billing cycle are printed, the start is worked out from them. It is never taken from the date of one fee.
- "Previous Statement Balance" and "Statement Balance" wordings are read.
- A header row ends a section, and a line holding an amount is never taken for a section heading.
- A statement with a running balance column and a printed opening or closing balance, and no minimum payment, is read as an account you hold even when its summary uses none of the usual bank or wallet words.

### Architectural enforcement added

- **`test/reader-variants.test.js`.** Fifteen synthetic layouts are written from one truth per kind: five wallet, five card and five bank account (`test/system/layouts.js`).
  - They differ in where the balances sit, how money in and out is shown (signs, separate columns, CR marks, parentheses), how rows are grouped (sections, newest first, wrapped descriptions) and how the period is printed.
  - Each must read with its printed period, reconcile, and give back exactly the rows written.
  - A new provider-specific shortcut that breaks another layout fails the build.
- **The same fifteen layouts as real PDF pages (`test/pdfcorpus/variants.js`).**
  - Every cell is placed at its own column position in a proportional font, with money right-aligned to the end of its column.
  - The pages are read by the production pdf.js reader inside the built single-file app.
  - Their pdf.js text is stored and re-scored by `test/reeng-pdf-layout.test.js` on every run.
- **The scorer now checks the statement period** wherever a PDF set records it, in every set.
- **`test/identity-reading.test.js` (B-2, B-15/16/18, B-17, B-27, B-31) and `test/docrecord.test.js` (B-R3, B-3, B-19, B-28).** These run through the real API where the finding was about the API.

### Checks run

| Check | Result |
|---|---|
| `npm test` (all suites) | 520 of 520 pass, 0 fail |
| `test/reader-variants.test.js` | 15 of 15 layouts read correctly. Before this phase's reader changes: 13 of 15, then 15 of 15 |
| `node test/pdfcorpus/run.js --set=variants` (real PDFs, production pdf.js) | 120 of 120 checks; 15 of 15 documents fully read |
| Earlier PDF sets, re-run through the production reader | corpus 72 of 72; held-out 45 of 45; second held-out 62 of 62; household 167 of 167; scenarios 24 of 24. Counts rose because the period is now checked too |
| Browser check `reengineering/evidence/scripts/phase-b-ui.js`, website build served locally | 17 of 17 checks; 0 page errors; 0 outside requests |
| The same check on the single-file edition | 17 of 17 checks; 0 page errors; 0 outside requests |
| B-31 with the account-matching change removed | fails ("filed at upload: 8 of 8 rows"); passes with it |

How the browser check works:
- It uploads four real synthetic PDFs through the upload screen:
  - a wallet printed newest first with day-first dates and no opening balance;
  - a bank statement with its balances in a summary table;
  - a card statement that prints only a closing date and the days in its billing cycle;
  - the same card's next statement, with its issuer printed another way.
- It files once without ticking the box, then reads the waiting statements again and files with the box ticked.
- Screenshots: `reengineering/evidence/screenshots/phase-b/`.
- Outputs: `reengineering/evidence/out/phase-b-hosted.json` and `phase-b-single.json`.

What the checks found and what was fixed, not loosened:
- The wallet layout without an opening balance was read as "unknown". It is now read as an account you hold.
- A new "running balance" signal first tipped one held-out wallet into a tie with a bank statement. The signal was moved out of the scoring and used only where no kind is recognised.
- The browser check showed that the wallet, whose type is open, was filed into the starting account at upload without asking. That is now refused (B-31).
- The screen promised "you choose the account type when you file it" but offered no choice. The choice now exists for those statements only.
- Refused files had no name in the result. They are now named.

### Findings closed

| # | Finding | Proof |
|---|---|---|
| 2 | Card split into an "Available Credit" group | B-17, B-2 |
| 3 | Every card row "duplicate" with no card account | B-3, B-R3 |
| 16 | Card statements "not checked" | B-15/16/18, reader variants |
| 17 | Issuer read as "Payments" | B-17 |
| 18 | Card statements: no period, opening and closing unknown | B-15/16/18, B-27, reader variants (card) |
| 19 | Waiting files show no new or read count | B-19, B-3, browser check |
| 27 | Period taken from the first fee date | B-27, reader variants (closing date with billing days) |
| 28 | Upload counts disagree | B-28, browser check (screen headline equals the API record) |
| 4 (part) | One card read as "1 read" per statement | Counts now come from one record (B-3, B-19). The owner's own layout is not yet available |
| 14 (part) | Wallet statements "not read" | Five wallet layouts read from real PDFs. The owner's wallet layout is not yet available |
| 15 (part) | Card "did NOT reconcile" though it adds up | Summary-table balances read (B-15/16/18). The owner's card layout is not yet available |

### Blocked, not skipped

- **The owner's four anonymized layouts have not arrived yet** (a P2P wallet, a secured card and two other cards).
- When they arrive, each will be added as a skeleton to `test/system/layouts.js` beside the fifteen. The readers must pass all of them together.
- Documents used to correct a failure stop counting as unseen.
- Findings 4, 14 and 15 stay "part fixed" until then.

### Left for later phases, on purpose

- **Phase C:** what a transaction means (provider categories, lender payments, own-account P2P transfers, paycheck or reimbursement).
- **Phase G:** the colour of the confirmation box. The box uses the existing warning style. That style is kept because an unconfirmed account blocks filing, but it is to be reviewed with the rest of the warning colours.

### Gate

Phase B's conditions are met for synthetic layouts:
- at least five layouts per kind, read through the production PDF reader;
- the document record agrees everywhere;
- no account is put together without the person's confirmation when the identity evidence disagrees, enforced in the API.

**Phase B gate: passed for synthetic layouts. The owner's real-layout check is blocked until the layouts arrive.**

Requirement 8 is not complete. Nothing is deployed.
