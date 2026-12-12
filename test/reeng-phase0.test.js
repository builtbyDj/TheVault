'use strict';
// Re-engineering Phase 0 acceptance tests (owner authorization 2026-12-01; reengineering/CORRECTIVE-PLAN.md RE-01..RE-09,
// RE-21, RE-24; report tests AT-03, AT-09, AT-12, AT-13). Synthetic replica statements only (test/replica.js): invented
// institutions, people and amounts. Each defect is tested as the original failure, with a different institution or wording,
// and as the opposite case that must reach a different conclusion. Expected values are worked out here by hand.
// Developer-written tests: not real-world testing and not independent verification.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server'); const INT = require('../src/integrity'); const RP = require('../src/repair');
const today = new Date().toISOString().slice(0, 10); const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10); const dom = k => Number(day(k).slice(8, 10));
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person(o = {}) { const t = (await call()('/api/signup', 'POST', { name: 'Replica person ' + (++n), password: 'replica-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  for (const [key, value] of Object.entries({ monthly_income: '3790', pay_schedule: 'biweekly', paycheck_amount: '1750.50', next_payday: day(o.payIn ?? 4), ...(o.profile || {}) })) await c('/api/profile', 'POST', { key, value, provenance: 'verified' });
  for (const [name, amount, due] of o.bills || []) await c('/api/bills', 'POST', { name, amount, due_day: due });
  const up = (name, text, extra = {}) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text, ...extra });
  const commit = async (name, text, extra = {}) => { const pv = (await c('/api/import/preview', 'POST', { name, text, ...extra })).j; return c('/api/import/commit', 'POST', { name, text, transactions: pv.transactions, ...extra }); };
  return { c, uid, up, commit }; }
const accounts = uid => db.prepare('SELECT * FROM accounts WHERE user_id=? ORDER BY id').all(uid); const debts = uid => db.prepare('SELECT * FROM debts WHERE user_id=? ORDER BY id').all(uid);
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const S = R.caseSet();

// ---------- RE-01 / RE-02 / RE-03: a card statement never changes or joins a bank account ----------
test('P0-01 the original failure: checking, then a card statement with no bank name or last four -> nothing attached silently; checking stays checking; no debt', async () => {
  const P = await person(); const r1 = (await P.up('checking-aug.txt', S.checking[0])).j; assert.equal(r1.added, 9, 'the first statement claims the empty starting account');
  const chk = accounts(P.uid)[0]; assert.equal(chk.type, 'checking');
  const r2 = await P.up('card-a-sep.txt', S.cardA[0]); assert.equal(r2.status, 409, 'asks instead of guessing'); assert.equal(r2.j.needsAccount, true);
  assert.equal(accounts(P.uid)[0].type, 'checking', 'never retyped'); assert.equal(debts(P.uid).length, 0, 'no debt named after the checking account');
  assert.equal(db.prepare('SELECT count(*) n FROM transactions WHERE user_id=?').get(P.uid).n, 9, 'the card rows were not put on checking');
  const q = r2.j.question; assert.ok(q && q.options.some(o => o.value === 'new'), 'the person is offered a new account');
});
test('P0-02 explicitly choosing the checking account for a card statement is refused with the reason (and the reverse)', async () => {
  const P = await person(); await P.up('checking-aug.txt', S.checking[0]); const chk = accounts(P.uid)[0];
  const bad = await P.commit('card-a-sep.txt', S.cardA[0], { accountId: chk.id }); assert.equal(bad.status, 409); assert.match(bad.j.error, /card or loan statement.*checking account/);
  assert.equal(accounts(P.uid)[0].type, 'checking'); assert.equal(debts(P.uid).length, 0);
  const viaUpload = await P.up('card-a-sep-2.txt', S.cardA[0], { accountId: chk.id }); assert.equal(viaUpload.status, 409, 'the quick upload path refuses too');
  // reverse: a bank statement offered to a card account
  const card = (await P.commit('card-b-sep.txt', S.cardB[0], { newAccount: { name: 'Second card' } })).j.accountId; assert.equal(db.prepare('SELECT type FROM accounts WHERE id=?').get(card).type, 'credit card', 'a new account takes the statement\'s role');
  const rev = await P.commit('checking-sep.txt', S.checking[1], { accountId: card }); assert.equal(rev.status, 409); assert.match(rev.j.error, /bank statement.*credit card account/);
});
test('P0-03 opposite case: a card statement that names its last four goes straight to the matching card account', async () => {
  const P = await person(); await P.up('checking-aug.txt', S.checking[0]);
  const t1 = R.cardStatement({ issuer: 'Harbor Card Services', last4: '4821', start: '2026-09-05', end: '2026-10-04', previous: 100, rows: [{ date: '2026-09-15', desc: 'Book Nook', amount: 20 }], minDue: 25, dueDate: '2026-10-29', apr: 24.5, limit: 1000 });
  const t2 = R.cardStatement({ issuer: 'Harbor Card Services', last4: '4821', start: '2026-10-05', end: '2026-11-04', previous: 120, rows: [{ date: '2026-10-15', desc: 'Book Nook', amount: 30 }], minDue: 25, dueDate: '2026-11-29', apr: 24.5, limit: 1000 });
  const a = (await P.commit('harbor-oct.txt', t1, { newAccount: { name: 'Harbor card', last4: '4821' } })).j.accountId; const r = (await P.up('harbor-nov.txt', t2)).j;
  assert.equal(r.accountId, a, 'matched on the last four and the card role'); assert.equal(accounts(P.uid).find(x => x.type === 'checking').type, 'checking');
});
test('P0-04 (owner decision F-63, 2026-12-04) a brand-new profile whose first upload is a card statement: the starting account is NOT taken over; a separate card account is proposed', async () => {
  // Was: the untouched starting account became the card. The owner overrode that rule after the real-world test: a card
  // statement never takes over the starting or a checking account, even an empty one.
  const P = await person(); const r = await P.up('card-a-sep.txt', S.cardA[0]); assert.equal(r.status, 409, 'waits for its own account');
  const a = accounts(P.uid); assert.equal(a.length, 1); assert.equal(a[0].type, 'checking'); assert.equal(a[0].name, 'Main account'); assert.equal(db.prepare('SELECT count(*) n FROM transactions WHERE user_id=?').get(P.uid).n, 0);
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE user_id=? AND action='account_claimed'").get(P.uid).n, 0, 'nothing claimed');
  const pv = (await P.c('/api/import/preview', 'POST', { name: 'card-a-sep.txt', text: S.cardA[0] })).j; assert.equal(pv.account.match.match, null); assert.equal(pv.account.match.suggest.type, 'credit card');
  assert.ok(!pv.account.match.candidates.some(c => c.id === a[0].id), 'the starting account is not offered for a card');
  // choosing the starting account explicitly is refused too
  const forced = await P.commit('card-a-sep.txt', S.cardA[0], { accountId: a[0].id }); assert.equal(forced.status, 409); assert.equal(accounts(P.uid)[0].type, 'checking');
  // the proposed separate account takes it
  const ok = (await P.commit('card-a-sep.txt', S.cardA[0], { newAccount: { name: 'Northwind Bank card', type: 'credit card', institution: 'Northwind Bank' } })).j; assert.equal(ok.added, 3);
  const after = accounts(P.uid); assert.equal(after.length, 2); assert.equal(after[0].type, 'checking'); assert.equal(after[1].type, 'credit card');
  // opposite: a bank statement first still fills in the untouched starting account
  const Q = await person(); assert.equal((await Q.up('checking-aug.txt', S.checking[0])).status, 200); assert.equal(accounts(Q.uid).length, 1); assert.ok(db.prepare('SELECT count(*) n FROM transactions WHERE account_id=?').get(accounts(Q.uid)[0].id).n > 0, 'filed into the starting account');
});

// ---------- RE-04 / RE-05 / RE-06: debts per card, named by issuer, newest terms win, unknown stays unknown ----------
test('P0-05 two cards stay two debts, each named after its issuer with its source; the newest statement wins; an older one never overwrites it', async () => {
  const P = await person(); await P.up('checking-aug.txt', S.checking[0]);
  const a = (await P.commit('a-sep.txt', S.cardA[0], { newAccount: { name: 'Card A' } })).j.accountId; const b = (await P.commit('b-sep.txt', S.cardB[0], { newAccount: { name: 'Card B' } })).j.accountId;
  // newest first, then an older one: Nov 1 balance 590.25 at 28.24% must stay
  await P.commit('a-nov.txt', S.cardA[2], { accountId: a }); await P.commit('a-oct.txt', S.cardA[1], { accountId: a });
  const ds = debts(P.uid); assert.equal(ds.length, 2, 'not merged'); const da = ds.find(d => d.id === db.prepare('SELECT debt_id FROM accounts WHERE id=?').get(a).debt_id), dbb = ds.find(d => d.id === db.prepare('SELECT debt_id FROM accounts WHERE id=?').get(b).debt_id);
  assert.match(da.name, /Northwind Bank/); assert.match(dbb.name, /Lumen Credit/); assert.ok(!ds.some(d => /checking|Chime/i.test(d.name)), 'no debt named after the bank account');
  assert.equal(da.balance, 590.25); assert.equal(da.apr, 28.24, 'the newest APR'); assert.equal(da.balance_date, '2026-11-01'); assert.equal(da.card_limit, 750); assert.equal(da.min_payment, 37); assert.ok(da.source_doc, 'the source document is kept');
  const rem = (await P.c('/api/reminders')).j; const txt = JSON.stringify(rem); assert.ok(!/checking minimum|Chime/i.test(txt), 'no reminder names the bank account');
});
test('P0-06 unknown is not zero: a debt with no balance is "missing", its card shows no balance, and no payoff date is invented', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(2)]] }); await P.c('/api/debts', 'POST', { name: 'Car loan', min_payment: 410.6 });
  const d = debts(P.uid)[0]; assert.equal(d.balance, null); assert.notEqual(d.prov_balance, 'verified');
  const ig = (await P.c('/api/integrity')).j; assert.ok(ig.issues.some(i => i.code === 'DEBT_VALUE_UNKNOWN' && /balance/.test(i.text)));
  const plan = (await P.c('/api/debt/plan')).j; assert.ok(Object.values(plan.results).every(r => r.debtFreeDate == null), 'no debt-free date'); assert.ok(plan.issues.some(i => /not known/.test(i.question)));
  const AC = require('../src/accounts'); assert.equal(AC.balances([{ id: 1, type: 'credit card', debt_id: 7 }], [], [{ id: 7, balance: null }])[0].balance, null, 'a card with an unknown debt balance has no balance, not $0');
});

