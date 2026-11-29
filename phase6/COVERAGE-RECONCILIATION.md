# Coverage reconciliation (P6-05)

Generated from `spec/MASTER-REQUIREMENTS.csv` by `node spec/coverage.js`. Each row is counted with its own status and evidence; nothing is inferred from a count of features.

| Group | Rows | Expected | DONE | CONTAINED | EXCLUDED | NEEDS OWNER | NEEDS INFRA | NOT INDEPENDENTLY VERIFIED | PARTIAL | NOT BUILT |
|---|---|---|---|---|---|---|---|---|---|---|
| Young-adult problems (sections 1-6) | 68 | 68 | 68 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Young-adult headline features | 21 | 21 | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Audit questions (A, D, B, L, C, E, S) | 105 | - | 101 | 0 | 0 | 1 | 0 | 2 | 1 | 0 |
| Audit scenarios T01-T30 | 30 | 30 | 29 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Build Guide v3 | 95 | - | 87 | 1 | 2 | 3 | 2 | 0 | 0 | 0 |
| Financial Life Intelligence add-on | 137 | - | 132 | 0 | 3 | 1 | 0 | 0 | 1 | 0 |
| Financial DNA and intake | 128 | - | 128 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Build items (Phases 1-6) | 78 | - | 71 | 0 | 1 | 3 | 0 | 2 | 1 | 0 |
| Rules, decisions, existing features, defects, concerns | 90 | - | 85 | 2 | 0 | 1 | 0 | 2 | 0 | 0 |
| Other sources | 38 | - | 37 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| **All** | **790** | | **759** | **5** | **6** | **9** | **2** | **6** | **3** | **0** |

## Not DONE

| ID | Title | Status | Evidence |
|---|---|---|---|
| DEC-08 | Framing: the Anchor MVP said "reason, never instruct"; later specs ask for exact instructions. The Vault follows the later specs with approval and disclaimers. Legal framing to decide before public launch | NEEDS OWNER | Legal framing of instructions vs reasoning to decide before public launch |
| P4-07 | SMS / email / push delivery | EXCLUDED | Excluded from the current release by DEC-09 (in-app reminders only). In-app reminders and the Life Calendar replace it (P4-04, P4-06) |
| P5-03 | Output validation | PARTIAL | Validation is built and blocks model text (phase5.test), but the AI Coach review (phase5/AI-COACH-REVIEW.md, F1) found that a failed check on the coach's own answer is only recorded: a multi-part question was answered wi |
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
| FLI-10.05 | Unsupported requests labelled instead of answered with fabricated numbers; structured tool | PARTIAL | Model text with unsupported figures is withheld and unknown topics are labelled, but the coach's own multi-part answers can still carry a misread number (review F1; see P5-03) |
| FLI-13.16 | Reminder delivery: consent, opt-out, quiet hours, dedupe, failure handling | EXCLUDED | Outside reminder delivery excluded by DEC-09 |
| AUD-D01 | Formats actually parsed | NOT INDEPENDENTLY VERIFIED | See P6-09 |
| AUD-C17 | Difficult users and situations | PARTIAL | Single-topic questions in natural wording work; multi-part questions are misread (review F1) and a "that card" follow-up gets the all-debts date (F2). Fixes proposed, awaiting owner go-ahead |
| AUD-C20 | Tokens, latency, cost, logging | NEEDS OWNER | Token, latency and cost logging only matter once AI is on (owner decision DEC-11) |
| AUD-S08 | Accessibility, avatars, persistence | NOT INDEPENDENTLY VERIFIED | See P6-10 |

DONE = completed and verified by automated tests and browser runs in this repository (not by an outside party). CONTAINED = resolved by a later repair that replaced it. EXCLUDED = intentionally excluded from the current release by an owner decision (DEC-09 in-app reminders only, DEC-10 no bank connectivity, DEC-02 no hosted server) - not missing work. NEEDS OWNER = owner approval or decision required. NEEDS INFRA = external infrastructure required. NOT INDEPENDENTLY VERIFIED = implemented, but the check it calls for needs real-world data or a person.
