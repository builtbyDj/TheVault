# Re-engineering Phase 0: stop the harm (evidence for review)

**Authorization:** D1-D3, 2026-12-01, development only.

**Baseline:** `08aab62`. Phase 0 was then deployed as a safety release on your approval of 2026-12-01; the deployed version is recorded in section "Deployment" below.

**Phase 0 is not the completion of the re-engineering.** It stops harmful outputs. Correct document understanding, the single financial picture and personalised intelligence come in Phases 1-3, and real-world and held-out verification in Phase 4.

**What counts as evidence here:** everything below is developer testing on synthetic replica statements. None of it is real-world testing or independent verification.

## What Phase 0 changes

| Requirement | Change | Where |
|---|---|---|
| RE-01 | An import never changes an account's type. A card statement offered to a bank account is refused, and a bank statement offered to a card account is refused. The untouched starting account may be claimed by the first document; the claim is audited. | `src/server.js` (`syncCardDebt`, `fillAccount`, `roleClash`) |
| RE-02 | Only a high-confidence match that fits the document's role is used without asking. The old automatic "your only account" commit is removed. | `src/server.js` `ingestText` |
| RE-03 | Each document gets a role from its own structure (card or loan statement = liability; bank statement = asset). A liability never matches a cash account. "Same bank, same statement kind as before" counts as continuity. | `src/accounts.js` |
| RE-04, RE-05 | One debt per card account, named after the issuer printed on the statement, with its source document and statement date. Debts are never merged by name words. The newest statement sets balance, APR, minimum, due day and limit; an older statement never overwrites newer values. | `src/server.js` `syncCardDebt` |
| RE-06 | A missing value is never labelled "verified" (two insert paths fixed). A card whose debt balance is unknown shows no balance, not $0. | `src/phase2.js`, `src/accounts.js` |
| RE-07, RE-08, RE-09, RE-21 | A new integrity module (see below) decides what advice the records can support. | `src/integrity.js` |
| (owner) | A real overdraft is recognised as an obligation: it is not an error and not a card debt, and Payday covers it first. | `src/server.js` `paydayBuild` |
| RE-24 | Profile repair: dry run, encrypted backup required, audit log, undo. Guided re-import. Restore now keeps which rows came from which statement. | `src/repair.js`, `src/server.js` |
| RE-20 (part) | An unfiled upload says why, and that nothing was guessed. | `src/server.js` `/api/upload` |
| UI | Integrity banner on Home and Accounts, Payday's held and overdraft card, and the "Check and repair my records" screen. | `public/vault-re.js` |
| Data | Schema 15: `debts.source_doc` and `debts.source_date`, plus a `repair_log` table (in the profile, deleted with it, not exported). | `src/db.js` |

### The integrity module

It checks for:
- an account role conflict
- rows with no cash account
- a debt on a cash account
- stale data (more than 21 days)
- an overdraft
- unknown obligations
- unknown debt values
- conflicts

The advice it can hold back is:
- safe to spend
- Payday's optional lines
- margins (Coach, Goal Architect, Future)
- projections and payoff dates
- Before I Buy consequences and challenge suggestions

## Test evidence

### Automated tests

**396 tests, 0 failures** (`npm test`). That is the 379 tests at the baseline plus 17 Phase 0 tests in `test/reeng-phase0.test.js`.

The replica statements come from `test/replica.js`:
- 3 months of checking, with biweekly pay and two month-ends below zero
- two cards from issuers that are not in any bank list
- masked account numbers, different closing days, balances that chain from one statement to the next, and an APR change

All are invented, and all reconcile.

| Test | What it covers | Kind |
|---|---|---|
| P0-01 | The original failure: checking, then a card statement with no bank name and no last four. Nothing is attached, checking stays checking, no debt is created, the card rows are not put on checking. | original |
| P0-02 | Choosing the checking account for a card statement is refused on both import paths, and the reverse (a bank statement into a card) is refused too. | equivalent and opposite |
| P0-03 | A card that prints its last four goes straight to the matching card account. | opposite |
| P0-04 | A brand-new profile whose first upload is a card statement: the starting account is claimed (and audited), not converted. | edge |
| P0-05 | Two issuers give two debts named by issuer, with their source; newest first, then an older statement: the newest balance and APR (28.24%) stay; no reminder names the bank account. | equivalent, AT-03 |
| P0-06 | Unknown is not zero: a debt balance stays missing, no payoff date is shown, and a card with an unknown balance shows no balance. | owner rule |
| P0-07 | No bills on file: Payday holds optional money with the reason. Bills added: the allowance returns. | AT-09 (part) |
| P0-08 | An overdraft is recognised (info level), the account stays checking, no debt is created, and Payday's first plan covers $61.40 before anything optional. | owner rule |
| P0-09 | Data over 21 days old: banner text showing the statement's own end date, safe to spend blocked. Today's balance typed: shown again. | AT-12 |
| P0-10 | A damaged profile is critical, and all of these are held: safe to spend, Payday, Debt plan, Coach, Before I Buy, challenge suggestions, Future projections. | AT-13, downstream |
| P0-11 | Repair dry run changes nothing. Cards are told apart by chained balances and closing day, so two cards are found, not one. Newest balances are $590.25 and $323.90. The merged debt's terms are shown but not copied. | migration |
| P0-12 | Repair needs a backup. It restores checking, creates the cards, moves 16 rows, keeps 25, and re-points the goal to the right card. Undo restores every row exactly. | migration |
| P0-13 | Guided re-import keeps goals, budgets, bills and typed data, reads text documents again with the corrected import, and asks about the card instead of attaching it. Undo works. | migration |
| P0-14 | Privacy: the repair log is not exported and is deleted with the profile; stored documents stay encrypted. | privacy |
| P0-15 | Invariants over the whole replica upload: no cash account changes type, every "verified" debt has a value, nothing is free to spend while obligations are unknown. | invariants |
| P0-16 | Card grouping does not depend on institution names: renamed issuers in shuffled order still give the same two cards. | generalization |
| P0-17 | After a backup restore, rows still trace to their statements and the repair still moves all 16 card rows. | migration |

