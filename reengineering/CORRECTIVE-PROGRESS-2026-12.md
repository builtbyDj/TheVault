# Corrective engineering: progress and phase gates

Plan: `reengineering/SYSTEM-DIAGNOSIS-2026-12-06.md`, sections 7 and 8. Phases A–H were approved on 2026-12-07.

Standing conditions:
- Branch only. Nothing is deployed.
- Requirement 8 stays open.
- No new features.
- External AI stays off.
- Synthetic data only. No owner data is committed or used to tune behaviour.

Each phase records the following:
- what changed;
- the checks run, with their real results;
- which findings in the register it closes;
- what it deliberately leaves to later phases.

A finding is marked **Fixed (phase)** only when a test that fails without the change now passes.

---

## Phase A. Contract and guards

### What changed

**One figure contract (`src/figure.js`).**
- Every money figure that crosses an engine boundary has a status. In order, the statuses are: held, unknown, estimated, calculated, verified.
- Held and unknown figures carry no number. A derived figure takes the weakest status of its inputs.
- `violations()` walks any API response and reports a number attached to a held or unknown figure.
- Hold reasons are plain words. No internal code reaches the screen.

**Debts that are seen but not on file are a new integrity condition (`src/integrity.js`, `DEBTS_INCOMPLETE`).**
- It is raised in two cases:
  - a card or loan statement is uploaded but not filed;
  - a cash account pays a lender that matches no debt on file.
- It suspends free-to-spend, margins, projections and recommendations.
- It is decided from the documents and the ledger, never from one person's lenders.

**The picture (`src/picture.js`).**
- Debt minimums are unknown, not $0, while debts are incomplete or any minimum is missing.
- While held, the margin has no monthly value and no low or high range. It carries the plain reason.
- `debtState` says one of the following:
  - incomplete;
  - on file;
  - none seen in your statements;
  - unknown.
- Each waiting document becomes a question.
- Months covered come from statement periods (a month counts at 25 or more covered days). It no longer depends on having 10 rows in a month.
- A `figures` block publishes income, obligations, flexible spending, margin, cash and debt minimums under the contract.

**Evidence Center (`src/evidence.js`).**
- The margin, the card spending and the payoff date are held or unknown, with no number.
- The minimums wording follows what is actually known.

**Engines and API (`src/transform.js`, `src/server.js`).** The projection and the allocation refuse to compute while what is left each month is held or unknown:
- they return `held: true`, the reason, no rows, and no extra amounts;
- the dashboard carries `surplusWhy`.

The refusal is enforced in the engine. The screen does not decide it.

**Unknown savings are not $0.**
- `savedKnown` is carried in the engine context.
- In the baseline, savings and emergency months are null when savings were never entered and no savings statement is filed.
- Learn, the Coach and the move and business answers say the savings are not on file. They do not say "$0.00 saved".

**Apply marks the document reviewed (`/api/extract/apply` with `docId`).** A statement filed through the review form no longer looks as if it is still waiting.

**Screens (`public/index.html`).**
- What if: when what is left each month is held, the screen says so with the reason and shows no projection.
- The Savings tile says "not on file".
- The design is unchanged.

### Architectural enforcement added

**`test/contract.test.js` runs through the real API.**
- It uses synthetic customers built with a fixed-column statement generator (`test/system/customers.js`):
  - a P2P-heavy earner with three cards waiting;
  - a saver with no debt;
  - a person paying a loan with no statement.
- A crawler (`test/system/harness.js`) discovers every GET route from the source, so new routes are covered automatically. It also calls the Coach questions, the ripple preview and the projection. It reaches at least 60 sources per customer.
- It asserts no contract violation in four states, plus tests A-1 to A-5 for the findings.

**`test/architecture.test.js` with `test/architecture-baseline.json` is a ratchet.**
- It counts direct reads of the following, in every file outside the allow-lists:
  - profile pay and income;
  - duplicated derivations (pay schedule, income profile, cash flow, financing totals, category totals, obligation detection);
  - income sums;
  - debt-presence shortcuts.
- Counts may only fall. A new bypass fails the build, and so does a change to an allow-list.
- Baseline: 90, 4, 5 and 3. The target is 0 at the Phase D gate.

### Checks run

| Check | Result |
|---|---|
| `npm test` (all suites) | 506 of 506 pass, 0 fail |
| `node --test test/contract.test.js` | 8 of 8 pass |
| `node --test test/architecture.test.js` | 3 of 3 pass; counts unchanged from baseline |
| `npm run build:web` | built, 67 files |
| Browser check `reengineering/evidence/scripts/phase-a-ui.js`, website build served locally | 7 of 7 checks; 0 page errors; 0 outside requests |
| The same check on the single-file edition `dist/the-vault.html` | 7 of 7 checks; 0 page errors; 0 outside requests |

How the browser check works:
- It creates a vault and uploads the P2P customer's seven synthetic documents through the real upload screen.
- It then reads the picture, Future, What if and the Evidence Center.
- Screenshots: `reengineering/evidence/screenshots/phase-a/`.
- Outputs: `reengineering/evidence/out/phase-a-hosted.json` and `phase-a-single.json`.

Before the API change, the first full run failed 12 existing tests. A loan statement filed through the review form still looked as if it were waiting. That was fixed at the source: the apply step marks the document reviewed, and a debt's source document counts as used. The tests were not loosened.

### Findings closed

| # | Finding | Proof |
|---|---|---|
| 5 | Margin number shown while held | A-1, T1 crawl, browser check |
| 6 | What if "$0.00/month available" while held | A-4, browser check |
| 12 | Coach Learn "You have $0.00 saved" | A-5 |
| 24 | Future concludes "no surplus" while held | A-4, browser check |
| 50 | "Minimums are in your obligations" while minimums are $0 | A-1 |
| 54 | Margin formula mentions a range that is not shown | A-1 (no low or high while held) |
| 11 (part) | Card purchases, obligations and debt-free date shown as $0 | A-1 (card spending, obligations, minimums, payoff date unknown) |

### Left for later phases, on purpose

- **#11, rest (interest on unknown debts): Phase E.**
- **#13, shortage dated today from an old balance: Phase G (dates).**
- **#26, achievements awarded on day 1: Phase E.** They are still awarded inside the dashboard.
- **Lender payments are not all classified as debt payments: Phase C.** Only one of four synthetic lender payments was categorised. The A-1 assertion asks for at least one until then.
- **Savings fallback in other engines: Phases D and E.** About 25 other places in the engines still read savings with a 0 fallback, among them goals, DNA, Payday and ripple. Phase D moves them onto the picture.
- **Provider-specific rules: Phase C.** Examples are the car-loan rule in `parse.js` and the "unclassified" wallet category.
- **Wording: Phase G.** The held message repeats "held" ("held. Held: ...").

### Gate

The contract test is green for every synthetic customer and partial state, in both builds.

**Phase A gate: passed.**

Requirement 8 is not complete. Nothing is deployed.
