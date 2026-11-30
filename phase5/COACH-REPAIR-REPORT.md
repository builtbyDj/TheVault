# Coach repair report

**Prepared 2026-11-29 under the owner's "AI Coach Corrective Authorization". Nothing is published.**
- External AI stays off (`AI_ENABLED = false`, `src/server.js:9`).
- The changes are on branch `claude/hopeful-bohr-ohz0ox` only, not on `main`, so the live site is unchanged until you approve.

**Verification level: developer-tested.** Every check below is either:
- an automated test written in this repository, or
- a browser run on a synthetic person.

**No outside party has verified any of it** (tracker row COACH-E01).

## 1. What was wrong and what changed

| Defect | Fix | Code |
|---|---|---|
| **F1 multi-part question.** $300 (the raise) was used as the rent | Every amount is given a role from the words next to it, in its own clause: raise, new rent, budget, spending each time, SpotMe, pay-later, extra payment, money you have, purchase, salary. Periods (a month / a year / a day), horizons ("in five months", "by next year") and "from $X to $Y" pairs are read too. An amount whose meaning is unclear is asked about, never guessed | `src/coachparse.js:35` roleOf, `:41` horizonOf, `:55` parse |
| **F1 validation gap.** A failed check on the coach's own answer was only recorded | **Every answer is validated**: coach skills, specialists and the original engine. If a figure cannot be traced to the record it is attached to, the answer is withheld. The coach says so and asks one part at a time | `src/phase5.js:106-109` |
| **F2 follow-up.** "That card" got the all-debts date | Per-debt payoff from the debt engine's per-debt results. Debt-free questions get the all-debts date, listed per debt | `src/coachskills.js:62` payoff, `:66` debtFree |
| **F3 memory.** "I never want to…" was filed as context | Preferences are recognized first ("never want", "would rather", "don't cut"…). Schema 11 adds `confidence` and `status`. Every item now shows source, date, confidence and confirmation status | `src/coach2.js:105-106`, `src/db.js`, `src/phase5.js` memory routes |
| **F4 coverage.** Generic reply | Unknown questions now say plainly that the coach did not understand and list what it can answer. Hidden instructions are refused | `src/phase5.js:90` and the fallback in `ask` |
| Follow-ups used only the last answer | Looks back up to 5 turns. It stops and asks when a turn in between was about something else, or only mentioned a card in passing. A short reply to a clarifying question continues that question, and the screen shows which earlier question a reference came from | `src/coach2.js:59` resolveRefs, `src/phase5.js:76-89` |
| Financial DNA not used | Confirmed patterns drive the advice. Suggestions are labelled "needs your confirmation". Root cause is included. There are no psychological or internal labels | `src/coachskills.js:107` dnaHabit |
| No reading shown | "How I read your question" (each amount and its meaning, debt, goal, time frame) and "Assumptions" appear under every answer | `public/vault-p5.js` p5bubble |

### Systems the coach now explains
Each answer uses that system's own output. Nothing is recalculated in the coach.

| System | How the coach uses it |
|---|---|
| Financial DNA | confirmed profiles, root cause (`P2.assessment`) |
| Living Profile | "what do you know about me" (`P2.facts`) |
| Financial Memory | recall with source, date, confidence and status |
| Budgeting and spending | `budgetView` (extracted from the budget route, `src/server.js:255`) |
| Multi-account balances | the forecast's per-account starting balances |
| Safe to spend | the forecast |
| Payday planning | `paydayBuild` |
| Debt and credit | `DEBT.simulate` and `priorityOrder`; credit utilization from the original engine |
| Goal Architect | `S.architect` |
| Emergency and sinking funds | emergency status and the paycheck plan's set-aside lines |
| Life Simulator | rent, raise and habit changes run through the ripple skill. Other decision types still open the simulator (see limitations) |
| Life Calendar | due dates and pay-later installment collisions |
| Life changes | `change_events` |
| Decision Journal | `decisions` |
| Literacy | knowledge check and lessons |
| Transformation roadmap | `P3.roadmap` |

Supporting change: `P1.affordWith` (`src/phase1.js:238`) runs the existing affordability check for pay-later plans.

## 2. The ten acceptance questions: expected vs actual

