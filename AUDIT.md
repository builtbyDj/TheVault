# Vault - Feature Audit (20 systems)

Status legend: **T** fully functional and tested - **I** implemented, not fully tested - **P** partially functional - **F** frontend only - **S** simulated/mock - **N** not implemented.
"Tested" = covered by automated tests in `test/` (65 at time of writing) and, where noted, driven through the UI in a browser.
Nothing here has been run on the owner's own machine. Uses Node's experimental `node:sqlite`.

Standing rule: no bank connections, no credentials, the app never initiates or moves money. Verified by design: there is no code path that contacts a bank or payment service.

| # | System | Status | What actually exists | What is missing |
|---|---|---|---|---|
| 1 | Financial ecosystem ingestion | **P** | Chime-format statement text/PDF parsed, reconciled to the statement's own totals (4 real statements, 354 tx, T). Duplicate-safe re-import (T). Encrypted document storage (T). Manual entry of debts/bills/profile with verified/estimated/missing provenance (T). Correct a transaction's category; edit/delete debts, bills. | Extraction from paystubs, credit-card statements, credit reports, utility/loan/collection/investment/insurance/subscription docs, and screenshots: **N** (stored encrypted, not read). Other banks' statement formats: **N**. Cross-document conflict detection: **N** (only per-debt validation). PDF reading needs `pdftotext` installed. |
| 2 | Personalized discovery | **P** | Form capturing employment, income stability, triggers, struggles, goals, never-cut categories (T). Stability changes emergency target; never-cut categories are excluded from savings ideas (T). | Not a conversational interview. Triggers/lifestyle are stored but only stability and never-cut categories change the math. |
| 3 | Seven-day spending intelligence | **P** | Last-7-days spend/earn, category totals, convenience spend, small-purchase count, payday-adjacent share, Fri-Sun share, "possible impulse days", savings ideas, weekly review vs prior week (T, rule-based). | Daily receipt/transaction upload flow: **N**. Emotional spending cannot be inferred from statements - the app says so and relies on your input. Impulse detection is a heuristic, labeled "possible". |
| 4 | Personalized budgeting | **P** | Observed monthly in/out from statements; monthly plan once bills are entered; deficit/surplus; income-change handling via payday recompute; editable allocations (payday). | A separate monthly budget-vs-actual tracker (only payday planned-vs-actual exists). |
| 5 | Payday budgeting | **T** | All five pay frequencies; per-paycheck plans; bills due in window; big bills (e.g. rent) reserved across checks; no double counting; shortfall never assumes surplus; actual-paycheck "Payday Mode"; editable allocations capped at the check; planned-vs-actual; learning of essentials; rolling next-paycheck plans (UI driven in browser). | Irregular income requires typing dates. Paystub upload: **N**. |
| 6 | Debt elimination | **T** (engine) / **P** (inputs) | Avalanche, snowball, hybrid, cash-flow, custom; promo APR; annual fees; interest/payoff/debt-free dates; cash flow freed; scenarios; balance-transfer calculator (API); minimums never skipped; missing/contradictory data asks instead of inventing; user approval; payday integration (UI driven). | Auto "recalculate after every payment": **P** - confirming a payday does not lower debt balances; you re-enter the statement balance. APR/limit extraction from statements: **N**. Balance-transfer UI: **N** (API only). |
| 7 | Credit improvement | **P** | Utilization and dollars-to-30% with closing-day tip, no score promise (T). Dispute, goodwill, hardship and APR-reduction letter templates (T). Credit reporting rules explainer. | Credit report analysis, discrepancy/error detection, authorized-user analysis, hardship-program lookup: **N**. |
| 8 | Loophole / savings discovery | **P** (static) | Curated checklist of programs with official links (Lifeline, LIHEAP, Benefits.gov, 211, EITC, free tax help, NFCC, employer benefits). | Live promotions, discounts, eligibility decisions, calculated savings, expiry alerts: **N**. The app does not search the web. |
| 9 | Income growth | **P** | Raise and second-job what-ifs (T). | Job/freelance/business opportunity search, salary-negotiation coaching, startup cost estimates: **N**. A `sideIncome` function exists in the engine but is not wired to a screen. |
| 10 | Multiple income streams | **P** | Manual logging per stream (revenue, costs, hours); net profit, effective hourly, tax set-aside estimate, month-over-month, losing/underperforming flags, invoices outstanding/overdue, "reduce dependence" check (T, unit + API). | Invoice entry screen (API only). Tax figure is a planning estimate, not a calculation. |
| 11 | Emergency fund | **T** | 1/3/6-month and recommended targets by income stability, per-paycheck contribution, starter-fund-first and debt-vs-fund rule (T). | Targets use essentials estimated from your data - they get better as you enter bills. |
| 12 | Goal-based savings | **T** | Multiple goals, needed/month by target date, allocation by deadline, completion months (T). | Goal-type specific guidance (home, business, etc.). |
| 13 | Investment readiness/education | **P** | Readiness checklist, short glossary, compound-growth calculator (T). | Employer-match calculation, scenario comparison beyond compounding. Education only, not advice. |
| 14 | Monitoring | **P** | Weekly review (T), upcoming-deadline list, promo-expiry alerts, spending-change detection. | Push/email alerts and monthly reports: **N** (alerts only appear when you open the app). |
| 15 | Pivot detection | **T** (core) | Expenses > income, "cutting cannot fix this", minimums >= 40% of income, losing side income, ready-for-next-stage (T). | "Business needs a different strategy" beyond losing-money detection. |
| 16 | Progress intelligence | **P** | Debt and emergency change versus an earlier snapshot, roadmap stage. | Credit-improvement tracking, milestones, formal progress reports: **N**. |
| 17 | Scenario simulator | **T** | Raise, rent savings, extra debt payment, second job, cut spending, pay a debt off early (T). Assumptions shown. | Free-form scenarios. |
| 18 | Bill negotiation | **P** | Detects negotiable bills, phone script + email, talking points, result tracking and real savings (T). | Alternative-provider comparison: **N**. |
| 19 | Document & deadline manager | **P** | Bills, debts, promo ends, custom deadlines (insurance renewal etc.), typical estimated-tax dates for entrepreneurs (T). Document list. | Alert delivery, loan-maturity tracking, document organization beyond a list. |
| 20 | Security & privacy | **P** | Documents AES-256-GCM encrypted with a key wrapped by your password (T). Per-user isolation (T). Delete everything, export (T). Account-number masking in transaction descriptions (T). Login lockout. No bank access (by design). | **Transactions and profile fields are NOT encrypted in the database file** - only documents are. Export is not redacted. No MFA, no HTTPS (localhost only), sessions in memory, no consent log. Not security-audited. |

