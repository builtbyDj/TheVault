# Phase 0 - final verification

Answers to the conditional approval in ChatGPT's Phase 0 review (2026-11-28).

## 1. Exact commits

| What | Commit (full hash) |
|---|---|
| Audit baseline | `f611b4639f74caa4af92e10dabb8874b2be0216d` |
| Live site today (`main`, first money-fix round) | `41b2d23c37052891dee8036b8ba027f7827884fa` |
| Phase 0 repairs | `6c5d1099595114eb08c2dc651a24737f25abc5d7` |
| **Phase 0 final code (verified below)** | **`a9f92b9ac8c0821c7d7403e62cb923b2b7131d6a`**: adds rollback safety on top of the repairs |

Commits after `a9f92b9` change documentation and `spec/` only (no `src/`, `public/`, `web/` or `scripts/` changes), until Phase 1 work starts. `git diff a9f92b9 -- src public web scripts` shows this.

## 2. Clean-clone results (commit a9f92b9)

Fresh `git clone` of the branch, `git checkout a9f92b9`, `npm ci`, Node 22.23.5. No `private-fixtures/` present. Raw outputs: `phase0/evidence/clean-clone/`.

| Check | Result |
|---|---|
| `npm ci` | 26 packages, exit 0 |
| `npm test` | **198 tests: 197 pass, 0 fail, 1 skipped**. The skip is `your private statements reconcile (skipped when none are present)`, which is correct in a clone without private files |
| `npm run build:web` | exit 0; `dist/version.json` = `{"commit":"a9f92b9","built":"2026-11-28"}` |
| `npm run test:e2e` | 13/13 checks, "No console or page errors" |
| Browser, single file and hosted (CSP on) | pass; 0 external requests, 0 console errors, 0 page errors |
| Phase 0 screens, both builds | approve plan, then mark paid gives state `paid`; accessibility on 12 screens: 0 low-contrast text, 0 unnamed fields, 0 unreachable controls |
| Scenarios T01-T30 | same as `TEST-RESULTS.md`: 22 pass, 5 partial, 0 fail, 2 not built, 1 not applicable (AI off) |
| Seeded invariants | 18,000 plans, 3,000 simulations, 0 failures |
| Pinned-clock runs | 31/31 on 2026-01-01, 06-30, 11-28, 12-31, 2027-01-31, 02-28, 2028-02-29 |
| Migration from `bbae9b3` and `f611b46` databases | 78/78 rows, every row has an account, new columns present, plan approves, old backups restore |
| Downgrade (live build to Phase 0 to live to Phase 0) | safe, see section 4 |

## 3. Defect classification (honest wording)

| Class | Defects | What it means |
|---|---|---|
| **Repaired and verified** | #1-#9, #11-#16, #18, #19 (17) | Built and tested. Known limits stay open as tracked work: OC-01, OC-02, OC-03, OC-06 |
| **Contained by switching off: not solutions** | #10 AI output, #17 unencrypted server | The risky feature cannot run. Nothing new was built to fix it. AI validation is P5-03 and server encryption is an owner decision (DEC-02) |
| **Owner-gated** | #20 live site | The version stamp exists. Deployment and live verification wait for authorization (P6-11) |
| P2/P3 (7) | all repaired and verified | - |
| Plan extras X1-X10 | 9 repaired; X9 (guide v3) now supplied and ingested | - |

**Remaining technical concerns.** Each is tracked as its own row in `spec/MASTER-REQUIREMENTS.csv` and is not called resolved:

| ID | Concern | Build item | Status |
|---|---|---|---|
| OC-01 | Payoff projections use APR/12 for every debt | P2-01 | NOT BUILT |
| OC-02 | Unknown interest method can understate balances | P1-16 | NOT BUILT |
| OC-03 | Several partial payments against one obligation | P1-15 | NOT BUILT |
| OC-04 | Pending transactions and available cash | P1-14 | NOT BUILT |
| OC-05 | Unsafe rollback | done in `a9f92b9` | DONE (section 4) |
| OC-06 | Verified vs self-reported progress | P1-17 | NOT BUILT |
| OC-07 | Consent metadata before AI | P5-07 | NOT BUILT |
| OC-08 | Real statement/PDF compatibility | P6-09 | NEEDS OWNER (consented private test) |
| OC-09 | Manual cash transaction entry | P1-06 | NOT BUILT |
| OC-10 | Accessibility beyond automated checks | P6-10 | NEEDS A PERSON |
| OC-11 | Live deployment and service-worker cache | P6-11 | NEEDS AUTHORIZED DEPLOY |

