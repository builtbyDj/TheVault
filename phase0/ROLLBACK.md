# Phase 0 - rollback instructions

Nothing in Phase 0 touches `main` or the live site. `main` still points where it did before Phase 0, and GitHub Pages still serves `main`. Rolling back only matters for the branch, or for a device that ran this branch's build.

## Commits

| Commit | What |
|---|---|
| `f611b46` | Audited baseline |
| `41b2d23` | First money-fix round (already on `main` with owner approval) |
| Phase 0 commit (the one that adds `phase0/`) | All Phase 0 repairs, tests, docs and evidence |

## Roll back the branch

```bash
git checkout claude/hopeful-bohr-ohz0ox
```

```bash
git revert --no-edit <phase-0-commit>
```

```bash
git push origin claude/hopeful-bohr-ohz0ox
```

`git revert` adds an undo commit and keeps history. Do not force-push.

## Data on a device that used this branch's build

The database changes are **additive**: new columns and new tables; no column was removed or renamed. In the browser edition an older build never opens the upgraded database at all (see "Rollback safety" below); it opens the untouched pre-upgrade copy.
- New columns: `accounts.balance_includes_pay / balance_at / alias_of`; `debts.balance_date / interest_method / promo_type / deferred_accrued`; `bills.frequency / due_month / due_day2 / due_date`; `goals.account_id`.
- New tables: `merges`, `baseline_history`, `plan_versions`, `plan_actions`.

What the older build does not see (it shows the pre-upgrade copy instead):
- Bill schedules other than monthly. Older code reads `due_day` only, so a yearly bill becomes monthly again.
- Approved plan versions and item states.
- Merge undo history and debit-card aliases.
- Card statement rows. They are in the upgraded slot only, so older code cannot misread them as spending (audit defect #5).

## Rollback safety (added in a9f92b9)

- **Data is stamped with schema version 4.** Any build from `a9f92b9` on refuses data stamped newer than it understands ("saved by a newer version"), instead of misreading it.
- **Browser edition:** upgraded data lives in its own slot. The pre-upgrade copy is left untouched, so rolling back to the live build `41b2d23` shows the data as it was before the upgrade, never upgraded data it would misread. Proven in `evidence/out/downgrade.json`.
- **Backups:** new backups are marked `export-v3`, and older builds refuse them. This build restores backups from every earlier version.

**Before rolling back:** download an encrypted backup (Me > Privacy).

**Limits:**
- While rolled back, new entries go into the old slot. Before upgrading again, download a backup from the older build and restore it after the upgrade.
- Profiles created on the newer build cannot be opened by older builds; they report a wrong password. The data is protected, not lost.

## Server mode

Phase 0 stops `npm start` from running the unencrypted server unless `VAULT_ALLOW_PLAINTEXT_SERVER=1` is set. Rolling back restores the old behaviour. The old `start.command` and `start.bat` open port 3000; the Phase 0 ones open the encrypted browser edition on port 8080.

## Check after a rollback

```bash
npm ci
```

```bash
npm test
```

```bash
npm run build:web
```

```bash
npm run test:e2e
```
