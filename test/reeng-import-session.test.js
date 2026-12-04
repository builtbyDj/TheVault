'use strict';
// Requirements 3, 4 and 5 (defects A1 and A3): an import session survives an interrupted upload, the same file sent again is a
// retry and never a second copy or a second set of rows, and every document shows its processing stages on their own -
// Received, Stored, Read, Extracted, Reconciled, Confirmed, Filed - with where it stopped and why. Synthetic documents only.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server');
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Session person ' + (++n), password: 'session-test-password' })).j.token; const c = call(t);
  const up = (name, text, extra = {}) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text, ...extra }); return { c, up }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const HS = R.household();
const stage = (d, name) => d.stages.find(s => s.name === name).state;

test('IS-01 (A1) an upload interrupted after 2 of 4 files: the 2 stored files and the 2 that never arrived are both known after the session ends', async () => {
  const P = await person(); const names = ['wallet-0.txt', 'checking-0.txt', 'checking-1.txt', 'savings-0.txt'];
  const b = (await P.c('/api/upload/batch', 'POST', { files: names.map(x => ({ name: x, size: 1000 })) })).j; assert.ok(b.batchId);
  assert.equal((await P.up(names[0], HS.wallet[0], { batchId: b.batchId, index: 0 })).status, 200);
  assert.equal((await P.up(names[1], HS.checking[0], { batchId: b.batchId, index: 1 })).status, 409, 'waits for its account');
  // the tab closes here. A new session (nothing on the client) asks the server what happened.
  const st = (await P.c('/api/documents/status')).j;
  assert.equal(st.total, 2); assert.deepEqual(st.missing.map(m => m.name), ['checking-1.txt', 'savings-0.txt']); assert.ok(st.missing.every(m => m.state === 'never arrived'));
  const waiting = st.docs.find(d => d.name === 'checking-0.txt'); assert.equal(waiting.status, 'needs your confirmation'); assert.equal(waiting.failure.stage, 'Confirmed'); assert.equal(stage(waiting, 'Read'), 'done'); assert.equal(stage(waiting, 'Extracted'), 'done'); assert.equal(stage(waiting, 'Filed'), 'not reached');
  const step = (await P.c('/api/journey')).j.steps.find(s => s.key === 'upload'); assert.equal(step.done, false, 'step 1 is not done while files are missing or waiting');
  // the missing files are chosen again: they join the same session, and nothing is stored twice
  assert.equal((await P.up(names[2], HS.checking[1], { batchId: b.batchId, index: 2 })).status, 409);
  const st2 = (await P.c('/api/documents/status')).j; assert.deepEqual(st2.missing.map(m => m.name), ['savings-0.txt']);
  const st3 = (await P.c('/api/upload/batch/dismiss', 'POST', {})).j; assert.equal(st3.missing.length, 0);
});

test('IS-02 (A3) the same file uploaded again is read again when it was not read, and never stored or filed twice', async () => {
  const P = await person(); const first = await P.up('wallet-0.txt', HS.wallet[0]); assert.equal(first.status, 200); const rows = first.j.added; assert.ok(rows > 0);
  // a file already read: reported, nothing added
  const again = await P.up('wallet-0 (copy).txt', HS.wallet[0]); assert.equal(again.status, 200); assert.equal(again.j.duplicate, true); assert.equal(again.j.added, 0); assert.match(again.j.note, /already in your Vault/);
  // a file that failed: a statement whose rows could not be read is stored and reported; sending it again reads it again (no second document)
  const broken = 'Unfamiliar Savings Bank\nStatement period 10/01/2026 - 10/31/2026\nBeginning balance $100.00\nEnding balance $90.00\nDeposits $0.00\nWithdrawals $10.00\nChecking account summary\n';
  const b1 = await P.up('odd.txt', broken); assert.equal(b1.status, 200); assert.equal(b1.j.found, 0);
  let st = (await P.c('/api/documents/status')).j; const d = st.docs.find(x => x.id === b1.j.docId); assert.equal(d.read, false); assert.ok(d.failure); assert.equal(d.failure.stage, 'Extracted'); assert.equal(stage(d, 'Stored'), 'done'); assert.equal(stage(d, 'Read'), 'done'); assert.equal(stage(d, 'Extracted'), 'stopped');
  const b2 = await P.up('odd.txt', broken); assert.equal(b2.j.retried, true); assert.equal(b2.j.docId, b1.j.docId, 'the same document, read again');
  st = (await P.c('/api/documents/status')).j; assert.equal(st.total, 2, 'no second copy is stored');
  const txn = db.prepare('SELECT count(*) n FROM transactions').get().n; await P.up('wallet-0.txt', HS.wallet[0]); assert.equal(db.prepare('SELECT count(*) n FROM transactions').get().n, txn, 'no row is added twice');
  assert.equal(rows, first.j.added);
});