// ---------- RE-07: no free-to-spend while obligations are unknown or unfunded; a real overdraft is covered first ----------
test('P0-07 no bills on file -> Payday holds optional money (no "spend up to"); bills added -> the allowance returns', async () => {
  const P = await person(); const acct = accounts(P.uid)[0]; await P.c('/api/accounts/' + acct.id, 'PUT', { name: 'Checking', balance: 900 });
  let pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); assert.ok(pl.held && pl.held.amount > 0); assert.equal(pl.lines.filter(l => l.kind === 'personal').reduce((s, l) => s + l.amount, 0), 0);
  assert.match(pl.actions[0], /Held, not free to spend/); assert.ok(!pl.actions.some(a => /whatever you want/i.test(a)));
  await P.c('/api/bills', 'POST', { name: 'Rent', amount: 1180, due_day: dom(10) }); pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); assert.ok(!pl.held, 'obligations known -> nothing held');
});
test('P0-08 a real overdraft is recognised (not an error, not a debt) and covered before anything optional', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); const acct = accounts(P.uid)[0]; await P.c('/api/accounts/' + acct.id, 'PUT', { name: 'Checking', balance: -61.4 });
  const ig = (await P.c('/api/integrity')).j; const od = ig.issues.find(i => i.code === 'OVERDRAWN'); assert.ok(od); assert.equal(od.level, 'info'); assert.equal(ig.level === 'critical', false);
  assert.equal(accounts(P.uid)[0].type, 'checking'); assert.equal(debts(P.uid).length, 0, 'an overdraft is not turned into a card debt');
  const pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); const ln = pl.lines.find(l => l.kind === 'overdraft'); assert.ok(ln); assert.equal(ln.amount, 61.4); assert.match(pl.actions.join(' '), /back above \$0/);
});
test('P0-09 stale data (newest cash data over 21 days old) -> banner text, no "safe to spend now"; fresh balance -> shown again', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); await P.up('checking-oct.txt', S.checking[2]);
  const ig = (await P.c('/api/integrity')).j; const st = ig.issues.find(i => i.code === 'STALE_DATA'); assert.ok(st); assert.match(st.text, /2026-10-31/); assert.ok(ig.suspend.safeToSpend);
  const sf = (await P.c('/api/forecast')).j; assert.equal(sf.gate.level, 'blocked'); assert.ok(sf.gate.notes.some(x => /days old/.test(x)));
  await P.c('/api/accounts/' + accounts(P.uid)[0].id, 'PUT', { name: accounts(P.uid)[0].name, balance: 250 }); assert.ok(!(await P.c('/api/integrity')).j.suspend.safeToSpend, 'today\'s balance clears it');
});

