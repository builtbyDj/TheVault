# The Vault vs. "Financial Problems Facing Young Adults" - coverage check

Source list: the owner's document *The Vault: Financial Problems Facing Young Adults (Ages 18-30)*. It has 68 problems in sections 1-6, 20 priority features in section 9, the root-cause diagnostic in section 10 and the transformation path in section 11. Code audited: commit `f611b46`. Evidence IDs (T.., C-T.., A.., D.. etc.) point to `VAULT-REPOSITORY-AUDIT.md` and `VAULT-TEST-RESULTS.md`.

How each problem is scored:
- **Solved:** a working feature directly addresses the problem, and it was verified in this audit (run or tested).
- **Partial:** something real exists but leaves the core need open or has a known defect.
- **Not built:** nothing addresses it beyond a sentence of text.

## The answer

**No, the app does not solve 90% of these problems today.**

| | Count | Share of 68 |
|---|---|---|
| Solved | 14 | **21%** |
| Partial | 36 | 53% |
| Not built | 18 | 26% |
| Touched in any way (solved + partial) | 50 | 74% |

Of the 21 headline features (sections 9 and 10), 3 are built, 11 partial and 7 not built.

The app's strengths are paycheck planning, debt payoff strategy, emergency-fund building, subscriptions, the employer match, and a clear "do this next". The biggest gaps:
- **What can I safely spend?** (safe-to-spend and a dated cash forecast)
- **Can I afford this?** (purchases, BNPL, loans)
- **Help, I'm behind** (recovery mode, overdraft)
- **Loan math** (student, car, BNPL, payday loans, refinance, consolidation)
- **Behaviour change** (triggers, cooling-off, debt cycling)
- **Most of the major life decisions**

Reaching 90% (62 of 68) needs 12 features plus the correctness fixes listed in the audit. They are listed at the end in build order.

## 1. Income and financial stability (8)

| Problem | Today | What exists (evidence) | Feature that closes the gap |
|---|---|---|---|
| Living paycheck to paycheck | Partial | Per-paycheck plan with bills by due date and "you can spend up to $X" (T08, T10). Counts a paycheck twice in some cases (T06); ignores cash already in accounts (T07) | F2 Safe-to-spend + dated forecast |
| Insufficient income | Partial | Shortfalls itemized, "close the gap" next move, pivot detector | F4 Recovery mode + income gap planner |
| Irregular income | Partial | Irregular paydates and per-date amounts; unknown checks are not assumed (T10, T25) | F7 Income tools (smoothing, variable-income buffer) |
| Lifestyle inflation | Not built | Only a "raise" life-sim event | F7 Raise allocator + lifestyle-creep tracking |
| Multiple income streams | Partial | Side income entries, hours, invoices (kept out of cash); not in the payday plan | F7 |
| Job transitions | Partial | Job-loss life simulation (monthly, uses defaults) | F11 Life events (dated) |
| Salary confusion | Partial | Paystub reader (gross/net/date); taxes lesson | F7 Gross-to-net breakdown |
| No financial cushion | **Solved** | Emergency line in every paycheck, $500/$1,000/1-3-6 month milestones, starter-fund ladder (properties, T08) | - |

## 2. Debt and borrowing (10)

| Problem | Today | What exists | Closes the gap |
|---|---|---|---|
| Student loans | Partial | Generic debt payoff math only; no federal/private, plans or forgiveness | F5 Loan intelligence |
| Credit card debt | **Solved** (needs fixes) | Avalanche/snowball/hybrid comparisons, minimum-only cost, payday extra payment, utilization, promo alerts (L05, T13). Payment recording ignores interest (T11); card payments counted as spending (T05) | F1 fixes |
| Car loans | Partial | Payoff math; car-purchase life sim | F5 (amortization, negative equity, refinance) |
| Buy now, pay later | Not built | - | F3 Can I afford it (BNPL schedules) |
| Payday loans | Not built | Only "avoid payday loans" advice text | F5 Cost calculator + F4 alternatives |
| Personal loans | Partial | APR lesson, total interest in payoff plans; no offer comparison | F5 |
| Debt consolidation | Partial | Balance-transfer comparison only, with an invented 25% default APR (L06) | F5 Consolidation/refinance break-even |
| Collections | Partial | Dispute and hardship letter templates | F4 Recovery mode (rights, deadlines, scripts) |
| Overdraft dependency | Not built | Overdrawn balances are treated as $0 (property test) | F6 Overdraft exit strategy |
| Debt cycling | Not built | - | F8 Behaviour loop (detect balances rising again after payoff) |

