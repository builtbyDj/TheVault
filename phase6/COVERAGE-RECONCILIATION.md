# Coverage reconciliation (P6-05)

Generated from `spec/MASTER-REQUIREMENTS.csv` by `node spec/coverage.js`. Each row is counted with its own status and evidence; nothing is inferred from a count of features.

| Group | Rows | Expected | DONE | PARTIAL | NOT BUILT | CONTAINED | NEEDS OWNER/INFRA |
|---|---|---|---|---|---|---|---|
| Young-adult problems (sections 1-6) | 68 | 68 | 68 | 0 | 0 | 0 | 0 |
| Young-adult headline features | 21 | 21 | 21 | 0 | 0 | 0 | 0 |
| Audit questions (A, D, B, L, C, E, S) | 105 | - | 99 | 0 | 0 | 0 | 6 |
| Audit scenarios T01-T30 | 30 | 30 | 29 | 0 | 0 | 1 | 0 |
| Build Guide v3 | 95 | - | 84 | 0 | 0 | 1 | 10 |
| Financial Life Intelligence add-on | 137 | - | 132 | 0 | 0 | 0 | 5 |
| Financial DNA and intake | 128 | - | 128 | 0 | 0 | 0 | 0 |
| Build items (Phases 1-6) | 78 | - | 71 | 0 | 0 | 0 | 7 |
| Rules, decisions, existing features, defects, concerns | 87 | - | 80 | 0 | 0 | 2 | 5 |
| Other sources | 37 | - | 36 | 0 | 0 | 1 | 0 |
| **All** | **786** | | **748** | **0** | **0** | **5** | **33** |

## Not DONE

| ID | Title | Status | Evidence |
|---|---|---|---|
| DEC-08 | Framing: the Anchor MVP said "reason, never instruct"; later specs ask for exact instructions. The Vault follows the later specs with approval and disclaimers. Legal framing to decide before public launch | NEEDS OWNER/INFRA | Open (P6-06) |
| P4-07 | SMS / email / push delivery | NEEDS OWNER/INFRA | Not buildable in the offline edition: needs a backend scheduler, a messaging provider, verified contacts, consent records and compliance review (owner decision). The browser edition says so and keeps in-app reminders and |
| P5-05 | External AI controls | NEEDS OWNER/INFRA | Controls built: disclosure of what would leave the device, minimization (account numbers masked), consent required and logged, deterministic fallback, every model answer validated or withheld (phase5.test with a local st |
| P6-06 | Pilot gates and validation roadmap | NEEDS OWNER/INFRA | none yet |
| P6-09 | Real-world document compatibility | NEEDS OWNER/INFRA | none yet |
| P6-10 | Human accessibility testing | NEEDS OWNER/INFRA | none yet |
| P6-11 | Live deployment verification | NEEDS OWNER/INFRA | none yet |
| P6-12 | Freemium model | NEEDS OWNER/INFRA | none yet |
| OC-08 | Real-world statement and PDF compatibility unverified | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P6-09 |
| OC-10 | Accessibility tested automatically only | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P6-10 |
| OC-11 | Live deployment and service-worker cache unverified | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P6-11 |
| GD-SYS-08 | Savings and loophole discovery | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: GD-ACC-12 |
| GD-SYS-14 | Monitoring | NEEDS OWNER/INFRA | built: P4-06; needs the owner or infrastructure: P4-07 |
| GD-SYS-19 | Deadlines and documents | NEEDS OWNER/INFRA | built: P4-04; needs the owner or infrastructure: P4-07 |
| GD-ACC-12 | Opportunity engine researches savings (sourced, dated; live research needs a network adapter) | NEEDS OWNER/INFRA | - |
| GD-ACC-18 | Proactive reminders and reports | NEEDS OWNER/INFRA | built: P4-06; needs the owner or infrastructure: P4-07 |
| GD-CARD-4.1 | Chrome extension reading bank/Credit Karma pages | NEEDS OWNER/INFRA | - |
| GD-OTHER-01 | Validation before heavy spending with kill criteria | NEEDS OWNER/INFRA | - |
| GD-OTHER-02 | Freemium: Free + $12 Premium | NEEDS OWNER/INFRA | - |
| GD-OTHER-03 | Compliance counsel review before public launch | NEEDS OWNER/INFRA | - |
| GD-OTHER-04 | Email reminders; mobile app; MFA for any hosted server | NEEDS OWNER/INFRA | built: DEC-02; needs the owner or infrastructure: P4-07 |
| FLI-7.05 | A text reply is unverified until associated with the correct profile and confirmed; never  | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P4-07 |
| FLI-7.06 | Real SMS/email/push needs backend, provider, consent, verified contact, secure authenticat | NEEDS OWNER/INFRA | none yet |
| FLI-10.04 | Optional external AI: disclose data leaving the device, minimize/redact, server-side keys, | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P5-05 |
| FLI-13.16 | Reminder delivery: consent, opt-out, quiet hours, dedupe, failure handling | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P4-07 |
| FLI-13.17 | Offline build: no false SMS/background claims; fallbacks work | NEEDS OWNER/INFRA | built: none; needs the owner or infrastructure: P4-07 |
| AUD-D01 | Formats actually parsed | NEEDS OWNER/INFRA | audit f611b46: PARTIAL; re-checked: Synthetic layouts pass; real bank PDFs need consented private testing (P6-09, owner) |
| AUD-C20 | Tokens, latency, cost, logging | NEEDS OWNER/INFRA | audit status BLOCKED (f611b46); later repairs in DEF rows |
| AUD-S02 | Access control, sessions, rate limits, headers | NEEDS OWNER/INFRA | audit f611b46: PARTIAL; re-checked: Per-user scoping, lockout, headers (P0). MFA applies only to a hosted server, which stays off by owner decision (DEC-02) |
| AUD-S08 | Accessibility, avatars, persistence | NEEDS OWNER/INFRA | audit f611b46: PARTIAL; re-checked: Automated checks report 0 findings on every screen; a person-run keyboard and screen-reader test is needed (P6-10) |
| AUD-S09 | Release readiness | NEEDS OWNER/INFRA | audit f611b46: PARTIAL; re-checked: Reproducible build and version stamp; live deployment verification needs the owner's authorization (P6-11) |
| AUD-A01-live | Live GitHub Pages site version | NEEDS OWNER/INFRA | audit status BLOCKED (f611b46); later repairs in DEF rows |
| DEF-20 | Live site publishes main 8 commits behind | NEEDS OWNER/INFRA | - browser p0-ui: 'Build <commit> · <date>' shown; dist/version.json |

CONTAINED = replaced or made unnecessary by a later repair (see each row). NEEDS OWNER/INFRA = what remains needs the owner's decision or infrastructure this edition does not have (a server, a messaging provider, real statements, a person-run accessibility test, an authorized deployment).
