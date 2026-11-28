// Audit harness: fixed test clock, in-memory database, the app's real HTTP API (src/server.js createApp).
// Synthetic data only. No network except a stubbed api.anthropic.com when a scenario asks for it.
'use strict';
const REPO = process.env.VAULT_REPO || '/home/user/TheVault';
const REAL = Date; const FIXED = REAL.parse(process.env.AUDIT_NOW || '2026-11-16T12:00:00Z');
class FakeDate extends REAL { constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); } static now() { return FIXED; } }
global.Date = FakeDate;
const D = require(REPO + '/src/db'); const { createApp } = require(REPO + '/src/server');
const F = require('./fixtures');
const realFetch = global.fetch;
let aiStub = null; // (url, init) => Response-like, for api.anthropic.com only
global.fetch = async (url, init) => { const u = String(url); if (/api\.anthropic\.com/.test(u)) { if (!aiStub) throw new Error('network blocked in audit'); return aiStub(u, init); } return realFetch(url, init); };
const setAiStub = f => { aiStub = f; };

async function newApp() {
  const db = D.open(':memory:'); const { server } = createApp(db);
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (p, m = 'GET', b, tok) => { const r = await realFetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, j }; };
  const signup = async (name = 'Audit Person', pw = 'audit-password-123') => (await call('/api/signup', 'POST', { name, password: pw })).j.token;
  return { db, server, call, signup, close: () => server.close() };
}
// The "Add a month" path the UI uses: preview, then commit the rows it shows (optionally including rows flagged duplicate).
async function importText(app, tok, text, { name = 'statement.txt', accountId, newAccount, includeDuplicates = true, xferFromPreview = true } = {}) {
  const pv = await app.call('/api/import/preview', 'POST', { name, data: Buffer.from(text).toString('base64'), mime: 'text/plain', accountId }, tok);
  if (pv.status !== 200 || pv.j.kind !== 'transactions') return { preview: pv };
  const acct = accountId || pv.j.account.chosen || undefined;
  const rows = pv.j.transactions.filter(t => includeDuplicates || !t.duplicate).map(t => ({ date: t.date, description: t.description, amount: t.amount, type: t.type, category: t.category, xfer: xferFromPreview ? t.xfer : false }));
  const cm = await app.call('/api/import/commit', 'POST', { name, text, transactions: rows, accountId: acct, newAccount: acct ? undefined : newAccount }, tok);
  return { preview: pv, commit: cm };
}
module.exports = { newApp, importText, setAiStub, F, D, REPO, FIXED: new REAL(FIXED).toISOString().slice(0, 10) };
