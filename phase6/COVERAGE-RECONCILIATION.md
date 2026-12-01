# Coverage reconciliation (P6-05)

Generated from `spec/MASTER-REQUIREMENTS.csv` by `node spec/coverage.js`. Each row is counted with its own status and evidence; nothing is inferred from a count of features.

| Group | Rows | Expected | DONE | CONTAINED | EXCLUDED | NEEDS OWNER | NEEDS INFRA | NOT INDEPENDENTLY VERIFIED | PARTIAL | DEFECTIVE | NOT BUILT |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Young-adult problems (sections 1-6) | 68 | 68 | 62 | 0 | 0 | 0 | 0 | 2 | 1 | 1 | 2 |
| Young-adult headline features | 21 | 21 | 19 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| Audit questions (A, D, B, L, C, E, S) | 105 | - | 99 | 0 | 0 | 1 | 0 | 4 | 1 | 0 | 0 |
| Audit scenarios T01-T30 | 30 | 30 | 28 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| Build Guide v3 | 95 | - | 79 | 1 | 2 | 3 | 2 | 0 | 4 | 4 | 0 |
| Financial Life Intelligence add-on | 137 | - | 129 | 0 | 3 | 1 | 0 | 3 | 0 | 0 | 1 |
| Financial DNA and intake | 128 | - | 84 | 0 | 0 | 0 | 0 | 1 | 11 | 13 | 19 |
| Build items (Phases 1-6) | 78 | - | 66 | 0 | 1 | 3 | 0 | 4 | 0 | 4 | 0 |
| Business risk mitigations | 77 | - | 42 | 0 | 2 | 18 | 0 | 3 | 10 | 2 | 0 |
| Rules, decisions, existing features, defects, concerns | 90 | - | 80 | 2 | 0 | 1 | 0 | 3 | 0 | 4 | 0 |
| Other sources | 213 | - | 168 | 1 | 1 | 3 | 1 | 10 | 13 | 2 | 14 |
| **All** | **1042** | | **856** | **5** | **9** | **30** | **3** | **32** | **41** | **30** | **36** |

## Not DONE

