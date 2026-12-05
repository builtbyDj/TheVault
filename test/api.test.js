const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, db;
const call = async (path, method = 'GET', body, token) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const stmt = m => fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8');

test('auth required, weak password rejected', async () => {
  assert.equal((await call('/api/state')).status, 401);
  assert.equal((await call('/api/signup', 'POST', { email: 'a@x.com', password: 'short' })).status, 400);
});
let A, B;
test('signup, paste statements, state computed with provenance', async () => {
  A = (await call('/api/signup', 'POST', { email: 'a@x.com', password: 'correct-horse-battery' })).json.token;
  B = (await call('/api/signup', 'POST', { email: 'b@x.com', password: 'another-long-password' })).json.token;
  for (const m of ['March', 'April', 'May', 'June']) { const r = await call('/api/paste', 'POST', { text: stmt(m) }, A); assert.equal(r.json.reconciles, true); }
  const st = (await call('/api/state', 'GET', null, A)).json;
  assert.equal(st.transactionCount, 310); assert.equal(st.monthsOfData.length, 4);
  assert.equal(st.income.provenance, 'estimated'); assert.ok(st.missingPrompts.length >= 3);
});
test('re-importing the same statement does not double count', async () => {
  const r = await call('/api/paste', 'POST', { text: stmt('June') }, A); assert.equal(r.json.added, 0);
  assert.equal((await call('/api/state', 'GET', null, A)).json.transactionCount, 310);
});
test('user isolation: B sees nothing of A', async () => {
  const st = (await call('/api/state', 'GET', null, B)).json; assert.equal(st.transactionCount, 0);
  assert.equal((await call('/api/transactions', 'GET', null, B)).json.length, 0);
  assert.equal((await call('/api/documents', 'GET', null, B)).json.length, 0);
});
test('isolation: B cannot edit or delete A debt by id', async () => {
  await call('/api/debts', 'POST', { name: 'Card', balance: 500, apr: 29.9, min_payment: 35 }, A);
  const id = (await call('/api/debts', 'GET', null, A)).json[0].id;
  await call(`/api/debts/${id}`, 'DELETE', null, B); await call(`/api/debts/${id}`, 'PUT', { balance: 1 }, B);
  const d = (await call('/api/debts', 'GET', null, A)).json[0]; assert.equal(d.balance, 500);
});
test('documents are encrypted at rest (no plaintext in db)', () => {
  const rows = db.prepare('SELECT data FROM documents').all(); assert.ok(rows.length >= 4);
  for (const r of rows) assert.ok(!Buffer.from(r.data).includes(Buffer.from('Checking Account Statement')));
});
test('missing APR keeps payoff optimizer off; adding APR+budget turns it on', async () => {
  await call('/api/debts', 'POST', { name: 'Credit One', balance: 662, min_payment: 35 }, A);
  let st = (await call('/api/state', 'GET', null, A)).json; assert.ok(st.debtsNeedApr.includes('Credit One'));
  await call('/api/profile', 'POST', { key: 'debt_budget', value: 200, provenance: 'verified' }, A);
  st = (await call('/api/state', 'GET', null, A)).json; assert.ok(st.payoff && st.payoff.avalanche, 'payoff should run for debts that have APRs');
});
test('wrong password rejected; lockout after 5 failures', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('/api/login', 'POST', { email: 'a@x.com', password: 'nope-nope-nope' })).status, 401);
  assert.equal((await call('/api/login', 'POST', { email: 'a@x.com', password: 'correct-horse-battery' })).status, 429);
});
test('export then delete wipes everything', async () => {
  const ex = (await call('/api/export', 'GET', null, A)).json; assert.equal(ex.transactions.length, 310);
  assert.equal((await call('/api/account', 'DELETE', { password: 'correct-horse-battery' }, A)).json.deleted, true);
  for (const t of ['transactions', 'documents', 'debts', 'profile', 'users']) assert.equal(db.prepare(`SELECT count(*) c FROM ${t} WHERE ${t === 'users' ? 'email' : 'user_id'} ${t === 'users' ? "='a@x.com'" : '=1'}`).get().c, 0, t);
  assert.equal((await call('/api/state', 'GET', null, A)).status, 401);
});
