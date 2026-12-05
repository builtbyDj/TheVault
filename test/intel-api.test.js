const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, T, db;
const call = async (p, m = 'GET', b, tok = T) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; T = (await call('/api/signup', 'POST', { email: 'i@x.com', password: 'a-long-password-1' }, null)).json.token; });
test.after(() => srv.close());
test('intelligence overview works on real statements and respects discovery answers', async () => {
  for (const m of ['March', 'April', 'May', 'June']) await call('/api/paste', 'POST', { text: fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8') });
  await call('/api/profile', 'POST', { key: 'disc_protected', value: 'Dining', provenance: 'verified' }); await call('/api/profile', 'POST', { key: 'emergency_saved', value: 0.61, provenance: 'verified' });
  await call('/api/income_entries', 'POST', { stream: 'Braids', kind: 'freelance', date: '2026-10-05', amount: 200, expense: 50, hours: 5 });
  await call('/api/deadlines', 'POST', { name: 'Insurance renewal', date: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), kind: 'insurance' });
  await call('/api/negotiations', 'POST', { bill: 'Comcast', old_amount: 70.58, new_amount: 55, date: '2026-10-01' });
  const o = (await call('/api/intel/overview')).json;
  assert.ok(o.spending.monthsAnalyzed >= 4); assert.equal(o.spending.savingsIdeas.some(x => /dining/i.test(x.what)), false, 'protected Dining must not be suggested');
  assert.ok(o.emergency.order.includes('$1,000 starter')); assert.equal(o.streams.streams.length, 1); assert.ok(o.deadlines.some(d => d.name === 'Insurance renewal')); assert.equal(o.negotiation.savings.annual, 186.96);
  assert.ok(o.pivots.length >= 1); assert.ok(o.savingsDiscovery.programs.length > 5); assert.ok(o.weekly.spentThisWeek >= 0);
});
test('descriptions are redacted, scenarios and letters work, new data is isolated and deleted', async () => {
  assert.equal(db.prepare("SELECT count(*) c FROM transactions WHERE description GLOB '*[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]*'").get().c, 0);
  await call('/api/debts', 'POST', { name: 'Card', balance: 3000, apr: 24.99, min_payment: 90, due_day: 5 });
  assert.ok((await call('/api/intel/scenario', 'POST', { type: 'raise', annual: 5000, netMonthly: 300 })).json.after); /* changed in Phase 2 (P2-14): take-home given, no assumed tax */ assert.equal((await call('/api/intel/scenario', 'POST', { type: 'bad' })).status, 400);
  assert.ok((await call('/api/intel/letter', 'POST', { type: 'goodwill', fields: { creditor: 'Bank' } })).json.text.includes('Bank'));
  const T2 = (await call('/api/signup', 'POST', { email: 'j@x.com', password: 'another-long-pass-2' }, null)).json.token; assert.equal((await call('/api/income_entries', 'GET', null, T2)).json.length, 0);
  await call('/api/account', 'DELETE', { password: 'a-long-password-1' }); for (const t of ['income_entries', 'deadlines', 'negotiations']) assert.equal(db.prepare(`SELECT count(*) c FROM ${t} WHERE user_id=1`).get().c, 0);
});
