# Visual Financial Challenge Engine: report

**Prepared 2026-11-30 from the owner's addendum** (`spec/sources/visual-financial-challenges.md`). Updated the same day, after the two remaining implementation gaps were closed (section 8).

- **Branch only.** The changes are on `claude/hopeful-bohr-ohz0ox`. They are **not merged and not deployed**: the live site still serves `e0e5655`, the coach repair and Home/menu release.
- **Developer-tested only.** Every check below is a test written in this repository or a browser run on a synthetic person. Nothing is independently verified (VFC-IV).
- **Avatar rewards excluded.** The proposed avatar-linked rewards were removed by the owner and were not built (VFC-EX1).

## 1. What existed before (VFC-01)

Inspected in the source, the screens, the database tables and the tests.

| Capability | Found | Status before this work |
|---|---|---|
| 31 pig avatars | `public/pigs.js`, studio | Verified present (unchanged) |
| XP, quests, streaks, boss battles, achievements, Financial Weather | `src/game*`, `public/vault-ui.js` | Verified present (unchanged) |
| Financial challenges | 4 basic challenges: spending awareness, $100, debt reduction, weekly check-in (`src/transform.js:91`, table `challenges`); shown on the Full dashboard | Partial. Kept as they are |
| Financial MRI | `src/dna.js` | Partial (not in scope) |
| Sinking funds, emergency planner, debt payoff | Payday sinking lines, emergency target, debt engine and boss grids | Built, but no visual savings columns or card grid |
| Index fund and investment education | Academy lessons, investing steps | Built (lessons); no mastery levels |
| Personalized behavioural challenges, verified milestones | Experiments and outcomes | Partial |
| Coloring-style savings columns, card payoff grids | none | **Absent → now built** |
| Custom no-spend calendar | none | **Absent → now built** |

## 2. What was built

| Piece | Where |
|---|---|
| Engine: pure functions, integer cents (trackers, 22 templates, lifecycle, mastery, recommendations, outcome review) | `src/vfc.js` |
| Routes and the read-only context drawn from existing records | `src/phase7.js` |
| Schema 12: `vfc_challenges`, `vfc_events`, `vfc_entries`, `vfc_mastery` | `src/db.js` |
| Export, restore (with id remapping) and delete for the new tables | `src/server.js` |
| **The Vault Challenges** screen | `public/vault-p8.js` |

The screen has five parts: Challenges, Sinking funds, Debt payoff, Emergency fund and Money skills. It also adds:
- links from the Goal Architect, Debt, Payday, Learn and Financial DNA screens
- a menu entry under "Day to day and payday"
- a Home tool suggestion once data exists

**Design.** Black and white by default, with optional tracker colors. Self-reported progress uses a hatched pattern (not just a color). Every tracker carries its totals as text and screen-reader labels. Columns and calendar days work with the keyboard. There is a print view, and reduced-motion is respected.

**Truth rules:**
- A challenge stores only its definition, its history and the person's own day and deposit entries. It never stores a balance. Progress is read from goals, debts, accounts, statements, transactions, paychecks, lessons and quizzes.
- Verified means from statements. Typed values are self-reported. No data means unknown.
- Planned set-asides are not savings.
- One goal's dollars count once, however many challenges use them. Savings held in goal buckets are not also counted as emergency money.
- Per-paycheck amounts use only paydays before the due date, plus the payday plan's free money after bills, essentials and minimums. An unaffordable commitment is refused with the gap shown, unless the person accepts the gap.
- Essentials are never a no-spend failure.
- Interest and fees are not progress. New borrowing empties cells again.
- A typed zero is not a confirmed zero.

## 3. Expected vs actual (independently worked out from the fixtures, then compared)

