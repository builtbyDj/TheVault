# Phase 3 - decision simulator, life events, Goal Architect, shared concepts, Financial Inbox and roadmap: report

Branch `claude/hopeful-bohr-ohz0ox`; `main` is untouched. Synthetic data only. Spec items P3-01 to P3-16: **all 16 DONE**.

## What a person gets

| Item | What it does | Where |
|---|---|---|
| P3-01 Shared scenario model | One evaluator for every decision: one-time costs, monthly changes, income changes and temporary gaps laid over today's baseline (take-home, bills, minimums, average flexible spending, confirmed cash, chosen cushion). Each saved scenario keeps the data version it was built on; when your numbers change it is flagged and recalculated. Missing inputs come back as questions | `src/scenarios.js`; Simulate a decision |
| P3-02 Results | Affordable / possible with conditions / not yet / need more numbers; earliest sustainable start, found by testing each start month (none if the change leaves every month short); savings needed first; monthly and per-paycheck before and after; debt-free date before and after (debt engine, minimums first); risks; conservative, expected and optimistic outlooks; step-by-step plan; assumptions and unknowns; cash now, 3, 6, 12, 24, 36 and 60 months with and without the decision | same |
| P3-03 Isolation | Previewing, saving and editing never touch balances, bills, income or transactions. "Make it my plan" adds a linked savings goal and nothing else; approving twice does not add a second goal; a stale scenario cannot be approved until it is recalculated | `/api/scenarios` |
| P3-04, P3-15 Financial Inbox | Paste or upload (screenshot, PDF or text, read on this device) a rental listing, vehicle listing, job offer, loan offer, bill or purchase idea. Numbers are shown with the text they came from and sent to the right place: simulator, loan math, Plan, Can I afford it, or Add a month. Links are never opened. Text that looks like instructions is shown as ignored and changes nothing. The original can be dropped or deleted | `src/inbox.js`; Financial inbox |
| P3-05 Move | Rent change, deposit, application fees, both rents during the overlap, lease break fee, renters insurance, parking, utilities, commute, furniture and moving; an uncertain deposit refund is not counted. Compares now, 3 and 6 months, a month you choose, and the earliest start | Simulator |
| P3-06 Vehicle | Payoff and trade-in give the equity; negative equity rolled in raises the principal and is explained; payment, total interest and total cost; insurance, fuel, maintenance and registration asked for; "a quote is not an approval" | Simulator |
| P3-07 to P3-10 | Career (take-home must be entered, gap between jobs, benefit waiting, "an offer is not income until it is paid"); business (revenue counts only in the optimistic case); home (no lender qualification claims); trip (nonrefundable part) | Simulator |
| P3-11 Life events 2.0 | Job loss, having a baby (income during leave is asked, not assumed), school, medical bill, relationship or household change, insurance change. The older life simulator card keeps working but has **no default amounts** (repairs R-01) | Simulator; Future |
| P3-12, P3-13 Goal Architect | All goals in one funded plan over 6, 12, 24, 36 months or a custom horizon; needs vs gets per month and per paycheck; delayed goals and the monthly gap; each dollar allocated once; cents add up exactly; a debt goal is costed with interest through the loan math and never becomes a savings bucket; "what if" goals, then "add these as my goals" | Goal Architect |
| P3-14 Shared concepts | Cost of my lifestyle, salary target (asks for your effective tax rate from a paystub), domino effect, opportunity cost, stress test, cost of waiting (savings or a debt), negotiation coach for salary, rent, insurance, APR and bills (extends the existing bill script; never contacts anyone). The time machine is the scenario's horizons | Money tools |
| P3-16 Roadmap | 6 months, 1 year and 2 years: what is possible on current numbers, what is delayed, the debt-free date, and what would have to change | Your roadmap |

## Fixture results (expected vs actual)

| Fixture | Expected | Actual |
|---|---|---|
| Apartment (FLI-3.06): take-home $3,200, rent $1,230 to $1,370, other $1,700, moving $1,800 | $270 to $130; +$1,680 a year; 7 months only if all surplus is saved; possible but vulnerable | $270 to $130; -$1,680.00 a year; "7 month(s) if all of your free money goes here and nothing else claims it"; "Possible, with conditions" because no emergency savings remain |
| Goals (FLI-8.04): $3,000 + $5,000 + $3,000 + $1,500 + $10,000 | $22,500; $1,875.00 at 12 months; $3,750 at 6; $937.50 at 24; $625 at 36 | $22,500; $1,875.00 (parts add to exactly 187,500 cents); $3,750; $937.50; $625 |
| Vehicle: payoff $18,000, trade-in $15,000, price $30,000, fees $2,400, down $1,000 | principal $34,400 | $34,400, $3,000 rolled in |
| No universal cushion (FLI-3.07) | same $130 a month is not "vulnerable" for someone with savings above their own target and steady months | feasible, no vulnerability reasons |

## Evidence

| Check | Result |
|---|---|
| `npm test` | **258 tests, all pass**. Phase 3 adds `test/phase3.test.js` (20 tests) |
| Browser, Phase 3 screens, single file and hosted | simulator apartment fixture, saved scenario, isolation, Goal Architect $1,875.00, inbox listing with evidence and ignored instructions, inbox to simulator prefill, roadmap, money tools, menu. 0 errors, 0 external requests, **0 accessibility findings on 6 screens**. `phase3/evidence/out/` |
| Phase 0, 1 and 2 regressions | Phase 0 browser audit, Phase 0 UI, Phase 1 UI and Phase 2 UI all pass on the single file and the hosted build; e2e 13/13. `phase3/evidence/out/` |

## Changed test assertions

| Test | Old | New | Why |
|---|---|---|---|
| `game.test.js` life simulator | baby with no inputs used $1,100 a month, $3,000, 2 months and a 60% income loss; a bad medical amount fell back to $2,500 | missing or bad inputs are returned as questions; with inputs (including income during leave) the result is computed | R-01: no default amounts |
| `game-api.test.js` life sim | job loss with only `months` returned 200 (replacement income defaulted to 0) | 422 until replacement income is given; 0 is a valid answer | R-01 |

## Data

- Schema version 7 (additive): `scenarios`, `inbox_items`; goals gain `debt_id` and `scenario_id`.
- Both tables are in backups (IDs and goal links remapped on restore; tested) and in profile deletion.
- An older build refuses version-7 data rather than misreading it.

## Requirements coverage

`npm run spec`: **787 requirements - DONE 555 · PARTIAL 93 · NOT BUILT 119 · CONTAINED 5 · NEEDS OWNER/INFRA 15** (after Phase 2: DONE 464).
