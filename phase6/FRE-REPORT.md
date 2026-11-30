# Financial Ripple Effect: implementation report

**Prepared 2026-11-30 from the owner's specification** (`spec/sources/financial-ripple-effect.md`).

- **Developer-tested only.** Nothing here is independently verified.
- **Not deployed.** This work is on branch `claude/hopeful-bohr-ohz0ox` only. The live site still serves `3248032`.
- **Feature freeze.** After this expansion, new feature work stops (section 9).

## 1. Baseline and rollback

| | |
|---|---|
| Starting point (verified independently before editing) | Branch `claude/hopeful-bohr-ohz0ox` at `32480320ef723b6ba6c00f0fc440f1a51bee254b`. This was identical to `origin/main` and to the commit deployed to `github-pages`. Clean working tree; 331 tests passing |
| Rollback point | `3248032` |
| Migration | Schema 12 to 13 adds five tables: `rfx_decisions`, `rfx_rules`, `rfx_rule_history`, `rfx_plan_changes`, `rfx_feedback`. Existing data is not changed. A build at `3248032` refuses a schema-13 profile, which is the existing downgrade protection. To roll back with data, restore a backup made before upgrading |
| Final commit | See the commit that adds this report (the hash is given with the hand-off) |

**Changed and new files:**
- **New:** `src/ripple.js`, `src/phase8.js`, `public/vault-p9.js`, `test/fre.test.js`, `spec/data-fre.js`, `spec/sources/financial-ripple-effect.md`, `phase6/evidence/scripts/fre-ui.js`, and the evidence outputs and screenshots.
- **Changed:**
  - `src/db.js`: schema 13
  - `src/server.js`: wiring, export and restore with remapped links, the correction-free restore paths
  - `src/phase1.js`: `run()` takes an optional list of debts to leave out
  - `src/phase5.js`: affordability answers link to Before I Buy; recall lists purchase decisions
  - `src/coachskills.js`: the lunch-pattern answer uses `ripple.pattern`, so the coach has no second calculator
  - `src/phase6.js`: outcomes include `purchaseDecisions`; the timeline lists decisions
  - `public/vault-p7.js`: menu entries and Home suggestion
  - `public/index.html`, `scripts/build-web.js`, `public/manifest.webmanifest` (share target)
  - the spec build and tracker
  - tests: one coach figure, menu count

## 2. Existing systems reused (FRE-01 crosswalk)

| Historical ID | Current meaning (checked in the tracker) | How the Ripple Effect uses it |
|---|---|---|
| P1-05 safe-to-spend | Lowest point above the cushion over the horizon | Baseline and scenario safe-to-spend (`P1.run`) |
| P1-08 affordability and cooling-off | Cash, card and pay-later checks; waiting list | Card and pay-later terms; "Wait on it" creates a cooling-off item; the action center shows "Decide on…" |
| P3-02 scenario results | Feasibility and dated effects | The same principle: baseline plus overlay. Previews are never saved as scenarios |
| P3-04 document and listing input | Link refusal and untrusted-text guards | `inbox.analyze` plus `ripple.readPurchase` with evidence |
| P3-12 Goal Architect | Funded sequence, each dollar once | Goal funding per month (`S.architect`); selected-goal delay |
| FLI-9.06 opportunity cost | One purchase against another goal | Life Cost and Alternatives, with mutually exclusive labels |
| P6-02 Decision Journal | Predicted vs actual timeline | Purchase decisions appear on the timeline |
| P6-01 Outcome Intelligence | Verified kept apart from self-reported | `/api/outcomes.purchaseDecisions`; never counted as money saved |

**Also reused:**
- Cash forecast with holds and paychecks already in balances
- Payday plans (`paydayBuild`)
- Budgets (`budgetView`)
- Debt order and amortization
- Recovery principles
- The manual-entry route (the only way a purchase enters the ledger here)
- Financial DNA (confirmed profiles)
- Financial Memory (coach recall)
- The coach
- Challenges (entry link)
- Home and the menu