| Test | Expected | Actual |
|---|---|---|
| T01 sinking fixture | $3,700 target, $1,380 set aside, $2,320 remaining; 40/60/30/20/70%; blocks $60/$30/$150/$80/$50 | Same (unit test and browser) |
| T02 debt grid | $315 reduction, $185 left, 63%, 31 full cells + one half cell of 50 × $10 | Same (unit test and browser screenshot) |
| T03 interest | $100 payment with $15 interest → balance down $85; new borrowing → 0% current, earlier milestone kept | Same |
| T04 no-spend | Groceries allowed; a Dining purchase fails the day; a transfer is not spending; a future day is refused (400); an uncovered day is self-reported, not verified | Same |
| T05 emergency | $350 / $1,000 = 35%, $650 left; switching the target to $500 → 70% with $350 unchanged; savings falling to $200 → 40% | Same |
| T06 shared funding | Two challenges on one $100 goal → $100 total; $450 savings with $100 in the goal → $350 emergency money | Same |
| T07 shortfall | Free + $50 per paycheck → refused, gap $50, nothing saved | Same |
| T08 matching | A $25 typed deposit plus a matching $25 statement row → counted once, upgraded to verified; re-matching changes nothing | Same |
| T09 lifecycle | Pause, resume, adjust (version 2), restart (version 3), archive, delete; transactions and goals unchanged; repeated pause harmless | Same |
| T10 mastery | Lesson alone → Learning; correct check → Understanding; scenario → Applying; scenarios 19 days apart → Proficient; 9 days apart → still Applying | Same |
| T11 recommendations | Overdraft fees → overdraft escape first; no income → asks; withdrawals → asks "planned or emergencies?"; impulsive suggested only when confirmed | Same |
| T12 catalog | 22 templates, each with its own assertion and created through the API | Same |
| T13 export | Exported entries total equals the screen's value; no account numbers | Same |
| T14 persistence | Restore keeps challenges, status and history; the debt link follows the restored debt; another profile gets 404 | Same |
| T15 regression | Avatars present; the engine awards no avatar items, XP or keys | Same |
| T16 outcomes | Income change, uncovered days and yearly bills listed as confounders; "does not prove" note; revision offered; no statements means the money effect is "missing", confidence "none" | Same |
| T03b milestones | 1,000 (statement) → 700 typed → 480 (statement) gives 25% and 50% verified; re-borrowing to 900 leaves current at 10% with best 52% and milestones kept; a correction creates none; a withdrawn entry stays withdrawn; restore keeps milestones; deleting the debt keeps history and never adds "paid off" | Same |
| T16b Phase 6 | /api/outcomes lists every challenge. $100 → $130 typed savings is self-reported, low confidence, with a labelled projection. A literacy target reached shows "not a money measure" plus a caution. Dining $110 in the 10 days before vs $30 during, with statements covering both windows, is "improved (verified)", high confidence | Same |

## 4. Commands and counts

```bash
npm test
```
331 tests, 0 failures. Includes `test/vfc.test.js` (18) and every earlier test.

```bash
npm run build:web && PORT=8093 node scripts/serve-dist.js
```

```bash
node phase6/evidence/scripts/vfc-ui.js http://127.0.0.1:8093/ phase6/evidence/screenshots phase6/evidence/out/vfc-ui.json
```
Result: 0 page errors, 0 outside requests. Totals $3,700 / $1,380 / $2,320. Grid label "$315.00 paid down of $500.00, 63 percent. 31 full cells and part of one more". Jar "$350.00 of $1,000.00, 35 percent".

| Browser check | Result |
|---|---|
| Keyboard opens a column | Yes |
| A day recorded by tap shows as self-reported | Yes |
| Pause works | Yes |
| A scenario answer moves the level to Applying | Yes |
| Print view hides controls | Yes |
| Desktop width has no horizontal scroll | Yes |
| Backup and restore keep both challenges | Yes |
| The app loads while offline | Yes |

```bash
node phase6/evidence/scripts/focus-ui.js http://127.0.0.1:8093/ phase6/evidence/screenshots phase6/evidence/out/focus-ui.json
```
Home still shows at most 3 actions. The menu now has 44 items: the 43 originals plus The Vault Challenges.

```bash
npm run test:e2e
```
Passes, with no console errors.

Screenshots (in `phase6/evidence/screenshots/`):
- `vfc-overview-phone.png`
- `vfc-sinking-phone.png`
- `vfc-sinking-print.png`
- `vfc-debt-phone.png`
- `vfc-debt-desktop.png`
- `vfc-emergency-phone.png`
- `vfc-mastery-phone.png`

## 5. Requirements tracker

`npm run spec` gives 943 requirements. The VFC rows are in `spec/data-vfc.js`:

| Status | Rows |
|---|---|
| DONE (developer-tested) | VFC-01 to VFC-11; C01 to C22; T01 to T12, T03b, T14 to T16, T16b |
| NOT INDEPENDENTLY VERIFIED (pending independent validation) | VFC-HSR (human screen-reader testing), VFC-T13, VFC-IV (independent review) |
| NEEDS OWNER (pending independent validation) | VFC-11b (real-user, consented usability and outcome testing) |
| EXCLUDED | VFC-EX1 (avatar rewards) |