test('IS-03 (requirement 5) stored, read, extracted, reconciled, confirmed and filed are separate stages', async () => {
  const P = await person(); const r = await P.up('wallet-0.txt', HS.wallet[0]); assert.equal(r.status, 200);
  const d = (await P.c('/api/documents/status')).j.docs[0]; assert.deepEqual(d.stages.map(s => s.name), ['Received', 'Stored', 'Read', 'Extracted', 'Reconciled', 'Confirmed', 'Filed']);
  assert.equal(d.reached, 'Filed'); assert.equal(d.failure, null); for (const s of d.stages) assert.equal(s.state, 'done', s.name);
  // a page with text but nothing financial: stored and read, stopped at Extracted, with the reason
  const L = await P.up('newsletter.txt', 'Springdale Community Garden\nAutumn newsletter\nOur harvest fair is on October 18.\n'); assert.equal(L.status, 200);
  const d2 = (await P.c('/api/documents/status')).j.docs.find(x => x.id === L.j.docId); assert.equal(stage(d2, 'Stored'), 'done'); assert.equal(stage(d2, 'Read'), 'done'); assert.equal(stage(d2, 'Extracted'), 'stopped'); assert.equal(stage(d2, 'Filed'), 'not reached'); assert.match(d2.failure.reason, /No transactions were recognized/);
});

test('IS-04 (requirement 4) a failure while filing leaves nothing half-filed, and the retry files the whole document once', async () => {
  const P = await person(); const r0 = await P.up('wallet-0.txt', HS.wallet[0]); assert.equal(r0.status, 200);
  const before = db.prepare('SELECT count(*) n FROM transactions').get().n;
  // make the statement record fail after the rows were written: the whole filing must roll back
  const orig = db.prepare.bind(db); let armed = true;
  db.prepare = sql => { if (armed && /^INSERT INTO statements/.test(sql)) { armed = false; throw new Error('simulated failure while filing'); } return orig(sql); };
  try { const bad = await P.up('wallet-1.txt', HS.wallet[1]); assert.ok(bad.status >= 400 || bad.j.found === 0, JSON.stringify(bad.j).slice(0, 200)); } finally { db.prepare = orig; }
  assert.equal(db.prepare('SELECT count(*) n FROM transactions').get().n, before, 'no row of the failed document remains');
  const st = (await P.c('/api/documents/status')).j; const d = st.docs.find(x => x.name === 'wallet-1.txt'); assert.ok(d, 'the document itself is stored'); assert.equal(d.rows, 0); assert.equal(d.read, false);
  const retry = await P.up('wallet-1.txt', HS.wallet[1]); assert.equal(retry.j.retried, true); assert.ok(retry.j.added > 0);
  const after = db.prepare('SELECT count(*) n FROM transactions').get().n; assert.equal(after, before + retry.j.added);
  const again = await P.up('wallet-1.txt', HS.wallet[1]); assert.equal(again.j.duplicate, true); assert.equal(db.prepare('SELECT count(*) n FROM transactions').get().n, after);
});