// ---------- RE-08 / RE-21 / RE-24: damaged profiles are detected, everything consequential is held, then repaired and undone ----------
// the damage the old import left behind: checking retyped to a card, card statements and their rows attached, one debt named after it
function damage(uid) { const chk = accounts(uid).find(a => a.type === 'checking'); const now = new Date().toISOString(); const ids = [];
  for (const [txt, i] of [...S.cardA.map((t, i) => [t, i]), ...S.cardB.map((t, i) => [t, i + 3])]) { const st = require('../src/statement').readStatement(txt); const did = Number(db.prepare("INSERT INTO documents(user_id,name,mime,created) VALUES(?,?,'application/pdf',?)").run(uid, 'card-' + i + '.pdf', now).lastInsertRowid); ids.push(did);
    db.prepare("INSERT INTO statements(user_id,account_id,doc_id,period_start,period_end,opening,closing,reconciles,format,created) VALUES(?,?,?,?,?,?,?,1,'card',?)").run(uid, chk.id, did, st.period.start, st.period.end, st.beginning, st.ending, now);
    st.transactions.forEach((t, k) => db.prepare('INSERT INTO transactions(user_id,doc_id,date,description,type,amount,category,seq,account_id) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, did, t.date, t.description, t.type, t.amount, t.category || 'Other', k, chk.id)); }
  const did = Number(db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,card_limit,prov_balance,prov_apr,balance_date) VALUES(?,?,323.9,18.9,37,26,750,'verified','verified','2026-11-21')").run(uid, chk.name).lastInsertRowid);
  db.prepare("UPDATE accounts SET type='credit card', debt_id=? WHERE id=?").run(did, chk.id); return { chk, debtId: did }; }
const dump = uid => JSON.stringify({ a: accounts(uid).map(({ created, ...x }) => x), s: db.prepare('SELECT id,account_id,doc_id,period_end,closing FROM statements WHERE user_id=? ORDER BY id').all(uid), t: db.prepare('SELECT id,account_id,debt_id,amount FROM transactions WHERE user_id=? ORDER BY id').all(uid), d: debts(uid), g: db.prepare('SELECT id,debt_id FROM goals WHERE user_id=? ORDER BY id').all(uid) });
test('P0-10 a damaged profile is detected (AT-13 class) and every consequential output is held: safe to spend, Payday, projections, Coach, Before I Buy, challenge suggestions', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); for (const t of S.checking) await P.up('chk-' + t.length + '.txt', t); damage(P.uid);
  const ig = (await P.c('/api/integrity')).j; assert.equal(ig.level, 'critical'); for (const code of ['ACCOUNT_ROLE_CONFLICT', 'NO_CASH_ACCOUNT']) assert.ok(ig.issues.some(i => i.code === code), code);
  assert.equal((await P.c('/api/forecast')).j.gate.level, 'blocked');
  const pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); assert.ok(pl.held); assert.equal(pl.lines.filter(l => ['personal', 'extra_debt', 'goal', 'emergency'].includes(l.kind)).reduce((s, l) => s + l.amount, 0), 0);
  const plan = (await P.c('/api/debt/plan')).j; assert.ok(Object.values(plan.results).every(r => r.debtFreeDate == null));
  const co = (await P.c('/api/coach2', 'POST', { q: 'How much can I save each month?' })).j; assert.equal(co.validation, 'withheld'); assert.match(co.answer, /records need a fix/);
  assert.equal((await P.c('/api/ripple/preview', 'POST', { amount: 40, item: 'Dinner', category: 'Dining', method: 'debit' })).j.gate.level, 'blocked');
  assert.ok((await P.c('/api/vfc/recommend')).j.withheld);
  const dash = (await P.c('/api/x/dashboard')).j; assert.ok(dash.projectionHeld && dash.projectionHeld.length); assert.match(dash.answers.ifContinue, /Not projected yet/);
});
test('P0-11 repair dry run: the right fix is proposed and nothing changes; cards are told apart by chained balances and closing day', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); for (const t of S.checking) await P.up('chk-' + t.length + '.txt', t); const { chk, debtId } = damage(P.uid);
  const before = dump(P.uid); const sc = (await P.c('/api/repair/scan')).j; assert.equal(dump(P.uid), before, 'a dry run changes nothing');
  assert.equal(sc.items.length, 1); const it = sc.items[0]; assert.equal(it.accountId, chk.id); assert.equal(it.restoreType, 'checking'); assert.equal(it.cards.length, 2, 'two cards, not one');
  const [g1, g2] = it.cards; assert.deepEqual(g1.statements.map(s => s.to), ['2026-09-01', '2026-10-01', '2026-11-01']); assert.deepEqual(g2.statements.map(s => s.to), ['2026-09-21', '2026-10-22', '2026-11-21']);
  // newest closing balances: 590.25 and 323.90; the merged debt's terms are shown but not copied
  assert.equal(g1.debt.balance, 590.25); assert.equal(g2.debt.balance, 323.9); assert.equal(g2.debt.apr, null, 'unknown, not inherited from a merged debt'); assert.deepEqual(it.replacesDebts.map(d => d.id), [debtId]);
  assert.equal(it.keepsRows, 25, 'the checking rows stay (9 + 8 + 8)'); assert.equal(g1.rows + g2.rows, 16);
});
test('P0-12 repair needs a backup, then restores checking, creates the cards, moves their rows, re-points references; undo puts every row back', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); for (const t of S.checking) await P.up('chk-' + t.length + '.txt', t); const { chk, debtId } = damage(P.uid);
  await P.c('/api/goals', 'POST', { name: 'Pay off the card', target: 400, saved: 0 }); db.prepare('UPDATE goals SET debt_id=? WHERE user_id=?').run(debtId, P.uid);
  const before = dump(P.uid); assert.equal((await P.c('/api/repair/apply', 'POST', {})).status, 400, 'no backup, no repair');
  const sc = (await P.c('/api/repair/scan')).j; const g = sc.items[0].cards;
  const r = (await P.c('/api/repair/apply', 'POST', { backupConfirmed: true, overrides: { [g[0].key]: { name: 'Northwind card', apr: 28.24, confirmed: true }, [g[1].key]: { name: 'Lumen secured card', confirmed: true } } })).j; assert.ok(r.id);
  /* Phase B: these statements print neither a card number nor an issuer the repair can read, so only their balances tie them together; the person confirms each group (the repair screen's checkbox) */
  assert.ok(g.every(x => /only their balances tie them together/.test(x.needsConfirmation || '')));
  const ac = accounts(P.uid); assert.equal(ac.find(a => a.id === chk.id).type, 'checking'); const cards = ac.filter(a => a.type === 'credit card'); assert.deepEqual(cards.map(a => a.name).sort(), ['Lumen secured card', 'Northwind card']);
  assert.equal(db.prepare('SELECT count(*) n FROM transactions WHERE account_id=?').get(chk.id).n, 25); const ds = debts(P.uid); assert.equal(ds.length, 2); assert.ok(!ds.some(d => d.id === debtId));
  const nw = ds.find(d => d.name === 'Northwind card'); assert.equal(nw.balance, 590.25); assert.equal(nw.apr, 28.24, 'the value the person assigned'); const lu = ds.find(d => d.name === 'Lumen secured card'); assert.equal(lu.apr, null);
  assert.equal(db.prepare('SELECT debt_id FROM goals WHERE user_id=?').get(P.uid).debt_id, lu.id, 'the goal follows the card the old debt really was (matched by balance)');
  const ig = (await P.c('/api/integrity')).j; assert.notEqual(ig.level, 'critical', 'no longer contradictory');
  assert.equal((await P.c(`/api/repair/undo/${r.id}`, 'POST')).status, 200); assert.equal(dump(P.uid), before, 'undo restores every row exactly');
});
test('P0-13 guided re-import keeps goals, budgets, bills and typed data, clears document rows, reads text documents again with the corrected import; undo restores', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); await P.up('chk-aug.txt', S.checking[0]); await P.up('card-a.txt', S.cardA[0], { accountId: undefined });
  await P.c('/api/goals', 'POST', { name: 'Buffer', target: 500, saved: 0 }); await P.c('/api/budgets', 'POST', { category: 'Dining', amount: 150 }); const before = dump(P.uid);
  const plan = (await P.c('/api/repair/reimport')).j; assert.ok(plan.keeps.some(k => /goals/.test(k))); assert.equal(dump(P.uid), before, 'the preview changes nothing');
  assert.equal((await P.c('/api/repair/reimport', 'POST', {})).status, 400, 'backup first');
  const r = (await P.c('/api/repair/reimport', 'POST', { backupConfirmed: true })).j; assert.ok(r.report.length >= 2);
  assert.ok(r.report.some(x => x.status === 'read'), 'the checking statement is read again'); assert.ok(r.report.some(x => x.status === 'needs your answer' || x.status === 'not recognized'), 'the card statement asks, never attaches to checking');
  assert.equal(db.prepare('SELECT count(*) n FROM goals WHERE user_id=?').get(P.uid).n, 1); assert.equal(db.prepare('SELECT count(*) n FROM bills WHERE user_id=?').get(P.uid).n, 1); assert.equal(db.prepare('SELECT count(*) n FROM budgets WHERE user_id=?').get(P.uid).n, 1);
  assert.ok(accounts(P.uid).every(a => a.type !== 'credit card' || a.active === 0), 'no bank account ends up a card');
  assert.equal((await P.c(`/api/repair/undo/${r.id}`, 'POST')).status, 200); const after = JSON.parse(dump(P.uid)), b0 = JSON.parse(before); assert.deepEqual(after.t.map(x => x.amount), b0.t.map(x => x.amount)); assert.deepEqual(after.a.map(x => x.type), b0.a.map(x => x.type));
});

