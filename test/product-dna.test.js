'use strict';
// Product DNA corrections (owner approval 2026-12-05), server side. The browser edition's own encryption layer is tested in
// the browser (reengineering/evidence/scripts/security-ui.js); these tests cover the rules the in-page server enforces in both.
//   PD-03 change password: the current password is required, the new one must be 10+ characters and different, documents stay readable
//   PD-07 deleting a Vault needs its password; a wrong or missing password deletes nothing
//   PD-04 auto-lock setting: 10 minutes unless chosen; only Off, 5, 10, 15 or 30
const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const PW = 'first-password-1';
async function person() { const name = 'DNA person ' + (++n); const t = (await call()('/api/signup', 'POST', { name, password: PW })).j.token; return { name, c: call(t) }; }
const login = (name, password) => call()('/api/login', 'POST', { name, password });
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('PD-03 change password: wrong current, short, or unchanged passwords change nothing', async () => {
  const P = await person(); const before = db.prepare('SELECT pw_hash, dek_enc FROM users WHERE display_name=?').get(P.name);
  let r = await P.c('/api/password', 'POST', { current: 'not-my-password', next: 'second-password-2' }); assert.equal(r.status, 403, 'a wrong re-typed password is 403, never 401: 401 would sign the person out'); assert.equal(r.j.field, 'current'); assert.match(r.j.error, /Nothing was changed/);
  r = await P.c('/api/password', 'POST', { current: PW, next: 'short' }); assert.equal(r.status, 400); assert.equal(r.j.field, 'next');
  r = await P.c('/api/password', 'POST', { current: PW, next: PW }); assert.equal(r.status, 400);
  assert.deepEqual(db.prepare('SELECT pw_hash, dek_enc FROM users WHERE display_name=?').get(P.name), before);
  assert.equal((await login(P.name, PW)).status, 200);
});

test('PD-03 change password: the new password opens the Vault, the old one no longer does, and stored documents stay readable', async () => {
  const P = await person(); const text = 'BRIGHTWATER FEDERAL BANK\nStatement Period 11/01/2026 through 11/30/2026\n11/04 GREENLEAF MARKET 52.30';
  const up = await P.c('/api/upload', 'POST', { name: 'note.txt', mime: 'text/plain', data: Buffer.from(text).toString('base64'), text }); const docId = (await P.c('/api/documents')).j[0].id; assert.ok(docId, JSON.stringify(up.j).slice(0, 200));
  const r = await P.c('/api/password', 'POST', { current: PW, next: 'second-password-2' }); assert.equal(r.status, 200);
  assert.equal((await login(P.name, PW)).status, 401); const L = await login(P.name, 'second-password-2'); assert.equal(L.status, 200);
  const o = await call(L.j.token)(`/api/documents/${docId}/original`); assert.equal(o.status, 200); assert.equal(Buffer.from(o.j.data, 'base64').toString(), text, 'the document encrypted before the change opens after it');
  assert.ok(db.prepare("SELECT 1 FROM audit WHERE action='password_changed'").get());
});

test('PD-03 five wrong current passwords pause password changes for a few minutes', async () => {
  const P = await person(); for (let i = 0; i < 5; i++) assert.equal((await P.c('/api/password', 'POST', { current: 'wrong-' + i + '-password', next: 'second-password-2' })).status, 403);
  assert.equal((await P.c('/api/password', 'POST', { current: PW, next: 'second-password-2' })).status, 429);
});

test('PD-07 deleting a Vault needs its password: missing or wrong deletes nothing, the right one deletes only this Vault', async () => {
  const P = await person(), Q = await person(); await P.c('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 });
  let r = await P.c('/api/account', 'DELETE'); assert.equal(r.status, 403); assert.match(r.j.error, /Nothing was deleted/);
  r = await P.c('/api/account', 'DELETE', { password: 'not-my-password' }); assert.equal(r.status, 403); assert.equal((await P.c('/api/bills')).j.length, 1, 'nothing deleted');
  r = await P.c('/api/account', 'DELETE', { password: PW }); assert.equal(r.status, 200); assert.equal((await P.c('/api/bills')).status, 401); assert.equal((await login(P.name, PW)).status, 401);
  assert.equal((await login(Q.name, PW)).status, 200, "another person's Vault is untouched");
});

test('PD-04 auto-lock is 10 minutes unless chosen; only Off, 5, 10, 15 or 30 minutes are accepted', async () => {
  const P = await person(); assert.deepEqual((await P.c('/api/security')).j, { autolockMinutes: 10, choices: [0, 5, 10, 15, 30] });
  assert.equal((await P.c('/api/security', 'PUT', { autolockMinutes: 7 })).status, 400);
  for (const v of [0, 5, 15, 30, 10]) { assert.equal((await P.c('/api/security', 'PUT', { autolockMinutes: v })).status, 200); assert.equal((await P.c('/api/security')).j.autolockMinutes, v); }
});

test('PD-09 no browser pop-ups: every confirmation, question and notice uses the Vault\'s own dialog', () => {
  const fs = require('fs'), path = require('path'); const pub = path.join(__dirname, '..', 'public');
  const files = ['index.html', ...fs.readdirSync(pub).filter(f => /^vault-.*\.js$/.test(f))]; const found = [];
  for (const f of files) { const s = fs.readFileSync(path.join(pub, f), 'utf8'); for (const m of s.matchAll(/(?<![\w.$])(confirm|prompt|alert)\(/g)) found.push(f + ': ' + m[1]); }
  assert.deepEqual(found, []);
});

test('PD-10 and the build: the 404 page, the page description, and the security script in both editions', () => {
  const fs = require('fs'), path = require('path'); const root = path.join(__dirname, '..');
  assert.ok(fs.existsSync(path.join(root, 'public', '404.html'))); const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(html, /<meta name="description" content="[^"]{40,}">/); assert.match(html, /<script src="vault-sec\.js"><\/script><\/body>/);
  assert.match(fs.readFileSync(path.join(root, 'scripts', 'build-web.js'), 'utf8'), /'vault-sec\.js'\]\) \{ const tag/);
});