**Missing dependency:** goal priorities still have no edit screen. Where goals share a priority, Before I Buy asks which goal the money would come from instead of inventing an order.

## 3. Crosswalk by requirement

See `spec/MASTER-REQUIREMENTS.csv`, rows `FRE-*` and `FRC-*`: 59 rows, each with its implementation, evidence and dependencies. Summary:

| Status | Rows |
|---|---|
| DONE (developer-tested) | FRE-01 to FRE-16 (paste and screenshot), FRE-17 to FRE-20, the mandatory journey, FRE-T01 to FRE-T31, and the owner corrections FRC-A, FRC-B, FRC-C (section 10) |
| NOT INDEPENDENTLY VERIFIED | FRE-16b (web share target: built, not tested on a phone), FRE-HSR (human screen-reader testing pending) |
| NEEDS INFRA (blocked) | FRE-16c: native iPhone share sheet. iOS does not support Web Share Target for home-screen web apps, and a share extension needs an app package and App Store work, which is not authorized |
| NEEDS OWNER | FRE-RW: the failed real 16-document intake. Pending independent investigation, and not resolved or diagnosed here |

**FRE-14 note:** was PARTIAL in a43bda0. The comparable-period analysis is now built (section 10, correction B).

## 4. Expected vs actual

Expected values were worked out from each fixture inside `test/fre.test.js`, not by calling the app's calculators.

| Test | Expected (working) | Actual |
|---|---|---|
| T01 | $1,375 − rent $1,200 due before payday = $175 safe; $450 − $175 = **$275 over**; no savings claim | Same |
| T02 | 35×5 = **$175**; 15×5 = **$75**; **$100**/week; 100×52/12 = **$433.33**; ×52 = **$5,200**; ×52×5/12 = **$2,166.67** | Same (unit test and both browser builds) |
| T03 | 30×5×52 = **$7,800**; (30−15)×5×52 = **$3,900**; one $30 lunch today = $15 over | Same |
| T04 | (3,000−1,000)/400 = **5 months**; /200 = **10**; one $30 shortfall = **$30 gap** at the original date | Same |
| T05 | $30 to one goal or the other (exclusive); a $20 + $15 split is refused | Same |
| T07 | $1,300 − $150 − rent $1,200 tomorrow = **−$50** on that date, Checking, Rent; no missed bill claimed | Same |
| T08 | Paycheck today already in the $1,000 balance; hold −$40 → **$960** today; $50 purchase → **$910** | Same |
| T10 | **−$50** kept today; +$1,107.69 on payday → **$1,057.69**; overdraft recovery **$50** | Same |
| T11 | $120 as **4 × $30** on today, +14, +28, +42 days; rent within 3 days flagged; no reminder, deadline or wishlist row created | Same |
| T13 | Card carried: $200 + $100 = **$300**, 30% of $1,000; no cash today. Paid in full: **−$100 once**, on the due date. Debit: −$100 today. Savings $400 → **$300** | Same |
| T14 | Separate 2%/month amortization of $1,000 vs $1,200 at $100/month: months and interest difference | Same |
| T15 | Weekly 175 / 75 / 25; average month **758.33 / 325 / 108.33**; keeps 20 / 30 (conditional) | Same |
| T16 | 450/25 = **18 weeks** when $25 fits; with $10 free, gap **$15** | Same |
| T21 | 175 − 75 = **$100**; 100/4 = **$25 a week**; budget cut totals exactly $100; undo restores $300 | Same |
| T25 | Dining −35 ×3 + $10 refund = **$95** net; −$200 transfer and −$100 card payment excluded; duplicate import counted once; Dec 2026 weekdays 23 − Dec 25 = **22** days | Same |
| T04b | 22 days × $30 = **$660**; ×$15 over = **$330**; $30 / ($1,107.69 / 80 h) = **2.2 hours** | Same |

