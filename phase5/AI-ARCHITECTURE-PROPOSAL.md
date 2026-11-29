# Proposed external AI architecture for the Coach

**Status: a proposal only.** Nothing in this document is built or turned on.
- `AI_ENABLED` stays `false` (`src/server.js:9`).
- No paid service, server, key or data transfer has been created.
- Each item marked **Owner decision** needs your explicit approval before any work starts.

## 1. What changes, and what does not

Today the Coach answers in four steps:
1. It parses each question (`src/coachparse.js`).
2. It answers with deterministic skills built on the app's engines (`src/coachskills.js`).
3. It validates every answer (`src/coach2.js` `validate`, called from `src/phase5.js` `ask`).
4. It withholds any answer that fails the check.

A language model would be added in **two narrow places only**:

| Model job | Why it helps | What it never does |
|---|---|---|
| **Understanding** (natural language → a structured request) | Handles open-ended wording the keyword parser misses (review finding F4) and splits complex multi-part questions | It never sees the answer's numbers before the engines produce them, and never decides an amount's meaning without showing its reading |
| **Wording** (engine results → plain explanation) | Friendlier, more conversational explanations | It never computes, rounds, estimates or adds a figure. Its text goes through the same validator, and the deterministic answer is shown if it fails |

All calculations stay in the engines: forecast, payday, debt, loans, scenarios, Goal Architect, DNA, recovery and calendar.

## 2. Request flow

1. **Consent check (local).** Is external AI enabled for this profile? Is consent logged for this feature and scope (`consent_log`)? If not, the deterministic coach answers. This is the default.
2. **Understanding call (model).** The model receives:
   - the question
   - the names of the person's debts, goals and bills
   - the list of skills and their argument schemas

   No balances and no amounts beyond what the person typed.

   It returns JSON of the form `{intents[], amounts[{value, role, period}], debts[], goals[], horizon, unclear[]}`.
3. **Local check of the reading.** The JSON is checked against a schema:
   - every amount must appear in the question
   - every name must exist in the person's records

   Anything in `unclear[]`, or anything that fails the check, becomes a clarifying question. "How I read your question" shows the reading.
4. **Tools (local, read-only).** The same skills and allowlisted tools run against the engines. At most 8 calls per question, each recorded with an evidence ID (tool and data version).
5. **Wording call (model, optional).** The model receives only the tool results the answer needs, after data minimization (section 4), plus the instruction "use only these figures".
6. **Validation (local).** Every amount, percentage and date in the model's text must appear in the tool results and belong to the record it is attached to. The text must also contain no:
   - guarantees
   - claims of having moved money
   - injection echoes

   If any check fails, the model text is withheld and the deterministic answer is shown with a note. This is already built (`src/phase5.js`).
7. **Answer (local).** The answer is shown with:
   - its evidence
   - its assumptions
   - the reading of the question
   - any proposed change

## 3. Read-only by default; approval before any plan change

- The model can call **read-only tools only**. The allowlist is in code. A tool that writes cannot be named or called.
- Anything that would change a plan becomes a proposal card that the person approves on the relevant screen. That includes:
  - a budget
  - a goal
  - a payment order
  - a memory item

  It is the same review path as today, for example "Save to my memory" and plan approval.
- The coach never moves money, never contacts a bank (DEC-10) and never sends outside notifications (DEC-09).

## 4. Data minimization (what would leave the device)

| Sent | Never sent |
|---|---|
| The question text | Statements, documents, screenshots or bulk transactions |
| For understanding: names of the person's debts, goals and bills | Account numbers (runs of 9 or more digits are masked to the last 4 and then removed) |
| For wording: only the tool results this answer used (for example one debt's balance, APR and payoff month) | Password, encryption keys, the API key in the message body |
| | The Living Profile, Financial Memory or DNA in bulk. Only the one confirmed item an answer relies on |

The disclosure screen (`/api/ai/disclosure`) would list exactly this, and each call would be logged locally with metadata only: feature, time and size, never the text.

## 5. Keys: server-side only

The current browser edition would have to keep a key in the browser. That **does not meet the requirement**, and the restrictions forbid it ("No production API keys stored in the browser").

**Proposed:** a minimal **proxy** that holds the key and forwards requests.
- No database, no logging of bodies, per-user rate limits, request size caps.
- The browser sends the minimized payload to the proxy, and the proxy calls the model provider.
- Authentication is a short-lived token per profile.
- Keys rotate on a schedule.

**Owner decision:** whether to build the proxy at all, and on what host. Hosting usually costs money, so this needs explicit approval. This document creates nothing.

## 6. Conversation continuity

- Kept on the device, as now: the last 50 turns in `coach_turns`, with:
  - the subject of each answer
  - things mentioned in passing
  - pending clarifying questions
- References ("that card") are resolved locally (`src/coach2.js` `resolveRefs`) before any model call, and the resolution is shown.
- The model would get, at most, the previous question and its structured reading, so it can interpret a follow-up. It would never get a transcript history.

## 7. Offline fallback

Everything works without the model, and that is the default:
- parsing, skills and validation
- memory and the calendar

If the proxy is unreachable or slow (timeout 15 seconds), or consent is missing, the deterministic coach answers and the screen says "Answered by the calculators (AI unavailable)".

## 8. Safety and quality gates before enabling (owner checklist)

1. The owner approves this design, the provider, the hosting and the cost ceiling.
2. The proxy is built with a security review: authentication, rate limits, no body logs.
3. Consent wording is reviewed (legal: DEC-08, GD-OTHER-03).
4. A consented live test on synthetic data only. It must report:
   - understanding accuracy on a fixed question set: the 10 acceptance questions plus at least 100 paraphrases
   - the rate at which the validator withholds answers
   - latency and cost per question
5. Independent testing of the validator and the proxy.
6. Only then, a code change to set `AI_ENABLED = true` behind a per-profile switch. Default: off.

## 9. What this proposal deliberately excludes

- No bank connectivity.
- No outside notifications.
- No model-run calculations.
- No automatic plan changes.
- No storage of conversations on a server.
- No training on user data.
