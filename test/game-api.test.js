const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, db, T, T2, ME;
const call = async (p, m = 'GET', b, tok = T) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, json: j }; };
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('signup with just a name + avatar; profile picker lists people (no emails, no money)', async () => {
  const r = await call('/api/signup', 'POST', { name: 'Jordan', password: 'jordan-long-pass', avatar: { species: 'cat', color: 'teal', eyes: 'happy', mouth: 'grin' } }, null); assert.equal(r.status, 200); T = r.json.token;
  T2 = (await call('/api/signup', 'POST', { name: 'Sam', password: 'sam-long-password', hidden: true }, null)).json.token;
  const pr = (await call('/api/profiles', 'GET', null, null)).json; assert.equal(pr.length, 1, 'hidden profiles are not listed'); assert.equal(pr[0].name, 'Jordan'); assert.equal(pr[0].avatar.species, 'cat'); assert.equal(pr[0].email, undefined); assert.equal(pr[0].level, 1);
  ME = pr[0].id; assert.equal((await call('/api/login', 'POST', { id: ME, password: 'wrong-password!' }, null)).status, 401);
  assert.equal((await call('/api/login', 'POST', { id: ME, password: 'jordan-long-pass' }, null)).status, 200);
  assert.equal((await call('/api/signup', 'POST', { name: '', password: 'x' }, null)).status, 400);
});
test('real actions earn XP once; quests and weather come back', async () => {
  let g = (await call('/api/game')).json; assert.ok(g.level.xp >= 70, 'welcome + avatar'); assert.equal(g.me.name, 'Jordan'); assert.ok(g.quests.length > 0); assert.ok(g.weather.icon); assert.ok(g.mri.scores.length === 8, 'one MRI (re-engineering Phase 2): the same eight areas Financial DNA shows'); { const dna = (await call('/api/dna')).json; if (dna && dna.mri) assert.deepEqual(g.mri.scores.map(s => s.score), dna.mri.scores.map(s => s.score)); }
  for (const m of ['March', 'April']) await call('/api/paste', 'POST', { text: fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8') });
  await call('/api/game/lesson', 'POST', { id: 'apr' }); await call('/api/game/lesson', 'POST', { id: 'apr' });
  assert.equal((await call('/api/game/lesson', 'POST', { id: 'nope' })).status, 400);
  const before = g.level.xp; g = (await call('/api/game')).json;
  assert.ok(g.level.xp > before); assert.equal(g.recent.filter(e => e.key === 'lesson:apr').length, 1, 'lesson XP is one-time');
  assert.ok(g.quests.find(q => q.id === 'lesson').done); assert.ok(g.recent.some(e => e.key.startsWith('setup:statements')));
  assert.equal((await call('/api/game/daily', 'POST')).json.awarded, true); assert.equal((await call('/api/game/daily', 'POST')).json.awarded, false);
  assert.ok(g.streak.current >= 1 && g.streak.activeThisWeek);
});
test('debt boss: paying a debt off defeats it, grants keys and unlocks the crown', async () => {
  await call('/api/debts', 'POST', { name: 'Store Card', balance: 450, apr: 26.99, min_payment: 35, card_limit: 600 });
  let g = (await call('/api/game')).json; const boss = g.bosses.find(b => b.name === 'Store Card'); assert.equal(boss.kind, 'Dragon'); assert.equal(boss.hpPct, 100); assert.equal(boss.attack, 10.12);
  assert.equal(g.catalog.hat.find(h => h.id === 'crown').locked, true);
  await call('/api/debts/' + boss.id, 'PUT', { balance: 200 }); g = (await call('/api/game')).json; assert.equal(g.bosses.find(b => b.id === boss.id).damage, 250); assert.ok(g.recent.some(e => e.key === 'paydown:2'));
  await call('/api/debts/' + boss.id, 'PUT', { balance: 0 }); g = (await call('/api/game')).json;
  const b2 = g.bosses.find(b => b.id === boss.id); assert.equal(b2.defeated, true); assert.ok(g.recent.some(e => e.key === 'boss:' + boss.id && e.keys === 3));
  assert.equal(g.catalog.hat.find(h => h.id === 'crown').owned, true); assert.ok(g.fresh.some(e => e.key.startsWith('boss:')));
  const av = { ...g.me.avatar, hat: 'crown' }; assert.equal((await call('/api/me', 'PUT', { avatar: av })).status, 200);
  assert.equal((await call('/api/me', 'PUT', { avatar: { ...av, species: 'dragon' } })).status, 400, 'dragon needs level 10');
  await call('/api/game/seen', 'POST'); assert.equal((await call('/api/game')).json.fresh.length, 0);
});
test('shop spends keys and never goes negative', async () => {
  let g = (await call('/api/game')).json; const keys = g.keys.balance; assert.ok(keys >= 3);
  const r = await call('/api/game/buy', 'POST', { slot: 'pet', id: 'coin' }); assert.equal(r.status, 200); g = (await call('/api/game')).json; assert.equal(g.keys.balance, keys - 2); assert.equal(g.catalog.pet.find(x => x.id === 'coin').owned, true);
  assert.equal((await call('/api/game/buy', 'POST', { slot: 'pet', id: 'coin' })).status, 400);
  let n = 0; while (n++ < 20 && (await call('/api/game/buy', 'POST', { slot: 'aura', id: 'sparkle' })).status === 200); g = (await call('/api/game')).json; assert.ok(g.keys.balance >= 0);
});
test('life sim, capsules, budgets, CSV import', async () => {
  // R-01 repair (Phase 3): replacement income used to default to 0; now it must be given (0 is a valid answer).
  assert.equal((await call('/api/game/life', 'POST', { event: 'job_loss', params: { months: 2 } })).status, 422);
  const l = await call('/api/game/life', 'POST', { event: 'job_loss', params: { months: 2, replacement: 0 } }); assert.equal(l.status, 200); assert.ok(l.json.steps.length);
  assert.equal((await call('/api/capsules', 'POST', { message: '' })).status, 400);
  assert.equal((await call('/api/capsules', 'POST', { message: 'Proud of you', unlock_when: 'date', unlock_date: '2020-01-01' })).status, 200);
  assert.equal((await call('/api/capsules', 'POST', { message: 'Debt free!', unlock_when: 'debt_free' })).status, 200);
  const caps = (await call('/api/game')).json.capsules; const open = caps.find(c => c.ready && c.unlock_when === 'date'); assert.equal(open.message, 'Proud of you');
  assert.equal((await call(`/api/capsules/${open.id}/open`, 'POST')).json.message, 'Proud of you');
  const sealed = caps.find(c => c.unlock_when === 'debt_free'); assert.equal(sealed.ready, true, 'Store Card is paid off and it was the only debt');
  const bd = (await call('/api/budget')).json; assert.ok(bd.rows.length > 0); assert.equal(bd.month, '2026-04');
  await call('/api/budgets', 'POST', { category: 'Dining', amount: 150 }); const bd2 = (await call('/api/budget')).json; const dn = bd2.rows.find(r => r.category === 'Dining'); assert.equal(dn.budget, 150); assert.equal(dn.source, 'you set');
  const acct0 = (await call('/api/accounts')).json.accounts[0].id; /* a CSV names no account: the person chooses it (re-engineering Phase 0: no silent assignment) */ assert.equal((await call('/api/paste', 'POST', { text: 'Date,Description,Amount\n2026-11-01,Corner Store,-12.00\n' })).status, 409);
  const c = await call('/api/paste', 'POST', { accountId: acct0, text: 'Date,Description,Amount\n2026-11-01,Corner Store,-12.00\n2026-11-02,Payroll Acme,900.00\n' }); assert.equal(c.json.format, 'csv'); assert.equal(c.json.added, 2); assert.equal(c.json.reconciles, null);
  const tx = (await call('/api/transactions')).json; assert.equal(tx.find(t => t.description === 'Payroll Acme').category, 'Income');
});
test('payroll keywords re-categorize deposits; AI key is never echoed back or exported', async () => {
  await call('/api/paste', 'POST', { accountId: (await call('/api/accounts')).json.accounts[0].id, text: 'Date,Description,Amount\n2026-11-03,Hope Family Developme,800.00\n' });
  assert.equal((await call('/api/transactions')).json.find(t => /Hope/.test(t.description)).category, 'Other deposit');
  await call('/api/profile', 'POST', { key: 'payroll_keywords', value: 'family developme', provenance: 'verified' });
  assert.equal((await call('/api/transactions')).json.find(t => /Hope/.test(t.description)).category, 'Income');
  const me = await call('/api/me', 'PUT', { aiKey: 'sk-ant-test-123' }); assert.equal(me.json.aiKeySet, true);
  const st = (await call('/api/state')).json; assert.equal(JSON.stringify(st).includes('sk-ant-test'), false);
  const ex = (await call('/api/export')).json; assert.equal(JSON.stringify(ex).includes('sk-ant-test'), false);
  await call('/api/me', 'PUT', { aiKey: '' }); assert.equal((await call('/api/me')).json.aiKeySet, false);
});
test('export -> import round trip into a fresh account keeps money data and game progress', async () => {
  const ex = (await call('/api/export')).json; assert.equal(ex.vault, 'export-v3', 'changed in Phase 0 final: a new marker so older builds refuse backups they would misread'); assert.ok(ex.xp_events.length > 5);
  const T3 = (await call('/api/signup', 'POST', { name: 'Restore', password: 'restore-long-pass' }, null)).json.token;
  const r = await call('/api/import', 'POST', { data: ex }, T3); assert.equal(r.status, 200);
  await call('/api/game'); await call('/api/game', 'GET', null, T3); const a = (await call('/api/game')).json, b = (await call('/api/game', 'GET', null, T3)).json;
  if (b.level.xp !== a.level.xp) console.log(a.recent.map(e => e.key).filter(k => !b.recent.some(x => x.key === k)), b.recent.map(e => e.key).filter(k => !a.recent.some(x => x.key === k)));
  assert.equal(b.level.xp, a.level.xp); assert.equal(b.me.name, 'Restore', '"Jordan" is taken on this device, so the restored profile keeps its own name'); assert.deepEqual(b.me.avatar, a.me.avatar); assert.equal((await call('/api/transactions', 'GET', null, T3)).json.length, (await call('/api/transactions')).json.length);
  assert.equal(b.bosses.find(x => x.name === 'Store Card').defeated, true); assert.equal((await call('/api/import', 'POST', { data: { nope: 1 } }, T3)).status, 400);
});
test('isolation: the other person sees none of it, and delete wipes game tables', async () => {
  const g = (await call('/api/game', 'GET', null, T2)).json; assert.equal(g.bosses.length, 0); assert.equal(g.capsules.length, 0); assert.ok(g.level.xp < 100);
  await call('/api/account', 'DELETE', { password: 'jordan-long-pass' }); for (const t of ['xp_events', 'game', 'debt_peaks', 'capsules', 'budgets']) assert.equal(db.prepare(`SELECT count(*) c FROM ${t} WHERE user_id=?`).get(ME).c, 0, t);
});
test('sample data loads into an empty profile, refuses a full one, and clears', async () => {
  const t = (await call('/api/signup', 'POST', { name: 'Demo', password: 'demo-long-password' }, null)).json.token;
  const r = await call('/api/demo', 'POST', null, t); assert.equal(r.status, 200); assert.ok(r.json.state.transactionCount > 200); assert.equal(r.json.state.debts.length, 3);
  assert.equal(r.json.state.onboarding.every(x => x.done), true, 'sample covers every setup step');
  const pd = (await call('/api/payday', 'GET', null, t)).json; assert.ok(pd.plans.length > 0);
  const g = (await call('/api/game', 'GET', null, t)).json; assert.equal(g.bosses.length, 3); assert.notEqual(g.weather.sky, 'fog'); assert.ok(g.mri.overall != null);
  assert.equal((await call('/api/demo', 'POST', null, t)).status, 409);
  const c = await call('/api/demo', 'DELETE', null, t); assert.equal(c.json.state.transactionCount, 0); assert.equal(c.json.state.debts.length, 0);
});
test('clearing sample data takes back the XP the sample earned (setup, bosses...) but keeps personal XP', async () => {
  const t = (await call('/api/signup', 'POST', { name: 'Demo2', password: 'demo-long-password' }, null)).json.token;
  await call('/api/game/lesson', 'POST', { id: 'apr' }, t); const before = (await call('/api/game', 'GET', null, t)).json.level.xp;
  await call('/api/demo', 'POST', null, t); const mid = (await call('/api/game', 'GET', null, t)).json.level.xp; assert.ok(mid > before + 300);
  await call('/api/demo', 'DELETE', null, t); const g = (await call('/api/game', 'GET', null, t)).json; assert.ok(g.recent.some(e => e.key === 'lesson:apr')); assert.ok(!g.recent.some(e => e.key.startsWith('setup:'))); assert.ok(g.keys.balance >= 0);
});
