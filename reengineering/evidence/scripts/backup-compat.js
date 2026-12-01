// Backup and data compatibility between the deployed baseline (08aab62, schema 14) and Phase 0 (schema 15).
// Usage: node reengineering/evidence/scripts/backup-compat.js <path to a checkout of 08aab62> <out.json>
// 1) A synthetic profile made by the OLD code is exported, then restored into the NEW code: accounts, transactions,
//    statements, debts, goals and bills survive with their values. 2) A database file written by the OLD code is opened
//    by the NEW code: it upgrades in place (new columns added, nothing lost). 3) An export from the NEW code restores into
//    a fresh NEW profile. Synthetic data only.
'use strict';
const path = require('path'); const fs = require('fs'); const os = require('os');
const [OLD, OUT] = process.argv.slice(2); const NEW = path.resolve(__dirname, '../../..');
const R = require(path.join(NEW, 'test/replica.js'));
async function serve(root, dbFile) { const D = require(path.join(root, 'src/db.js')); const { createApp } = require(path.join(root, 'src/server.js')); const db = D.open(dbFile); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port; const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  return { D, db, srv, call }; }
const summary = async c => { const a = (await c('/api/accounts')).j.accounts; const t = (await c('/api/transactions')).j; const d = (await c('/api/debts')).j; const g = (await c('/api/goals')).j; const b = (await c('/api/bills')).j;
  return { accounts: a.map(x => [x.name, x.type, x.last4]).sort(), txCount: t.length, txSum: Math.round(t.reduce((s, x) => s + x.amount, 0) * 100) / 100, debts: d.map(x => [x.name, x.balance, x.apr, x.min_payment]).sort(), goals: g.map(x => [x.name, x.target, x.saved]).sort(), bills: b.map(x => [x.name, x.amount]).sort() }; };
(async () => { const res = { baseline: '08aab62', checks: {} }; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-compat-')); const S = R.caseSet();
  // 1. old code: a profile with a statement, a debt, a goal and a bill
  const oldDb = path.join(tmp, 'old.db'); const O = await serve(OLD, oldDb); const t = (await O.call()('/api/signup', 'POST', { name: 'Compat person', password: 'compat-test-password' })).j.token; const c = O.call(t);
  await c('/api/paste', 'POST', { text: S.checking[0] }); await c('/api/bills', 'POST', { name: 'Rent', amount: 1180, due_day: 3 }); await c('/api/debts', 'POST', { name: 'Store card', balance: 300, apr: 26.99, min_payment: 30, due_day: 5 });
  await c('/api/profile', 'POST', { key: 'emergency_saved', value: '500', provenance: 'verified' }); await c('/api/goals', 'POST', { name: 'Buffer', target: 500, saved: 100 });
  const before = await summary(c); const ex = (await c('/api/export')).j; res.checks.oldSchema = O.D.SCHEMA_VERSION; O.srv.close(); O.db.close();
  // 2. new code: restore the old export into a fresh profile
  const N = await serve(NEW, ':memory:'); const t2 = (await N.call()('/api/signup', 'POST', { name: 'Restored person', password: 'compat-test-password' })).j.token; const c2 = N.call(t2);
  const rs = await c2('/api/import', 'POST', { data: ex }); res.checks.restoreOldExport = rs.status; const after = await summary(c2);
  res.checks.restoredEqual = JSON.stringify(after) === JSON.stringify(before); res.checks.before = before; res.checks.after = after;
  // 3. new export restores into the new code again
  const ex2 = (await c2('/api/export')).j; const t3 = (await N.call()('/api/signup', 'POST', { name: 'Second restore', password: 'compat-test-password' })).j.token; const c3 = N.call(t3); res.checks.restoreNewExport = (await c3('/api/import', 'POST', { data: ex2 })).status; res.checks.newRoundTripEqual = JSON.stringify(await summary(c3)) === JSON.stringify(before);
  res.checks.newSchema = N.D.SCHEMA_VERSION; N.srv.close();
  // 4. the old database file opened by the new code: upgraded in place
  const N2 = await serve(NEW, oldDb); const t4 = (await N2.call()('/api/login', 'POST', { name: 'Compat person', password: 'compat-test-password' })).j; const c4 = N2.call(t4 && t4.token);
  res.checks.oldDbOpens = !!(t4 && t4.token); res.checks.oldDbUpgradedTo = N2.D.schemaVersionOf(N2.db); res.checks.oldDbEqual = t4 && t4.token ? JSON.stringify(await summary(c4)) === JSON.stringify(before) : false;
  res.checks.newColumns = ['identity_set'].every(c5 => N2.db.prepare('PRAGMA table_info(accounts)').all().some(x => x.name === c5)) && ['source_doc', 'source_date'].every(c5 => N2.db.prepare('PRAGMA table_info(debts)').all().some(x => x.name === c5));
  res.checks.integrityOnOldProfile = t4 && t4.token ? (await c4('/api/integrity')).j.level : null; N2.srv.close();
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ ...res.checks, before: undefined, after: undefined }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
