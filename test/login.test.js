// Log in by name: works for hidden profiles too, and the app knows when a Vault exists even if none is shown on the picker.
const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv;
const call = async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
test.before(async () => { srv = createApp(D.open(':memory:')).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
test('a hidden profile is not on the picker but can log in by name (any capitalization); wrong password and unknown name are refused', async () => {
  assert.equal((await call('/api/profiles/any')).json.any, false);
  assert.equal((await call('/api/signup', 'POST', { name: 'Dee Jay', password: 'login-test-pass', hidden: true })).status, 200);
  assert.equal((await call('/api/profiles')).json.length, 0); assert.equal((await call('/api/profiles/any')).json.any, true);
  assert.equal((await call('/api/login', 'POST', { name: 'dee  jay', password: 'wrong-password' })).status, 401);
  assert.match((await call('/api/login', 'POST', { name: 'Nobody', password: 'login-test-pass' })).json.error, /No Vault with that name/);
  const ok = await call('/api/login', 'POST', { name: 'DEE JAY', password: 'login-test-pass' }); assert.equal(ok.status, 200); assert.ok(ok.json.token);
});
