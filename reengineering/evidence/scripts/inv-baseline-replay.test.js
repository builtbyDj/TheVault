// INV-1 / INV-3 / INV-5 replay against the baseline code (08aab62, the version in use during the real-world investigation).
// Synthetic replica statements only. Usage: node --test inv1.test.js  (BASE = a worktree of 08aab62: git worktree add --detach <dir> 08aab62)
const test = require('node:test'); const B = process.env.BASE;
const R = require(require('path').join(__dirname, '../../../test/replica')); const D = require(B + '/src/db'); const { createApp } = require(B + '/src/server');
test('baseline replay', async () => {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  const t = (await call()('/api/signup', 'POST', { name: 'inv', password: 'inv-password-123' })).j.token; const c = call(t);
  const S = R.caseSet(); const files = [...S.checking.map((x, i) => ['checking-' + i, x]), ...S.wallet.map((x, i) => ['wallet-' + i, x]), ...S.cardA.map((x, i) => ['cardA-' + i, x]), ...S.cardB.map((x, i) => ['cardB-' + i, x]), ...S.cardC.map((x, i) => ['cardC-' + i, x])];
  const out = [];
  for (const [name, text] of files) { const r = await c('/api/upload', 'POST', { name: name + '.txt', mime: 'text/plain', data: Buffer.from(text).toString('base64'), text });
    // what the baseline browser upload() did with this response: an extraction proposal sets EX (each overwriting the last), and any EX re-renders the screen, so the per-file messages are never shown
    out.push({ name, status: r.status, found: r.j && r.j.found, added: r.j && r.j.added, format: r.j && r.j.format, reconciles: r.j && r.j.reconciles, extraction: r.j && r.j.extraction ? r.j.extraction.type : null, error: r.j && r.j.error ? r.j.error.slice(0, 80) : null }); }
  const acc = db.prepare('SELECT a.id, a.name, a.type, count(t.id) n FROM accounts a LEFT JOIN transactions t ON t.account_id=a.id GROUP BY a.id').all();
  const ST = require(B + '/src/statement'), IN = require(B + '/src/intake');
  const reads = files.map(([n, x]) => { const s = ST.readStatement(x); let cls = null; try { cls = IN.classifyDoc(x, n + '.txt'); cls = cls && (cls.type || cls.kind || JSON.stringify(cls).slice(0, 60)); } catch (e) { cls = 'error'; } return [n, s.format, s.transactions.length, s.reconciles, cls]; });
  console.log('RESULT ' + JSON.stringify({ uploads: out, accounts: acc, reads }));
  srv.close();
});
