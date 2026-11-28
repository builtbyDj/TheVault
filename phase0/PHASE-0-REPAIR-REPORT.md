# The Vault - Phase 0 repair report

**Scope:** Phase 0 only, as the integration plan's "First action" requires. No expansion features were built. Nothing was merged to `main` or deployed. **This work stops here for owner review.**

| | |
|---|---|
| Branch | `claude/hopeful-bohr-ohz0ox` (repair branch) |
| Audit baseline | `f611b46` |
| HEAD inspected before starting | `41b2d23`: the first money-fix round, already approved onto `main` |
| Phase 0 | the commit that adds this `phase0/` folder |
| `main` | unchanged by Phase 0 |
| Data used | synthetic only. The owner's private statements (`private-fixtures/`, git-ignored) were not committed, printed or quoted |

## Result in one table

| | Audit | Now |
|---|---|---|
| P1 defects (20) | 20 open | 17 fixed; 2 closed by switching the feature off (#10 AI, #17 plaintext server); 1 owner-gated (#20 live site) |
| P2/P3 (7) | 7 open | 7 fixed |
| Plan extras (10) | - | 9 fixed; 1 blocked (guide version 3 not supplied) |
| Tests | 157 (156 pass, 1 skipped) | 196 pass, 0 fail |
| Scenarios T01-T30 | 9 pass / 11 partial / 8 fail / 2 not built | 22 pass / 5 partial / 0 fail / 2 not built / 1 N/A |
| Seeded invariants | 4,716 failures | 0 |

Detail by defect: `DEFECT-TRACEABILITY.csv`. Commands, logs and changed assertions: `TEST-RESULTS.md`. Coverage: `UPDATED-COVERAGE.md`. Undo: `ROLLBACK.md`. Raw evidence and re-runnable scripts: `evidence/`.

## Before and after, in plain terms

- **Payday balance (T06).** Before: a $1,600 balance typed on payday, which already held the $1,500 paycheck, became $3,100. Now the plan starts at $1,600 and asks "Does this already include today's $1,500 paycheck?" The answer changes the plan.
- **Cash between paychecks (T07).** Before: account B could not pay a $200 bill and no move was planned, while A held $800 for $700 of bills. Now it plans "Move $100 from A to B" and says $100 is still short.
- **Overdraft.** Before: a balance of -$50 was treated as $0 (4,716 property failures). Now it stays -$50 and is flagged first.
- **Transfers you have not answered (T04).** Before: $730 of "Other" spending. Now: $125 confirmed, up to $835 if every open item turns out to be spending, and the cash still counts.
- **Credit cards (T05).** Before: the $200 card payment counted as spending and the $100 purchase was invisible. Now the card statement is a ledger: spending $100, checking $800, card $400, net worth down $100. A typed card balance newer than the statement is never silently overwritten; the person is asked.
- **Merging accounts (T27).** Before: one of two genuine $7.50 purchases was deleted. Now both are kept, removing duplicates is opt-in, and every merge can be undone exactly.
- **Debt payments (T11).** Before: $1,000 at 12%, pay $100, gave $900. Now the result follows the lender's method: monthly gives $910, daily gives APR/365 per day. If the method is unknown it adds no interest and says so.
- **Balance transfer.** Before: an invented 25% APR. Now it asks for the real one.
- **Deferred interest.** Before: shown as free. Now all the accrued interest lands at promo end if a balance remains, or the comparison is blocked.
- **Coach (C-T05, C-T06).** Before: savings advice while short every month, and answers from 20-month-old data. Now one shared safety policy: the shortfall comes first, stale data is refused or labelled "Estimate only:", and unknown income is said.
- **Achievements.** Before: deleting a debt earned "First debt eliminated". Now it earns nothing, and typed numbers are labelled as such.
- **Savings buckets.** Before: $700 earmarked against $500 saved. Now that is refused; money leaving a linked savings account asks which bucket it came from.
- **Old debt added later (T17).** Before: "Total debt up $8,000 since you started". Now the original starting point is kept, the addition is an auditable adjustment, and a reset asks first and keeps the history.
- **Bills.** Before: monthly only. Now weekly, every 2 weeks, twice a month, monthly, quarterly, yearly and one-time. Yearly bills are saved up per paycheck as separate "Set aside for ..." lines.
- **Plans.** Before: no approval; a missed or partial payment vanished. Now there are approved plan versions with paid, part-paid and missed states. Past-due items carry to the next paycheck, and a later bank row confirms an item instead of counting twice.
- **Server mode.** Before: plaintext `vault.sqlite`. Now it refuses to start; the double-click scripts run the encrypted edition locally.
- **Restore.** Before: damaged rows were accepted and could partially replace data. Now it is validated and all-or-nothing. A newer-version backup is refused, and old backups restore.
- **AI.** Before: model text reached people unchecked, and documents were sent without consent. Now AI is off, with a timeout, a rate limit and per-upload consent in place for later.
- **Payday headline (B14).** Before: "$131.88 to work with". Now "$250.37 left from this paycheck", which matches the lines.

## How each plan requirement was met (crosswalk to plan table)

| Plan # | Required outcome (short) | Met by | Evidence |
|---|---|---|---|
| 1 | as-of time; confirm same-day; T06 = $1,600 | `balance_at`, `balance_includes_pay`, balpay question | phase0 #1; T06 |
| 2 | T07: $100 move, $100 short | accountplan donors + full obligations | money-fixes T07; T07 |
| 3 | keep negative balances; 4,716 -> 0 | accountplan | properties.json |
| 4 | unresolved class, bounds, cash kept | brain spendingBounds, NOTX 'maybe' | phase0 #4; T04 |
| 5 | card liability ledger; T05 numbers | card.js, syncCardDebt, pairing | phase0 #5 (x2); T05 |
| 6 | preview, safe IDs, provenance, undo | merge dedupe opt-in, `merges`, undo | phase0 #6; T27 |
| 7 | product-specific interest; never assume | `accruedInterest` monthly/daily/unknown | phase0 #7; T11 |
| 8 | require post-promo APR | balanceTransfer `needs:'apr'` | debt.test; money-fixes |
| 9 | deferred interest modelled or blocked | `promo_type`, `deferred_accrued` | phase0 #9 |
| 10 | disable unvalidated AI; timeout, limit, fallback | `AI_ENABLED=false`; askClaude guard | phase0 AI test; C-T11/12 |
| 11 | shared safety policy | `src/safety.js` | phase0 #11 (x2); C-T05/06; T19 |
| 12 | verified achievements; basis shown | transform achievements | phase0 #12; achievements.json |
| 13 | linked buckets cannot exceed savings | bucketPools, bucketCheck, bucketdraw | phase0 #13; T16 |
| 14 | original + adjusted baseline; reset UI | rebaseDiscovered, `baseline_history` | phase0 #14; T17 |
| 15 | all schedules; sinking separate | payday occurrences/sinking | phase0 #15 (x2); browser |
| 16 | versioned plans, states, arrears, matching | `plan_versions`, `plan_actions` | phase0 #16; browser |
| 17 | encrypt server or disable | disabled pending owner | phase0 server test |
| 18 | validated atomic restore | /api/import | phase0 #18 + 2 more; migration |
| 19 | consent before model transfer | extract consent | extract.test |
| 20 | verify deploy/build/live/cache; no publish without approval | version stamp + version.json; not deployed | browser version card; **owner-gated** |

Plan extras (demo isolation, ledger-sourced balances, non-numeric rejection, $131.88, pending/posted, alias, accessibility, secure headers, retention, guide 3, count discrepancy) are X1-X10 and #21-#23 in the CSV.

## Count crosswalk (audit finding discrepancy)

The numbered list in `VAULT-REPOSITORY-AUDIT.md` §3 is canonical (20 P1, 3 P2, 4 P3). The summary JSON also lists 20 P1 items, but they differ in two ways:
- It **omits #3 (overdraft clamped to $0)** as a defect; that appears only under `property_tests` (4,716).
- It **splits #11** into "C13 coach not bound by safety rules" (JSON item 10) and "B13 stale data never flagged" (JSON item 16).

Crosswalk, canonical number to JSON P1 index:

| Canonical | JSON index |
|---|---|
| 1 | 1 |
| 2 | 2 |
| 3 | - (property_tests only) |
| 4 | 3 |
| 5 | 4 |
| 6 | 5 |
| 7 | 6 |
| 8 | 7 |
| 9 | 8 |
| 10 | 9 |
| 11 | 10 + 16 |
| 12 | 11 |
| 13 | 12 |
| 14 | 13 |
| 15 | 14 |
| 16 | 15 |
| 17 | 17 |
| 18 | 19 |
| 19 | 18 |
| 20 | 20 |

The CSV column `summary_json_alias` carries this mapping for every row.

## Changed files (since `41b2d23`)

- **Engines:** `src/accountplan.js accounts.js brain.js card.js (new) csv.js db.js debt.js engine.js extract.js game.js learn.js payday.js questions.js safety.js (new) server.js statement.js transform.js`
- **UI:** `public/index.html vault-ui.js vault-v4.js noir.css`
- **Scripts:** `scripts/build-web.js serve-dist.js start-local.js (new)`; `start.command`, `start.bat`
- **Tests:** `test/phase0.test.js` (new, 29 tests), `test/money-fixes.test.js accounts.test.js v3-api.test.js extract.test.js` (changed assertions are explained in TEST-RESULTS.md)
- **Docs:** `README.md`, `START-HERE.md`, `DEVELOPMENT-TRACKER.md` (new), `phase0/` (this report and evidence)

New database columns and tables are listed in `ROLLBACK.md`. All of them are additive.

## Owner decisions needed (none were decided silently)

1. **Approve Phase 0?** If yes, decide whether to update `main` (that changes the live site). Recommendation: review first, then update `main` and check `/version.json` on the live site.
2. **Server mode:** keep it off, or fund encryption of the server database. Recommendation: keep it off; the encrypted browser edition runs locally through the start scripts.
3. **AI:** stays off until structured output validation exists (Coach 2.0, Phase 5).
4. **Guide version (3):** please supply it so it can be checked against the build.
5. **New requirement REQ-DNA-1** (90-day Financial DNA Assessment as the entry point): recorded in `DEVELOPMENT-TRACKER.md` with guardrails and 3 open questions. Not built. The recommendation is to start it at the end of Phase 1, once the ledger it reads from is trustworthy.

## Remaining risks

- Unknown lender interest method: no interest is added, so balances run slightly low until the next statement. This is disclosed on screen.
- Payoff projections use APR/12 for every debt (disclosed).
- Accessibility was checked automatically, not with a person using a screen reader.
- The hosted copy's CSP is a meta tag; GitHub Pages cannot send headers, so there is no frame-ancestors protection there.
- Real bank layouts beyond the synthetic fixtures were not re-verified (separate consent needed).
- Coach multi-turn references ("that card") are unsupported.

This report reflects synthetic test results in this container. It is not an independent certification.
