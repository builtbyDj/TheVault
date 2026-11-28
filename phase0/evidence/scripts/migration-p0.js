// Phase 0: make a database with an older commit, then open it with the repaired code and exercise the new features on it.
'use strict';
const OLD = process.argv[2], NEW = process.argv[3], FILE = process.argv[4];
(async () => {
  const fs = require('fs'); for (const f of [FILE, FILE + '-wal', FILE + '-shm']) try { fs.unlinkSync(f); } catch {}
  const Dold = require(OLD + '/src/db'); const { createApp: oldApp } = require(OLD + '/src/server'); let db = Dold.open(FILE); let { server } = oldApp(db);
  await new Promise(r => server.listen(0, '127.0.0.1', r)); let base = 'http://127.0.0.1:' + server.address().port;
  const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  const tok = (await call('/api/signup', 'POST', { name: 'Old Profile', password: 'old-profile-pass' })).j.token;
  const S = require(OLD + '/src/sample'); const m = S.month(2026, 3, 500);
  const pv = await call('/api/paste', 'POST', { text: m.text }, tok);
  await call('/api/debts', 'POST', { name: 'Old card', balance: 700, apr: 22, min_payment: 30, due_day: 9 }, tok);
  await call('/api/bills', 'POST', { name: 'Old rent', amount: 800, due_day: 1 }, tok);
  await call('/api/goals', 'POST', { name: 'Old goal', target: 500, saved: 50 }, tok);
  for (const [key, value] of [['pay_schedule', 'biweekly'], ['paycheck_amount', '1400'], ['next_payday', '2026-12-04']]) await call('/api/profile', 'POST', { key, value, provenance: 'verified' }, tok);
  const before = (await call('/api/transactions', 'GET', null, tok)).j.length; const oldExport = (await call('/api/export', 'GET', null, tok)).j;
  server.close(); db.close && db.close();
  const Dnew = require(NEW + '/src/db'); const { createApp: newApp } = require(NEW + '/src/server'); db = Dnew.open(FILE); ({ server } = newApp(db));
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  const ps = (await call('/api/profiles')).j; const t2 = (await call('/api/login', 'POST', { id: ps[0].id, password: 'old-profile-pass' })).j.token;
  const txs = (await call('/api/transactions', 'GET', null, t2)).j; const acc = (await call('/api/accounts', 'GET', null, t2)).j; const debts = (await call('/api/debts', 'GET', null, t2)).j; const bills = (await call('/api/bills', 'GET', null, t2)).j;
  const st = await call('/api/state', 'GET', null, t2); const pd = await call('/api/payday', 'GET', null, t2);
  const ap = await call('/api/payday/approve', 'POST', { date: pd.j.plans[0].payDate }, t2);
  const ex = await call('/api/export', 'GET', null, t2);
  // the backup made by the OLD code restores into the new code
  const other = (await call('/api/signup', 'POST', { name: 'Restore Target', password: 'restore-target-pass' })).j.token;
  const rs = await call('/api/import', 'POST', { data: oldExport }, other); const rsTx = (await call('/api/transactions', 'GET', null, other)).j.length;
  const cols = t => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
  console.log(JSON.stringify({ old: OLD.split('/').pop(), oldImportAdded: pv.j && pv.j.added, transactionsBefore: before, transactionsAfter: txs.length, everyTxHasAccount: txs.every(t => t.account_id != null),
    accounts: acc.accounts.map(a => ({ name: a.name, txCount: a.txCount, balance: a.balance })), debtsAfter: debts.map(d => [d.name, d.balance, d.interest_method ?? null]), billsAfter: bills.map(b => [b.name, b.frequency]),
    stateStatus: st.status, cashSource: st.j.cashSource, paydayStatus: pd.status, plans: pd.j.plans.length, approve: [ap.status, ap.j && ap.j.version], exportStatus: ex.status, exportVersion: ex.j.version,
    oldBackupVersion: oldExport.version ?? null, restoreOldBackup: rs.status, restoreError: rs.j && rs.j.error, restoredTransactions: rsTx,
    newColumns: { accounts: ['balance_includes_pay', 'balance_at', 'alias_of'].every(c => cols('accounts').includes(c)), debts: ['balance_date', 'interest_method', 'promo_type', 'deferred_accrued'].every(c => cols('debts').includes(c)), bills: ['frequency', 'due_month', 'due_day2', 'due_date'].every(c => cols('bills').includes(c)) } }));
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
