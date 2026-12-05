'use strict';
// Phase 4 real-world finding F-62: 14 of 15 documents were stored but nothing was read from them, the reasons lived only on the
// upload report (gone once it closed), and "Your first look" marked step 1 done. These tests hold the corrected behaviour:
// every stored document keeps how it was read and why, a stored document can be read again, the first-look step stays open
// while any document is unread, and calendar reminders and account deletion behave as stated. Synthetic documents only.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server');
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Docs person ' + (++n), password: 'docs-test-password' })).j.token; const c = call(t);
  const up = (name, text, withText = true) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text: withText ? text : undefined }); return { c, up, t }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const HS = R.household();
const stepOf = async P => (await P.c('/api/journey')).j.steps.find(s => s.key === 'upload');

test('P4-07 a statement waiting for its account stays listed with its reason after the report is gone; step 1 is not done until it is filed (F-62)', async () => {
  const P = await person(); assert.equal((await P.up('wallet-0.txt', HS.wallet[0])).status, 200, 'the first statement takes the starting account');
  const r = await P.up('checking-0.txt', HS.checking[0]); assert.equal(r.status, 409, 'a second account waits for confirmation'); const id = r.j.docId;
  // the report is gone: nothing on the client. The server still says what happened and why.
  let st = (await P.c('/api/documents/status')).j; assert.equal(st.total, 2); assert.equal(st.unread, 1); assert.equal(st.read, 1);
  const d = st.docs.find(x => x.id === id); assert.equal(d.id, id); assert.equal(d.status, 'needs your confirmation'); assert.equal(d.read, false); assert.match(d.note, /Not filed yet/); assert.ok(d.what && d.what !== 'unidentified', d.what);
  let s1 = await stepOf(P); assert.equal(s1.done, false, 'step 1 is not done while a document is unread'); assert.match(s1.detail, /1 not read yet/);
  // read it again from the stored copy: the same question comes back, so it can be confirmed
  const again = await P.c(`/api/documents/${id}/read`, 'POST', { text: HS.checking[0] }); assert.equal(again.status, 409); assert.equal(again.j.docId, id);
  const plan = (await P.c('/api/upload/plan', 'POST', { docs: [{ docId: id, text: HS.checking[0] }] })).j; const g = plan.groups[0];
  const conf = (await P.c('/api/upload/confirm', 'POST', { groups: [{ files: [{ docId: id, text: HS.checking[0] }], accountId: null, newAccount: { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }] })).j;
  assert.ok(conf.results.every(x => x.status === 'filed'), JSON.stringify(conf.results));
  st = (await P.c('/api/documents/status')).j; assert.equal(st.unread, 0); const d2 = st.docs.find(x => x.id === id); assert.equal(d2.status, 'filed'); assert.ok(d2.rows > 0); assert.ok(d2.account);
  s1 = await stepOf(P); assert.equal(s1.done, true); assert.doesNotMatch(s1.detail, /not read yet/);
});

test('P4-08 a document with no transactions says what the reader saw without repeating any of its words or amounts; it can be set aside and brought back', async () => {
  const P = await person(); const junk = 'Quarterly newsletter from Zephyrine Gardens\nOur tulips bloomed early\n03/14 Spring fair $12.50 entry\n';
  const r = await P.up('letter.txt', junk); assert.equal(r.status, 200); assert.equal(r.j.found, 0);
  let st = (await P.c('/api/documents/status')).j; const d = st.docs[0]; assert.equal(d.status, 'not read'); assert.equal(d.read, false);
  assert.match(d.note, /1 page, 3 lines of text and 1 line starting with a date/); for (const w of ['Zephyrine', 'tulips', '12.50', 'fair']) assert.ok(!d.note.includes(w), 'the reason never repeats the document: ' + w);
  st = (await P.c(`/api/documents/${d.id}/mark`, 'POST', { status: 'aside' })).j; assert.equal(st.unread, 0); assert.equal(st.docs[0].status, 'set aside'); assert.equal((await stepOf(P)).done, true);
  st = (await P.c(`/api/documents/${d.id}/mark`, 'POST', { status: 'unaside' })).j; assert.equal(st.unread, 1); assert.equal((await stepOf(P)).done, false);
  assert.equal((await P.c(`/api/documents/${d.id}/mark`, 'POST', { status: 'anything' })).status, 400);
});

test('P4-09 values read for review (a paystub) count as read only once reviewed; the stored original is returned only to its owner', async () => {
  const P = await person(); const stub = 'Earnings Statement\nExample Services Co\nPay Period: 11/01/2026 - 11/14/2026\nPay Date: 11/20/2026\nGross Pay $2,100.00\nNet Pay $1,640.00\nYTD Gross $42,000.00\n';
  const r = await P.up('stub.txt', stub); assert.equal(r.status, 200); assert.ok(r.j.extraction && r.j.extraction.type !== 'unknown'); assert.ok(r.j.docId);
  let st = (await P.c('/api/documents/status')).j; assert.equal(st.docs[0].status, 'values to review'); assert.equal(st.docs[0].read, false);
  st = (await P.c(`/api/documents/${r.j.docId}/mark`, 'POST', { status: 'reviewed' })).j; assert.equal(st.docs[0].read, true); assert.equal(st.unread, 0);
  const o = await P.c(`/api/documents/${r.j.docId}/original`); assert.equal(o.status, 200); assert.equal(Buffer.from(o.j.data, 'base64').toString('utf8'), stub);
  const Q = await person(); assert.equal((await Q.c(`/api/documents/${r.j.docId}/original`)).status, 404); assert.equal((await Q.c(`/api/documents/${r.j.docId}/read`, 'POST', { text: stub })).status, 404); assert.equal((await Q.c(`/api/documents/${r.j.docId}/mark`, 'POST', { status: 'aside' })).status, 404);
});

test('P4-10 a stored text document is read again from its stored copy when no text is sent; a document stored before reasons were kept says so', async () => {
  const P = await person(); assert.equal((await P.up('wallet-0.txt', HS.wallet[0])).status, 200);
  const r = await P.up('card-a-0.txt', HS.cardA[0]); assert.equal(r.status, 409); const id = r.j.docId;
  const again = await P.c(`/api/documents/${id}/read`, 'POST', {}); assert.equal(again.status, 409, 'read from the stored copy'); assert.equal(again.j.docId, id);
  // a document from an earlier build: stored, no rows and no recorded outcome
  const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id; db.prepare("DELETE FROM profile WHERE user_id=? AND key='doc_outcomes'").run(uid);
  const st = (await P.c('/api/documents/status')).j; const d = st.docs.find(x => x.id === id); assert.equal(d.status, 'not read'); assert.match(d.note, /no reason was recorded/); assert.equal(st.unread, 1); assert.equal(st.docs.find(x => x.id !== id).status, 'filed', 'a filed document is read whatever was recorded');
});

test('P4-11 the calendar file honours the reminder settings: topics, lead days and amounts; Delete my account removes only that Vault', async () => {
  const P = await person(); const due = new Date(Date.now() + 6 * 864e5).getUTCDate();
  await P.c('/api/bills', 'POST', { name: 'Phone', amount: 60, due_day: due });
  await P.c('/api/reminders/prefs', 'PUT', { leadDays: 1 });
  const get = async q => fetch(base + '/api/calendar.ics' + (q || ''), { headers: { authorization: 'Bearer ' + P.t } }).then(r => r.text());
  let ics = await get(); assert.match(ics, /SUMMARY:Phone\r\n/); assert.doesNotMatch(ics, /\$60/); assert.match(ics, /TRIGGER:-P0DT15H/, '9am the day before');
  await P.c('/api/reminders/prefs', 'PUT', { topics: { bills: false } }); ics = await get(); assert.doesNotMatch(ics, /SUMMARY:Phone/, 'bills turned off');
  const Q = await person(); await Q.c('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: due });
  assert.equal((await P.c('/api/account', 'DELETE', { password: 'docs-test-password' })).status, 200); assert.equal((await P.c('/api/bills')).status, 401, 'the deleted Vault is gone');
  const qb = (await Q.c('/api/bills')).j; assert.ok(JSON.stringify(qb).includes('Rent'), 'the other Vault is untouched');
});
