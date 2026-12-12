'use strict';
/* Runs a synthetic customer through the real server (the same code the website build runs in the browser): sign up, upload
   every document the way the upload screen does, file the statements that wait for an account (or leave them waiting, to test
   the partial state), and then read every screen's data. */
const fs = require('fs'); const path = require('path');
const D = require('../../src/db'); const { createApp } = require('../../src/server');

async function start(cust, { fileWaiting = cust.fileCards !== false } = {}) {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  const t = (await call()('/api/signup', 'POST', { name: cust.owner + ' ' + cust.key, password: 'system-test-pass-1' })).j.token; const c = call(t);
  const docs = cust.docs; const bb = (await c('/api/upload/batch', 'POST', { files: docs.map(d => ({ name: d.name, size: d.text.length })) })).j; const log = [], pending = [], review = [];
  for (const [i, d] of docs.entries()) { const r = await c('/api/upload', 'POST', { name: d.name, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + cust.key + d.name).toString('base64'), text: d.text, batchId: bb.batchId, index: i });
    log.push({ name: d.name, status: r.status, found: r.j && r.j.found, added: r.j && r.j.added, reconciles: r.j && r.j.reconciles, docId: r.j && r.j.docId });
    if (r.status === 409 && r.j.needsAccount && r.j.docId) pending.push({ docId: r.j.docId, text: d.text }); else if (r.j && r.j.extraction && r.j.extraction.type !== 'unknown') review.push({ ...r.j.extraction, _docId: r.j.docId }); }
  let plan = null, confirm = null;
  if (pending.length && fileWaiting) { plan = (await c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(x => [x.docId, x.text]));
    const groups = plan.groups.map(g => { const acc = g.existing && g.existing.confidence === 'high' ? g.existing.id : null; return { files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), confirmedSame: !!g.needsConfirmation, accountId: acc, newAccount: acc ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }; });
    confirm = (await c('/api/upload/confirm', 'POST', { groups })).j; }
  for (const x of review) { const fields = Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [k, v.value])); await c('/api/extract/apply', 'POST', { type: x.type, loanType: x.loanType, name: x.issuerGuess || undefined, fields, docId: x._docId }); }
  return { db, srv, c, log, pending, plan, confirm, stop: () => srv.close() };
}

/* every API path the server answers, read from the source so a new route is crawled without anyone remembering to add it */
const UNSAFE = /logout|delete|reset|wipe|restore|repair|merge|undo|lock|signout|import|confirm|apply|answer|dismiss|approve|seed|demo|switch|export|backup|password|recover/;
function routes() {
  const src = fs.readdirSync(path.join(__dirname, '..', '..', 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8')).join('\n');
  const all = new Set(); for (const m of src.matchAll(/p === '(\/api\/[^']+)'(?:\s*&&\s*m === '(GET|POST|PUT|DELETE)')?/g)) if (!m[2] || m[2] === 'GET') all.add(m[1]);
  return [...all].filter(p => !UNSAFE.test(p)).sort();
}
const QUESTIONS = ['How much do I take home each month?', 'How much is left each month after my bills?', 'What is my checking balance?', 'How much do I owe?', "What's due this week?", 'Can I afford $150 this week?', 'When will I be debt-free?', 'How much is safe to spend?'];
async function crawl(c) {
  const out = {}; for (const p of routes()) { const r = await c(p); if (r.status === 200 && r.j && typeof r.j === 'object') out['GET ' + p] = r.j; }
  for (const q of QUESTIONS) { const r = await c('/api/coach2', 'POST', { q }); if (r.status === 200) out['COACH ' + q] = r.j; }
  const rp = await c('/api/ripple/preview', 'POST', { item: 'Test purchase', amount: 150, method: 'cash' }); if (rp.status === 200) out['POST /api/ripple/preview'] = rp.j;
  const xp = await c('/api/x/project', 'POST', { extraDebt: 100, extraSave: 50, incomeDelta: 0, expenseCut: 0 }); if (xp.status === 200) out['POST /api/x/project'] = xp.j;
  return out;
}
module.exports = { start, routes, crawl, QUESTIONS };