// ---------- privacy and invariants ----------
test('P0-14 privacy: the repair log is part of the profile (deleted with it, never exported); stored documents stay encrypted', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); for (const t of S.checking) await P.up('chk-' + t.length + '.txt', t); damage(P.uid);
  const sc = (await P.c('/api/repair/scan')).j; await P.c('/api/repair/apply', 'POST', { backupConfirmed: true, overrides: Object.fromEntries(sc.items.flatMap(it => it.cards).map(x => [x.key, { confirmed: true }])) }); assert.ok(sc.items.length);
  const ex = (await P.c('/api/export')).j; assert.equal(ex.repair_log, undefined, 'not in exports');
  const raw = db.prepare('SELECT data FROM documents WHERE user_id=? AND data IS NOT NULL LIMIT 1').get(P.uid); assert.ok(raw && !Buffer.from(raw.data).toString('utf8').includes('Payroll Deposit'), 'document bytes are encrypted');
  assert.ok(db.prepare('SELECT count(*) n FROM repair_log WHERE user_id=?').get(P.uid).n >= 1); await P.c('/api/account', 'DELETE', { password: 'replica-test-password' }); assert.equal(db.prepare('SELECT count(*) n FROM repair_log WHERE user_id=?').get(P.uid).n, 0, 'deleted with the profile');
});
test('P0-15 invariants over the whole replica upload: no cash account changes type; every "verified" debt has a value; no free-to-spend while obligations are unknown', async () => {
  const P = await person(); const types = () => Object.fromEntries(accounts(P.uid).map(a => [a.id, a.type])); const seen = {};
  const check = () => { for (const [id, t] of Object.entries(types())) { if (seen[id] && ['checking', 'savings'].includes(seen[id])) assert.equal(t, seen[id], 'a cash account never changes type'); seen[id] = t; }
    for (const d of debts(P.uid)) if (d.prov_balance === 'verified') assert.notEqual(d.balance, null); };
  for (const t of [...S.checking, ...S.cardA, ...S.cardB]) { await P.up('f' + Math.random() + '.txt', t); check(); }
  const pl = (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); assert.ok(pl.held, 'no bills on file -> held'); assert.equal(debts(P.uid).filter(d => /checking|Chime/i.test(d.name)).length, 0);
  const I = INT.check({ today, accounts: [{ id: 1, type: 'checking', name: 'X', active: 1 }], billCount: 0, noBills: true }); assert.ok(!I.suspend.freeToSpend, 'confirming "no bills" is the only other way to unlock it');
});
test('P0-16 the card grouping is institution-independent: renamed issuers and shuffled order still give the same two cards', () => {
  const st = [...S.cardA, ...S.cardB].map((t, i) => { const s = require('../src/statement').readStatement(t.replace(/Northwind Bank|Lumen Credit/g, 'Generic Issuer')); return { id: i + 1, doc_id: null, period_start: s.period.start, period_end: s.period.end, opening: s.beginning, closing: s.ending, format: 'card' }; }).reverse();
  const g = RP.groupCardStatements(st); assert.equal(g.length, 2); assert.deepEqual(g.map(x => x.statements.length), [3, 3]);
});
test('P0-17 a backup restore keeps which rows came from which statement (as a key that never points at a document), so a repaired profile restored on another device still repairs fully', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); for (const t of S.checking) await P.up('chk-' + t.length + '.txt', t); damage(P.uid);
  const ex = (await P.c('/api/export')).j; assert.equal((await P.c('/api/import', 'POST', { data: ex })).status, 200);
  const sts = db.prepare('SELECT doc_id FROM statements WHERE user_id=?').all(P.uid); assert.ok(sts.every(s => s.doc_id == null || s.doc_id < 0), 'negative keys only');
  const linked = db.prepare('SELECT count(*) n FROM transactions t WHERE t.user_id=? AND t.doc_id IN (SELECT doc_id FROM statements WHERE user_id=?)').get(P.uid, P.uid).n; assert.equal(linked, 41, '25 checking + 16 card rows still trace to their statements');
  const sc = (await P.c('/api/repair/scan')).j; assert.equal(sc.items[0].cards.reduce((s, g) => s + g.rows, 0), 16); assert.equal(sc.items[0].unlinkedRows, 0);
});

