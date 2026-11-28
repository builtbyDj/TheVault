# The Vault

An upload-first personal finance app with a game layer. No bank login and no money movement. Deterministic, tested engines do all the math. AI features are switched off (owner decision).

**New user? Read [START-HERE.md](START-HERE.md).**

## Two editions, one codebase

| | Computer (server) edition - **switched off** | Browser edition |
|---|---|---|
| Run | `npm start` refuses to start: it keeps records unencrypted. `VAULT_ALLOW_PLAINTEXT_SERVER=1 npm start` exists only to move old data out | `npm run build:web` → `dist/` (GitHub Pages) and `dist/the-vault.html` (single file, opens from disk) |
| Engine | `src/server.js` on Node 22.5+ (`node:sqlite`) | the same `src/server.js` bundled into the page, on sql.js |
| Storage | `vault.sqlite`; uploaded documents AES-256-GCM encrypted | one SQLite database per person, **fully encrypted** (AES-GCM, PBKDF2-SHA256 310k) in IndexedDB |
| PDFs | `pdftotext` (poppler) | pdf.js, rebuilt into the same column layout |
| Screenshots | OCR in the page (CDN) | OCR in the page (self-hosted, offline) |
| Runtime deps | none | built with esbuild |

`web/local.js` routes `fetch('/api/...')` to the in-page server, so `public/` (the UI) is identical in both editions.

## Commands

    npm test            # 196 tests: engines, any-bank statements, CSV, card statements, API, isolation, encryption, game layer, import/export, Phase 0 repairs
    node scripts/start-local.js   # builds if needed, then serves the encrypted browser edition at http://127.0.0.1:8080 (what start.command / start.bat run)
    npm run seed        # demo login demo@vault.local / vault-demo-1234 (synthetic data)
    npm ci && npm run build:web && npm run serve:web   # browser edition at http://127.0.0.1:8080
    npm run fixtures    # regenerate the synthetic statements in fixtures/

`.github/workflows/pages.yml` runs the tests on every push and publishes `dist/` to GitHub Pages from `main`. One-time setup: Settings > Pages > Source: GitHub Actions.

## Layout

| Path | What |
|---|---|
| `src/engine.js debt.js payday.js intel.js transform.js learn.js` | Money engines (cash flow, payoff strategies, paycheck waterfall, pivots, projections, lessons/quiz/coach) |
| `src/game.js` | Game layer: XP/levels, keys, streak shields, quests, debt bosses, weather, MRI, life simulator, avatar catalog, capsules, monthly recap. Pure functions. |
| `src/brain.js` | Unified profile with provenance (verified / estimated / missing) |
| `src/statement.js parse.js csv.js extract.js` | Any-bank statements (sections, columns, running balances, explicit signs; reconciled to the statement's balances), exact Chime parser, CSV with manual column map, card statement / paystub extraction (every value must appear in the source) |
| `src/server.js` | API, auth, XP hooks, export/import, sample data |
| `src/sample.js` | Made-up statements for the demo and tests |
| `public/` | UI: `index.html` (core screens), `vault-ui.js` (picker, Me hub, studio, bosses, weather, MRI, life sim, budgets, backup), `avatar.js` (SVG avatars and bosses), `vault.css` |
| `web/` | Browser-edition runtime, Node shims, PDF reader |

## Privacy rules in code

- Real statements never go in git. `fixtures/` is synthetic; put your own in `private-fixtures/` (git-ignored) to run `test/private-fixtures.test.js` against them.
- AI is off (`AI_ENABLED=false` in `src/server.js`). If ever switched on: per-user keys are stored as `ai_key_secret` and never returned by `/api/state`, written to snapshots, or exported; calls are rate limited (20/hour) and time out after 30 seconds; statement extraction needs explicit consent.
- Never store or show full account numbers: last 4 only.
- Stored original files can be deleted (Me > Privacy) while the saved transactions stay.
- XP never rewards spending or borrowing; missing a week costs nothing; no random rewards.

Not financial, tax, legal or investment advice.