| ID | Title | Status | Evidence |
|---|---|---|---|
| RULE-03 | Every value has a status, source and date | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): "verified" was set on missing values on two paths (fixed in Phase 0); developer-tested only. Earlier evidence: Phase 0: verified/estimated/missing |
| DEC-08 | Framing: the Anchor MVP said "reason, never instruct"; later specs ask for exact instructions. The Vault follows the later specs with approval and disclaimers. Legal framing to decide before public launch | NEEDS OWNER | Legal framing of instructions vs reasoning to decide before public launch |
| COACH-B01 | Coach explains outputs of DNA, Living Profile, Memory, budget, accounts, safe-to-spend, payday plan, debt and credit, Goal Architect, emergency and sinking funds, Life Calendar, life changes, Decision Journal, literacy, roadmap | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): the coach repeated wrong facts from the broken profile; it now withholds advice when records contradict themselves. Earlier evidence: src/coachskills.js SYSTEMS + speciali |
| COACH-B02 | Coach explains Life Simulator outcomes for every decision type | PARTIAL | Moves, raises, rent and habit changes are simulated in the coach; other decision types (car, job offer, business) still open the Simulate a decision screen |
| COACH-D01 | External AI architecture proposal (NLU, tools, validation, consent, minimization, server-side keys, continuity, read-only, approvals, offline) | NEEDS OWNER | phase5/AI-ARCHITECTURE-PROPOSAL.md; nothing built or enabled; AI_ENABLED = false |
| COACH-E01 | Independent verification of the coach repair | NOT INDEPENDENTLY VERIFIED | All checks above are developer-written tests and browser runs in this repository; no outside party has tested them |
| EX-03 | Any-bank statement, CSV and card statement import with reconciliation; Add a month | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): card statements corrupted an account (fixed in Phase 0); wallet and month-name card statements are not read (VLT-006, VLT-007). Earlier evidence: npm test, e2e |
| EX-04 | Accounts ledger, aliases, merge with undo, transfers and clarifying questions | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): transfers to the person's own wallet filed as Housing (VLT-013). Earlier evidence: phase0 tests |
| EX-05 | Payday Mode: per-paycheck plans, all bill schedules, set-asides, per-account moves, approval and item states | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): Payday allocated nothing to rent or the car (obligations never detected, VLT-012); the free-to-spend guard is fixed in Phase 0. Earlier evidence: phase0 tests |
| EX-10 | Game layer: XP, quests, streaks, bosses, weather, MRI, recap, capsules, challenges, achievements | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): two MRIs with different formulas (VLT-017). Earlier evidence: game tests |
| P1-05 | Safe-to-spend | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): stale data now withholds safe to spend after 21 days (Phase 0); developer-tested only. Earlier evidence: phase1.test "$75 vs $120 = $45 over" (engine and API); uncertain i |
| P1-10 | Smart Document Inbox (stage 1) | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): a bank statement classified as a utility bill or auto loan (VLT-009). Earlier evidence: phase1.test classifier for 13 document types; docType in import preview; Add a mont |
| P1-12 | 90-day intake foundation and data confidence | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): intake coverage and data confidence wrong after the account was retyped (VLT-010). Earlier evidence: phase1.test "P1-12 API": confidence levels, checklist, completeness fo |
| P2-04 | Fact provenance and links | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): same as RULE-03. Earlier evidence: phase2.test: kinds kept apart, intention is not a loan, links to debts |
| P2-07 | Profile auto-fill from documents | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): profile auto-fill from documents produced a wrong profile (VLT-001..005). Earlier evidence: phase2.test: six statuses incl. conflicting and outdated; missing-information l |
| P2-09 | Financial DNA assessment | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): Financial DNA: confidence none, 0 months, a profile from one balance. Earlier evidence: phase2.test: profiles only with evidence, behaviour-first names, confirm/dispute; M |
| P4-07 | SMS / email / push delivery | EXCLUDED | Excluded from the current release by DEC-09 (in-app reminders only). In-app reminders and the Life Calendar replace it (P4-04, P4-06) |
| P5-05 | External AI controls | NEEDS OWNER | Controls built and tested with a local stub (phase5.test P5-05); enabling a live provider needs the owner's explicit authorization (DEC-11) and an API key; never tested against a real model |
| P6-06 | Pilot gates and validation roadmap | NEEDS OWNER | Pilot gates and validation are the owner's business decision |
| P6-09 | Real-world document compatibility | NOT INDEPENDENTLY VERIFIED | Parsers and readers built and tested on synthetic layouts; the owner's own statements reconcile in the private test (git-ignored); other banks' layouts not yet tested with consent |
| P6-10 | Human accessibility testing | NOT INDEPENDENTLY VERIFIED | Automated checks report 0 findings on every screen; no person-run keyboard and screen-reader session yet |
| P6-12 | Freemium model | NEEDS OWNER | Freemium tier: owner decision |
| OC-08 | Real-world statement and PDF compatibility unverified | NOT INDEPENDENTLY VERIFIED | See P6-09 |
| OC-10 | Accessibility tested automatically only | NOT INDEPENDENTLY VERIFIED | See P6-10 |
| GD-SYS-01 | Document ingestion + unified profile | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): document ingestion and the unified profile failed on a real mixed upload. Earlier evidence: - |
| GD-SYS-03 | Seven-day spending intelligence | PARTIAL | - |
| GD-SYS-08 | Savings and loophole discovery | NEEDS INFRA | built: none; needs infra: GD-ACC-12 |
| GD-ACC-02 | Upload financial documents | PARTIAL | - |
| GD-ACC-04 | Verify and correct extracted information | PARTIAL | - |
| GD-ACC-12 | Opportunity engine researches savings (sourced, dated; live research needs a network adapter) | NEEDS INFRA | Live research of savings offers needs a network research service; sourced, dated suggestions work offline (RULE-18) |
| GD-CARD-1.3 | Review my spending habits from bank statements | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): spending review from statements misread transfers (VLT-008, VLT-013). Earlier evidence: - |
| GD-CARD-4.1 | Chrome extension reading bank/Credit Karma pages | EXCLUDED | Reading bank or credit-site pages is bank connectivity, excluded by DEC-10; upload and screenshot import used instead |
| GD-CARD-4.2 | Import all info into the website | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): 0 of 15 real documents ended on the right account type with correct balances. Earlier evidence: - |
| GD-FORGOT-02 | Anchor MVP: Financial MRI six rings (Emergency Fund, Cash Flow, Savings Rate, Spending Consistency, Retirement Progress, Complexity; credit "Unknown" until real data) | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as EX-10. Earlier evidence: - |
| GD-FORGOT-09 | Seven-day receipt uploads and CSV import | PARTIAL | - |
| GD-OTHER-01 | Validation before heavy spending with kill criteria | NEEDS OWNER | Validation spending and kill criteria: owner decision |
| GD-OTHER-02 | Freemium: Free + $12 Premium | NEEDS OWNER | Freemium tier: owner decision |
| GD-OTHER-03 | Compliance counsel review before public launch | NEEDS OWNER | Compliance counsel review before public launch: owner decision |
| GD-OTHER-04 | Email reminders; mobile app; MFA for any hosted server | EXCLUDED | Email reminders excluded (DEC-09); no mobile app or hosted server in this release (DEC-02), so no server MFA |
| R-MA-1 | Accounts model; per-account import, dedupe and reconcile | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): per-account import repaired in Phase 0 (no retyping, role-aware matching); developer-tested only. Earlier evidence: T02, T03, e2e |
| R-MA-2 | Transfer detection: never double-pair, ask when unsure | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as EX-04. Earlier evidence: phase0 #4, T04 |
| R-V3-1 | Any-bank statements + CSV | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as EX-03. Earlier evidence: synthetic layouts only (P6-09) |
| FLI-1.R3 | Link profile facts to existing account, debt, bill and goal IDs | NOT INDEPENDENTLY VERIFIED | built: none; not independently verified: P2-04 |
| FLI-1.R4 | Separate confirmed facts, estimates, preferences and hypothetical intentions; evidence and dates; an intention to buy a car is not a new loan | NOT INDEPENDENTLY VERIFIED | built: none; not independently verified: P2-04 |
| FLI-7.05 | A text reply is unverified until associated with the correct profile and confirmed; never  | EXCLUDED | Text replies need SMS, excluded by DEC-09 |
| FLI-7.06 | Real SMS/email/push needs backend, provider, consent, verified contact, secure authenticat | EXCLUDED | SMS/email/push infrastructure excluded by DEC-09 |
| FLI-9.12 | Personal Financial Inbox | NOT BUILT | none yet |
| FLI-10.04 | Optional external AI: disclose data leaving the device, minimize/redact, server-side keys, | NEEDS OWNER | Same as P5-05: built, off pending owner authorization |
| FLI-13.15 | Unknown or stale balance: qualified spending/affordability results | NOT INDEPENDENTLY VERIFIED | built: none; not independently verified: P1-05 |
| FLI-13.16 | Reminder delivery: consent, opt-out, quiet hours, dedupe, failure handling | EXCLUDED | Outside reminder delivery excluded by DEC-09 |
| DNA1-S02 | 90-day intake of checking, savings, card and loan statements; 3 months recommended, not required; one month gives a lower-confidence assessment | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): 90-day intake reported 0 months with 3 months stored (VLT-010; integrity error added in Phase 0, coverage itself Phase 2). Earlier evidence: none yet |
| DNA1-S03 | Reconciliation: accounts, transfers, income, expenses, missing information | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): transfers and income not reconciled (VLT-013, VLT-015). Earlier evidence: none yet |
| DNA1-S04 | Spending intelligence: patterns, recurring expenses, frequency, habits | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): spending intelligence ran on misread rows. Earlier evidence: none yet |
| DNA1-S06 | Financial behaviour assessment: patterns, strengths, vulnerabilities | NOT BUILT | none yet |
| DNA1-S10 | Assessment is the recommended entry point but skippable; straight to payday planning allowed | NOT BUILT | none yet |
| DNA1-S11 | First experience is an assessment, not a dashboard of empty categories | NOT BUILT | none yet |
| DNA1-A06 | Debt dependency: credit, overdrafts, short-term borrowing | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): overdraft and short-term borrowing not detected (VLT-014). Earlier evidence: none yet |
| DNA1-A08 | Recurring expenses: bills, subscriptions, memberships | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): recurring obligations never proposed as bills (VLT-012). Earlier evidence: none yet |
| DNA1-P01 | Profile shown as "Intentional Spending Journey" (internal: Impulsive Spender) | NOT BUILT | none yet |
| DNA1-P02 | Profile shown as "Building Financial Stability" (internal: Financial Survivor) | NOT BUILT | none yet |
| DNA1-P03 | Profile shown as "Breaking the Debt Cycle" (internal: Debt Cycler) | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): profile assigned from a single card balance movement. Earlier evidence: none yet |
| DNA1-P04 | Profile shown as "Balancing Income and Lifestyle" (internal: Lifestyle Expander) | NOT BUILT | none yet |
| DNA1-P05 | Profile shown as "Building Financial Confidence" (internal: Financial Avoider) | NOT BUILT | none yet |
| DNA1-P06 | Profile shown as "Ambitious Builder" (internal: Ambitious Builder) | NOT BUILT | none yet |
| DNA1-P07 | Profile shown as "Security Seeker" (internal: Security Seeker) | NOT BUILT | none yet |
| DNA1-P08 | Profile shown as "Intentional Planner" (internal: Intentional Planner) | NOT BUILT | none yet |
| DNA1-P09 | Profile shown as "Financial Explorer" (internal: Financial Beginner) | NOT BUILT | none yet |
| DNA1-P10 | Profile shown as "Cash-Flow Optimizer" (internal: Cash-Flow Struggler) | NOT BUILT | none yet |
| DNA1-M01 | MRI dimension: Income stability | PARTIAL | existing basic MRI |
| DNA1-M02 | MRI dimension: Cash-flow management | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): cash-flow score differs between the two MRIs. Earlier evidence: existing basic MRI |
| DNA1-M03 | MRI dimension: Debt management | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): debt score differs between the two MRIs. Earlier evidence: existing basic MRI |
| DNA1-M04 | MRI dimension: Emergency preparedness | PARTIAL | existing basic MRI |
| DNA1-M05 | MRI dimension: Spending consistency | PARTIAL | existing basic MRI |
| DNA1-M06 | MRI dimension: Savings consistency | PARTIAL | existing basic MRI |
| DNA1-M07 | MRI dimension: Financial knowledge (from quiz and conversations only) | PARTIAL | existing basic MRI |
| DNA1-M08 | MRI dimension: Goal readiness | PARTIAL | existing basic MRI |
| DNA1-M09 | MRI dimension: Credit score: "Not provided" unless supplied | PARTIAL | existing basic MRI |
| DNA1-X02 | Financial Habit Fingerprint | NOT BUILT | none yet |
| DNA1-X04 | Financial Data Confidence | NOT BUILT | none yet |
| DNA1-X07 | Financial Strength Identification | NOT BUILT | none yet |
| DNA2-D01 | Read Three months of checking statements | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): checking rows read, but the next line is taken as the detail on some layouts (VLT-008). Earlier evidence: npm test (synthetic) |
| DNA2-D05 | Read Credit card statements | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): card statements: account attachment fixed in Phase 0; month-name layouts still unread. Earlier evidence: npm test (synthetic) |
| DNA2-U1 | Accept multiple files at once and organize them into profile sections | PARTIAL | none yet |
| DNA2-U2 | Upload screen lists recommended documents (3 months of bank statements, current credit sco | NOT BUILT | none yet |
| DNA2-U3 | Profile completeness % (formula shown; not a score of the person) | PARTIAL | none yet |
| DNA2-U4 | "Here's what we've learned" review: reported credit score with source and items needing co | NOT BUILT | none yet |
| DNA2-U6 | Value statuses: source verified, user confirmed, estimated, missing, conflicting, outdated | PARTIAL | none yet |
| DNA2-U7 | Distinguish statement balance vs current balance, card payment vs purchase, credit score v | PARTIAL | none yet |
| DNA2-U9 | Architecture: upload evidence, extraction, verification and reconciliation, auto-fill, DNA | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): no reconciliation across documents (ARC-3). Earlier evidence: none yet |
| DNA2-F01 | Smart Document Inbox | NOT BUILT | none yet |
| DNA2-F02 | Financial Profile Auto-Fill | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as P2-07. Earlier evidence: none yet |
| DNA2-F03 | Missing Information Detector | NOT BUILT | none yet |
| DNA2-F06 | Financial DNA Assessment | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as P2-09. Earlier evidence: none yet |
| DNA2-F09 | Financial Profile Freshness | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): freshness banner added in Phase 0; developer-tested only. Earlier evidence: none yet |
| RISK-1.07 | Usability testing with financially inexperienced individuals | NEEDS OWNER | Needs real participants and the owner to run sessions |
| RISK-1.09 | Measure navigation difficulties, onboarding completion, task completion, time to first useful action | NEEDS OWNER | No analytics by design (nothing leaves the device); measuring needs an owner decision on consented, privacy-preserving analytics or usability sessions |
| RISK-2.05 | Independently verify financial calculations | NOT INDEPENDENTLY VERIFIED | Independent-formula fixtures in tests (amortization, SE tax, fixtures in COMPLETION-REPORT section 5), but no outside party has verified them |
| RISK-2.07 | Qualified financial professionals review calculation methodologies | NEEDS OWNER | Needs the owner to engage reviewers |
| RISK-2.08 | Error-reporting and correction system | PARTIAL | People can correct any value, resolve conflicts and undo changes; there is no "report a calculation problem" channel |
| RISK-2.10 | Measure calculation accuracy, forecast accuracy, reconciliation errors and incorrect recommendations | PARTIAL | Forecast error and reconciliation shown (P6-01, statements reconcile); the coach now withholds any answer whose figures fail validation (COACH-M02) and the review defect F1 is fixed; incorrect recommendations are still n |
| RISK-3.01 | Target employed young adults with recurring financial difficulties | NEEDS OWNER | Product built for this group (young-adult problems all mapped); targeting is a business activity |
| RISK-3.02 | Offer a useful Financial DNA Assessment | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as P2-09. Earlier evidence: P2-09 to P2-11 |
| RISK-3.03 | Educational content addressing genuine financial problems | PARTIAL | In-app academy of 26 sourced lessons (P2-13); public content is a business activity |
| RISK-3.04 | Show how The Vault solves problems rather than advertising features | NEEDS OWNER | Marketing: owner |
| RISK-3.05 | Partner with financial educators and content creators | NEEDS OWNER | Owner |
| RISK-3.06 | Partnerships with employers, colleges, credit unions and nonprofits | NEEDS OWNER | Owner |
| RISK-3.07 | Publish verified transformation case studies with consent | NEEDS OWNER | Verified outcomes exist in the app (P6-01); publishing needs consent and real users |
| RISK-3.08 | Organic referral strategy | NEEDS OWNER | Owner |
| RISK-3.09 | Measure new users, assessment completion, referrals, acquisition effectiveness | NEEDS OWNER | No telemetry by design; owner decision |
| RISK-4.09 | Independent cybersecurity testing | NOT INDEPENDENTLY VERIFIED | Automated checks (injection, XSS, scoping, lockout) pass; no outside security test |
| RISK-4.10 | Security incident response procedure | NEEDS OWNER | Needs a written procedure and owner contacts |
| RISK-4.11 | Legal and privacy compliance review | NEEDS OWNER | GD-OTHER-03, DEC-08 |
| RISK-4.12 | Optional read-only bank connectivity only after security validation | EXCLUDED | Excluded from the current release (DEC-10) |
| RISK-4.13 | Measure vulnerabilities, unauthorized access, encryption effectiveness, recovery tests | PARTIAL | Recovery tests automated; vulnerability and access measures need independent testing |
| RISK-5.01 | Diagnose the root cause before recommending a solution | PARTIAL | Root cause exists (P2-10); the next-best-move ladder does not yet consult it |
| RISK-5.04 | Personalized behavioral interventions | PARTIAL | Interventions per DNA profile and behaviour experiments; not one Intervention Engine |
| RISK-5.07 | Contextual reminders before important decisions | PARTIAL | Bill, yearly-cost, payday and lease reminders (P4-06); no reminder tied to a purchase decision |
| RISK-5.09 | Replace ineffective strategies rather than repeating them | PARTIAL | Monthly review flags a kept change slipping back; it does not propose a replacement automatically |
| RISK-5.12 | Observe - Understand - Intervene - Measure - Adapt loop | PARTIAL | Each step exists (patterns, interview, experiments, outcomes, review); not joined as one loop |
| RISK-6.10 | Evaluate optional bank synchronization if uploads become a barrier | EXCLUDED | Excluded from the current release (DEC-10) |
| RISK-6.12 | Measure 30/60/90-day retention, payday engagement, profile updates, reasons for abandonment | NEEDS OWNER | No telemetry by design; owner decision |
| RISK-7.02 | Develop the Financial DNA Assessment into a diagnostic system | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): same as P2-09. Earlier evidence: P2-09/P2-10 with evidence, MRI and root cause |
| RISK-7.03 | Improve document extraction and automatic profile completion | NOT INDEPENDENTLY VERIFIED | Built and tested on synthetic layouts; other banks unverified (P6-09) |
| RISK-7.04 | Personalized Financial Intervention Engine | PARTIAL | Pieces exist (DNA interventions, experiments, outcomes); no single engine |
| RISK-7.06 | Measurable evidence of financial transformation | NEEDS OWNER | Verified outcomes in-app; evidence across users needs a consented pilot |
| RISK-7.07 | Benchmark against competitors regularly | NEEDS OWNER | Owner |
| RISK-7.09 | Reputation for accuracy, privacy and reliability | NEEDS OWNER | Owner; depends on independent verification above |
| RISK-7.10 | Trademark and intellectual property reviews | NEEDS OWNER | Owner |
| RISK-7.11 | Measure comparative performance, recommendation quality, customer preference, verified outcomes | NEEDS OWNER | Needs users and owner-run studies |
| VFC-11b | Real-user testing: evaluate challenges in consented usability and financial-outcome testing | NEEDS OWNER | Pending independent validation: needs real participants, consent and owner-run studies (as RISK-1.07, RISK-5) |
| VFC-HSR | Human screen-reader testing of every tracker | NOT INDEPENDENTLY VERIFIED | Pending independent validation: automated labels, keyboard and print checks pass (vfc-ui.json); no person-run screen-reader session yet |
| VFC-T13 | Acceptance test: Accessibility and export | NOT INDEPENDENTLY VERIFIED | test/vfc.test.js T13 (export totals) + browser phase6/evidence/out/vfc-ui.json + screenshots vfc-*.png (keyboard, labels, print, phone and desktop) pass; a person-run screen-reader check is still needed |
| VFC-EX1 | Avatar-linked challenge rewards (accessories, environments, animations, badges, trophies, certificates) | EXCLUDED | Not built; existing avatars, XP, quests, streaks and achievements unchanged (test T15) |
| VFC-IV | Independent verification of the challenge engine | NOT INDEPENDENTLY VERIFIED | All evidence above is developer-written tests and browser runs |
| FRE-16b | Run It Through The Vault: share from other apps (web share target) | NOT INDEPENDENTLY VERIFIED | public/manifest.webmanifest share_target + vault-p9.js rxShareIn. Works only where the browser supports Web Share Target for an installed web app; not tested on a phone |
| FRE-16c | Native iPhone share sheet | NEEDS INFRA | Blocked: iOS Safari does not support Web Share Target for home-screen web apps; a native share extension needs an app package and App Store work, which is not authorized. Paste and screenshot work instead |
| FRE-18 | Evidence gating | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): evidence gating now reads the integrity checks; developer-tested only. Earlier evidence: phase8 gate(): balance freshness, open conflicts, quarantine; forecast excludes qu |
| FRE-HSR | Human screen-reader testing of Before I Buy | NOT INDEPENDENTLY VERIFIED | Pending independent validation: labels, keyboard and text alternatives in place; no person-run session |
| FRE-RW | Real-world data: the failed 16-document intake | NEEDS OWNER | Pending independent investigation. Not resolved or diagnosed by this expansion; the gate holds back contradictory liabilities, but the ingestion cause is unknown |
| FRE-T09 | Acceptance test: Positive checking, unused overdraft; quarantined debt | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): the quarantine missed a retyped account (VLT-024, fixed in Phase 0). Earlier evidence: test/fre.test.js T09 passes |
| YA-1.01 | Living paycheck to paycheck | NOT INDEPENDENTLY VERIFIED | built: P1-04; not independently verified: P1-05 |
| YA-2.09 | Overdraft dependency | DEFECTIVE | Re-graded 2026-12-01 (real-world investigation): overdraft dependency not detected (VLT-014). Earlier evidence: status at audit f611b46; Phase 0 repaired defects, added no features (UPDATED-COVERAGE.md) |
| YA-2.10 | Debt cycling | NOT BUILT | status at audit f611b46; Phase 0 repaired defects, added no features (UPDATED-COVERAGE.md) |
| YA-4.02 | Emotional spending | PARTIAL | status at audit f611b46; Phase 0 repaired defects, added no features (UPDATED-COVERAGE.md) |
| YA-4.03 | Social comparison | NOT BUILT | status at audit f611b46; Phase 0 repaired defects, added no features (UPDATED-COVERAGE.md) |
| YA-4.07 | Spending after payday | NOT INDEPENDENTLY VERIFIED | built: P1-04; not independently verified: P1-05 |
| YA-HF-01 | Safe-to-spend calculator | NOT INDEPENDENTLY VERIFIED | built: none; not independently verified: P1-05 |
| YA-HF-03 | Behavioral intelligence engine | PARTIAL | status at audit |
| AUD-A05 | Provenance: verified / estimated / missing | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): same as RULE-03. Earlier evidence: audit f611b46: PARTIAL; re-checked: P2-07 six value statuses per value; field_log with as-of and source (P1-11); verified vs self-report |
| AUD-D01 | Formats actually parsed | NOT INDEPENDENTLY VERIFIED | See P6-09 |
| AUD-B11 | Personal allowance; replanning after overspend | NOT INDEPENDENTLY VERIFIED | Re-graded 2026-12-01 (real-world investigation): personal allowance now held while obligations are unknown (Phase 0); developer-tested only. Earlier evidence: audit f611b46: PARTIAL; re-checked: Personal allowance line;  |
| AUD-C17 | Difficult users and situations | PARTIAL | Coach repair: multi-part questions about raises, rent, habits, payoff targets, goals, SpotMe, pay-later, windfalls, salary and savings-vs-debt are parsed by role and answered (10 acceptance tests); "that card" gets that  |
| AUD-C20 | Tokens, latency, cost, logging | NEEDS OWNER | Token, latency and cost logging only matter once AI is on (owner decision DEC-11) |
| AUD-S08 | Accessibility, avatars, persistence | NOT INDEPENDENTLY VERIFIED | See P6-10 |
| AUD-T09 | Cash 1250, bills 650, rent reserve 250, essentials 175, buffer 100 | NOT INDEPENDENTLY VERIFIED | built: none; not independently verified: P1-05 |
| RE-07 | No free-to-spend while obligations are unknown or unfunded; margins from one picture | PARTIAL | Guard built and tested (test/reeng-phase0.test.js P0-07, P0-08, P0-10; browser reengineering/evidence/out/p0-ui-hosted.json + p0-ui-single.json). Margins from a single financial picture: Phase 2 (RE-16). |
| RE-10 | Structure-first document identification | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-11 | P2P wallet statement adapter | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-12 | Card adapters for other layouts | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-13 | Row detail from the row itself | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-14 | Cross-document own-account transfer pairing | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-15 | Recurring-obligation detector proposes bills | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-16 | One financial picture with integrity checks | PARTIAL | Integrity checks built and wired into safe to spend, Payday, Coach, Future, Goal Architect, Debt, Before I Buy and challenges (test/reeng-phase0.test.js P0-10). The picture itself: Phase 2. |
| RE-17 | Frequency-first income; payday anchor | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-18 | One MRI module | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-19 | Overdraft, borrowing facilities, savings round-trips | PARTIAL | A real overdraft is recognised as an obligation (not an error, not a card debt) and covered first on Payday (test/reeng-phase0.test.js P0-08). Analyses: Phase 3. |
| RE-20 | Upload report and one confirmation pass | PARTIAL | Each unfiled upload now says why and that nothing was guessed (browser reengineering/evidence/out/p0-ui-hosted.json + p0-ui-single.json uploadMessage); the per-batch report and confirmation: Phase 1/3. |
| RE-22 | Payday funds every confirmed goal contribution | NOT BUILT | Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7). |
| RE-23 | Coach claims checked by meaning | PARTIAL | With contradictory records the Coach withholds advice and explains the fix (test/reeng-phase0.test.js P0-10). Typed claim checks: Phase 3. |
| RE-25 | Testing methodology | PARTIAL | Replica corpus, invariants and end-to-end workflow tests added (test/reeng-phase0.test.js). Held-out (unseen) documents: pending owner decision D5 - not available, so not claimed. |
| RE-27 | Remaining investigations INV-1..INV-9 | PARTIAL | INV-4 settled (hard-coded "verified" on two insert paths, fixed); INV-8 settled (repair built); INV-6 partly (Payday, Debt, Coach, Before I Buy and challenges checked under integrity). INV-1, 2, 3, 5, 9 open; INV-7 needs |
| AT-01 | 15 files -> 6 accounts (2 cash + 3 cards + 1 savings mentioned); no account changes type | PARTIAL | "No account changes type" passes (test/reeng-phase0.test.js P0-15). Six accounts needs the wallet and month-name card adapters (Phase 1). |
| AT-02 | Every adapter reconciles its statements to +-$0.01 | PARTIAL | Checking and two card layouts reconcile (test/replica.js); wallet and month-name card layouts: Phase 1. |
| AT-04 | Card debts = 3, each with the newest statement's balance, APR, minimum, due date and limit | PARTIAL | Per card, newest terms (test/reeng-phase0.test.js P0-05); the third card's layout is unread until Phase 1. |
| AT-05 | Checking -> wallet transfers pair 1:1; neither is spending or income | NOT BUILT | Phase 2 (RE-14). |
| AT-06 | Savings transfers never count as Income or Subscriptions | NOT BUILT | Phase 1-2 (RE-13, RE-14). |
| AT-07 | Biweekly pay detected; monthly = mean x 26 / 12 +-$5; next payday on the right weekday | NOT BUILT | Phase 2 (RE-17). |
| AT-08 | Rent and car payment proposed as monthly bills | NOT BUILT | Phase 2 (RE-15). |
| AT-09 | No free-to-spend while rent, car or a past-due minimum in the window is unfunded | PARTIAL | Held while obligations are unknown or an overdraft is open (test/reeng-phase0.test.js P0-07, P0-08); detecting rent, car and past-due minimums from statements: Phase 2. |
| AT-10 | Negative month-end -> "overdraft used"; borrow draws -> "short-term borrowing" | PARTIAL | Overdraft recognised as an obligation (test/reeng-phase0.test.js P0-08); the pattern analyses: Phase 3. |
| AT-11 | DNA and MRI read the same picture and agree; months covered = 3 | NOT BUILT | Phase 2 (RE-16, RE-18). |

DONE = completed and verified by automated tests and browser runs in this repository (not by an outside party). CONTAINED = resolved by a later repair that replaced it. EXCLUDED = intentionally excluded from the current release by an owner decision (DEC-09 in-app reminders only, DEC-10 no bank connectivity, DEC-02 no hosted server) - not missing work. NEEDS OWNER = owner approval or decision required. NEEDS INFRA = external infrastructure required. NOT INDEPENDENTLY VERIFIED = implemented, but the check it calls for needs real-world data or a person.