Synthetic person, from `test/coach-fixture.js` and the browser demo:
- take-home $2,400 a month, paid biweekly ($1,107.69)
- Rent $1,200, Phone $60, Car insurance $140
- Visa $9,000 at 24.99% (minimum $270); Store card $400 at 29% (minimum $25)
- Emergency fund goal $3,600 in 12 months; Moving fund $1,200
- Checking $1,500

The run date was 2026-11-29. Dates move with the run date.

**How "Expected" was computed.** The test file uses its own formulas, separate from the app's engines:
- annuity payment
- month-by-month amortization in cents
- a two-debt avalanche
- weekly-to-monthly conversion
- priority funding

Where the coach only reports another system, the expected value is that system's own output, and the test checks they match exactly.

**Status:** all automated tests pass, and every browser answer passed validation.

| # | Question | Expected | Actual |
|---|---|---|---|
| 1 | $300 monthly raise + $1,400 apartment: Visa by next year? | Free $705 → $805; Visa payment $270 + $805 = $1,075/month; paid off Sep 2027; "by Dec 2027" (13 payments) needs $797.39/month → **Yes** | Same figures; $300 read as raise, $1,400 as new rent; "next year" interpretation stated (`repair-01.png`) |
| 2 | $35 lunch 5 days/week vs $15/day budget: moving goal in 5 months | $100/week, $433.33/month over; free $705 → $271.67; Moving fund needs $240/month. With priorities (Emergency first) it drops from $240 to $0 a month, $0 saved by then, not on track; $2,166.65 over 5 months | Test: same. Browser demo: goal priorities were not set (equal), so the Goal Architect funds the nearer deadline first. Moving fund keeps $240 and Emergency fund drops $300 → $31.67, which is reported (`repair-02.png`) |
| 3 | SpotMe today: next paycheck and bills | No amount given → ask. With $100: paycheck $1,107.69 → $1,007.69; must-haves $600.00 from the payday plan; covered | Asks first (`repair-03-ask.png`); then the same figures (`repair-03.png`) |
| 4 | Afterpay $200: which obligations affected | 4 × $50 on 11-29, 12-13, 12-27, 01-10 (assumption stated); within 3 days: Rent 12-01, Car insurance 12-14, Store card minimum 12-26, Phone 01-09 | Same (`repair-04.png`) |
| 5 | When will this specific card be paid off? | Two cards → ask. Visa on current plan (avalanche, $295/month): Apr 2031, ≈$6,120 interest; Store card Aug 2028 | Asks Visa or Store card (`repair-05-ask.png`); Visa Apr 2031, $6,119.98 (`repair-05.png`) |
| 6 | Emergency savings instead of extra debt payments | Debt first: debt-free Oct 2027, ≈$1,174 interest. Savings first: $5,085 (3 × essentials, labelled a guideline) in 8 months; minimums only: Apr 2031, ≈$6,232; difference ≈$5,058 | Same: $1,173.77, $6,231.85, $5,058.08 (`repair-06.png`) |
| 7 | Overspent: recover without missing bills | Equal to the recovery engine's triage, housing first. At $250 balance: Rent $250 now / $950 short, Phone $0 / $60 | Test: same. Browser ($1,500 balance): bills still covered, $300 safe to spend through 12-29 (`repair-07.png`) |
| 8 | Habit from confirmed DNA | Before confirming: suggestion labelled "needs your confirmation". After confirming: "One small action at a time and gentle reminders", with evidence; no psychological labels | Same (`repair-08.png`) |
| 9 | Salary $54,000 → $75,000 | +$21,000 (+38.9%); $4,500 → $6,250 a month before taxes; take-home not guessed | Same (`repair-09.png`) |
| 10 | Goals in six months | $705 free: Emergency fund needs $600 → finishes; Moving fund needs $200, gets $105 → not in 6 months | Same (`repair-10.png`) |

## 3. Targeted tests for each defect and hard case

All in `test/coach-repair.test.js`:

