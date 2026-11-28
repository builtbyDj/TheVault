# Phase 1 - shared money truth and stability: report

All 19 Phase 1 build items in `spec/MASTER-REQUIREMENTS.csv` (P1-01 to P1-19) are built and verified. Branch `claude/hopeful-bohr-ohz0ox`; `main` is untouched. Synthetic data only.

## What was built

| Item | What a person gets | Where |
|---|---|---|
| P1-01 Versioned snapshot | Every state, forecast and action list carries a data version, so any answer can be traced to the exact data it used | `src/phase1.js snapshotId` |
| P1-02 Exact cents | Splits conserve every cent. A property test checks that 12,000 random paycheck plans add up exactly | `src/forecast.js splitCents`; test |
| P1-03 Financing vs spending | Payments toward cards and loans (known or not) are financing, not spending (fixes R-07) | `src/engine.js FINANCING`; `brain.financingMonthlyAvg` |
| P1-04 Dated forecast | Balances day by day for 7-120 days, per account and combined, from typed or statement balances, bills on their real schedules, minimums, scheduled paychecks, past-due items, hand entries and pending holds. Shows the first shortage with its date, amount and cause | `src/forecast.js project`; Forecast screen |
| P1-05 Safe to spend | The most you can spend now without any bill, minimum or your chosen cushion going unpaid through the horizon. Uncertain income is never counted; old or missing balances make it an estimate or block it | Home card; `/api/forecast` |
| P1-06 Cash entries | Type cash spending or income; the statement row replaces it later, never doubled | Cash & pending screen |
| P1-07 Recovery Mode | When money is short: what to pay first (housing, utilities, food, getting to work, minimums), what happens if each item is late and what to say, the overdraft exit date, 211, and "restart my budget" from the last 30 days | Recovery plan screen |
| P1-08 Can I afford it? | Cash, card (limit, utilization, interest only if the APR is known) and buy-now-pay-later (each installment placed in the forecast), plus a cooling-off list that re-checks later | Can I afford it? screen |
| P1-09 Action center | Home lists what needs you next, most urgent first: shortages, bills due and whether they are covered, conflicts, deadlines, decisions, pending charges | Home |
| P1-10 Smart inbox (stage 1) | Every file is identified, from its own wording, as one of: bank statement, CSV, card statement, paystub, credit report, credit score, student loan, auto loan, lease, insurance, retirement statement, job offer or utility bill. Each type gets its route; types whose reader comes in Phase 2 are flagged, never guessed | `src/intake.js classifyDoc`; Add a month |
| P1-11 Conflict detector | Every value carries the date it was true. An older document never overwrites newer information: you see both and choose | `applyField`, `/api/conflicts`; assessment screen |
| P1-12 Data confidence | Confidence (none, low, medium, high) from months and accounts covered and freshness; the recommended-documents checklist; completeness % with its formula | Your financial assessment screen |
| P1-13 18 analyses | Income, frequency, merchants, payday behaviour, weekends, credit dependency, convenience, recurring, saving consistency, savings reversals, timing, fees, volatility, fixed-cost burden, resilience, debt cycling, lifestyle inflation, account behaviour. Each says "not enough history yet" below its minimum | `src/intake.js analyses` |
| P1-14 Pending holds | Pending CSV rows lower the cash you can spend until the posted row arrives (fixes OC-04) | holds table |
| P1-15 Partial payments | Several bank payments can settle one plan item; each counts once (fixes OC-03) | `plan_payments`; `matchActions` |
| P1-16 Incomplete estimates | A balance updated without knowing how interest is charged is labelled an incomplete estimate until fixed (fixes OC-02) | `debts.interest_incomplete` |
| P1-17 Verified vs self-reported | Progress lists keep statement-verified and typed numbers apart (fixes OC-06) | `/api/progress/split` |
| P1-18 Money flow + export | Where the next paycheck goes, by group. Download the next six paychecks plus a set-aside sheet per yearly bill as a spreadsheet | Where my paycheck goes screen |
| P1-19 Screens for existing engines | Invoices; balance-transfer check that asks for every missing term | Invoices, Balance transfer check |

**Review concerns closed:** OC-02, OC-03, OC-04, OC-06 and OC-09 (cash entry). OC-05 was done at the end of Phase 0.

**Still open, by design or for later phases:**
- OC-01: product-specific payoff projections (P2-01).
- OC-07: consent log (P5-07).
- OC-08: real-world documents (needs consent).
- OC-10: human accessibility test.
- OC-11: live deployment check.

## Evidence

| Check | Result |
|---|---|
| `npm test` | **218 tests, 218 pass, 0 fail**. Phase 1 adds `test/phase1.test.js` (20 tests), including the plan's exact fixtures: "$75 safe vs $120 = $45 over" and audit scenario T09 |
| `npm run test:e2e` | 13/13, no console or page errors |
| Phase 1 screens in the browser (`phase1/evidence/scripts/p1-ui.js`) | single file and hosted. Results are in `phase1/evidence/out/` |
| Phase 0 regressions in the browser | `browser-audit` and `p0-ui` re-run on both builds |
| Accessibility, 9 new screens | 0 unnamed fields, 0 unreachable controls, 0 text below WCAG AA |

**Scenario changes:**
- T09 (safe-to-spend), T25 (cash entry) and T26 (recovery) move from NOT BUILT or PARTIAL to DONE.
- The spec derives this from their build items, and T09 is also tested on its exact audit fixture.

## Changed test assertions

| Test | Old | New | Why |
|---|---|---|---|
| `payday-api.test.js` extraction apply | an older paystub overwrote take-home pay typed later | it becomes a question; choosing the paystub applies it | P1-11: an older document never overwrites newer information |
| `phase0.test.js` pending CSV rows | warning said pending rows were "left out" | says they are "kept apart as pending holds" | P1-14: holds now count against available cash |

## Data and rollback

- Schema version 5 (additive):
  - new tables: `holds`, `plan_payments`, `wishlist`, `field_log`, `conflicts`;
  - new columns: `transactions.source`, `transactions.matched_from`, `debts.interest_incomplete`.
- A Phase 0 build refuses version-5 data with "saved by a newer version" instead of misreading it. The pre-upgrade copy rules in `phase0/ROLLBACK.md` still apply.

## Requirements coverage after Phase 1

`npm run spec`: **787 requirements - DONE 287 · PARTIAL 178 · NOT BUILT 302 · CONTAINED 5 · NEEDS OWNER/INFRA 15** (was DONE 200 before Phase 1).

A source requirement turns DONE only when every build item it depends on is DONE. The 98 audit question rows keep their audit status until they are re-audited.
