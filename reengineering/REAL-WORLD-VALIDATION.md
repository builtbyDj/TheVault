# Controlled real-world validation: pre-deployment evidence (2026-12-05)

**Status: approved for controlled real-world testing. Requirement 8 is NOT complete.**

Everything below was tested with synthetic documents only: invented names, invented amounts, drawn as PDFs and read by the production reader. Passing these tests shows the Vault works under the tested conditions. It does not show that the Vault understands a real person's documents.

- The owner's real-world test stays **FAILED**.
- RE-10, RE-16, RE-20, AT-01 and FRE-RW stay **DEFECTIVE**.
- They stay that way until the owner's own statements have been processed and independently reconciled.

## 1. What changed in this build

| Area | Change |
|---|---|
| Financial Evidence Center (new screen, Me > Update my numbers) | Lists every document with its status, institution, account type, last four digits, period, opening and closing balances, and its counts of rows (extracted, imported, duplicate, excluded transfers, debt payments, waiting for you). Shows statements by account, with gaps, overlaps and breaks. Every major figure comes with its rows, formula and status (Verified, Calculated, Estimate, Unknown): balances, income and pay frequency, bills, cards (balance, limit, APR, minimum payment), loans, transfers, essential and discretionary spending, margin, safe to spend, payoff plan, Financial MRI and Financial DNA. It also lists missing information, figures to confirm by hand, and assumptions. The report can be printed, saved as PDF, or downloaded as JSON. |
| Document statuses | Each document shows one plain status: Imported, Reviewed, Partially processed, Duplicate, "Extracted, waiting for you", Unreadable, Unsupported, "Held: several accounts" or "Set aside", together with the reason. |
| Remove or replace a statement (F-79) | Available from the Evidence Center, with a confirmation step. See section 4. |
| Money back (F-77) | A refund, a reversed charge or a reimbursement cancels the purchase it returns. It is never counted as income. |
| Missing months (F-78) | A missing statement month no longer breaks pay-frequency detection. The schedule is flagged for confirmation. |
| Bill matching (F-81) | A purchase that happens to cost about a bill's amount stays spending when the bill was already paid under its own name that month. |
| Delete everything (F-82) | Uses the typed-name flow and checks the result. |
| Unidentified documents (F-80) | Shown as Unsupported, no longer as waiting. |

There are no new tables, and the schema version is unchanged (15). The only new stored data is two profile keys: `card_terms` (the APR, minimum payment and limit read from each card statement) and `doc_outcomes`. Both are ignored by the older build.

## 2. Owner preconditions

| # | Precondition | Evidence | Result |
|---|---|---|---|
| 1 | Preserve 630f1c7 and verify a rollback | 630f1c7 (full hash `630f1c7c3b7db1ab9e923256bdfe61a7ebd68d33`) stays in main's history: the deploy is a fast-forward. A tag could not be pushed from this environment, so the rollback uses the hash. `reengineering/evidence/scripts/rollback-ui.js` serves the new build and the 630f1c7 build at the same address and switches between them, as a Pages rollback does. | Passed in both directions, 15 of 15 checks each way: data made on the new build opens on 630f1c7, and data made on 630f1c7 opens on the new build, with the same accounts, balances, rows, debts and documents. No page errors and no outside requests. |
| 2 | Deploying does not delete, overwrite or corrupt existing data | Same script, run with 630f1c7 first. The schema is unchanged and no migration runs. | Passed. Existing profiles keep the figures they were read with. They are not recalculated or rewritten. |
| 3 | A completely fresh Vault | Browser validation step 7, both builds. | Passed. A new profile has no documents, only the empty starting account, no debts, no income and an empty report. Profiles are separate encrypted databases. |
| 4 | Unsupported, partial and unreadable documents are identifiable | Browser validation steps 1-2. Documents used: a scanned PDF with no text layer, a statement holding two accounts, and a brokerage statement. | Passed. The statuses Unreadable ("No text could be read ... nothing was assumed"), "Held: several accounts" and Unsupported are shown on Add statements and in the Evidence Center. |
| 5 | Duplicates cannot inflate any figure | RW-01, RW-04, RW-11, and browser step 3. | Passed. The same file is reported as "already in your Vault". The same statement in a different file, overlapping periods, and a re-sent batch never add rows, and balances are unchanged. |
| 6 | External AI disabled; no transmission to unauthorized services | `src/server.js:10` (`AI_ENABLED = false`). `aiKey()` returns null, so the guarded model call in `src/extract.js:67` never runs. The hosted build's CSP is `connect-src 'self' data: blob:`. Browser runs recorded every request. | Passed. 0 outside requests in every browser run (validation, portfolio, rollback; both builds). See section 6 for the one exception, which sends no data. |
| 7 | Document deletion and profile reset work | RW-10, browser steps 5 and 7. | Passed. Remove and re-upload work. "Delete my account" and "Delete everything" both need the typed name; a wrong name deletes nothing. |