### Changes to existing tests (each kept its purpose)

- **Pasted CSVs:** 3 tests now name the account for a pasted CSV, because a CSV names no account and is no longer filed silently.
- **Subscriptions and giving:** 2 tests now type a current balance, because months-old data with no balance now holds optional money.
- **Calendar-date fixes:** 2 tests failed at the baseline itself on 2026-12-01, a calendar-date fragility unrelated to Phase 0:
  - coach A7: a bill due "today" on the 1st is ambiguous
  - accounts test 7: the first message assumption

  Both were fixed in the tests.
- **Schema version:** 1 assertion now accepts schema version 15.

### Browser, both builds

`reengineering/evidence/scripts/p0-ui.js`; outputs in `reengineering/evidence/out/p0-ui-{hosted,single}.json`. Both builds had 0 page errors and 0 requests leaving the device.

| Check | Hosted | Single file |
|---|---|---|
| Card statement uploaded through the Add-statements screen after checking | "Not filed yet - this looks like a card or loan statement, and none of your accounts is that kind - it needs a new account... nothing was guessed." Checking stays checking; no debt; no reminder | same |
| Payday with no bills | $1,183.63 held, not free to spend, with the reason; personal allowance $0 | same |
| Damaged profile (restored in the old broken state) | Home banner; Coach "withheld" | same |
| Repair preview | 2 cards (3 statements each; $590.25 and $323.90), 9 checking rows kept, the merged debt shown; Apply disabled until a backup | same |
| Backup | The encrypted backup downloaded, then Apply was enabled | same |
| Apply, then Undo | Checking plus 2 cards with 2 debts; Undo restores the earlier state exactly | same |
| Home actions | 2 (at most 3) | same |
| Offline reload | works | not applicable |

**Screenshots:** `reengineering/evidence/screenshots/p0-{hosted,single}-01..05.png`:
- 01: card not attached
- 02: Payday held
- 03: Home banner
- 04: repair preview
- 05: repaired

### Regression, re-run after Phase 0

| Check | Result |
|---|---|
| `fre-ui` (Ripple Effect journey) | passes |
| `frc-ui` (corrections journey) | passes |
| `vfc-ui` | passes |
| `focus-ui` | Home at most 3, nothing removed from the menu |
| `coach-repair-ui` | 12 answered, 10 validated |
| `npm run test:e2e` | no console or page errors |

## Tracker (decision D6)

`npm run spec` now gives **1,042 requirements**.

| Status | Count |
|---|---|
| DONE (developer-tested) | 856 |
| NOT INDEPENDENTLY VERIFIED | 32 |
| PARTIAL | 41 |
| DEFECTIVE (new) | 30 |
| NOT BUILT | 36 |
| NEEDS OWNER | 30 |
| NEEDS INFRA | 3 |
| CONTAINED | 5 |
| EXCLUDED | 9 |

- 30 requirements that the real-world test showed failing are now DEFECTIVE, including EX-03, P2-07, GD-SYS-01, GD-CARD-4.2, DNA intake, MRI, transfers and Payday obligations.
- 16 that Phase 0 repaired, or that rested on synthetic evidence only, are NOT INDEPENDENTLY VERIFIED.
- RE-01 to RE-27 and AT-01 to AT-13 are tracker rows (`spec/data-re.js`). Traceability from every investigation finding is in `FINDINGS-REGISTER.md` (F-01 to F-54).
- Done fell from 928 to 856 because of this re-grading.

## Remaining limitations (Phase 0 does not fix these)

