# AI Coach review (for the owner, before any decision on external AI)

> **Update, 2026-11-29:** findings F1 to F3 were repaired, and F4 is improved, under the owner's corrective authorization. See `phase5/COACH-REPAIR-REPORT.md`. The proposed external AI design is in `phase5/AI-ARCHITECTURE-PROPOSAL.md`. The review below is kept as it was written.

Prepared 2026-11-29. **Nothing was changed in the coach for this review, and external AI stays off.** Evidence was produced on a synthetic profile:
- `phase5/evidence/out/coach-review.json`, from `phase5/evidence/scripts/coach-review.js`
- browser screenshots in `phase5/evidence/screenshots/review-*.png`, from `coach-review-ui.js`
- automated tests in `test/phase5.test.js`

## 1. Why live external AI coaching is disabled

- `src/server.js:9` sets `const AI_ENABLED = false`. With it false, `aiKey()` returns no key (`src/server.js:298`), so no code path can call a model.
- Owner decisions DEC-03 and DEC-11 keep it off until you review this report and authorize it.
- What remains before AI could be turned on responsibly is listed in sections 9 and 13.

## 2. What the Coach can and cannot do without external AI

**It can** answer from the app's own calculators:
- what is due
- whether a price fits safe to spend
- moving to a given rent
- goal status
- which card to pay first
- a debt-free date
- how a system works
- saving to and recalling memory
- tax and legal referral
- an extra-money split
- retirement match
- credit utilization
- "how am I doing", with six perspectives

Every answer comes from the tools or the original coach engine.

**It cannot:**
- understand questions outside the phrasings it recognizes. Routing is pattern-based (`src/coach2.js:63` `route`, `src/learn.js:81` `intentOf`); anything else gets "I can't answer that one" plus the next best move.
- handle a question that combines several decisions.
- answer about a topic it has no engine for, such as crypto or general investing questions.
- hold a free-form conversation.

Problems found in this review (screenshots `review-2-followup.png` and `review-3-complex.png`):

| Finding | What happened | Severity |
|---|---|---|
| F1 complex question | "I got a $300 a month raise and want to move to a $1,400 apartment, can I do it and still pay off my Visa by next year?" was answered as a move with **$300 as the rent**. The validator flagged it ("$300.00 is not Rent's figure"), but for the coach's own answers a failed check is only recorded, and the answer is still shown | High - a wrong number is shown |
| F2 follow-up | "When will that card be paid off?" resolved "that card" to Store card correctly, but the answer gave the overall debt-free date, not that card's | Medium |
| F3 memory layer | "I never want to cut my gym membership" was proposed as *context* instead of *preference* | Low |
| F4 coverage | Questions outside the known phrasings get a generic reply (crypto, the injection attempt) - safe, but not helpful | Low |

Proposed fixes (not made, awaiting your go-ahead):
- **F1:** treat a failed check on any answer like a failed model answer. The coach says it cannot answer reliably and opens the simulator. Pull amounts by their role (rent, raise), not by position.
- **F2:** answer per-card payoff dates from the debt engine.
- **F3:** classify "never want to" and similar phrasings as preferences.

## 3. Supported AI model providers

- **Anthropic only.** One function, `askClaude` (`src/server.js:14-24`), calls the Anthropic Messages API.
- The model is set by the `MODEL` constant (`src/server.js:7`). It can be overridden with the `VAULT_MODEL` environment variable in the server edition.
- No other provider is implemented.

## 4. How the Coach reaches your financial information

Through 13 read-only tools (`src/phase5.js:17-33`):
- snapshot
- missing
- forecast
- safe to spend
- afford
- debt comparison
- loan quote
- scenario
- goals
- calendar
- credit
- education
- memory

Each call is recorded with an evidence ID (tool and data version), and at most 8 calls are made per question (`src/phase5.js:32-33`). The original coach engine reads the same data through `xCtx` (`src/server.js:255`). Nothing writes. "Remember that…" only proposes, and saving happens when you tap Save (`src/phase5.js:51`).

## 5. Complex, naturally worded questions

**Partly.**
- **Works:** single-topic questions in everyday wording, for example "Can I afford $120 for concert tickets this weekend?" and "What's due this week?".
- **Fails:** multi-part questions (F1). Without a language model, the coach does not parse open-ended language.

## 6. Follow-ups and previous conversations

- **Yes, within limits.** The last 50 questions are kept (`coach_turns`). "That card", "it" and "that one" resolve to the item named in the last answer. If several match, the coach asks which one. "No, I meant X" re-asks the question for X (`src/coach2.js:52` `resolveRefs`; tests `phase5.test.js` C-T07; screenshot `review-2-followup.png`).
- **Limits:** only the immediately previous answer is used for references (F2 shows the answer can still be too general). Earlier conversations are not summarized.

