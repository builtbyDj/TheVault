# Feature overload: Home, menu and progressive tools

**Prepared 2026-11-30.** This follows Business Risk 1 ("Feature overload") and the owner's request: at most 3 actions on Home, the menu organized by need, tools shown progressively, and nothing removed.

- **Not published.** The change is on branch `claude/hopeful-bohr-ohz0ox` only.
- **Developer-tested, not independently verified.** Whether it actually feels less overwhelming needs usability testing with real people (RISK-1.07, an owner item).

## What changed (`public/vault-p7.js`, loaded last; no earlier code was deleted)

| Before | Now |
|---|---|
| Home held about 20 cards, including an action center (up to 6), reminders, quick questions, budget alerts, quests, setup steps and the transformation charts | **Home** shows:<br>- a greeting<br>- safe to spend<br>- **Your next 3 moves**<br>- **Tools for where you are** (up to 4 tool links, plus your path stage) |
| Each card ranked its own actions | Every next step is ranked in one list, most urgent first, with duplicates dropped. Sources: shortages, past-due items, uncovered bills, data gaps, document conflicts, the next best move, open questions, reminders, over-budget categories, waiting purchases and pending charges |
| Steps beyond the first few were scattered | **All your next steps** (`todo`) lists every step. Home links to it ("See all N next steps") |
| The former Home was the only view | **Full dashboard** (`dashboard`) renders the former Home exactly: quests, reminders, questions, budget check, the transformation, rings, debt chart, savings world, achievements, opportunities and the weekly briefing |
| The Me menu was a flat list of 43 items at the bottom of the page | The Me menu sits right under the profile header and starts with **For you now**. All 43 items follow, each once, in 8 groups by need (below). A new **All tools** screen shows the same menu |

The 8 menu groups:
1. Update my numbers
2. Day to day and payday
3. When money is short
4. Debt and credit
5. Big decisions and goals
6. Grow over time
7. Understand myself
8. Coach, privacy and help

## Progressive by situation (nothing is locked)

| Situation | Groups opened | Tools suggested first |
|---|---|---|
| No data yet | Update my numbers | Add a month, Plan & numbers, Payday |
| Money short (shortage, past due, or a monthly gap) | When money is short, Day to day | Recovery plan, Payday |
| Debts with a balance | Debt and credit | Debt |
| Goals, no shortage | Big decisions and goals | Goal Architect |
| No goals, no shortage | Big decisions and goals | Simulate a decision |
| Open questions | Update my numbers | Questions |
| Confirmed Financial DNA pattern | (no change) | That pattern's own tool (for example, Intentional Spending Journey → Can I afford it?) |

Closed groups show how many tools they hold and open with one tap. A tool that is not yet grouped would land in "Other tools", so it can never be dropped.

## Evidence

**Automated tests:** `test/focus.test.js`
- every menu item is placed in exactly one group, in three situations
- groups and suggestions follow the situation
- ranking and de-duplication of next steps
- a new person starts with their statements

**Full suite:** 313 tests, 0 failures. `npm run test:e2e` passes.

**Browser check:** `phase6/evidence/scripts/focus-ui.js`, with output in `phase6/evidence/out/focus-ui.json`. Two synthetic people were tested: one brand new, one with sample data.

| Check | Result |
|---|---|
| Home shows at most 3 action rows | Passed |
| No quests or reminder lists on Home | Passed |
| Menu keeps all 43 items, each exactly once | Passed |
| Full dashboard still renders the former Home | Passed |
| Page errors | 0 |

**Screenshots** (in `phase6/evidence/screenshots/`):
- `focus-home-new.png`
- `focus-home-sample.png`
- `focus-menu-new.png`
- `focus-menu-sample.png`

**Tracker updated** to DONE (developer-tested):
- RISK-1.01: progressive features
- RISK-1.02: dashboard personalized by DNA
- RISK-1.03: three actions on Home
- RISK-1.06: navigation by need
- RISK-1.08: advanced functionality preserved

**Still owner items:**
- RISK-1.07: usability testing with people new to managing money
- RISK-1.09: measuring onboarding and task completion (no analytics by design)

## Known limits

- The safe-to-spend card can repeat the top shortage as a status line. It is information, not a separate action.
- Goal priority still has no edit screen (see the coach report).
