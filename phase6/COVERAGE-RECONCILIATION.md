# Coverage reconciliation (P6-05)

Generated from `spec/MASTER-REQUIREMENTS.csv` by `node spec/coverage.js`. Each row is counted with its own status and evidence; nothing is inferred from a count of features.

| Group | Rows | Expected | DONE | CONTAINED | EXCLUDED | NEEDS OWNER | NEEDS INFRA | NOT INDEPENDENTLY VERIFIED | PARTIAL | NOT BUILT |
|---|---|---|---|---|---|---|---|---|---|---|
| Young-adult problems (sections 1-6) | 68 | 68 | 68 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Young-adult headline features | 21 | 21 | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Audit questions (A, D, B, L, C, E, S) | 105 | - | 101 | 0 | 0 | 1 | 0 | 2 | 1 | 0 |
| Audit scenarios T01-T30 | 30 | 30 | 29 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Build Guide v3 | 95 | - | 87 | 1 | 2 | 3 | 2 | 0 | 0 | 0 |
| Financial Life Intelligence add-on | 137 | - | 133 | 0 | 3 | 1 | 0 | 0 | 0 | 0 |
| Financial DNA and intake | 128 | - | 128 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Build items (Phases 1-6) | 78 | - | 72 | 0 | 1 | 3 | 0 | 2 | 0 | 0 |
| Business risk mitigations | 77 | - | 44 | 0 | 2 | 18 | 0 | 3 | 10 | 0 |
| Rules, decisions, existing features, defects, concerns | 90 | - | 85 | 2 | 0 | 1 | 0 | 2 | 0 | 0 |
| Other sources | 170 | - | 156 | 1 | 1 | 3 | 1 | 6 | 2 | 0 |
| **All** | **999** | | **924** | **5** | **9** | **30** | **3** | **15** | **13** | **0** |

## Not DONE