## 4. Migration and rollback safety

What `a9f92b9` adds:
- **Schema version.** Data is stamped `PRAGMA user_version = 4`. A database stamped newer than the running app is refused with "saved by a newer version", instead of being misread. Tests: `rollback safety: data is stamped ...`.
- **Untouched pre-upgrade copy (browser edition).** Upgraded data is written to its own slot (`data4`). The original slot is never rewritten by this version, so an older build only ever opens data in the format it understands.
- **Backups older builds refuse.** New backups are marked `export-v3`. Older builds reject the marker ("not a Vault export") instead of importing card rows they would misread. This build restores both old and new backups. Test: `rollback safety: backups carry a marker ...`.

Browser evidence (`phase0/evidence/out/downgrade.json`; the same result from the clean clone is in `clean-clone/downgrade.json`). Same origin and same browser storage, swapping builds:

| Step | Result |
|---|---|
| Live build `41b2d23`: create profile, 3 transactions, 1 bill | legacy slot written |
| Phase 0 build: sign in (upgrade), add a yearly bill and a card statement | upgraded slot written; **legacy slot byte-identical**; schema 4 |
| Back to live build | signs in and sees the 3 pre-upgrade transactions only (no card rows to misread) |
| Live build restores the Phase 0 backup | **refused (400)**; nothing changed |
| Forward to Phase 0 build again | sees all 5 transactions and the yearly bill |

**Limits:**
- Anything entered while temporarily on the older build stays in the legacy slot and is not merged forward automatically. Export a backup from the older build first; this build restores it.
- Profiles created on Phase 0 have no legacy slot, so an older build cannot open them. It reports a wrong password. The data is protected, not lost.
- An older build was already released without these guards. The guards protect every downgrade from this version onward.

`ROLLBACK.md` is updated to match.

## 5. Requirements coverage

`spec/MASTER-PRODUCT-SPEC.md` and `spec/MASTER-REQUIREMENTS.csv` (generated by `npm run spec`) hold **787 requirements**. They come from:
- Complete Build Guide v3: 20 systems, the 20-point acceptance list, every handwritten-card line, the "forgot" list, prototypes, reference screenshots.
- The multi-account specification and original requests.
- All 68 young-adult problems, plus the 21 headline features, 7 stages and age groups.
- The 135 audit evidence-matrix rows: questions plus T01-T30.
- The 37 defects and extras.
- The Financial Life Intelligence add-on, §0-14, at the level of each requirement (137 rows, including the 6 simulators, all 15 concepts, 12 life changes and 22 acceptance tests).
- REQ-DNA-1 (85 rows) and REQ-DNA-2 (43 rows).
- Rules, owner decisions and the 11 review concerns.

Each row has: unique ID, source and reference, detailed functionality, existing component, dependencies, phase, status, acceptance criteria, test evidence and the build item that implements it.

Status today: **DONE 200 · PARTIAL 201 · NOT BUILT 366 · CONTAINED 5 · NEEDS OWNER/INFRA 15.** The expansion is not built yet. These counts will move as Phases 1-6 are built.

## 6. Owner decisions recorded

| ID | Decision |
|---|---|
| DEC-01 | Phase 0 conditional approval |
| DEC-02 | Server stays off |
| DEC-03 | AI stays off until validated |
| DEC-04 | Guide v3 supplied |
| DEC-05 | DNA onboarding recommended but skippable; behaviour-first names |
| DEC-06 | Build everything in the specification, then provide a link |
| DEC-07 | No Google sign-in |
| DEC-08 | "Reason vs instruct" framing; open until before public launch |
