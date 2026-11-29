# The Vault - completion report (Phases 0-6, add-on §14)

Branch `claude/hopeful-bohr-ohz0ox`. `main` is still at 41b2d23 and the public site has **not** been updated (owner authorization required). Synthetic data only; no real statements were used in tests.

## 1. Where things stand

| Phase | Scope | Status | Report |
|---|---|---|---|
| 0 | Audit repairs, rollback safety | Done (conditionally approved) | `phase0/PHASE-0-FINAL-VERIFICATION.md` |
| 1 | Shared ledger, intake, dated forecast, safe to spend, recovery, affordability | Done | `phase1/PHASE-1-REPORT.md` |
| 2 | Loans, credit, Living Financial Profile, auto-fill, Financial DNA | Done | `phase2/PHASE-2-REPORT.md` |
| 3 | Decision simulator, life events, Goal Architect, money tools, Financial Inbox, roadmap | Done | `phase3/PHASE-3-REPORT.md` |
| 4 | Life changes (pivot engine), raises, two paycheck schedules, Life Calendar, reminders | Done; text/email/push needs a server and an owner decision | `phase4/PHASE-4-REPORT.md` |
| 5 | One coach, read-only tools, output validation, Financial Memory, consent | Done; a live AI provider stays off by owner decision | `phase5/PHASE-5-REPORT.md` |
| 6 | Outcomes, Decision Journal, monthly review, 7-stage path, operating manual, guide, coverage, this report | Done | this file |

Requirements (`npm run spec`, 786 rows from every source): **DONE 748 · PARTIAL 0 · NOT BUILT 0 · CONTAINED 5 · NEEDS OWNER/INFRA 33**. See section 9.

## 2. Phase 6 in brief

| Item | What it does | Where |
|---|---|---|
| P6-01 Outcome intelligence | Verified progress only from statements, documents and confirmed plan items: debt paid down per debt, savings from savings statements, bills paid on plan and missed, late and overdraft fees, months with more out than in, paychecks vs plan. Typed numbers are shown separately as self-reported. A debt added later is never counted as progress or as a setback | Your path |
| P6-02 Decision Journal / Financial Autobiography | One timeline of decisions, life changes, approved scenarios, commitments and milestones. "Track how it turns out" stores what was predicted; "look back" measures what actually happened later. The two are never mixed | Decision Journal |
| P6-03 Monthly review and path | Month vs previous month and vs when you started: better, harder, relapse signals (a missed bill after a clean month; a kept change slipping back), strengths, milestones. The 7-stage path (Survival, Control, Stability, Recovery, Growth, Wealth, Independence) shows every check as met, not yet or unknown, uses your own targets where you set them, labels common guidelines as such, and is recorded every month. The Personal Financial Operating Manual puts your numbers, routines, debt plan, calendar, rules and emergency steps on one page (downloadable) | Your path, Monthly review, My operating manual |
| P6-05 Coverage reconciliation | Every audit question re-checked against today's code; coverage counted per requirement row, never from feature counts | `phase6/COVERAGE-RECONCILIATION.md` |
| P6-07 This report, the full journey test and the in-app guide | "How The Vault works" lists every part, what it does, and opens it | Me > How The Vault works |

Gaps found while re-checking the audit and closed in Phase 6: loan proceeds, investment sales and reimbursements now have their own categories (never income); yearly renewals and trials that turned into charges are found; optional budget rollover; the next-step ladder uses your own starter-fund and emergency targets; the backup file name no longer contains the profile name; the young-adult tracker had counted a table header as a 69th problem (now 68).

## 3. Changed files and migrations

- New engines: `forecast, intake, phase1` (1); `loans, credit, readers, dna, academy, phase2` (2); `scenarios, inbox, phase3` (3); `changes, lifecal, phase4` (4); `coach2, phase5` (5); `outcomes, phase6` (6). New screens: `public/vault-p1.js` to `vault-p6.js`. Changed: `server, db, payday, brain, transform, game, intel, parse, debt, safety` and others - 213 files since `main` before Phase 6 (see `git diff --stat 41b2d23`).
- Schema migrations are additive only, one version per phase: 4 (Phase 0) to 10 (Phase 6). Tables added: holds, plan_payments, wishlist, field_log, conflicts (5); facts, credit_scores, credit_factors, old_accounts, experiments, lesson_progress (6); scenarios, inbox_items (7); change_events, reminder_state (8); memory_items, coach_turns, consent_log (9); decisions, stage_history (10). Every new table is in backups (IDs remapped on restore) and in profile deletion.

