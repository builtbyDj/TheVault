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

The database changes are **additive**: new columns and new tables. No column was removed or renamed, so older code opens a Phase 0 database and simply ignores the new parts.
- New columns: `accounts.balance_includes_pay / balance_at / alias_of`; `debts.balance_date / interest_method / promo_type / deferred_accrued`; `bills.frequency / due_month / due_day2 / due_date`; `goals.account_id`.
- New tables: `merges`, `baseline_history`, `plan_versions`, `plan_actions`.

What is lost when going back:
- Bill schedules other than monthly. Older code reads `due_day` only, so a yearly bill becomes monthly again.
- Approved plan versions and item states.
- Merge undo history and debit-card aliases.
- Card statement rows stay in the database as transactions. Older code would count card payments as spending again (audit defect #5).

## Backups

- Phase 0 writes backup version **3**. Older builds accept it, because they did not check the version; unknown tables are skipped.
- Phase 0 restores version 2 and older backups (tested with backups from `bbae9b3` and `f611b46`).
- Phase 0 refuses backups from a *newer* version, and nothing is changed when it does.

**Before rolling back a device that holds real data:** Me > Privacy > Download encrypted backup.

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