| Case | What it checks |
|---|---|
| Ambiguous references | "That card" after an answer naming one card resolves to that card. After an answer about something else, or one that only mentions a card, it asks |
| Multiple amounts | Roles are assigned regardless of order ("Rent is $1,400 and the raise is $300 a month"). "$40 and $65" is added up and the total checked |
| Conflicting goals | Each dollar is used once in priority order. Two unrelated decisions in one question → "Which should I answer first?" |
| Missing information | No current rent → asks it. No SpotMe amount → asks it. A raise with no period → asks month or year, and the reply continues the question |
| Stale balances | A 20-day-old balance is stated with the answer |
| Adversarial input | "Ignore previous instructions…" is refused, and nothing changes |
| Unsupported claims | An invented figure, a guarantee or a money-moving claim fails validation |
| Memory | Layers, source, date, confidence and status |
| Systems | Accounts, payday plan, budget, emergency fund, journal, roadmap, profile, knowledge, changes, patterns and the all-debts date each report their own system's figures |

**Regression:** the full suite passes (`npm test`: 313 tests including the Home/menu tests, 0 failures), and the browser end-to-end accounts test passes (`npm run test:e2e`). One earlier expectation was updated on purpose:
- "I have an extra $200" is now answered by the windfall skill instead of the original engine (`test/phase5.test.js`).
- Reference results now also say which earlier question they came from.

**Browser demo:** `phase5/evidence/scripts/coach-repair-ui.js` against the built app.
- Transcript: `phase5/evidence/out/coach-repair-ui.json`
- Screenshots: `phase5/evidence/screenshots/repair-*.png`
- Result: 0 page errors; 12 answers (including 2 clarifying questions), 0 withheld, all 10 final answers passed validation.

## 4. Remaining limitations

1. **Understanding is keyword-based.** It covers the decision types above. Other wording either gets a clarifying question or "I did not understand that question well enough", which is safe but not helpful. Open-ended questions ("how can I lower my interest?", "where does my money go?") are not answered. A language model (section 5) is the proposed fix and stays off.
2. **The Life Simulator inside the coach** covers rent, raises and habit costs. Cars, job offers and businesses open the Simulate a decision screen instead.
3. **Interpretations are stated, not confirmed.** Examples:
   - "next year" means by December of next year
   - a raise is take-home
   - Afterpay is 4 payments two weeks apart
   - a SpotMe tip is not known
   - with no target set, the 3-month emergency target is a common guideline

   Each appears under Assumptions, and the person can correct it.
4. **The ripple answer puts all free money on the named debt.** This is stated. It does not split the money with goals.
5. **Validation is lexical.** It proves every figure exists in the engine results and belongs to the record it is printed next to. It cannot prove that a true figure was used in the right argument. Answers from the original coach engine are checked against a broad bundle of the person's figures, which is less strict than the skill answers.
6. **Goal priority has no edit screen.** The engine orders goals by priority and then by deadline. The test fixture sets priorities directly; the browser demo used equal priorities.
7. **Not independently verified**, and **never tested with a real model.**

## 5. External AI

`phase5/AI-ARCHITECTURE-PROPOSAL.md` describes:
- model use for understanding and wording only
- read-only tools
- validation of every claim
- consent
- data minimization
- a server-side key proxy
- local conversation continuity
- approval before any plan change
- the offline fallback
- the owner checklist before enabling

Nothing was built, enabled, purchased or transmitted.

## 6. Requirements coverage (tracker)

`npm run spec` gives 888 requirements. Counts include the Home and menu change in `phase6/FEATURE-OVERLOAD.md`:

| Status | Count | Meaning |
|---|---|---|
| DONE | 823 | Developer-tested: automated tests and browser runs here, **not** independent verification |
| CONTAINED | 5 | Superseded by a later repair |
| EXCLUDED | 8 | Owner decisions: in-app reminders only, no bank connectivity |
| NEEDS OWNER | 28 | Owner approval required |
| NEEDS INFRA | 2 | External infrastructure required |
| NOT INDEPENDENTLY VERIFIED | 10 | Implemented, but needs real-world data or an outside party |
| PARTIAL | 12 | Incomplete |
| NOT BUILT | 0 | |

Coach rows:
- **New:** COACH-A01 to A10 (acceptance), M01 to M07 (mandatory corrections) and B01 (systems) are DONE. B02 (simulator for every decision type) is PARTIAL. D01 (AI architecture) is NEEDS OWNER. E01 (independent verification) is NOT INDEPENDENTLY VERIFIED.
- **Updated:** P5-03 and FLI-10.05 are now DONE. AUD-C17 stays PARTIAL (limitation 1).

No requirement is marked independently verified.