## 6. Known gaps and limits

1. **Sinking fund allocations** come from set-asides confirmed on Payday and from goal balances. A transfer to savings is not automatically attributed to a specific fund.
2. **Goals without a due date** get no per-paycheck amount; the screen says so.
3. **Overdraft and withdrawal detection** read statement descriptions such as "overdraft", "NSF" or "insufficient funds". A bank that words fees differently will be missed until the person tells the app.
4. **Mastery scenarios** are two per topic. The rubric is generic across topics, and the topic-specific content is in the scenarios.
5. **Typed corrections.** A balance change counts as a correction only when the person flags it ("Fix a wrong balance", or "That was a correction" on a milestone). An unflagged typed drop is self-reported progress.
6. **Pending independent validation:** human screen-reader testing (VFC-HSR) and real-user testing (VFC-11b).
7. **Visuals** are original: CSS blocks, card cells, a calendar and a jar. No third-party worksheet art was copied. The reference images were not added to the repository.

## 7. Rollback

- **Code.** Revert the commit that adds `src/vfc.js`, `src/phase7.js` and `public/vault-p8.js`.
- **Data.** Schema 12 only adds four tables. An older build would refuse data saved by this one (a newer schema), which is the existing downgrade protection. Rolling back therefore means restoring a backup made before upgrading, or keeping this build.
- **Removing challenge data.** Delete each challenge from the screen. Transactions, goals and balances are never changed.

## 8. The two gaps closed before publishing

**Historical debt milestones (VFC-04)**

How milestones are built:
- Thresholds are 25%, 50% and 75% of the highest balance paid down, plus paid off. Each counts once per debt.
- They are rebuilt from every recorded balance change for the debt (`field_log`), whenever and however it was entered. So no change is missed between visits to the screen.
- They are kept in `vfc_milestones` with the first date reached, the basis, the balance and the peak. They are exported, restored (with remapped debt links) and deleted with the profile.

What counts:
- **Verified** means the balance came from a statement or document, the same rule as the existing Phase 6 outcomes.
- **Typed balances** give self-reported milestones.
- **A correction** never counts. A balance change can be flagged as a correction ("Fix a wrong balance"), and a past milestone can be withdrawn ("That was a correction"). A withdrawn milestone stays in the history, struck through with its reason. Its source entry is then treated as a correction, so it is never recreated.
- **Deleting a debt** adds no balance entry, so it can never create a milestone. The debt's milestones stay under "Removed debts".
- **New borrowing** lowers current progress ("Now"). "Best so far" and the milestones stay.
- The Phase 6 self-reported debt reduction also ignores corrections now.

Code: `src/vfc.js` `debtMilestones`; `src/phase7.js` `syncMilestones`, `/api/vfc/milestones`, `/api/vfc/milestones/:id/withdraw`; the correction flag on debt edits in `src/server.js`; the Debt payoff screen in `public/vault-p8.js`.

**Challenge results in Financial Outcome Intelligence (VFC-10, VFC-11)**

Every started challenge gets a summary in `/api/outcomes` (`challenges`, `challengeSummary`) and on the Your path screen. Each summary holds:
- the baseline at the start
- the strategy (template, rules, version, adjustments)
- adherence (target reached / in progress / ended before the target)
- the money measure, with before and after values
- the basis: verified, verified but incomplete, self-reported, linked account, missing, or not a money measure
- data confidence (high, medium, low or none, from statement coverage)
- a projection, labelled as a pace and not a result
- confounders
- the next recommendation

**Reaching a target is never counted as improvement.** The summary counts "target reached without a measured improvement" separately and shows a caution. The Decision Journal timeline also lists milestones and challenge starts and ends.

Code: `src/phase7.js` `summarize`/`outcomes`; `src/phase6.js` `outcomesView` and `timeline`.

**Re-verification:**
- `npm test`: 331 tests pass.
- `npm run test:e2e`: passes.
- The challenge, Home/menu and coach browser checks all pass with 0 page errors and 0 outside requests.

Browser results:
- After borrowing again, the 25% and 50% milestones stay. "Best so far" and the borrowing note are shown.
- Correcting the balance creates no new milestone.
- Withdrawing a milestone marks it withdrawn.
- Your path shows "Challenges: results" with each result's basis and confidence.

New screenshots (in `phase6/evidence/screenshots/`): `vfc-debt-milestones-phone.png`, `vfc-path-results-phone.png`.

External AI stays off (`AI_ENABLED = false`).