## 3. Owner scenarios (`test/reeng-scenarios.test.js`)

Each scenario runs on its own fresh profile through the same calls the upload screen makes. The expected figures come from the hand-worked values in `test/pdfcorpus/household.js` and `scenarios.js`, never from calling the app.

| Test | Scenario | Result |
|---|---|---|
| RW-01 | Same document twice (same file; same statement in a different file) | Pass |
| RW-02 | Random chronological order (three orders give identical figures) | Pass |
| RW-03 | All card statements before any checking statement | Pass |
| RW-04 | Overlapping statement periods (shared dates stored once; overlap reported) | Pass |
| RW-05 | Transfers between checking, savings, the wallet and the cards | Pass |
| RW-06 | A card payment is never a second purchase | Pass |
| RW-07 | Refunds, reversed charges, reimbursements | Pass after F-77 and F-81 |
| RW-08 | Negative balances and overdrafts | Pass |
| RW-09 | Missing statement months | Pass after F-78 |
| RW-10 | Replacing or deleting an imported statement | Pass (F-79 added) |
| RW-11 | Refreshing or closing the browser during processing | Pass |
| EV-01..03 | Evidence Center: every document, every figure traceable, unknowns never guessed | Pass |
| F-81 | A coincidental amount stays spending; a bill paid under another name still counts as the bill | Pass |

## 4. Removing a statement: what happens

- Its rows are deleted, except rows whose date falls inside another statement on file for the same account. Those stay, credited to that statement.
- Transfer pairs it took part in are undone.
- Plan payments marked from its rows are reversed.
- A card debt it set goes back to the newest remaining statement for that card. If no statement remains, the debt and its link to the account are removed.
- Values confirmed from other documents (paystubs, loan statements) are untouched.
- Uploading the statement again restores every figure (RW-10, browser step 5).

## 5. Regression (on the code being deployed)

| Suite | Result |
|---|---|
| `npm test` | 479 of 479 |
| PDF sets through the production reader (corpus, heldout, heldout2, household, scenarios) | 345 of 345 checks; 48 of 48 documents fully read |
| `portfolio-ui.js`, hosted build | 72 of 72; 0 page errors; 0 outside requests |
| `portfolio-ui.js`, single-file build | 72 of 72 when run alone. **Note:** when run at the same time as the hosted run, 7 held-out set 2 checks failed because nothing had been filed yet. The script waits a fixed 5 seconds after "File these", and the doubled load made filing take longer. No figure was wrong. This is a timing weakness in the test script and is recorded here, not hidden. |
| `validation-ui.js`, both builds | 49 of 49 each; 0 page errors; 0 outside requests |
| `rollback-ui.js`, both directions | 15 of 15 each |

**Raw results:**
- `reengineering/evidence/out/validation-{single,hosted}.json`
- `rollback-new-to-630f1c7.json`
- `rollback-630f1c7-to-new.json`
- `portfolio-{single,hosted}.json` (the single-file file is from the run alone)