- **6 of the case's 15 documents still cannot be read:** the wallet layout and the month-name card layout (Phase 1, RE-11/RE-12). They are now refused or listed rather than misfiled.
- **Payday holds optional money but does not detect obligations:** rent, the car payment and past-due minimums are not yet found in statements (Phase 2, RE-15).
- **Holding is all or nothing:** until the single financial picture exists (Phase 2, RE-16), the integrity module holds advice back rather than correcting it.
- **Two MRIs still exist** (RE-18), income is still calendar-averaged (RE-17), and the row-detail and transfer-pairing defects remain (RE-13, RE-14).
- **Repair can't tell some rows apart.** It separates cards by chained balances and closing day, plus the issuer and last four when the document text is stored. PDFs uploaded through the quick upload are stored as originals, so repair names those cards "Card 1 / Card 2" for the person to rename. Rows not linked to any statement stay put and are reported.
- **The integrity rules are new and conservative.** People with months-old data and no current balance, or no bills, will see advice held until they act. That is intended, but it is a visible change.
- **Held-out (unseen) documents were not available (D5),** so no held-out claim is made. All tests use layouts I wrote.
- **Your own profile has not been repaired or re-tested.** That needs your run on your device. INV-1, 2, 3, 5 and 9 are still open.

## Not done, by design

- No deployment.
- External AI stays off.
- No bank connection.
- No real documents or personal data in the repository.
- No institution-specific logic.
- No work on the Ripple Effect or Challenges beyond making them respect the integrity check.

## Phase 0.1: your five concerns (2026-12-01)

All five were investigated before deploying. Two were real gaps in Phase 0 and are fixed; three were confirmed handled or have been tightened.

| Concern | What I found | What changed | Test |
|---|---|---|---|
| Staleness should vary by kind of information | Only cash balances were aged (an estimate after 7 days, held after 21); nothing else was | Freshness policy by kind (cash balances; card balances noted after 45 days; terms valid until a newer statement or a change; income until a missed paycheck) | P0-23 |
| Confirmed absence of bills vs unknown or incomplete | The integrity check could tell these apart, but no screen let a person confirm "none" | Three states (on file / you confirmed none / unknown) and an "I have no recurring bills" choice. Detecting incomplete obligations (regular payments that are not bills) needs the Phase 2 detector | P0-21 |
| Ambiguous card identification | **Gap:** "same bank, same statement kind" would file a second same-issuer card into the first. Repair could also group two cards from one issuer by name alone | Continuity needs the balance to carry over to the cent, from an account of the right role, with or without a recognised bank name; a zero balance never counts. Repair never groups by issuer or closing day alone, and a tie needs your confirmation before it applies | P0-18, P0-20 |
| User-set account identities, including empty accounts | **Gap:** an empty account the person had set up could be retyped by its first document | Accounts you create or edit are marked as yours and never claimed or retyped; only the untouched starting account can be claimed | P0-19 |
| Overdraft priority | Already covered from optional money only: bills, minimums, essentials, buffer and giving are never reduced | Any shortfall is now stated, with a note that many banks take the overdraft from the next deposit, so required lines may come up short. Modelling each bank's recovery is RE-19 (Phase 2/3) | P0-22 |

**Automated tests: 402 pass, 0 fail** (6 new tests).

**Browser checks, both builds, re-run after Phase 0.1:**
- Phase 0 journey: 0 errors, 0 outside requests
- Ripple Effect journey (both builds), corrections journey, Challenges, Home focus, Coach (12 answered, 10 validated) and the account flows: all pass

## Backup and data compatibility (before deploying)

`reengineering/evidence/scripts/backup-compat.js`, run against a checkout of the deployed baseline `08aab62`; output in `reengineering/evidence/out/backup-compat.json`.

| Check | Result |
|---|---|
| A backup made by the old version (schema 14) restores into the new one (schema 15) | Accounts, transactions (count and total), debts, goals and bills identical |
| A backup made by the new version restores into the new one | Identical |
| A database written by the old version, opened by the new one | Opens, upgrades in place to schema 15, new columns added, nothing lost; integrity "limited" (no damage, data older than 21 days) |

The browser stores your profile in the same format and upgrades through the same code path. The encrypted backup wraps the same export.

## Deployment

**Phase 0 (with 0.1) was deployed as a safety release on 2026-12-01, approved by the owner.** It is not the completion of the re-engineering.

| Item | Value |
|---|---|
| Commit on `main` | `43f08d1` (fast-forward from `08aab62`) |
| Workflow "Test and publish" | run 46739479515: test job succeeded, deploy job succeeded |
| GitHub Pages deployment | `43f08d1`, 2026-12-01T20:36:19Z |
| Rollback point | `08aab62` |

Your stored profile opens in the new version and upgrades in place (schema 14 to 15). It will show the integrity banner, and advice will stay held until the records are repaired or read again. Nothing is changed in it without your confirmation.

**As you recommended, don't re-upload your documents yet.** Wait until Phases 1-2 are complete.