// ---------- Phase 0.1: the owner's five concerns (2026-12-01) ----------
const card = (issuer, start, end, previous, rows, extra = {}) => R.cardStatement({ issuer, start, end, previous, rows, minDue: 25, dueDate: day(20), apr: 24.99, limit: 1000, ...extra });
test('P0-18 two cards from the same issuer with no last four: the second is never filed into the first; a statement whose balance continues the first is; a zero balance continues nothing', async () => {
  const P = await person(); await P.up('chk.txt', S.checking[0]);
  const c1 = card('Northwind Bank', '2026-09-02', '2026-10-01', 400, [{ date: '2026-09-10', desc: 'Shop', amount: 20 }]); const c1next = card('Northwind Bank', '2026-10-02', '2026-11-01', 420, [{ date: '2026-10-10', desc: 'Shop', amount: 15 }]);
  const c2 = card('Northwind Bank', '2026-09-02', '2026-10-01', 150, [{ date: '2026-09-12', desc: 'Cafe', amount: 9 }]);
  const a1 = (await P.commit('c1.txt', c1, { newAccount: { name: 'First card' } })).j.accountId; db.prepare("UPDATE accounts SET institution='Northwind Bank' WHERE id=?").run(a1);
  const r2 = await P.up('c2.txt', c2); assert.equal(r2.status, 409, 'same issuer, same layout, but its balance does not continue the first card: asked, not merged');
  const r3 = (await P.up('c1next.txt', c1next)).j; assert.equal(r3.accountId, a1, 'the balance carries over to the cent: the next statement of the same card');
  const AC = require('../src/accounts'); const z = AC.matchAccount({ role: 'liability', institution: 'Northwind Bank', format: 'card', opening: 0, ending: -5, evidence: [] }, [{ id: 9, type: 'credit card', institution: 'Northwind Bank', formats: 'card', stmts: [{ opening: -20, closing: 0 }], active: 1, txCount: 3, stmtCount: 1 }]);
  assert.notEqual(z.confidence, 'high', 'a zero balance continues anything, so it is not evidence');
});
test('P0-19 an account the person set up is never claimed or retyped by a document, even while it is empty', async () => {
  const P = await person(); const a0 = accounts(P.uid)[0]; await P.c('/api/accounts/' + a0.id, 'PUT', { type: 'savings' }); assert.equal(accounts(P.uid)[0].identity_set, 'you');
  const r = await P.up('card.txt', S.cardA[0]); assert.equal(r.status, 409, 'a card statement does not claim the savings account the person set'); assert.equal(accounts(P.uid)[0].type, 'savings');
  const Q = await person(); const mine = (await Q.c('/api/accounts', 'POST', { name: 'Everyday', type: 'checking' })).j.id; await Q.c('/api/accounts/' + accounts(Q.uid)[0].id, 'PUT', { name: 'Old placeholder' });
  const rq = (await Q.commit('chk.txt', S.checking[0], { accountId: mine })).j; assert.equal(rq.accountId, mine); assert.equal(db.prepare('SELECT type FROM accounts WHERE id=?').get(mine).type, 'checking', 'chosen explicitly and the role fits: filed, type unchanged');
  // opposite (owner decision F-63): the untouched starting account is claimed by a first bank statement, never by a card statement
  const T = await person(); assert.equal((await T.up('card.txt', S.cardA[0])).status, 409); assert.equal(accounts(T.uid)[0].type, 'checking');
  const U = await person(); assert.equal((await U.up('chk.txt', S.checking[0])).status, 200); assert.equal(accounts(U.uid).length, 1); assert.equal(accounts(U.uid)[0].type, 'checking');
});
test('P0-20 repair never groups by issuer or closing day alone; a statement that could continue two cards needs the person to confirm', () => {
  const st = (id, end, opening, closing) => ({ id, doc_id: null, period_start: null, period_end: end, opening, closing, format: 'card' });
  // two cards, same closing day, no balance carry-over between them -> two groups, flagged as possibly the same
  const g = RP.groupCardStatements([st(1, '2026-09-01', -100, -120), st(2, '2026-09-01', -300, -310), st(3, '2026-10-01', -120, -130), st(4, '2026-10-01', -310, -330)]);
  assert.equal(g.length, 2); assert.deepEqual(g.map(x => x.statements.map(s => s.id)), [[1, 3], [2, 4]]);
  // a statement whose opening equals the closing of two different cards -> ambiguous, must be confirmed
  const a = RP.groupCardStatements([st(1, '2026-09-01', -100, -200), st(2, '2026-09-05', -50, -200), st(3, '2026-10-03', -200, -210)]); assert.ok(a.some(x => x.needsConfirmation));
});
test('P0-21 bills: "unknown" holds free-to-spend; "you confirmed none" does not; bills on file do not', async () => {
  const P = await person(); const a = accounts(P.uid)[0]; await P.c('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 900 });
  let ig = (await P.c('/api/integrity')).j; assert.equal(ig.billsState, 'unknown'); assert.ok(ig.suspend.freeToSpend); assert.equal(ig.issues.find(i => i.code === 'OBLIGATIONS_UNKNOWN').fix.alt.action, 'no_bills');
  await P.c('/api/facts', 'POST', { area: 'bills', key: 'no_bills', value: 'confirmed', kind: 'confirmed' }); ig = (await P.c('/api/integrity')).j; assert.equal(ig.billsState, 'you confirmed none'); assert.ok(!ig.suspend.freeToSpend);
  assert.ok(!(await P.c('/api/payday')).j.plans.find(x => x.payDate >= today).held);
});
test('P0-22 an overdraft is covered from optional money only: bills, minimums and essentials keep their amounts; any shortfall is stated with how banks recover it', async () => {
  const mk = async bal => { const P = await person({ bills: [['Rent', 1180, dom(6)]] }); await P.c('/api/debts', 'POST', { name: 'Card', balance: 500, apr: 20, min_payment: 35, due_day: dom(8) }); const a = accounts(P.uid)[0]; await P.c('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: bal }); return (await P.c('/api/payday')).j.plans.find(x => x.payDate >= today); };
  const base = await mk(50), over = await mk(-61.4), deep = await mk(-1500);
  const fixed = pl => pl.lines.filter(l => ['bill', 'min', 'essential', 'sinking', 'arrears', 'buffer', 'giving'].includes(l.kind)).map(l => [l.key.split('|')[0], l.amount]).sort();
  assert.deepEqual(fixed(over), fixed(base), 'nothing required is reduced'); { const ol = over.lines.find(l => l.kind === 'overdraft'); assert.ok(ol.amount === 61.4 || (ol.amount < 61.4 && /not covered by this paycheck/.test(ol.note)), 'covered in full, or the part this paycheck cannot cover is stated (depends on what the paycheck in view leaves; date-independent)'); }
  const od = deep.lines.find(l => l.kind === 'overdraft'); assert.ok(od.amount < 1500); assert.match(od.note, /not covered by this paycheck's optional lines.*Bills and essentials are not reduced.*bank/); assert.deepEqual(fixed(deep), fixed(base));
});
test('P0-23 freshness differs by kind: cash balances are held after 21 days; an old card balance is noted, not used as current; contractual terms do not expire by age', async () => {
  const P = await person({ bills: [['Rent', 1180, dom(20)]] }); const a = accounts(P.uid)[0]; await P.c('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 400 });
  await P.c('/api/debts', 'POST', { name: 'Store card', balance: 300, apr: 26.99, min_payment: 30, due_day: 5 }); db.prepare("UPDATE debts SET balance_date=? WHERE user_id=?").run(day(-60), P.uid);
  const ig = (await P.c('/api/integrity')).j; const old = ig.issues.find(i => i.code === 'DEBT_BALANCE_OLD'); assert.ok(old); assert.equal(old.level, 'info'); assert.ok(!ig.suspend.safeToSpend, 'a fresh cash balance still gives safe to spend');
  assert.equal(ig.freshness.cashBalance.holdAfterDays, 21); assert.match(ig.freshness.terms.note, /newer statement/); assert.ok(!ig.issues.some(i => /APR/.test(i.text)), 'an APR is not "stale" by age');
});
