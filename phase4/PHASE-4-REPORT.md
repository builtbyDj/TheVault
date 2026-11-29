# Phase 4 - Pivot Engine, life changes, raises, Life Calendar, expense forecaster and reminders: report

Branch `claude/hopeful-bohr-ohz0ox`; `main` is untouched. Synthetic data only. Spec items P4-01 to P4-07: **6 DONE, 1 NEEDS OWNER/INFRA** (P4-07, text/email/push delivery). P2-12 is now complete: payday plans combine two paycheck schedules.

## What a person gets

| Item | What it does | Where |
|---|---|---|
| P4-01 Versioned change events | One record per life change: type, facts, effective date, evidence, status (proposed, scheduled, confirmed, undone). Before anything changes you see free money, cash, the debt-free date and every affected goal before and after. Confirming applies all of its changes at once or none of them; a change dated in the future waits until its date. Confirming twice does nothing the second time; the same idempotency key never creates a second event. Undo restores exactly the values it replaced. Transactions are never touched | `src/changes.js`, `src/phase4.js`; Something changed? |
| P4-01 (from P2-12) Two paycheck schedules | A second job's schedule is merged with the main one; each paycheck pays what is due before the next one, whichever job it comes from, and the plan says which job it is | `src/payday.js`; Payday |
| P4-02 Twelve life changes | Raise, job loss (survival mode: essentials and minimums first), rent increase, debt paid off (the freed minimum is counted once), new loan, medical emergency (bill or payment plan), new subscription or bill, relationship or household change, moving, starting a business (revenue not counted until received), unexpected expense, new savings goal - each with what to review next | Something changed? |
| P4-03 Raises | $54,000 to $75,000 = +$21,000 a year (+38.9%), $4,500 to $6,250 a month gross. The plan uses the take-home from your new paystub (or an estimate you label as one), never the gross. A longer-than-usual gap between the last old and first new paycheck is named, and no paycheck is planned inside it; a sooner first check is flagged as possibly partial | Something changed? > Raise |
| P4-04 Life Calendar (repairs R-03) | One schedule over bills of every frequency, debt minimums, your dates and paydays, with recurrence, amount (confirmed or estimated), paying account and status: reserved, setting aside, paid, overdue, or not confirmed. A past date is overdue only with evidence (an unpaid item in an approved plan, or statements covering the date with no payment); otherwise it is "not confirmed" - never assumed missed or paid. One "Add" writes a payment (with an amount) to bills or a date (without) to deadlines, so there is no third store. The .ics export now uses this same calendar | `src/lifecal.js`; Life Calendar |
| P4-05 Expensive months | The next 12 months, with each month that has yearly, quarterly or one-time payments and how much more it is than your own typical month. No fixed threshold | Life Calendar |
| P4-06 Reminders | Bills due soon (with the last confirmed balance to check), yearly costs 30 days ahead (add to the next two paycheck plans), payday check (confirm what arrived - never assumed), lease ending (compare in the simulator), past due (only with evidence). Topics, lead days, quiet hours, snooze ("Tomorrow"), done, and amounts kept off notifications outside the app by default | Home, Reminders |
| P4-07 Text, email, push | **Not built - needs an owner decision and a server**: a scheduler, a messaging provider, verified contacts, consent records and a compliance review. The app says so plainly, refuses to turn those channels on, and keeps in-app reminders and calendar export | Reminders |

## Fixture results (expected vs actual)

| Fixture | Expected | Actual |
|---|---|---|
| Raise (FLI-5.02) | +$21,000, +38.9%, $4,500 to $6,250 gross monthly; net from paystub | same; plan uses $2,000 take-home per paycheck (x 26 / 12 = $4,333.33 a month); free money $270 to $1,403.33 |
| Calendar reserve (FLI-T09): $240 yearly pet cost | reserved across paydays once; no duplicate bill | one calendar entry on its date; one "set aside" line of $9.23 in every paycheck plan; never a second full charge |
| Confirm twice (FLI-T13) | no duplicate income, payment or event | second confirm returns "already"; one event; income applied once |
| Debt paid off | freed minimum counted once | free money $235 to $270; debt-free date cleared; the Emergency goal shown as affected |

## Evidence

| Check | Result |
|---|---|
| `npm test` | **271 tests, all pass**. Phase 4 adds `test/phase4.test.js` (13 tests) |
| Browser, Phase 4 screens | raise preview (+38.9%, $21,000, $4,500 to $6,250) with nothing changed, confirm, history, undo; Life Calendar yearly cost, expensive months, paydays; Home reminder; reminders, snooze, outside channels unavailable; second job on the payday plan; menu. 0 errors, 0 external requests, **0 accessibility findings on 5 screens**. `phase4/evidence/out/` |
| Phase 0 to 3 regressions | Phase 0 browser audit, Phase 0 UI and Phase 1-3 UI checks all pass on the single file and the hosted build; e2e 13/13. `phase4/evidence/out/` |

## Problem found and fixed during Phase 4

- A bill added today showed as "overdue" for its date last month, although nothing showed it went unpaid. A past date is now overdue only with evidence, and otherwise "not confirmed paid". Covered by a test.

## Data

- Schema version 8 (additive): `change_events` (with a unique idempotency key per person) and `reminder_state` (snooze, dismiss, preferences).
- Both are in backups and in profile deletion. A change restored from a backup keeps its history but cannot be undone automatically (its record IDs changed); the app says so.
- An older build refuses version-8 data rather than misreading it.

## Requirements coverage

`npm run spec`: **787 requirements - DONE 618 · PARTIAL 79 · NOT BUILT 69 · CONTAINED 5 · NEEDS OWNER/INFRA 16** (after Phase 3: DONE 555).