## Dependencies (build order used)
Ingestion/profile -> discovery -> spending patterns -> budget -> payday <-> debt -> emergency & goals -> scenarios -> income streams -> pivots -> monitoring/progress/deadlines -> negotiation, letters, savings checklist, investing education. Security cuts across all of it.

## Roadmap (not yet built, in priority order)
1. Encrypt transactions/profile at rest; add MFA and HTTPS before any hosted use. (System 20)
2. Document extraction (paystubs, card statements with APR/limit/due/closing dates) with a confirm-or-correct screen. (Systems 1, 6, 7)
3. Record payments so debt balances update after each paycheck. (System 6)
4. Alerts by email/push; monthly report. (Systems 14, 19)
5. Credit report analysis. (System 7)
6. Live promotion and program search with sources. (System 8)
7. Compliance counsel review before marketing individualized credit/tax/investment guidance.


## Update (latest build)
- Document extraction (card statements, paystubs): Partially functional - text/PDF only, numbers must literally appear in source, user reviews before applying; tested on synthetic text, not real issuer PDFs. Images/screenshots NOT read.
- Payment recording, onboarding checklist, calendar (.ics) export, monthly report: Implemented and tested.
- Transformation engine (baseline, 3-scenario projections, next-best-move, what-if sliders): Implemented and tested (12 + 10 persona tests).
- Education, quiz, coach (deterministic intents), achievements, challenges, weekly briefing: Implemented and tested; coach is rule-based unless an API key is set.
- Retirement/match model and savings-account comparison: Implemented; user enters offers (no live rate lookup).
- Premium UI (Home/Payday/Debt/Future/Coach/More): driven in a browser with zero JS errors; visually reviewed Home and Future only.
- Still not built: credit report analysis, live promo/rate research, MFA/HTTPS, encryption of transactions/profile at rest, push alerts.

## Version 2 (2026-11-27)

Tested = automated tests in `test/` (125 passing) plus end-to-end browser runs of both editions (create profile → avatar → sample data → every tab → studio → life simulator → boss payment → lock → unlock) with zero page errors.

