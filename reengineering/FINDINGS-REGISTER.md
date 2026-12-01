# Findings register: the real-world investigation (sanitized)

This register lists every actionable finding of the 25-page investigation (2026-12-01), traced to:
- the investigation's defect IDs (VLT-*)
- the corrective requirements (RE-*, in `CORRECTIVE-PLAN.md`)
- the acceptance tests (AT-*)
- the canonical tracker (`spec/MASTER-REQUIREMENTS.csv`)

**This copy is sanitized.** It contains no balances, names, employers, landlords, account numbers or other personal details. The private investigation and the working notes with real figures are kept outside the repository.

**Status labels:**
- **Done (Phase 0):** developer-tested on synthetic replica statements. It has not been tested on real documents or independently verified.
- **Partial:** part of it is built.
- **Open:** not started. The phase where it is planned is named.

| F | Report § | Finding (sanitized) | Defect | RE | AT | Tracker rows | Status after Phase 0 |
|---|---|---|---|---|---|---|---|
| F-01 | 1, 3 | A card statement with no bank name or last four was attached to the only account (checking), and the account was retyped to a credit card | VLT-001, VLT-002 | RE-01, RE-03 | AT-01 | EX-03, R-MA-1 | Done (Phase 0-1) |
| F-02 | code review | An uncertain ("medium") match was committed without asking; an untouched first account counted as a sure match | VLT-021 | RE-02 | AT-01 | R-MA-1 | Done (Phase 0) |
| F-03 | 1, 3 | A debt and its overdue reminder were named after the checking account; the reminder belonged to a card | VLT-003 | RE-04 | AT-03 | EX-03 | Done (Phase 0) |
| F-04 | 3 | Two cards' statements collapsed into one debt; the APR was never refreshed from newer statements | VLT-023, VLT-011 | RE-04, RE-05 | AT-04 | DNA2-D05 | Done (Phase 1 for the third card layout) |
| F-05 | 1, 4 | Once checking was retyped, every cash-only analysis saw no data: "0 months covered", "not enough history" | VLT-010 | RE-08 | AT-13 | P1-12, DNA1-S02 | Integrity error done; real coverage Phase 2 |
| F-06 | 1, 2 | 3 wallet statements had no reader (0 rows, "unknown") | VLT-006 | RE-11 | AT-01, AT-02 | EX-03 | Done (Phase 1): wallet reader; replica layouts only |
| F-07 | 1, 2 | 3 card statements with month-name dates went to "proposal only" and nothing was saved | VLT-007 | RE-12 | AT-02, AT-04 | EX-03, DNA2-D05 | Done (Phase 1): month-name card reader; INV-1 (how files went missing in the live UI) still open |
| F-08 | 1, 3 | The checking parser took the next line as each row's detail: savings transfers became Income and Subscriptions | VLT-008 | RE-13 | AT-06 | DNA2-D01 | Done (Phase 1) |
| F-09 | 1, 3 | A category rule filed transfers to the person's own wallet as Housing (several times the real rent) | VLT-013 | RE-14 | AT-05 | EX-04, R-MA-2 | Phase 2 done (developer-tested): transfers to your own wallet pair across documents; a category rule cannot override a pair (P2-01, P2-06) |
| F-10 | 3 | A bank statement was classified as a utility bill or an auto loan; payee words voted | VLT-009 | RE-10 | AT-01 | P1-10 | Done (Phase 1): identification from structure; INV-5 settled by the replica test |
| F-11 | 3 | Monthly income was a calendar-month average, overstated for biweekly pay | VLT-015 | RE-17 | AT-07 | DNA1-S03 | Phase 2 done (developer-tested): income frequency first, mean x paychecks a year / 12 (P2-03, P2-05) |
| F-12 | 3 | Projected paydays were one day late | VLT-016 | RE-17 | AT-07 | - | INV-2: not reproduced; mechanism found - the anchor came only from typed or paystub dates, never from when pay lands. Phase 2: Payday uses the deposits and names a mismatch (P2-03, P2-05) |
| F-13 | 3 | A car-loan debt existed with no balance, APR or minimum, but was labelled verified | VLT-018 | RE-06 | - | RULE-03, AUD-A05, P2-04 | Done (Phase 0); INV-4 settled |
| F-14 | 3 | No bills on file: rent, car, insurance, phone, internet and power were never proposed | VLT-012 | RE-15 | AT-08 | DNA1-A08 | Phase 2 done (developer-tested): regular payments proposed from every cash account, confirmed in one pass; free-to-spend and margins held until then (P2-04, P2-05) |
| F-15 | 1, 4 | Payday offered "spend up to $X on whatever you want" with rent, the car and past-due cards unfunded | VLT-004 | RE-07 | AT-09 | EX-05, AUD-B11 | Guard done (held while obligations are unknown); full funding Phase 2 |
| F-16 | 1, 4 | Coach and Future showed a monthly surplus close to total income, plus a large 5-year savings projection | VLT-005 | RE-07, RE-16 | - | EX-05 | Phase 2 done (developer-tested): margins come from the picture as a range, a fraction of income on the replica, matched to the hand-computed baseline (P2-05) |
| F-17 | 4 | Home: safe-to-spend asked to "add an account" because the only cash account had become a card | VLT-001 | RE-01, RE-09 | AT-12 | P1-05 | Done (Phase 0) |
| F-18 | 4 | Home next moves included the false checking minimum; past-due cards were missing | VLT-003 | RE-04, RE-12 | AT-03 | - | False minimum done; past-due ranking Phase 2 |
| F-19 | 4 | Debt screen: the wrong debt, a $0 "mystery" car loan, an invented debt-free date | VLT-018, VLT-023 | RE-04, RE-06 | AT-04 | - | Unknown is now unknown and no payoff date is shown; car-loan data is the owner's question |
| F-20 | 4 | Two MRIs disagree (different formulas, different answers) | VLT-017 | RE-18 | AT-11 | EX-10, GD-FORGOT-02, DNA1-M02, DNA1-M03 | Phase 2 done (developer-tested): one MRI; Financial DNA and the game screen identical (P2-05) |
| F-21 | 4 | Coach and Learn were personalized with the wrong facts | VLT-005 | RE-23 | - | COACH-B01 | Withheld when contradictory; typed checks Phase 3 |
| F-22 | 4 | Life Simulator was not pre-filled from the baseline | ARC-4 | RE-16 | - | - | Open (Phase 3): the simulator reads the picture's margin through the monthly flow, but is not pre-filled from the baseline |
| F-23 | 4 | DNA: confidence none, 0 months; a profile assigned from one balance movement | VLT-010 | RE-16, RE-27 (INV-9) | AT-11 | P2-09, DNA1-P03, DNA2-F06, RISK-3.02, RISK-7.02 | Partly (Phase 2): DNA months now come from the picture (3 on the replica); DNA confidence on real inputs: Phase 3 |
| F-24 | 4 | Patterns not detected: repeated overdraft, short-term borrowing, card distress, fixed-cost burden, savings round-trips, convenience spending, spending around payday; income consistency only partly | VLT-014 | RE-19 | AT-10 | DNA1-A06, YA-2.09, DNA1-S04 | Overdraft recognised and covered first; analyses Phase 3 |
| F-25 | 4 | Correctly withheld: lifestyle inflation and spending volatility (they need 6+ months) | - | - | - | - | Keep as is |
| F-26 | 4 | Questions to confirm: savings balance, recurring P2P payments to a relative, car-loan balance and payoff, whether last month's card payments were made | - | RE-16 (open questions) | - | - | Partly (Phase 2): the picture asks for the savings account seen in transfers, unconfirmed regular payments, unknown loan balances and today's balances; confirming last month's card payments: Phase 3 |
| F-27 | 4 | Integration: ingestion -> classification -> extraction -> account -> reconciliation -> profile -> engines; every link weak or missing | ARC-1..5 | RE-10..16 | - | GD-SYS-01, DNA2-U9 | Integrity layer done; pipeline Phase 1-2 |
| F-28 | 4 | Bills were never fed into every plan | VLT-012 | RE-15, RE-16 | AT-08 | - | Phase 2 done (developer-tested): confirmed bills and loan payments feed Payday, the monthly flow and Debt (P2-04, P2-05) |
| F-29 | 5 | Stale data was treated as current (data a month old shown with no warning) | VLT-019 | RE-09 | AT-12 | DNA2-F09, P1-05 | Done (Phase 0) |
| F-30 | 5 | No per-file upload report: a file could silently fail to be stored | VLT-020 | RE-20 | AT-01 | - | Done (Phase 1): per-file report and one confirmation pass |
| F-31 | 6 | Root cause: the architecture can't reach the goal by adding rules (classification, in-place writes, no cross-document reconciliation, engines computing independently) | ARC-1..5 | RE-10, RE-14, RE-16 | - | - | Plan approved; phases 1-3 |
| F-32 | 6 | Keep: deterministic money math, the evidence check, statement reconciliation, encrypted storage, provenance labels | - | - | - | - | Kept, nothing removed |
| F-33 | 6 | Testing deficiencies: single-layout fixtures, unit-only tests, existence-only assertions, no invariants, real-world items graded on synthetic evidence | - | RE-25, RE-26 | all AT | EX-03, P2-07, GD-SYS-01, GD-CARD-4.2 + 26 more | Replica corpus, invariants and workflow tests added; tracker re-graded (30 defective, 32 not independently verified); held-out documents pending D5 |
| F-34 | 7 | Recommended pipeline: identify -> adapters -> resolver -> confirm -> cross-document reconcile -> one picture -> engines with an integrity check | ARC | RE-10..20 | - | - | Phases 1-3 |
| F-35 | 7 | Optional AI only behind consent and the evidence check | - | - | - | DEC (AI off) | Stays off (D8) |
| F-36 | 7 | Corrected experience after upload, in 7 steps: report, one-pass confirmation, position as of date, what needs attention first, patterns, questions, plan by paycheck | ARC-7 | RE-20, RE-16, RE-19 | - | - | Phases 1-3 |
| F-37 | 7 | Roadmap Phase 0: guard, stale banner, data repair for existing profiles | - | RE-01..09, RE-21, RE-24 | AT-03, AT-12, AT-13 | - | Done (Phase 0), pending your review |
| F-38 | 7 | Build `fixtures/replica` with synthetic text for each layout; end-to-end tests AT-01..13 | - | RE-25 | all | - | Replica generator in `test/replica.js` (checking and two card layouts); wallet and month-name layouts come with Phase 1 |
| F-39 | 7 | Do not fix by adding keywords alone, by deleting the Housing rule without a transfer model, or by special-casing institution strings | - | all | - | - | Followed: Phase 0 names no institution |
| F-40 | 8 | 15, not 16, attachments; a 16th document may exist (car loan, savings, credit report) | - | RE-27 (INV-7) | - | - | Owner |
| F-41 | 8 | Current balances after the newest statement are unknown | - | RE-09 | AT-12 | - | The app asks for today's balances (Phase 0) |
| F-42 | 8 | How 6 files went missing in the live UI is not reproduced | - | RE-27 (INV-1) | - | - | Open |
| F-43 | 8 | Screens not exercised: Settings, Budget, Goal Architect, Calendar, Memory, Decision Journal, Monthly review | - | RE-27 (INV-6) | - | - | Partly checked under integrity; full pass after Phase 2 |
| F-44 | 8 | The spending category totals were the investigator's estimates | - | - | - | - | Not used as test oracles |
| F-45 | owner | Payday funds one goal line; Goal Architect promises several | VLT-026 | RE-22 | - | - | Phase 2 done (developer-tested): Payday funds every confirmed contribution in goal order and states any shortfall |
| F-46 | owner | Coach validation is lexical | VLT-027 | RE-23 | - | - | Partial |
| F-47 | owner | A checking account can legitimately be overdrawn: recognise the overdraft without retyping the account | - | RE-19 | AT-10 | - | Done (Phase 0): recognised and covered first, never turned into a card debt |
| F-48 | owner | Unknown is not zero (car-loan balance, savings balance) | VLT-018 | RE-06, RE-07 | - | - | Done (Phase 0): unknown values stay unknown and hold dependent advice |
| F-49 | owner | Historical balances must not pose as current | VLT-019 | RE-09 | AT-12 | - | Done (Phase 0) |
| F-50 | owner | The picture must keep confirmed manual information, corrections, goals, budgets and preferences | - | RE-16, RE-24 | - | - | Phase 2: the picture is rebuilt each time from evidence plus confirmed bills, dismissed proposals, typed income and balances (typed wins); repair and re-import keep them (Phase 0) |
| F-51 | owner | Supporting five institutions is not universal compatibility; report unsupported formats safely | - | RE-10, RE-20 | - | - | Phase 1: unknown structure -> unknown, reported; supported layouts listed in PHASE1-EVIDENCE.md |
| F-52 | owner | Confirmation must not become manual data entry | - | RE-20 | - | - | Design rule for Phase 1/3 |
| F-53 | Phase 0 | Restore dropped the link from rows to statements, so a restored profile could not be repaired | new | RE-24 | - | - | Done (Phase 0): the link is kept as a negative key (test P0-17) |
| F-54 | Phase 0 | Two tests failed on the 1st of the month (a bill due "today" is ambiguous) | new | RE-25 | - | - | The tests were fixed; this was not a product change |
| F-55 | owner review | Staleness should vary by kind of information | - | RE-09 | AT-12 | P1-05, DNA2-F09 | Phase 0.1: a freshness policy by kind (cash balances: an estimate after 7 days, held after 21; a card balance noted after 45 days; contractual terms valid until a newer statement or a change; income until a missed paycheck) |
| F-56 | owner review | Tell confirmed absence of bills apart from unknown or incomplete obligations | - | RE-07, RE-15 | AT-09 | AUD-B11 | Phase 0.1 + Phase 2 done: four states - on file / you confirmed none / unknown / incomplete (statements show regular payments not on file; saying "no bills" does not hide them) (P2-04) |
| F-57 | owner review | Ambiguous card identification could merge accounts | new: a Phase 0 rule ("same bank, same statement kind") could silently file a second same-issuer card into the first | RE-03, RE-24 | AT-04 | R-MA-1 | Phase 0.1 fixed: continuity needs the balance to carry over to the cent (a zero balance never counts); repair never groups by issuer or closing day alone; ties need your confirmation |
| F-58 | owner review | Protect user-confirmed account identities, including empty accounts | new: an empty account the person had set up could be retyped by its first document | RE-01, RE-02 | AT-01 | R-MA-1 | Phase 0.1 fixed: accounts the person created or edited are marked as theirs and never claimed or retyped |
| F-59 | owner review | Overdraft recovery should reflect how the bank recovers it and must not override essentials | - | RE-19 | AT-10 | - | Phase 0.1 checked: covered from optional money only (bills, minimums, essentials, buffer and giving unchanged - test P0-22); any shortfall is stated, with a note that many banks take it from the next deposit. Modelling each bank's recovery is RE-19 (Phase 2/3) |