## 7. How it uses each system

| System | Used by the coach? | How |
|---|---|---|
| Financial DNA | **No** | The coach does not read the DNA assessment, profiles or root cause. Only "how does Financial DNA work" is explained. This is a gap |
| Financial Memory | Yes | Saves on confirmation; "what did I decide" lists commitments, decisions and preferences |
| Goal Architect | Yes | `goals` tool; goal status and per-month amounts |
| Life Simulator | Partly | `scenario` tool for moves with a stated rent; other decision types are sent to the simulator screen |
| Debt information | Yes | Payoff order and debt-free date (original engine), `debt_compare` for perspectives |
| Payday plans | Indirectly | Paydays come through the calendar, the next-paycheck shortfall through the safety policy, and the next best move through the original engine. There is no "what is in my next paycheck plan" answer |

## 8. Deterministic engines vs AI

**Every calculation is deterministic code. No AI performs any calculation.** That covers:
- forecast and safe to spend (`src/forecast.js`)
- payday plans (`src/payday.js`)
- debt (`src/debt.js`, `src/loans.js`)
- scenarios (`src/scenarios.js`)
- goals (`architect`)
- calendar (`src/lifecal.js`)
- credit (`src/credit.js`)
- outcomes (`src/outcomes.js`)

If AI were enabled, it would only reword an answer the calculators already produced (`src/phase5.js:82-85`). It never computes a figure.

## 9. Audit safeguards: implemented, and tested by whom

Implemented and covered by this project's own automated tests (`test/phase5.test.js`, C-T01 to C-T12 plus validator cases):

| Safeguard | Where |
|---|---|
| tool-backed answers | `src/phase5.js:17` |
| output validation (unverified numbers, dates, units, wrong entity, inconsistent totals, guarantees, money-moving claims, injection) | `src/coach2.js:11-49` |
| consent before any model use | `src/phase5.js:82-83, 94` |
| disclosure | `src/phase5.js:110` |
| account-number masking | `src/intel.js:9` |
| timeout and hourly limit | `src/server.js:14-24` |
| shared safety policy (shortfall first, stale data) | `src/safety.js:28` |
| tax and legal referral | (specialist) |

**Not independently tested.** No outside party has reviewed or tested these safeguards. The live model path has only been exercised with a local stub. F1 shows a gap: validation does not block the coach's own answers.

## 10. When an AI answer contains fabricated calculations or unsupported recommendations

The model's text is checked against the tools' results (`src/phase5.js:85` calls `validate`). If any check fails, the text is **withheld**. The calculators' answer is shown with the note "An AI answer was withheld because it contained figures or claims I could not verify".

Demonstrated with a stub model (`coach-review.json`, `stubModel`):
- "Your Visa will be gone by 2027-01 if you pay $4,812 now. Guaranteed." was withheld.
- "I have moved $70 to Visa for you." was withheld.
- Without consent, the stub is never called (`stubWithoutConsent`).

## 11. What would be sent externally if AI were enabled

From `src/phase5.js:83-84`:
- the question you typed
- the names of the tools used
- the results those tools returned for the question, which can include debt, bill and account names, balances, amounts and dates
- the six perspectives for big-picture questions

Before sending, runs of 9 or more digits (account numbers) are masked to the last 4 (`src/intel.js:9`).

Never sent: documents, statements, transactions in bulk, your password, or the key itself in the message body.

Note: the older Council route (`src/server.js:735`) would send a summary (income, cash flow, essentials, emergency fund, payoff, debts with balances and APRs) when a key exists. That route is unreachable while AI is off. If AI is turned on, it should be routed through the same validation, or removed.

## 12. What enabling AI would require

- **An Anthropic API key.** In this browser edition the key would be stored in your encrypted profile (`src/server.js:912`; never included in backups, `src/server.js:1003`). The browser would call the API directly using the `anthropic-dangerous-direct-browser-access` header (`src/server.js:18`). That puts your key in the browser and does not meet P5-05's "server-side keys".
- **A small backend proxy** holding the key would be needed to meet that requirement. That is new infrastructure; the server edition stays off (DEC-02).
- **A code change** to set `AI_ENABLED = true` and show the key and consent controls.
- **Fixes F1-F3**, recommended first.

## 13. What works offline

Everything except external AI:
- the calculators, the coach, document reading (PDF, CSV, screenshots, all on the device)
- the calendar, reminders, backups

The app installs itself for offline use after the first visit (`dist/sw.js`); it was tested by reloading with the network off.

## 14. Has live AI been tested with a real model?

**No.** Every AI-path test used a local stub function (`test/phase5.test.js` P5-05; `coach-review.json`). No API key exists in this project, and no real model has ever been called. A consented live test with a synthetic profile, reporting latency and cost, is part of the owner's authorization step (P5-05).
