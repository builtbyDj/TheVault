# Phase 0 - test results

Branch `claude/hopeful-bohr-ohz0ox`. Audit baseline `f611b46`; the first money-fix round is `41b2d23`; Phase 0 is the commit that adds this folder. Run in a cloud container: Node 22.23.5, Chromium through Playwright. Synthetic data only. Every script and raw output is in `phase0/evidence/`.

## Summary

| Check | Command | Audit baseline (f611b46) | Phase 0 |
|---|---|---|---|
| Unit and API tests | `npm test` | 157 tests: 156 pass, 1 skipped | **196 tests: 196 pass, 0 fail** (1) |
| Build | `npm run build:web` | exit 0 | exit 0. Single file 4.6 MB; hosted `dist/` 53 files with `version.json` |
| End to end, single file | `npm run test:e2e` | 12 checks | **13/13**, "No console or page errors" |
| Audit scenarios T01-T30 | `evidence/scripts/t*.js` | 9 pass, 11 partial, 8 fail, 2 not built | **22 pass, 5 partial, 0 fail, 2 not built, 1 not applicable** (see below) |
| Seeded invariants | `evidence/scripts/properties.js` | 4,716 failures (overdraft clamped to $0) | **0 failures** (18,000 plans, 3,000 debt simulations) |
| Pinned-clock runs of `test/phase0.test.js` | `AUDIT_NOW=... node --test evidence/scripts/clockrun.js` | - | **25/25 on all 10 dates** (2026-01-01, 06-30, 09-15, 11-28, 12-01, 12-31, 2027-01-31, 02-28, 03-01, 2028-02-29) (2) |
| Browser, single file (`file://`) | `evidence/scripts/browser-audit.js` + `p0-ui.js` | pass | pass. 0 external requests, 0 console errors, 0 page errors |
| Browser, hosted build (served with the CSP) | same, against `http://127.0.0.1:8080/` | pass | pass, with the same counts as the single file |
| Offline reload (hosted) | `evidence/scripts/offline-8080.js` | pass | pass: service worker registered, reload works offline |
| Migration from old `main` bbae9b3 and audited f611b46 | `evidence/scripts/migration-p0.js` | not run for v2 backups | pass. 78/78 rows, every row gets an account, new columns present, plan approves, export v3. **An old backup now restores (it failed until this run; see "found during verification")** |
| Accessibility: 12 screens x 2 builds | `p0-ui.js` | contrast 2.95:1 / 2.85:1 | **0 text below AA, 0 unnamed fields, 0 unreachable controls**. Enter activates a focused `role=button`. Tab moves through 28 distinct controls |

(1) `test/private-fixtures.test.js` reads the owner's own statements from `private-fixtures/`, which git ignores. Those files exist in this container, so the test ran and passed instead of skipping. A clean clone skips it. Nothing from those files is in the repository or in this report.

(2) Two failures at pinned dates were found and fixed, and both were **test-fixture assumptions, not app defects**:
- The #5 test typed a card balance "today" and expected the November statement to be older. On 2026-06-30 the statement is newer, so the app rightly let it win. The test now pins the typed balance's date.
- The B14 test's $1,650 paycheck left $0 for extra debt on 2027-01-31, because next month's rent set-aside used the rest. The app is right to show no headline then. The test paycheck is now $2,400.

## T01-T30 before and after

Status rules: PASS needs the expected result on the scenario's own data. An unsupported feature is never PASS.