## 3. Financial literacy (14)

Today there are 15 short lessons ranked by the person's situation, plus a 16-question quiz (E01, T29).

| Knowledge gap | Today | Notes | Closes the gap |
|---|---|---|---|
| APR vs. APY | Partial | APR lesson and APY used in savings comparison; no side-by-side lesson | F10 Literacy academy |
| Compound interest | **Solved** | Lesson, personal example, compound calculator, quiz | - |
| Credit scores | **Solved** | Lesson, quiz, utilization link, no score promises | - |
| Credit utilization | **Solved** | Lesson + per-card and overall calculator + closing-date tip (L10) | - |
| Statement vs. due date | Partial | Closing-date tip only | F10 |
| Minimum payments | **Solved** | Minimum-trap lesson + minimum-only interest and time shown | - |
| Loan amortization | Not built | - | F10 + F5 schedule |
| Taxes | Partial | One lesson; side-income tax reserve | F10 (federal/state/payroll/self-employment, dated sources) |
| Retirement accounts | Partial | Match and Roth vs Traditional; no IRA detail | F10 |
| Investing | Partial | Index fund lesson + readiness check | F10 (stocks, bonds, ETFs, risk) |
| Banking | Partial | HYSA lesson, savings offer comparison | F10 (checking, CDs, fees) |
| Insurance | Partial | Basics lesson, renewal deadline | F10 (coverage, exclusions) |
| Net worth | Not built | No net-worth figure anywhere | F10 + a net-worth line |
| Inflation | Not built | - | F10 |

## 4. Spending psychology and behaviour (12 + the behaviour-vs-income distinction)