| Area | Status | Notes |
|---|---|---|
| Browser edition (no install) | **T** (E2E) | Same server code in the page on sql.js. Per-person database fully encrypted at rest (closes the "transactions/profile unencrypted" gap for this edition). Installable, offline. Auto-locks after 15 min in the background. |
| Profiles and avatars | **T** | Name-only sign-up, profile picker ("Who's checking in?"), hide-from-picker, login by profile, animated SVG avatars with moods. |
| Gamification | **T** | XP/levels/titles, Vault Keys, avatar shop with milestone-locked items, weekly quests, streak shields, debt bosses, celebrations, monthly recap, time capsules. XP never rewards spending/borrowing. |
| Financial Weather / MRI / Life Simulator | **T** | The three Anchor-pitch screens from doc 13's "forgot" list. Unknown inputs show as unknown. |
| CSV import (any bank) | **T** | No statement totals to reconcile against; the app says so. |
| PDF in browser | **T** (E2E) | pdf.js text rebuilt in `pdftotext -layout` columns; synthetic statement reconciled. Not yet tried on your real PDFs in the browser. |
| Screenshots (OCR) | **T** (E2E, browser edition) | Card statement screenshot → review card with every field. Computer edition loads the OCR engine from a CDN. |
| Monthly budget vs actual | **T** | Per-category budgets; defaults to your monthly average. |
| Balance-transfer and invoice screens | **I** | Previously API-only. |
| Backup / restore / move between editions | **T** | Encrypted `.vaultbackup` (PBKDF2 + AES-GCM, in the browser); restore remaps ids and keeps game progress. |
| Bug fixed | **T** | Bills paid from checking that landed in "Other" were counted twice (once as a bill, once as flexible spending), overstating gaps. Re-check any gap you saw before. |
| Privacy | **T** | Real statements removed from the repo (synthetic fixtures instead); per-user AI key never returned or exported. |

Still not built: push/email reminders, credit-report import, live rate/program search, MFA and hosted multi-device sync (by design the browser edition keeps data on the device), compliance review.

## Version 3 (2026-11-27)

| Area | Status | Notes |
|---|---|---|
| Any-bank statements (PDF/text) | **T** | `src/statement.js`: section layouts, deposit/withdrawal/balance columns, signed amounts, DR/CR, month-name and year-less dates (incl. Dec→Jan). Reconciled to the statement's own balances when present; otherwise says it could not check. Tested on made-up layouts and in the browser on a generated PDF, **not yet on real PDFs from other banks**. |
| CSV | **T** | Header rows below account info, more date formats, manual column map, sign flip for card exports. |
| Add a month | **T** (E2E, all 3 editions) | Preview → review (untick, re-categorize, flip sign, remember) → commit. Duplicates flagged; re-adding a month adds nothing. |
| Subscription review | **T** | Keep / Could cancel / Cancel, monthly + yearly totals; cancelled charges leave bills and flexible spending; savings become a payday line toward a chosen target. |
| Categories & rules | **T** | Rename/merge (budgets and rules follow), remembered rules for past and future transactions, custom categories count as flexible spending. |
| Budget warnings + trends | **T** | Yellow at 80% / red over for budgets you set; average-based budgets alert only when clearly over; month-vs-month table with spike notes naming the biggest charge. |
| Giving | **T** | Percent of each paycheck, first or after bills; honest note when "first" makes a paycheck short. |
| Single-file edition | **T** (E2E from file://) | `dist/the-vault.html` (~4 MB) with the database engine and PDF reader inlined. Screenshot OCR downloads on first use. |

## Version 4 - multiple accounts (2026-11-28)

Tests: 141 before → 156 after (all passing), plus `npm run test:e2e`: a headless-browser test of the single-file app opened from disk (two accounts' statements in one upload, a transfer question, a bill's paying account, the per-account payday plan; fails on any console/page error).

| Area | Status | Notes |
|---|---|---|
| Accounts + migration | **T** | Old single-pool profiles move into "Main account"; duplicates are per account (migration test). |
| Account detection / asking | **T** | Bank + last 4 from the statement header only; high-confidence matches show why; everything else blocks the import until chosen. Files read together can't silently land in one account. |
| Per-account reconciliation | **T** | Each statement is checked against its own balances; statement periods/balances stored per account. |
| Transfers | **T** | Auto-pair only with exact amount, ≤1 day and a clear signal (or a remembered yes); near-misses and silent matches → questions; one-sided flagged; excluded from income, spending, categories, budgets, trends, subscriptions, essentials. |
| Debt payments from debit | **T** | Linked to the debt; balance changes only on confirm. |
| Per-account payday | **T** | Totals add up; no move overdraws the source; shortfall stated. |
| Questions | **T** (engine + API) | 11 types with evidence/impact/priority; answers stored; dismissed return only on new evidence. |
| Backup/restore | **T** | Accounts, statements, pairs, answers, rules and account references remapped. |
| Real other-bank PDFs | **not verified** | Two-layout tests use made-up statements. Your real Chime statements reconcile through the new flow. |
