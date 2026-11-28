# Phase 0 - updated coverage

Coverage here means **features and repairs that were checked**. It is not proof that anyone's finances improved. Status and evidence for each item are in `DEFECT-TRACEABILITY.csv`.

## 1. Audit defects

| Group | Total | Fixed | Fixed by switching the feature off | Owner-gated | Blocked |
|---|---|---|---|---|---|
| P1 (numbered list, §3 #1-20) | 20 | 17 | 2 (#10 AI output, #17 server plaintext) | 1 (#20 live site) | 0 |
| P2 (§3 #21-23) | 3 | 3 | - | - | - |
| P3 (§3 #24-27) | 4 | 4 | - | - | - |
| Plan extras (X1-X10) | 10 | 9 | - | - | 1 (X9 guide version 3 not supplied) |

Every fixed item has at least one regression test or browser check that fails on the audited code and passes here, except two:
- #20 is owner-gated. The version stamp is checked in the browser.
- X7 (secure headers) is checked with the served headers and by running both builds under the CSP with zero errors.

**Known limits left open (by design or for later phases):**
- Unknown interest method adds no interest; the app says so.
- Payoff projections use APR/12 for every debt (disclosed in the assumptions).
- A partly paid plan item already matched to one bank row will not match a second row; the arrears line covers the rest.
- Server-side encryption is not built, so server mode is off.
- AI output validation is not built, so AI is off.
- Multi-turn coach references are not built.
- Consent metadata logging is not built (nothing can be sent while AI is off).

## 2. Audit scenarios T01-T30

| | Audit (f611b46) | Phase 0 |
|---|---|---|
| PASS | 9 | 22 |
| PARTIAL | 11 | 5 (T12, T25, T26, T29, T30) |
| FAIL | 8 | 0 |
| NOT BUILT | 2 | 2 (T09 safe-to-spend, T15 refinance) |
| NOT APPLICABLE | 0 | 1 (T21: AI off; not counted as a pass) |

T24 passes for the two supported delivery modes only (single file and hosted). Server mode is disabled.

## 3. Young-adult problem list (68 rows)

**Phase 0 added no new features, so the problem coverage counts do not change.** It repaired defects inside features that already existed. This is the "F1 money-truth fixes" row of the earlier coverage plan, which said it "keeps the 14 honest".

| | Count | Share of 68 |
|---|---|---|
| Solved | 14 | 21% |
| Partial | 36 | 53% |
| Not built | 18 | 26% |

The 68 rows include the emergency-fund concept twice: "No financial cushion" in section 1 and "No emergency fund" in section 5. They are kept as two rows to match the source document, so the solved count is 13 distinct needs plus that repeat. No 90% claim is made from feature counts.

Rows whose evidence changed (the status did not):

| Problem | Status | Change in Phase 0 | Still needed |
|---|---|---|---|
| Living paycheck to paycheck | Partial | Paycheck no longer counted twice; cash on hand used; overdrafts kept negative | F2 safe-to-spend + dated forecast (Phase 1) |
| Credit card debt | Solved | The "needs fixes" note is removed: card statements form a liability ledger, payments are not spending, interest follows the lender's method, and deferred interest is modelled | - |
| Debt consolidation | Partial | The invented 25% APR is removed; the comparison asks for every term | F5 consolidation/refinance break-even (Phase 2) |
| Saving without specific goals | Partial | Buckets can be linked to a savings account and cannot exceed it | F13 goal architect (Phase 3) |
| Financial avoidance / budget abandonment | Partial | Plans can be approved and items ticked off; missed items carry forward instead of vanishing | F12 action calendar with reminders |

## 4. Headline features (21)

Counts are unchanged at 3 built, 11 partial and 7 not built.
- **#4 Personalized debt strategist:** Built, and the P1 fixes it needed are done (#7, #8, #9).
- **#14 Unified financial ledger:** still Partial. Checking, savings, debit-card aliases and credit-card statements are now in one ledger, and defects T04-T07 and T27 are fixed. Loans are not ledgered yet.
- **#6 Adaptive AI coach:** still Partial. The deterministic coach follows the shared safety policy, and AI is off.

## 5. Other inventories

- **98 audit questions:** not re-scored in Phase 0. The questions tied to defects are covered by the traceability file. The rest are unchanged from the audit: 19 verified end to end, 57 partial, 6 verified engine only, 13 not built, 1 implemented unverified, 1 blocked, 1 not applicable.
- **Original requirements (26):** no requirement was removed. All 31 pig avatars are still selectable (browser check: `pigsShown: 31`). The black and white theme is kept, with contrast fixed. The giving line, subscriptions, categories, accounts, import, payday, debt, future and coach screens are unchanged except for the repairs listed.