The full set is T01 to T31, plus T04b and T29b (edge cases: zero, negative and huge amounts refused; $19.99 + $1.65 + $4.99 = $26.63; $0.10 rounding; repeated confirmation). All pass.

## 5. Commands and counts

```bash
npm test
```
379 tests, 0 failures. That is 331 before, plus 32 Ripple Effect tests (`test/fre.test.js`), plus 16 correction tests (`test/fre-corrections.test.js`).

```bash
npm run build:web && PORT=8093 node scripts/serve-dist.js
```

```bash
node phase6/evidence/scripts/fre-ui.js http://127.0.0.1:8093/ phase6/evidence/screenshots phase6/evidence/out/fre-ui-hosted.json hosted
```

```bash
node phase6/evidence/scripts/fre-ui.js file://$PWD/dist/the-vault.html phase6/evidence/screenshots phase6/evidence/out/fre-ui-single.json single
```

Both builds give the same results:
- 0 page errors and 0 outside requests.
- The rule set on screen is shown at the decision.
- Home shows 2, then 3, action rows (never more than 3).
- Lunch pattern figures: $175 / $100 / $433.33 / $5,200 / $2,166.67.
- The ledger is unchanged by every preview and by "buy it anyway".
- The ledger gains +1 only through "Add it as spent now" (the existing manual-entry route), and that purchase is matched once.
- The recovery change is approved and can be undone.
- Your path shows purchase decisions.
- Missing balance: results are withheld.
- A "Chime" debt invented from a positive Chime checking account is held back, with no false shortage.
- Offline reload works (hosted build).

Earlier workflows re-run:
- `vfc-ui.js`: challenges, milestones, outcomes all pass.
- `focus-ui.js`: Home at most 3 actions; 47 menu items kept.
- `coach-repair-ui.js`: 10/10 validated.
- `npm run test:e2e`: no console errors.

**Screenshots** (`phase6/evidence/screenshots/fre-hosted-*.png` and `fre-single-*.png`):

| # | Shows |
|---|---|
| 01 | Agreement |
| 02 | Quick purchase |
| 03 | Recurring lunch, apartment and alternatives |
| 04 | Payment methods |
| 05 | Pay later |
| 06 | Decision memory |
| 07 | Recovery options |
| 08 | Recovery applied |
| 09 | Outcomes |
| 10 | Missing data |
| 11 | Wrongly classified debt held back |

## 6. Financial truth safeguards

- **No ledger mutation in previews.** Test T19 counts transactions, goals, debts, milestones, budgets and paychecks before and after: unchanged. The browser journey confirms this in both builds.
- **No duplicate savings.**
  - A declined purchase records a decision only. Outcomes say "not money saved".
  - Alternatives label money kept as conditional.
  - Goal alternatives are mutually exclusive.
  - Recovery options are evaluated separately and only one is applied.
- **Data-confidence gating (FRE-18):**
  - Stale balances give "limited" results.
  - Missing balances give "blocked" results: safe-to-spend, dated effects and goal dates are withheld, and the minimum inputs are listed.
  - Open conflicts are named.
  - A liability tied to (or named like) a positive cash account, with no terms of its own, is held back and left out of the forecast. It is not deleted.
- **Typed identity (FRE-17).** Each figure carries its meaning, unit, entity, date, evidence and method. A claim matches only the same meaning and entity: the same $500 as checking cannot be used as a debt (T24).
- **Privacy:**
  - Five new tables live in the encrypted profile and are exported, restored (with remapped links) and deleted with it (T29).
  - No new network calls, services or costs.
  - External AI is still off (`AI_ENABLED = false`, T31).
  - No bank, SMS, email or push.

## 7. Remaining risks and what was not built