## 4. Tests: baseline and final

| | Baseline (Phase 0 clean clone, a9f92b9) | Final |
|---|---|---|
| `npm test` | 197 pass, 1 skipped (the private-statement test, which needs files that are never committed), 0 fail | **289 pass, 0 fail, 0 skipped** (`phase6/evidence/out/npm-test.txt`). The private-statement test ran against the owner's local statements, which stay git-ignored; it prints nothing from them |
| Browser, single file + hosted build | Phase 0 audit and UI checks pass | **All pass**: Phase 0 audit and UI, Phase 1-6 screen checks and the full journey (intake, review, simulation, goal, approved plan, reminder, paycheck confirmed, raise, updated projection) on both builds - 0 page errors, 0 outside requests, 0 accessibility findings. `phase6/evidence/out/` |
| e2e (multi-account flow) | 13/13 | **13/13** |

Test assertions changed along the way are listed with the reason in each phase report (for example: the life simulator no longer fills in default amounts; a 22% tax rate is no longer assumed).

## 5. Expected vs actual calculations (independent fixtures)

| Fixture | Expected | Actual |
|---|---|---|
| Apartment: take-home $3,200, rent $1,230 to $1,370, other $1,700, moving $1,800 | $270 to $130; $1,680 a year; 7 months only if everything is saved; possible but vulnerable | same (phase3.test, browser) |
| Goals $3,000 + $5,000 + $3,000 + $1,500 + $10,000 | $22,500; $1,875.00 at 12 months; $3,750 / $937.50 / $625 | same, parts add to the cent |
| Negative equity: payoff $18,000, trade-in $15,000, price $30,000, fees $2,400, down $1,000 | principal $34,400 | $34,400 |
| Raise $54,000 to $75,000 | +$21,000, +38.9%, $4,500 to $6,250 a month gross | same; take-home only from the paystub |
| Job offer comparison | +$21,000, +38.9% | same |
| Yearly pet cost $240 | reserved across paychecks once | one calendar entry; $9.23 from each of 26 paychecks |
| Self-employment tax on $10,000 | 15.3% of 92.35% = $1,412.96 | $1,412.96 |
| Payday loan $300, $45 fee, 14 days | 391.1% APR | 391.1% |
| Coach model text "$4,812 ... 2027-01. Guaranteed." | withheld | withheld (unverified number, date, guarantee) |

## 6. Delivery forms

- **Single-file app** (`dist/the-vault.html`): works offline from a file; data encrypted in the browser (AES-GCM, per profile).
- **Hosted browser edition** (`dist/`): the same app as a website (GitHub Pages from `main`).
- **Server edition**: kept off by owner decision (no unencrypted server).

## 7. Real vs mocked integrations

| Integration | State |
|---|---|
| Banks | None, by design: no bank connections, no credentials, no money movement |
| Statements and documents | Real parsing on the device (PDF text, CSV, OCR for screenshots, pasted text); real-world layouts need consented testing (owner) |
| AI model | Off (owner decision). Controls are real and tested with a local stub model; nothing is sent anywhere |
| Text, email, push | Not built - needs a server, a provider, verified contacts and consent (owner decision). In-app reminders and calendar export work |
| Links in the inbox | Never opened; the person pastes the details |

## 8. Privacy changes, limitations and rollback

- Privacy: consent log (metadata only); Financial Memory saved only on confirmation and deletable; inbox originals optional; account numbers masked to the last 4; backup file name no longer includes the profile name; nothing leaves the device.
- Limitations needing the owner or infrastructure: real-statement compatibility (P6-09), a person-run accessibility test (P6-10), deployment and live verification (P6-11), text/email/push (P4-07), a live AI provider (P5-05), MFA for a hosted server (DEC-02), freemium and pilot decisions (P6-06, P6-12).
- Rollback: every schema change is additive; an older build refuses newer data instead of misreading it; the browser keeps the pre-upgrade copy in the original slot (`phase0/ROLLBACK.md`). Reverting the branch restores the previous code; data stays readable by the newer build.

## 9. Requirements map

Every requirement from guide v3, the add-on (§1-12 and the tests in §13), the Financial DNA documents, the young-adult problems, the audit and the owner's decisions is a row in `spec/MASTER-REQUIREMENTS.csv` with its source, status, acceptance and evidence. Counts and the list of everything not DONE are in `phase6/COVERAGE-RECONCILIATION.md`.