| Problem | Today | What exists | Closes the gap |
|---|---|---|---|
| Impulsive spending | Not built | - | F3 Can I afford it + optional cooling-off |
| Emotional spending | Partial | Triggers asked in "Tell me about you"; weekly check-in mood | F8 (confirmed triggers, experiments) |
| Social comparison | Not built | - | F8 |
| Instant gratification | Partial | Goals, notes to future you | F3 (trade-off shown at decision time) |
| Financial avoidance | Partial | Gentle weekly check-in, briefing, quests; only reminder is a calendar export | F12 Action calendar with reminders |
| Financial anxiety | Partial | One "next best move", money weather, supportive wording | F9 Root-cause diagnostic |
| Spending after payday | Partial | "You can spend up to $X before [date]"; payday-spending pattern | F2 (live allowance vs. today's spending) |
| Subscription accumulation | **Solved** | Detection across accounts, Keep/Could/Cancel, savings redirected in the payday plan (D13). Yearly renewals and trials are not detected | - |
| Business idea spending | Partial | Coach checks cushion and debt; side-hustle simulation; real profit per stream | F11 |
| Budget abandonment | Partial | No-shame wording, streak shields; no "restart my budget" flow | F4 (budget recovery engine) |
| Financial overconfidence | Not built | - | F9 |
| Decision fatigue | **Solved** | One next move; a "do this now" payday list (actionList) | - |
| Behaviour vs. genuine income shortage | Partial | The coach names a plan shortfall as "the real reason" (C-T05); no diagnostic | F9 Root-cause diagnostic |

## 5. Savings and wealth building (11)

| Problem | Today | What exists | Closes the gap |
|---|---|---|---|
| No emergency fund | **Solved** | As in section 1 | - |
| How much to save per paycheck | **Solved** | Emergency/goal amounts on every paycheck plan | - |
| Repeatedly withdrawing from savings | Not built | - | F13 Linked savings buckets |
| Saving without specific goals | Partial | Goals ("buckets") exist but are typed earmarks and can exceed real savings (T16) | F13 |
| Employer match not used | **Solved** | Match calculator, unclaimed $/year, next move (C-T09) | - |
| Long-term savings in low-interest accounts | **Solved** | HYSA lesson + savings offer comparison | - |
| When to start investing | **Solved** | Investing readiness check (cushion, high-APR debt, cash flow) | - |
| Fear of investing | Partial | One lesson | F10 |
| Excessive risk (crypto, options) | Not built | - | F10 |
| Building wealth on an ordinary salary | Partial | Baseline/recommended/what-if projections | F10 + F7 raise allocator |
| Debt vs. savings vs. retirement priority | **Solved** | Priority ladder and "save or pay?" coach answer (fixed thresholds, L13) | - |

## 6. Major life decisions (12)

Today: a life simulator with 8 events (baby, job loss, move, car, raise, medical bill, side hustle, school). It works in monthly averages, uses built-in defaults for blank fields, and leaves real data untouched (T30).

| Life event | Today | Closes the gap |
|---|---|---|
| Moving out | Partial | F11 (deposits, furniture, utilities checklist, dated) |
| Buying a first car | Partial | F11 + F5 (total cost of ownership, loan) |
| Getting a new job | Not built | F11 / F7 job-offer comparison (salary, benefits, commute, take-home) |
| Relocating | Not built | F11 (cost of living vs. take-home) |
| Starting a business | Partial | F11 |
| Getting married | Not built | F11 (combining finances, shared bills) |
| Ending a relationship | Not built | F11 (single-income plan) |
| Having children | Partial | F11 |
| Buying a house | Not built | F11 + F5 (down payment, mortgage affordability) |
| Losing a job | Partial | F11 (dated runway) |
| Medical emergencies | Partial | F11 + F4 |
| Returning to school | Partial | F11 |

## 7. The 20 priority features + root-cause diagnostic

| # | Feature in the document | Today | Evidence |
|---|---|---|---|
| 1 | Safe-to-spend calculator | **Not built** | T09 |
| 2 | Financial Recovery Mode | Partial | Shortfalls itemized, 211 pointer, hardship letter (T26) |
| 3 | Behavioral intelligence engine | Partial | Spending patterns, payday timing (E04) |
| 4 | Personalized debt strategist | **Built** (with P1 fixes needed) | L05, T13; defects T11, L06 |
| 5 | Emergency fund builder | **Built** | Payday plan, milestones |
| 6 | Adaptive AI financial coach | Partial | Keyword coach, no memory or tools; AI output unchecked (C01-C21) |
| 7 | Can I Afford It? simulator | **Not built** | L09 |
| 8 | Credit rebuilding roadmap | Partial | Utilization + letters (L10, L11) |
| 9 | Loan intelligence engine | **Not built** | L07, L08 |
| 10 | Income increase allocator | **Not built** | - |
| 11 | Overdraft exit strategy | **Not built** | Overdrafts treated as $0 |
| 12 | Financial action calendar | Partial | Calendar (.ics) export; no reminders (E05) |
| 13 | Expense reduction discovery | Partial | Subscriptions, negotiation scripts, savings-program checklist |
| 14 | Unified financial ledger | Partial | Multi-account ledger; defects T04-T07, T27 |
| 15 | Income gap and growth planner | Partial | Pivot detector, side income |
| 16 | Tax education and planning | Partial | Lesson + side-income tax reserve |
| 17 | Budget recovery engine | **Not built** | - |
| 18 | Investment readiness assessment | **Built** | intel.investingReadiness |
| 19 | Life event simulator | Partial | 8 events, monthly |
| 20 | Financial literacy academy | Partial | 15 lessons + quiz |
| 10* | Financial Root Cause Diagnostic | **Not built** | Pieces exist (shortfall, patterns, debt load); no monthly diagnosis |

**Section 11 (Survival -> Independence):** the app has a 5-stage roadmap (Stabilize, Starter buffer, Kill high-APR debt, 3-month fund, Grow). It is not the 7-stage path, and it does not reassess monthly. The pig avatars are chosen freely rather than earned by stage. The current XP rules sometimes reward typed or deleted data (audit defect 12). The document asks for "rewarding knowledge, consistency and meaningful improvements without rewarding spending or borrowing", so that must be fixed first.

## 8. What to build to reach 90%

Each gap above is assigned to exactly one feature. F1 does not close new problems by itself, but every "Solved" score depends on it.

| Order | Feature | Problems it closes | Running total solved | Effort (assumptions) |
|---|---|---|---|---|
| 0 | **F1 Money-truth fixes** (audit defects 1-7, 12-16: no double paycheck, cash on hand used, transfers/card payments not spending, merge without loss, interest on payments, honest achievements, linked buckets, bill frequencies) | keeps the 14 honest | 14 (21%) | M - 2-3 weeks; mostly engine changes + tests |
| 1 | **F2 Safe-to-spend + dated per-account cash forecast** | paycheck to paycheck, spending after payday | 16 (24%) | M - builds on the payday engine; needs as-of balances |
| 2 | **F6 Overdraft exit strategy** (inside F2/F4) | overdraft dependency | 17 (25%) | S |
| 3 | **F4 Financial Recovery Mode + budget recovery** | insufficient income, collections, budget abandonment | 20 (29%) | M - itemized triage, arrears tracking, scripts; legal review of wording |
| 4 | **F3 Can I Afford It?** (purchases, BNPL plans, cooling-off option) | impulsive spending, instant gratification, BNPL | 23 (34%) | M - preview only, never changes data without approval |
| 5 | **F5 Loan intelligence** (amortization, refinance/consolidation break-even, car equity, student-loan type, payday-loan true cost) | student loans, car loans, payday loans, personal loans, consolidation | 28 (41%) | L - product-specific math; student-loan options need dated official sources |
| 6 | **F13 Linked savings buckets** (tied to a savings account, withdrawal tracking) | saving without goals, repeated withdrawals | 30 (44%) | S |
| 7 | **F12 Action calendar with reminders** | financial avoidance | 31 (46%) | S-M - phone notifications need the installed web app; calendar export already exists |
| 8 | **F9 Root-cause diagnostic** (income / spending / debt / timing / knowledge / behaviour / emergency / structural, re-checked monthly) | anxiety, overconfidence, behaviour vs. income | 34 (50%) | M - reuses engines; must avoid diagnosing emotions from merchants |
| 9 | **F8 Behaviour loop** (confirmed triggers, chosen interventions, debt-cycling detection, social-comparison prompts) | emotional spending, social comparison, debt cycling | 37 (54%) | M |
| 10 | **F7 Income tools** (raise allocator, job-offer and gross-to-net comparison, irregular-income smoothing, streams in the payday plan) | lifestyle inflation, irregular income, multiple streams, salary confusion | 41 (60%) | M - tax estimates need yearly sources |
| 11 | **F10 Literacy academy** (APR vs APY, statement vs due date, amortization, net worth + tracker, inflation, investing basics, banking/CDs, insurance coverage, taxes, retirement accounts, crypto/speculation risk, fear of investing, wealth on a normal salary; sourced and dated) | 13 literacy and savings gaps | 54 (79%) | M - mostly content; needs sources by year and state |
| 12 | **F11 Life events 2.0** (dated, per-paycheck; adds new job, relocation, marriage, breakup, house, moving-out checklist; no silent defaults) | 14 life-decision and transition gaps | **68 (100% targeted; 90% = 62 reached here)** | M-L |

**Bottom line:** 90% requires essentially all twelve features. The fastest honest path follows the document's own advice in section 7, stability first:
1. F1, then F2 + F6 + F4 + F3. These are the problems that hurt people this month.
2. F5 + F13 + F12.
3. F9 + F8 + F7.
4. F10 and F11. These close the most problems per week of work, because much of each is content and simulation.

Two rules from the audit apply to every feature: deterministic code does the math (the AI only explains), and no invented numbers. Each feature needs its own acceptance tests in the style of T01-T30 before it counts as "Solved".

*Note:* the document's section 7 statistics were left as supplied; this check did not verify them (the document itself says to verify before public use).