1. **Real-world data is the biggest risk.** The failed 16-document intake has not been investigated. The ripple is only as good as the balances, bills and classifications underneath it. The gate holds back what contradicts itself, but cannot catch every wrong input.
2. **Comparable periods describe, they do not explain.** They list what else changed, but cannot see things outside the records (a new job schedule, a holiday trip). Attribution is never claimed.
3. **Sharing:**
   - The web share target is built but untested on a phone (FRE-16b).
   - The native iPhone share sheet is blocked (FRE-16c).
   - Paste and screenshot work everywhere.
4. **Accessibility:** no human screen-reader test yet (FRE-HSR). Automated labels and keyboard checks are not a substitute.
5. **The coach's text validator is still lexical.** The ripple's typed contract applies to Ripple Effect figures; the coach states only figures taken from the engines.
6. **The quarantine rule is deliberately narrow:** a liability tied to, or named like, a positive cash account with no APR or limit, or one with an open conflict. Other misclassifications need the planned investigation.
7. **Spec discrepancies:** both reported in a43bda0 are corrected (section 10). Rebuild happens on Payday with everything carried over; goal funding changes recalculate the real timeline. One limit remains: Payday has one goal line per paycheck, so with several goals only the first goal with a confirmed contribution (or else the first open goal) gets a Payday line. The other goals' timelines use their own confirmed contributions.
8. **Not proven to change behaviour.** It must not be marketed as such until validated with real users and reliable data.

## 8. Requirements tracker totals

`npm run spec` gives 1,002 requirements:

| Status | Count |
|---|---|
| DONE (developer-tested) | 928 |
| CONTAINED | 5 |
| EXCLUDED | 9 |
| NEEDS OWNER | 30 |
| NEEDS INFRA (incl. blocked) | 3 |
| NOT INDEPENDENTLY VERIFIED | 15 |
| PARTIAL | 12 |
| NOT BUILT | 0 |

None is marked independently verified.

## 9. Stop gate

New feature development is frozen after this expansion. The next milestone, per the owner:
1. Independent investigation of the real financial document failure.
2. Evidence-based re-engineering where needed.
3. Retesting the complete financial journey.

Commit a43bda0 was held for the owner's review. The owner then asked for the three corrections in section 10 and authorized publishing once they were complete.

## 10. Owner corrections before publishing (2026-11-30)

### A. Goal delay and recovery use the real funding schedule

**Before:** "Reduce goal funding" moved the goal's target date back one month, whatever the amounts.

**Now:**
- **Where the contribution comes from.** Each goal's timeline uses, in this order:
  1. the monthly contribution you confirmed (new: schema 14, `goals.monthly_contribution`, set on Goal Architect, in Before I Buy or in recovery)
  2. otherwise, the goal line of your approved Payday plan
  3. otherwise, Goal Architect's proposal from your free money and goal order, labelled "proposed - not confirmed by you"
  4. otherwise, nothing: the goal is reported as having no contribution, and no date is shown.
- **The calculation.**
  - Months = remaining / contribution, rounded up.
  - Recurring overspending: remaining / (contribution - monthly amount). If the amount uses the whole contribution, the goal is reported as **unfundable**, with no date.
  - One-time overspending: covered by the slack in the last month if there is any, otherwise (remaining + amount) / contribution. The amount needed per month to keep the original date is also shown.
  - Both together are shown when both apply, and so are months past the goal's target date.
- **Priorities.** Without a pick, the lowest-priority goal gives up money first (Goal Architect funds the highest first). If all goals have the same priority, the app asks instead of inventing an order. Overspending that no goal's contribution can absorb is reported as coming from cash.
- **The forecast.** If the purchase creates a new shortage, goal contributions before that date are flagged as not assured.
- **Approving goal recovery.** This records this month's lower contribution; every later timeline counts it. No target date is changed. Undo removes it.
- **Payday.** A confirmed contribution becomes Payday's goal line: $400 a month, paid every two weeks = $400 x 12 / 26 = **$184.62 a paycheck**.