| ID | Title | Status | Evidence |
|---|---|---|---|
| DEC-08 | Framing: the Anchor MVP said "reason, never instruct"; later specs ask for exact instructions. The Vault follows the later specs with approval and disclaimers. Legal framing to decide before public launch | NEEDS OWNER | Legal framing of instructions vs reasoning to decide before public launch |
| COACH-B02 | Coach explains Life Simulator outcomes for every decision type | PARTIAL | Moves, raises, rent and habit changes are simulated in the coach; other decision types (car, job offer, business) still open the Simulate a decision screen |
| COACH-D01 | External AI architecture proposal (NLU, tools, validation, consent, minimization, server-side keys, continuity, read-only, approvals, offline) | NEEDS OWNER | phase5/AI-ARCHITECTURE-PROPOSAL.md; nothing built or enabled; AI_ENABLED = false |
| COACH-E01 | Independent verification of the coach repair | NOT INDEPENDENTLY VERIFIED | All checks above are developer-written tests and browser runs in this repository; no outside party has tested them |
| P4-07 | SMS / email / push delivery | EXCLUDED | Excluded from the current release by DEC-09 (in-app reminders only). In-app reminders and the Life Calendar replace it (P4-04, P4-06) |
| P5-05 | External AI controls | NEEDS OWNER | Controls built and tested with a local stub (phase5.test P5-05); enabling a live provider needs the owner's explicit authorization (DEC-11) and an API key; never tested against a real model |
| P6-06 | Pilot gates and validation roadmap | NEEDS OWNER | Pilot gates and validation are the owner's business decision |
| P6-09 | Real-world document compatibility | NOT INDEPENDENTLY VERIFIED | Parsers and readers built and tested on synthetic layouts; the owner's own statements reconcile in the private test (git-ignored); other banks' layouts not yet tested with consent |
| P6-10 | Human accessibility testing | NOT INDEPENDENTLY VERIFIED | Automated checks report 0 findings on every screen; no person-run keyboard and screen-reader session yet |
| P6-12 | Freemium model | NEEDS OWNER | Freemium tier: owner decision |
| OC-08 | Real-world statement and PDF compatibility unverified | NOT INDEPENDENTLY VERIFIED | See P6-09 |
| OC-10 | Accessibility tested automatically only | NOT INDEPENDENTLY VERIFIED | See P6-10 |
| GD-SYS-08 | Savings and loophole discovery | NEEDS INFRA | built: none; needs infra: GD-ACC-12 |
| GD-ACC-12 | Opportunity engine researches savings (sourced, dated; live research needs a network adapter) | NEEDS INFRA | Live research of savings offers needs a network research service; sourced, dated suggestions work offline (RULE-18) |
| GD-CARD-4.1 | Chrome extension reading bank/Credit Karma pages | EXCLUDED | Reading bank or credit-site pages is bank connectivity, excluded by DEC-10; upload and screenshot import used instead |
| GD-OTHER-01 | Validation before heavy spending with kill criteria | NEEDS OWNER | Validation spending and kill criteria: owner decision |
| GD-OTHER-02 | Freemium: Free + $12 Premium | NEEDS OWNER | Freemium tier: owner decision |
| GD-OTHER-03 | Compliance counsel review before public launch | NEEDS OWNER | Compliance counsel review before public launch: owner decision |
| GD-OTHER-04 | Email reminders; mobile app; MFA for any hosted server | EXCLUDED | Email reminders excluded (DEC-09); no mobile app or hosted server in this release (DEC-02), so no server MFA |
| FLI-7.05 | A text reply is unverified until associated with the correct profile and confirmed; never  | EXCLUDED | Text replies need SMS, excluded by DEC-09 |
| FLI-7.06 | Real SMS/email/push needs backend, provider, consent, verified contact, secure authenticat | EXCLUDED | SMS/email/push infrastructure excluded by DEC-09 |
| FLI-10.04 | Optional external AI: disclose data leaving the device, minimize/redact, server-side keys, | NEEDS OWNER | Same as P5-05: built, off pending owner authorization |
| FLI-13.16 | Reminder delivery: consent, opt-out, quiet hours, dedupe, failure handling | EXCLUDED | Outside reminder delivery excluded by DEC-09 |
| RISK-1.07 | Usability testing with financially inexperienced individuals | NEEDS OWNER | Needs real participants and the owner to run sessions |
| RISK-1.09 | Measure navigation difficulties, onboarding completion, task completion, time to first useful action | NEEDS OWNER | No analytics by design (nothing leaves the device); measuring needs an owner decision on consented, privacy-preserving analytics or usability sessions |
| RISK-2.05 | Independently verify financial calculations | NOT INDEPENDENTLY VERIFIED | Independent-formula fixtures in tests (amortization, SE tax, fixtures in COMPLETION-REPORT section 5), but no outside party has verified them |
| RISK-2.07 | Qualified financial professionals review calculation methodologies | NEEDS OWNER | Needs the owner to engage reviewers |
| RISK-2.08 | Error-reporting and correction system | PARTIAL | People can correct any value, resolve conflicts and undo changes; there is no "report a calculation problem" channel |
| RISK-2.10 | Measure calculation accuracy, forecast accuracy, reconciliation errors and incorrect recommendations | PARTIAL | Forecast error and reconciliation shown (P6-01, statements reconcile); the coach now withholds any answer whose figures fail validation (COACH-M02) and the review defect F1 is fixed; incorrect recommendations are still n |
| RISK-3.01 | Target employed young adults with recurring financial difficulties | NEEDS OWNER | Product built for this group (young-adult problems all mapped); targeting is a business activity |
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
| FRE-14 | Behavioral Intervention Learning | PARTIAL | ripple.interventionOrder; rfx_feedback; /api/outcomes purchaseDecisions; test/fre.test.js T28. Partial: predicted vs actual is per decision; comparing spending across comparable periods for decisions (with coverage and c |
| FRE-16b | Run It Through The Vault: share from other apps (web share target) | NOT INDEPENDENTLY VERIFIED | public/manifest.webmanifest share_target + vault-p9.js rxShareIn. Works only where the browser supports Web Share Target for an installed web app; not tested on a phone |
| FRE-16c | Native iPhone share sheet | NEEDS INFRA | Blocked: iOS Safari does not support Web Share Target for home-screen web apps; a native share extension needs an app package and App Store work, which is not authorized. Paste and screenshot work instead |
| FRE-HSR | Human screen-reader testing of Before I Buy | NOT INDEPENDENTLY VERIFIED | Pending independent validation: labels, keyboard and text alternatives in place; no person-run session |
| FRE-RW | Real-world data: the failed 16-document intake | NEEDS OWNER | Pending independent investigation. Not resolved or diagnosed by this expansion; the gate holds back contradictory liabilities, but the ingestion cause is unknown |
| AUD-D01 | Formats actually parsed | NOT INDEPENDENTLY VERIFIED | See P6-09 |
| AUD-C17 | Difficult users and situations | PARTIAL | Coach repair: multi-part questions about raises, rent, habits, payoff targets, goals, SpotMe, pay-later, windfalls, salary and savings-vs-debt are parsed by role and answered (10 acceptance tests); "that card" gets that  |
| AUD-C20 | Tokens, latency, cost, logging | NEEDS OWNER | Token, latency and cost logging only matter once AI is on (owner decision DEC-11) |
| AUD-S08 | Accessibility, avatars, persistence | NOT INDEPENDENTLY VERIFIED | See P6-10 |

DONE = completed and verified by automated tests and browser runs in this repository (not by an outside party). CONTAINED = resolved by a later repair that replaced it. EXCLUDED = intentionally excluded from the current release by an owner decision (DEC-09 in-app reminders only, DEC-10 no bank connectivity, DEC-02 no hosted server) - not missing work. NEEDS OWNER = owner approval or decision required. NEEDS INFRA = external infrastructure required. NOT INDEPENDENTLY VERIFIED = implemented, but the check it calls for needs real-world data or a person.
