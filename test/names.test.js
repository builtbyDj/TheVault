const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv;
const call = async (p, m = 'GET', b, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
test.before(async () => { const { server } = createApp(D.open(':memory:')); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('two profiles cannot share a name (case and spaces ignored); renaming into a taken name is refused', async () => {
  const a = await call('/api/signup', 'POST', { name: 'Jordan Lee', password: 'jordan-long-pass' }); assert.equal(a.status, 200);
  for (const name of ['Jordan Lee', 'jordan lee', '  JORDAN   LEE ']) {
    const r = await call('/api/signup', 'POST', { name, password: 'another-long-pass' }); assert.equal(r.status, 409, name); assert.match(r.json.error, /already uses the name/);
  }
  const hidden = await call('/api/signup', 'POST', { name: 'Sam', password: 'sam-long-password', hidden: true }); assert.equal(hidden.status, 200);
  assert.equal((await call('/api/signup', 'POST', { name: 'sam', password: 'sam-other-password' })).status, 409, 'hidden profiles count too');
  const b = await call('/api/signup', 'POST', { name: 'Jordan L', password: 'jordan-long-pass' }); assert.equal(b.status, 200, 'a different name is fine, even with the same password');
  assert.equal((await call('/api/me', 'PUT', { name: 'JORDAN LEE' }, b.json.token)).status, 409);
  assert.equal((await call('/api/me', 'PUT', { name: 'Jordan L.' }, b.json.token)).status, 200);
  assert.equal((await call('/api/me', 'PUT', { name: 'jordan l.' }, b.json.token)).status, 200, 'changing the case of your own name is fine');
});