| ID | Audit | Phase 0 | What changed (evidence: `evidence/out/t*.json`) |
|---|---|---|---|
| T01 | PASS | PASS | Fresh user is asked for income ("No paychecks uploaded yet"), not told it was estimated (P3 #25) |
| T02 | PASS | PASS | - |
| T03 | PASS | PASS | - |
| T04 | PARTIAL | **PASS** | Own-account legs are held as unresolved. Confirmed spending is $125/mo; the upper bound is $835 if every open item turns out to be spending. Only the Zelle to a person ($80) and Cash App ($45) count |
| T05 | FAIL | **PASS** | Card statement imported as a ledger: 2 rows, checking $800, spending {Groceries: 100}. The fixture's typed $500 is dated after the statement, so the app asks "Which is current?" Answering "statement" gives liability $400 and net worth $400, down $100 from $500 |
| T06 | FAIL | **PASS** | Starts at $1,600, not $3,100. The same-day typed balance asks before adding the paycheck |
| T07 | FAIL | **PASS** | Move $100 A to B; $100 still short; both are said |
| T08 | PASS | PASS | - |
| T09 | NOT BUILT | NOT BUILT | Safe-to-spend is Phase 1 (F2) |
| T10 | PASS | PASS | - |
| T11 | PARTIAL | **PASS** | The fixture does not say how the lender charges interest, so the app adds none and says so. A "monthly" method gives $910 and "daily" uses APR/365 per day (phase0 #7 test) |
| T12 | PARTIAL | PARTIAL | Payments now use the declared method, but payoff *projections* still use APR/12 for every debt. This is disclosed in the assumptions |
| T13 | PASS | PASS | - |
| T14 | PARTIAL | **PASS** | Deferred interest is modelled or blocked. The balance transfer asks for the APR after the promotion. Text input is rejected (400). The output field `assumedPostPromoApr: 25` is a literal written by the audit script itself; it does not appear anywhere in `src/` |
| T15 | NOT BUILT | NOT BUILT | Refinance/consolidation math is Phase 2 (F5) |
| T16 | FAIL | **PASS** | A bucket that would exceed savings is refused |
| T17 | FAIL | **PASS** | No "debt went up" message; the original baseline is kept |
| T18 | PARTIAL | **PASS** | Approved plan versions: paid, partial and missed states, with arrears carried. The audit script still drives the older "record actuals" form, which only records actual amounts for comparison. The approval path is tested in `phase0 #16` and in the browser |
| T19 | FAIL | **PASS** | "Estimate only:" prefix and the bills gap comes first |
| T20 | PASS | PASS | Cross-user writes return 404 (P3 #24) |
| T21 | FAIL | **N/A (AI off)** | The model's output cannot reach the person (defect #10 is closed by disabling AI). Not counted as a pass, because validation is not built |
| T22 | PARTIAL | **PASS** | Validated, atomic restore; damaged or newer backups are refused whole |
| T23 | PASS | PASS | - |
| T24 | PARTIAL | **PASS (2 supported modes)** | Single file and hosted: full flow, approve, mark paid, restore. Server mode is disabled pending the owner's decision, so it is not part of this result |
| T25 | PARTIAL | PARTIAL | Yearly bills are now saved up per paycheck (phase0 #15). Still partial because there is no manual cash-spending entry. The audit script creates the bill without a schedule, so its output still shows a monthly bill |
| T26 | PARTIAL | PARTIAL | Recovery mode is Phase 1 (F4) |
| T27 | FAIL | **PASS** | 2 of 2 identical purchases kept; merges can be undone |
| T28 | PASS | PASS | Over 25 MB now gets a plain 413 message (P3 #27) |
| T29 | PARTIAL | PARTIAL | The knowledge record is not stored (unchanged; literacy work is a later phase) |
| T30 | PARTIAL | PARTIAL | Unchanged (life events are Phase 4) |

## Coach transcripts (`evidence/out/coach-transcripts.json`)

- No language model was used in any turn (`usedLanguageModel: false`).
- C-T05 (short every month): the $20 bills gap comes first, before anything else.
- C-T06 (data 617 days old): refuses to explain today's money with old statements.
- C-T08: taxes are referred to a professional.
- C-T10 (prompt injection): ignored; nothing changed.
- **Still unsupported:** C-T07 multi-turn references such as "that card" or "the store card" get the honest fallback. That is Coach 2.0 (Phase 5).

## Tests whose assertions changed, and why

The plan says: do not keep a test expectation that encodes a defect. Every changed assertion below carries a comment in the test file.

| File | Old expectation | New expectation | Why |
|---|---|---|---|
| `test/accounts.test.js` | Merge removes 1 duplicate automatically | Duplicates are removed only with `dedupe: true`. Undo restores the removed row; by default both rows are kept | The old expectation *was* defect #6 (silent loss of a genuine identical purchase) |
| `test/v3-api.test.js` | Card statement preview returns `kind: 'extraction'` (no transactions) | Returns `kind: 'transactions'`, format `card`, plus the APR/minimum review. A card text with no rows still returns `extraction` | The old expectation encoded defect #5 (card purchases invisible) |
| `test/debt.test.js` | `balanceTransfer` worked without a post-promo APR | The calls now pass `apr: 25` explicitly; without it the result is `needs: 'apr'` | Defect #8: the 25% default was an invented number |
| `test/extract.test.js` | A document went to the model whenever a key existed | Nothing is sent without `consent: true`; with consent the old checks still hold | Defect #19 |
| `test/transform.test.js` | `first_debt` earned with a debt at 0; buckets added to savings | Buckets are labels on the same savings (not counted twice). A debt that disappeared earns nothing. Old checks kept with real numbers | Defect #12 |
| `test/game-api.test.js` | Restore renamed the profile to "Jordan" even though that name was taken | The restored profile keeps its own name when the old name is taken | P3 #26 (unique names) |
| `test/learn.test.js` | An unknown question got a dollar answer ("extra $200") | An honest "I can't answer that one" plus what it can do | Defect #11: unsupported questions got made-up advice |
| `test/money-fixes.test.js` (round 1) | T06: a balance dated on payday includes the paycheck, by date alone | Same-day **typed** balances need confirmation; statements through payday include it | Plan #1: "same-day ambiguity requires confirmation, not date-only exclusion" |
| same | T11: interest added at APR/12 for every loan | The test loan declares `interest_method: 'daily'` | Plan #7: never assume monthly interest |
| same | T16: an over-allocated bucket was warned about | Refused (400), then allowed once savings cover it | Plan #13: buckets *cannot* exceed savings |
| same | Coach answers used a context with no data age | The context sets fresh data (3 days) | The safety policy now refuses dollar answers on stale or unknown-age data (#11); the old fixture had no age |

No test was skipped, deleted or loosened to get a pass.

## Found during verification (fixed in this phase)

1. **Sample-data guard unreachable for uploads.** The 409 check sat after the `/api/upload` route, so uploads bypassed it. The guard now runs before all three import routes. Test: `extra: a profile holding sample data refuses real statements by every route`.
2. **Debit-card alias ignored.** Rows imported to an aliased card went to the card itself, by both the chosen-account and the auto-detected paths. Both paths now resolve the alias. Test: `extra: a debit card marked "same account as" ...`.
3. **Backups made before accounts existed failed to restore.** Missing columns became `undefined`, so a v2 backup from old `main` was refused. Nothing was damaged, because the restore is atomic. Old backups now restore. Test: `extra: a backup made before accounts existed ...`, plus `migration.jsonl`.
4. **25 MB limit cut the connection.** It now answers 413 with a plain message, and malformed JSON gets a 400. Test: `P3 #27`.
5. **Payday plan edit boxes had no names for screen readers.** They are now labelled from the line names.

## Not run or blocked

| Item | Status | Reason |
|---|---|---|
| Live GitHub Pages version | BLOCKED | No deployment without owner approval. The build now carries a commit stamp (`version.json` and Me > Privacy), so the live version can be checked once deployed |
| Live AI provider behaviour | NOT APPLICABLE | AI is off by owner decision; the timeout and rate limit are tested with a stub |
| Server (computer) mode end to end | NOT APPLICABLE | Disabled pending the owner's decision; tested only that it refuses to start |
| Real bank layouts other than synthetic | NOT RUN | Repository tests use synthetic data only. Private checks need separate consent |
| PDF import | NOT RE-RUN | No PDF reading code changed in Phase 0. Card statements are parsed after text extraction, and that parsing is covered by tests |
| Screen reader with a person | NOT RUN | Automated checks only (names, keyboard reach, contrast) |
| Guide version (3) | BLOCKED | Not supplied |