**Screenshots** (grayscale, half size): `reengineering/evidence/screenshots/validation/`.

## 6. Known limitations (open)

1. **No real document has been tested.** Every reader and figure above was checked against synthetic statements. Real layouts can differ.
2. **Multi-account documents are held, not split.** A statement holding two accounts is held with an explanation. The owner can upload each account's statement separately, or choose an account by hand.
3. **Scanned PDFs are not read.** A PDF with no text layer is marked Unreadable, and nothing is filed from it. Screenshots and photos use on-device text recognition (OCR).
4. **The single-file edition can load OCR code from a CDN.** The single-file edition (`the-vault.html`) loads the OCR program from cdn.jsdelivr.net when a screenshot is read. Only the program is downloaded; the image is read in the browser and is not sent. The hosted site serves its own copy, and its CSP blocks other hosts.
5. **Older cards lack recorded terms.** Card statements filed before this build have no recorded terms. If such a statement becomes the newest remaining one after a removal, its APR and minimum payment are marked "not recorded; enter them or upload the statement again" rather than guessed. A fresh Vault does not have this problem.
6. **Unmatched money back is not counted.** Money back that matches no purchase is listed for confirmation and counted neither as income nor against spending.
7. **Matching relies on description words.** Refund matching uses shared merchant words. Bill matching by payee uses distinctive words of the bill's name, and a bill whose name shares a common word with another payee (for example "City") can match that payee.
8. **Existing profiles are not re-read.** Profiles made on 630f1c7 keep the figures they were read with. To see this build's reading, start a fresh profile and upload the documents again.
9. **Product DNA audit decisions are still pending** with the owner: S1 to S7, auto-lock, focus ring, freeze classification, OPT-1 to OPT-3. None was implemented. The one exception is F-82 (Delete everything), which precondition 7 required.

## 7. How to test with your own documents

1. Open https://builtbydj.github.io/TheVault/ and reload once. Confirm the build on Me > Coach, privacy and help > Privacy, backup & account (Version card) or at `/version.json`.
2. **Use an isolated profile.** Choose "Create a new Vault" with a new name. Your existing profile is a separate encrypted database and is not touched. If you want no other profiles on the device at all, export a backup first, then use Me > Delete my account (type the profile's name).
3. Upload your statements in any order, all at once or a few at a time. Review the upload report, file the statements, and confirm values and regular payments when asked.
4. Open **Me > Update my numbers > Financial Evidence Center** (or the "Open the Financial Evidence Center" link on Add statements).
   - Check every document's status.
   - Compare each statement's opening and closing balances and row counts with the paper statement.
   - Open each figure to see its rows and formula.
   - Read "Missing information" and "Figures to confirm by hand".
5. To correct a wrong statement, use **Remove or replace** on its row, then upload the right file.
6. Save the report with **Print or save as PDF** or **Download the report**. The downloaded file is not encrypted, so keep it private and never commit it to the repository.
7. Record every mismatch as a real-world defect. None is closed until your statements pass.

## 8. Rollback procedure

The schema is unchanged, so a rollback keeps every profile readable (verified both ways, section 2). Data added on the new build stays in the browser and opens in 630f1c7. 630f1c7 ignores the new profile keys.

Return the site to 630f1c7 with a forward commit (no force push):

```bash
git fetch origin main
git checkout -B rollback-630f1c7 origin/main
git read-tree -u --reset 630f1c7c3b7db1ab9e923256bdfe61a7ebd68d33
git commit -m "Roll back the site to 630f1c7"
git push origin rollback-630f1c7:main
```

The push runs "Test and publish", which republishes 630f1c7's files. Confirm with `/version.json` (commit `630f1c7`), then reload the app once. The service worker fetches from the network first, so the reload picks up the rolled-back files.

To return to this build afterwards, revert the rollback commit on main and push.
