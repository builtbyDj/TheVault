'use strict';
const crypto = require('node:crypto');
function open(file = process.env.VAULT_DB || 'vault.sqlite') {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  return schema(db);
}
// Creates/migrates every table. Shared by the Node server and the in-browser build (sql.js).
// Transactions belong to an account; duplicates are only duplicates within the same account.
const TXCOLS = 'id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, doc_id INTEGER, date TEXT, description TEXT, type TEXT, amount REAL, category TEXT, seq INTEGER DEFAULT 0, account_id INTEGER, pair_id INTEGER, xfer TEXT, debt_id INTEGER, UNIQUE(user_id,account_id,date,description,amount,type,seq)';
// Upgrades a single-pool profile: every user gets a "Main account", old transactions move into it, and the
// duplicate rule becomes per account. Safe to run on every start (it only does work once).
function migrateAccounts(db) {
  for (const c of ['account_id INTEGER', 'pair_id INTEGER', 'xfer TEXT', 'debt_id INTEGER']) { try { db.exec('ALTER TABLE transactions ADD COLUMN ' + c); } catch {} }
  for (const u of db.prepare('SELECT DISTINCT user_id FROM transactions WHERE account_id IS NULL').all()) ensureDefaultAccount(db, u.user_id);
  db.exec('UPDATE transactions SET account_id = (SELECT min(a.id) FROM accounts a WHERE a.user_id = transactions.user_id) WHERE account_id IS NULL');
  const def = (db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='transactions'").get() || {}).sql || '';
  if (!/UNIQUE\s*\(\s*user_id\s*,\s*account_id/i.test(def)) {
    const cols = 'id,user_id,doc_id,date,description,type,amount,category,seq,account_id,pair_id,xfer,debt_id';
    db.exec(`CREATE TABLE transactions_v2(${TXCOLS}); INSERT OR IGNORE INTO transactions_v2(${cols}) SELECT ${cols} FROM transactions; DROP TABLE transactions; ALTER TABLE transactions_v2 RENAME TO transactions;`);
  }
}
function ensureDefaultAccount(db, uid) {
  const a = db.prepare('SELECT id FROM accounts WHERE user_id=? ORDER BY id LIMIT 1').get(uid); if (a) return a.id;
  return Number(db.prepare("INSERT INTO accounts(user_id,name,type,balance_prov,active,created) VALUES(?,'Main account','checking','missing',1,?)").run(uid, new Date().toISOString()).lastInsertRowid);
}
// Schema version of the financial data. 4 = Phase 0 (accounts ledger, card statements, approved plans, merges, bill schedules).
// A database written by a NEWER version is refused instead of being misread (protects every future downgrade).
const SCHEMA_VERSION = 15; // 5 = Phase 1 (holds, manual entries, partial payments, cooling-off list); 6 = Phase 2 (facts, credit, old accounts, experiments); 7 = Phase 3 (scenarios, inbox); 8 = Phase 4 (change events, reminder state); 9 = Phase 5 (Financial Memory, coach turns, consent log); 10 = Phase 6 (decision journal, stage history); 11 = coach repair (memory confidence and confirmation status); 12 = Visual Financial Challenge Engine (challenge definitions, history, day/deposit entries, mastery evidence, debt milestones); 13 = Financial Ripple Effect (purchase decisions, spending agreement and its versions, reversible plan changes, what you marked useful); 14 = goal funding schedules (the monthly contribution you confirmed per goal); 15 = re-engineering Phase 0 (debt source document and date, profile repair log)
class NewerSchemaError extends Error { constructor(v) { super(`This data was saved by a newer version of the Vault (data version ${v}; this app understands up to ${SCHEMA_VERSION}). Update the app - nothing was changed.`); this.code = 'NEWER_SCHEMA'; this.version = v; } }
const schemaVersionOf = db => { try { const r = db.prepare('PRAGMA user_version').get(); return Number(r && (r.user_version ?? Object.values(r)[0])) || 0; } catch { return 0; } };
function schema(db) {
  { const v = schemaVersionOf(db); if (v > SCHEMA_VERSION) throw new NewerSchemaError(v); }
  db.exec(`
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, pw_hash BLOB NOT NULL, dek_iv BLOB NOT NULL, dek_tag BLOB NOT NULL, dek_enc BLOB NOT NULL, created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS profile(user_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT, provenance TEXT NOT NULL CHECK(provenance IN('verified','estimated','missing')), source TEXT, updated TEXT NOT NULL, PRIMARY KEY(user_id,key));
  CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT, mime TEXT, iv BLOB, tag BLOB, data BLOB, sha TEXT, created TEXT);
  CREATE TABLE IF NOT EXISTS transactions(${TXCOLS});
  CREATE TABLE IF NOT EXISTS debts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT, balance REAL, apr REAL, min_payment REAL, due_day INTEGER, card_limit REAL, prov_balance TEXT DEFAULT 'estimated', prov_apr TEXT DEFAULT 'missing');
  CREATE TABLE IF NOT EXISTS bills(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT, amount REAL, due_day INTEGER, prov TEXT DEFAULT 'estimated');
  CREATE TABLE IF NOT EXISTS goals(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT, target REAL, saved REAL DEFAULT 0, kind TEXT);
  CREATE TABLE IF NOT EXISTS paychecks(user_id INTEGER NOT NULL, pay_date TEXT NOT NULL, actual REAL, overrides TEXT, confirmed TEXT, PRIMARY KEY(user_id,pay_date));
  CREATE TABLE IF NOT EXISTS income_entries(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, stream TEXT, kind TEXT, date TEXT, amount REAL, expense REAL, hours REAL);
  CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, client TEXT, amount REAL, due TEXT, paid INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS deadlines(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT, date TEXT, kind TEXT);
  CREATE TABLE IF NOT EXISTS negotiations(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, bill TEXT, old_amount REAL, new_amount REAL, date TEXT, note TEXT);
  CREATE TABLE IF NOT EXISTS baselines(user_id INTEGER PRIMARY KEY, ts TEXT, json TEXT);
  CREATE TABLE IF NOT EXISTS achievements(user_id INTEGER NOT NULL, key TEXT NOT NULL, ts TEXT, PRIMARY KEY(user_id,key));
  CREATE TABLE IF NOT EXISTS challenges(user_id INTEGER NOT NULL, key TEXT NOT NULL, start TEXT, target REAL, status TEXT DEFAULT 'active', data TEXT, PRIMARY KEY(user_id,key));
  CREATE TABLE IF NOT EXISTS quiz_results(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, ts TEXT, scores TEXT, overall REAL);
  CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, ts TEXT, json TEXT);
  CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, user_id INTEGER, ts TEXT, action TEXT, detail TEXT);
  CREATE TABLE IF NOT EXISTS xp_events(user_id INTEGER NOT NULL, key TEXT NOT NULL, ts TEXT NOT NULL, xp INTEGER NOT NULL, keys INTEGER DEFAULT 0, reason TEXT, PRIMARY KEY(user_id,key));
  CREATE TABLE IF NOT EXISTS game(user_id INTEGER PRIMARY KEY, owned TEXT DEFAULT '[]', keys_spent INTEGER DEFAULT 0, seen TEXT DEFAULT '{}');
  CREATE TABLE IF NOT EXISTS debt_peaks(user_id INTEGER NOT NULL, debt_id INTEGER NOT NULL, name TEXT, peak REAL, apr REAL, defeated TEXT, PRIMARY KEY(user_id,debt_id));
  CREATE TABLE IF NOT EXISTS capsules(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, created TEXT, unlock_date TEXT, unlock_when TEXT, message TEXT, opened TEXT);
  CREATE TABLE IF NOT EXISTS budgets(user_id INTEGER NOT NULL, category TEXT NOT NULL, amount REAL, PRIMARY KEY(user_id,category));
  CREATE TABLE IF NOT EXISTS sub_reviews(user_id INTEGER NOT NULL, key TEXT NOT NULL, name TEXT, amount REAL, decision TEXT, updated TEXT, PRIMARY KEY(user_id,key));
  CREATE TABLE IF NOT EXISTS cat_rules(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, pattern TEXT NOT NULL, category TEXT NOT NULL, created TEXT);
  CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, type TEXT DEFAULT 'checking', institution TEXT, last4 TEXT, opening_balance REAL, current_balance REAL, balance_prov TEXT DEFAULT 'missing', balance_date TEXT, debt_id INTEGER, active INTEGER DEFAULT 1, created TEXT);
  CREATE TABLE IF NOT EXISTS statements(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, account_id INTEGER NOT NULL, doc_id INTEGER, period_start TEXT, period_end TEXT, opening REAL, closing REAL, reconciles INTEGER, format TEXT, created TEXT);
  CREATE TABLE IF NOT EXISTS questions(user_id INTEGER NOT NULL, qid TEXT NOT NULL, status TEXT NOT NULL, answer TEXT, evidence_hash TEXT, updated TEXT, PRIMARY KEY(user_id,qid));
  CREATE TABLE IF NOT EXISTS xfer_rules(user_id INTEGER NOT NULL, pattern TEXT NOT NULL, answer TEXT NOT NULL, created TEXT, PRIMARY KEY(user_id,pattern));
  CREATE TABLE IF NOT EXISTS cat_alias(user_id INTEGER NOT NULL, from_cat TEXT NOT NULL, to_cat TEXT NOT NULL, PRIMARY KEY(user_id,from_cat));
  `);
  db.exec('CREATE TABLE IF NOT EXISTS merges(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, from_account TEXT NOT NULL, to_id INTEGER NOT NULL, log TEXT NOT NULL, created TEXT NOT NULL, undone TEXT)');
  try { db.exec('ALTER TABLE goals ADD COLUMN account_id INTEGER'); } catch {}
  // approved paycheck plans (versioned) and the status of each item in them
  db.exec('CREATE TABLE IF NOT EXISTS plan_versions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, pay_date TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, income REAL, lines TEXT NOT NULL, created TEXT NOT NULL)');
  db.exec("CREATE TABLE IF NOT EXISTS plan_actions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, version_id INTEGER NOT NULL, pay_date TEXT NOT NULL, line_key TEXT NOT NULL, kind TEXT, name TEXT, amount REAL NOT NULL, due TEXT, status TEXT NOT NULL, paid_amount REAL DEFAULT 0, txn_id INTEGER, origin_id INTEGER, applied REAL DEFAULT 0, note TEXT, updated TEXT)");
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS plan_actions_txn ON plan_actions(user_id, txn_id) WHERE txn_id IS NOT NULL'); } catch {}
  db.exec('CREATE TABLE IF NOT EXISTS baseline_history(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, ts TEXT, json TEXT, reason TEXT, replaced TEXT)');
  for (const c of ['balance_includes_pay TEXT', 'balance_at TEXT', 'alias_of INTEGER']) { try { db.exec('ALTER TABLE accounts ADD COLUMN ' + c); } catch {} }
  for (const c of ['promo_apr REAL', 'promo_ends TEXT', 'annual_fee REAL', 'closing_day INTEGER', 'balance_date TEXT', 'interest_method TEXT', 'promo_type TEXT', 'deferred_accrued REAL']) { try { db.exec('ALTER TABLE debts ADD COLUMN ' + c); } catch {} }
  for (const c of ["frequency TEXT DEFAULT 'monthly'", 'due_month INTEGER', 'due_day2 INTEGER', 'due_date TEXT']) { try { db.exec('ALTER TABLE bills ADD COLUMN ' + c); } catch {} }
  for (const c of ['target_date TEXT', 'priority INTEGER DEFAULT 5']) { try { db.exec('ALTER TABLE goals ADD COLUMN ' + c); } catch {} }
  for (const c of ['display_name TEXT', 'avatar TEXT', 'hidden INTEGER DEFAULT 0']) { try { db.exec('ALTER TABLE users ADD COLUMN ' + c); } catch {} }
  for (const [t, c] of [['bills', 'paid_from_account_id INTEGER'], ['debts', 'paid_from_account_id INTEGER'], ['sub_reviews', 'paid_from_account_id INTEGER']]) { try { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}`); } catch {} }
  // Phase 1 (schema 5): pending holds, manual entries, partial payments, cooling-off list, incomplete-estimate flag, cash cushion
  db.exec('CREATE TABLE IF NOT EXISTS holds(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, account_id INTEGER, date TEXT, description TEXT, amount REAL, source TEXT, created TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS plan_payments(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, action_id INTEGER NOT NULL, txn_id INTEGER NOT NULL UNIQUE, amount REAL NOT NULL, created TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS wishlist(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, amount REAL NOT NULL, method TEXT, created TEXT, decide_after TEXT, status TEXT DEFAULT \'waiting\', decided TEXT, note TEXT)');
  try { db.exec('ALTER TABLE debts ADD COLUMN interest_incomplete INTEGER DEFAULT 0'); } catch {}
  // P1-11: when each value was true ("as of"), so an older document never overwrites newer information; disagreements become questions
  db.exec('CREATE TABLE IF NOT EXISTS field_log(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, field TEXT NOT NULL, value TEXT, as_of TEXT, source TEXT, created TEXT)');
  db.exec("CREATE TABLE IF NOT EXISTS conflicts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, label TEXT, field TEXT NOT NULL, current_value TEXT, current_as_of TEXT, current_source TEXT, doc_value TEXT, doc_as_of TEXT, doc_source TEXT, status TEXT DEFAULT 'open', created TEXT, resolved TEXT)");
  // Phase 2 (schema 6): Living Financial Profile facts, credit scores and factors, old retirement accounts, behaviour experiments
  db.exec("CREATE TABLE IF NOT EXISTS facts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, area TEXT NOT NULL, key TEXT NOT NULL, label TEXT, value TEXT, kind TEXT DEFAULT 'confirmed', effective_date TEXT, last_confirmed TEXT, scope TEXT, confidence TEXT, linked_type TEXT, linked_id INTEGER, source TEXT, created TEXT, updated TEXT)");
  db.exec('CREATE TABLE IF NOT EXISTS credit_scores(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, score INTEGER NOT NULL, bureau TEXT, model TEXT, date TEXT NOT NULL, source TEXT, created TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS credit_factors(user_id INTEGER PRIMARY KEY, late_payments INTEGER, last_late TEXT, collections INTEGER, collections_amount REAL, inquiries_12m INTEGER, oldest_account_months INTEGER, total_accounts INTEGER, source TEXT, updated TEXT)');
  db.exec("CREATE TABLE IF NOT EXISTS old_accounts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, employer TEXT NOT NULL, plan TEXT, status TEXT DEFAULT 'searching', balance REAL, notes TEXT, updated TEXT)");
  db.exec('CREATE TABLE IF NOT EXISTS lesson_progress(user_id INTEGER NOT NULL, lesson TEXT NOT NULL, read_at TEXT, reviews INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, next_review TEXT, PRIMARY KEY(user_id, lesson))');
  db.exec("CREATE TABLE IF NOT EXISTS experiments(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, intervention TEXT, metric TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, baseline REAL, result REAL, status TEXT DEFAULT 'running', note TEXT)");
  // Phase 3 (schema 7): saved scenarios (isolated from actuals) and the Personal Financial Inbox; goals can link to a debt or a scenario
  db.exec("CREATE TABLE IF NOT EXISTS scenarios(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, type TEXT NOT NULL, name TEXT, inputs TEXT NOT NULL, snapshot TEXT, result TEXT, status TEXT DEFAULT 'draft', goal_id INTEGER, created TEXT, updated TEXT)");
  db.exec("CREATE TABLE IF NOT EXISTS inbox_items(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT, label TEXT, title TEXT, original TEXT, keep_original INTEGER DEFAULT 1, fields TEXT, route TEXT, status TEXT DEFAULT 'new', scenario_id INTEGER, created TEXT, updated TEXT)");
  for (const c of ['debt_id INTEGER', 'scenario_id INTEGER']) { try { db.exec('ALTER TABLE goals ADD COLUMN ' + c); } catch {} }
  // Phase 4 (schema 8): versioned life-change events (idempotency key, undo list) and reminder snooze/dismiss state + preferences
  db.exec("CREATE TABLE IF NOT EXISTS change_events(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL, effective_date TEXT, input TEXT NOT NULL, evidence TEXT, idem_key TEXT, preview TEXT, applied TEXT, note TEXT, created TEXT, confirmed TEXT, reverted TEXT)");
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS change_events_idem ON change_events(user_id, idem_key) WHERE idem_key IS NOT NULL'); } catch {}
  db.exec('CREATE TABLE IF NOT EXISTS reminder_state(user_id INTEGER NOT NULL, key TEXT NOT NULL, snoozed_until TEXT, dismissed INTEGER DEFAULT 0, data TEXT, PRIMARY KEY(user_id, key))');
  // Phase 5 (schema 9): Financial Memory (confirmed items by layer), conversation turns (for "that card"), consent metadata log
  db.exec('CREATE TABLE IF NOT EXISTS memory_items(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, layer TEXT NOT NULL, text TEXT NOT NULL, entity_type TEXT, entity_id INTEGER, source TEXT, created TEXT, updated TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS coach_turns(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, q TEXT, answer TEXT, entities TEXT, created TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS consent_log(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, feature TEXT NOT NULL, scope TEXT, granted INTEGER NOT NULL, ts TEXT NOT NULL)');
  // Phase 6 (schema 10): Decision Journal (predicted kept apart from actual) and the monthly 7-stage history
  db.exec("CREATE TABLE IF NOT EXISTS decisions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, date TEXT, title TEXT NOT NULL, kind TEXT, source_kind TEXT, source_id INTEGER, predicted TEXT, actual TEXT, review_on TEXT, status TEXT DEFAULT 'open', note TEXT, created TEXT)");
  // coach repair (schema 11): each remembered item carries its confidence and whether you confirmed it
  for (const c of ['confidence TEXT', 'status TEXT']) { try { db.exec('ALTER TABLE memory_items ADD COLUMN ' + c); } catch {} }
  db.exec("UPDATE memory_items SET status='confirmed by you' WHERE status IS NULL"); db.exec("UPDATE memory_items SET confidence='stated by you' WHERE confidence IS NULL");
  // Visual Financial Challenge Engine (schema 12): challenges are views over existing records - no balances are stored here
  db.exec("CREATE TABLE IF NOT EXISTS vfc_challenges(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, template TEXT NOT NULL, title TEXT, status TEXT NOT NULL DEFAULT 'draft', rules TEXT, version INTEGER DEFAULT 1, start TEXT, end TEXT, goal_id INTEGER, debt_id INTEGER, baseline TEXT, created TEXT, updated TEXT)");
  db.exec('CREATE TABLE IF NOT EXISTS vfc_events(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, challenge_id INTEGER, date TEXT, action TEXT NOT NULL, from_status TEXT, to_status TEXT, version INTEGER, rules_before TEXT, rules_after TEXT, reason TEXT, created TEXT)');
  db.exec("CREATE TABLE IF NOT EXISTS vfc_entries(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, challenge_id INTEGER NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, value TEXT, amount REAL, ref TEXT NOT NULL DEFAULT '', source TEXT, created TEXT, UNIQUE(challenge_id, date, kind, ref))");
  db.exec("CREATE TABLE IF NOT EXISTS vfc_milestones(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, debt_id INTEGER NOT NULL, debt_name TEXT, threshold INTEGER NOT NULL, basis TEXT NOT NULL, date TEXT, first_date TEXT, balance REAL, peak REAL, source TEXT, fp TEXT, status TEXT NOT NULL DEFAULT 'achieved', reason TEXT, created TEXT, updated TEXT, UNIQUE(user_id, debt_id, threshold))");
  db.exec('CREATE TABLE IF NOT EXISTS vfc_mastery(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, topic TEXT NOT NULL, kind TEXT NOT NULL, item TEXT, correct INTEGER, date TEXT)');
  // Financial Ripple Effect (schema 13): decisions are records of choices, never transactions; plan changes keep their "before" for undo
  db.exec("CREATE TABLE IF NOT EXISTS rfx_decisions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, created TEXT, updated TEXT, item TEXT, amount REAL, category TEXT, method TEXT, status TEXT NOT NULL, option TEXT, snapshot_id TEXT, input TEXT, summary TEXT, rules_shown TEXT, wishlist_id INTEGER, overrode INTEGER DEFAULT 0, self_report TEXT, matched_tx_id INTEGER, actual_amount REAL, actual_date TEXT, reconciled INTEGER DEFAULT 0)");
  db.exec("CREATE TABLE IF NOT EXISTS rfx_rules(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, category TEXT, amount REAL, goal_id INTEGER, hours REAL, text TEXT, status TEXT NOT NULL DEFAULT 'active', version INTEGER DEFAULT 1, effective TEXT, created TEXT, updated TEXT)");
  db.exec('CREATE TABLE IF NOT EXISTS rfx_rule_history(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, rule_id INTEGER, version INTEGER, data TEXT, date TEXT, reason TEXT)');
  db.exec("CREATE TABLE IF NOT EXISTS rfx_plan_changes(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, decision_id INTEGER, kind TEXT NOT NULL, before TEXT, after TEXT, status TEXT NOT NULL DEFAULT 'applied', created TEXT, undone TEXT)");
  db.exec('CREATE TABLE IF NOT EXISTS rfx_feedback(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, decision_id INTEGER, section TEXT NOT NULL, useful INTEGER, created TEXT)');
  for (const c of ['monthly_contribution REAL', 'contribution_set TEXT']) { try { db.exec('ALTER TABLE goals ADD COLUMN ' + c); } catch {} }
  for (const c of ['source_doc INTEGER', 'source_date TEXT']) { try { db.exec('ALTER TABLE debts ADD COLUMN ' + c); } catch {} }
  try { db.exec('ALTER TABLE accounts ADD COLUMN identity_set TEXT'); } catch {}
  db.exec('CREATE TABLE IF NOT EXISTS repair_log(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, created TEXT, status TEXT NOT NULL, plan TEXT, before TEXT, after TEXT, undone TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS stage_history(user_id INTEGER NOT NULL, month TEXT NOT NULL, stage INTEGER NOT NULL, updated TEXT, PRIMARY KEY(user_id, month))');
  migrateAccounts(db);
  for (const c of ["source TEXT", 'matched_from INTEGER']) { try { db.exec('ALTER TABLE transactions ADD COLUMN ' + c); } catch {} }
  db.exec("UPDATE bills SET frequency='monthly' WHERE frequency IS NULL OR frequency=''"); // bills made before schedules existed are monthly
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  return db;
}
// --- crypto: per-user data key wrapped by a password-derived key -------------
const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
function newUserKeys(password) {
  const salt = crypto.randomBytes(16), dk = scrypt(password, salt);
  const auth = dk.subarray(0, 32), kek = dk.subarray(32), dek = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', kek, iv), enc = Buffer.concat([c.update(dek), c.final()]);
  return { salt, pw_hash: crypto.createHash('sha256').update(auth).digest(), dek_iv: iv, dek_tag: c.getAuthTag(), dek_enc: enc, dek };
}
function unlock(user, password) {
  const dk = scrypt(password, user.salt), auth = dk.subarray(0, 32), kek = dk.subarray(32);
  const h = crypto.createHash('sha256').update(auth).digest();
  if (!crypto.timingSafeEqual(h, Buffer.from(user.pw_hash))) return null;
  const d = crypto.createDecipheriv('aes-256-gcm', kek, Buffer.from(user.dek_iv)); d.setAuthTag(Buffer.from(user.dek_tag));
  return Buffer.concat([d.update(Buffer.from(user.dek_enc)), d.final()]);
}
/* Change a password without touching the data: the same data key is unwrapped with the old password and wrapped again
   with the new one (PD-03). Returns null when the old password is wrong. */
function rewrapUserKeys(user, oldPassword, newPassword) {
  const dek = unlock(user, oldPassword); if (!dek) return null;
  const salt = crypto.randomBytes(16), dk = scrypt(newPassword, salt), auth = dk.subarray(0, 32), kek = dk.subarray(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', kek, iv), enc = Buffer.concat([c.update(dek), c.final()]);
  return { salt, pw_hash: crypto.createHash('sha256').update(auth).digest(), dek_iv: iv, dek_tag: c.getAuthTag(), dek_enc: enc };
}
function encrypt(dek, buf) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', dek, iv); const data = Buffer.concat([c.update(buf), c.final()]); return { iv, tag: c.getAuthTag(), data }; }
function decrypt(dek, row) { const d = crypto.createDecipheriv('aes-256-gcm', dek, Buffer.from(row.iv)); d.setAuthTag(Buffer.from(row.tag)); return Buffer.concat([d.update(Buffer.from(row.data)), d.final()]); }
const audit = (db, uid, action, detail = '') => db.prepare('INSERT INTO audit(user_id,ts,action,detail) VALUES(?,?,?,?)').run(uid, new Date().toISOString(), action, String(detail).slice(0, 500));
module.exports = { SCHEMA_VERSION, NewerSchemaError, schemaVersionOf, open, schema, ensureDefaultAccount, TXCOLS, newUserKeys, unlock, rewrapUserKeys, encrypt, decrypt, audit };