**Owner example:** $3,000 target, $1,000 saved, $400 a month, $100 a month more spending. That is 5 months, becoming 7 (+2), from tests FRC-A1 and FRC-A4, and in both builds.

### B. Comparable-period behavioural outcomes

`ripple.comparePeriods` compares the same number of days just before and just after a rule, a decision, or the start of a spending-category challenge. It reports:
- purchases a week and the average purchase
- spending a week and per workday
- days covered by statements and the number of workdays
- refunds (netted, never counted as lower spending) and transfers or card payments (left out)
- money coming in, and anything else in place at the same time (another rule, a challenge or a decision)

It is "not comparable" when statements cover less than 90% of either period or there are fewer than 3 purchases, and "too early" before 14 days. Attribution is always "not established". The text says the change was observed, not caused.

It is connected to:
- the agreement screen (each rule), Decisions I made (each decision) and Your path (summary)
- `/api/outcomes` (Outcome Intelligence), with the confirmed Financial DNA profiles listed next to what was observed after the sections linked to them
- category challenge outcomes
- section ordering, where a clean observed improvement after waiting or choosing an alternative counts for a quarter of what you marked useful, and nothing when personalization is off

**Owner example:** 5 lunches a week at $35, then 5 at $15, gives $175 vs $75 a week: about $100 a week less, observed, not established (FRC-B1, and in both builds).

### C. Rebuild recovery is carried into Payday

Starting recovery from a decision fills in the planned amount, the actual amount and the decision itself, so nothing is retyped. The recovery screen and the card at the top of Payday then show:
- the decision and the amount over plan, and whether the spending is already in your balance (a matched decision is never counted twice)
- account balances and any shortfall (date, account, amount, cause), or the lowest balance
- bills and debt payments in the next 30 days, each marked covered or not
- what each funded goal's date would become if it absorbed the overspend
- the next paycheck plan, recalculated line by line

**Rebuild** takes the overspend back out of optional Payday lines only, in this order: personal spending allowance, goal, extra debt payment, emergency fund, then cancelled-subscription savings. Bills, essentials, minimums, set-asides, the cash buffer and giving are never touched, and any amount left uncovered is stated. Approving writes the existing Payday plan overrides. Undo restores the previous ones.

**Browser result, both builds:** a $175 concert against a $75 plan gives $100 over. On Payday the personal allowance went from $216.34 to $116.34, unallocated money went up by $100.00, and nothing else changed. Undo restored it.

### Commands

```bash
node --test test/fre-corrections.test.js
```

```bash
node phase6/evidence/scripts/frc-ui.js http://127.0.0.1:8093/ phase6/evidence/screenshots phase6/evidence/out/frc-ui-hosted.json hosted
```

```bash
node phase6/evidence/scripts/frc-ui.js file://$PWD/dist/the-vault.html phase6/evidence/screenshots phase6/evidence/out/frc-ui-single.json single
```

Both builds: 0 page errors, 0 requests leaving the device, no transaction created by previews, decisions or recovery, Home still has at most 3 actions, and the hosted build works offline.

These earlier checks were re-run and pass:
- `fre-ui` (both builds)
- `vfc-ui`
- `focus-ui`
- `coach-repair-ui` (12 answered, 10 validated)
- `npm run test:e2e`

**Screenshots** (`phase6/evidence/screenshots/frc-{hosted,single}-*.png`):
- 01: contribution confirmed
- 02: goal timeline
- 03: recovery context
- 04: Payday recovery
- 05: Payday rebuilt
- 06: agreement comparison
- 07: Your path comparison

### Still pending, unchanged

- native iPhone sharing (FRE-16c, blocked)
- the web share target on a phone (FRE-16b)
- human screen-reader testing (FRE-HSR)
- real-user validation
- the real 16-document intake (FRE-RW)

None is marked verified.
