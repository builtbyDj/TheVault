'use strict';
/* F-85 downstream verification (2026-12-05). Runs the production server from a source tree in memory, files synthetic documents,
   adds bills, and records every value of every endpoint that reports a money figure. Run it once on the code before the correction
   and once after, then compare the two outputs (f85-downstream-compare.js).
   Usage: node f85-downstream.js <repo root to load src/ from> <out.json> */
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', '..')); const OUT = process.argv[3];
const TODAY = '2026-12-04'; const realNow = Date.now; const shift = Date.parse(TODAY + 'T15:00:00Z') - realNow(); Date.now = () => realNow() + shift;
const D = require(path.join(ROOT, 'src', 'db')); const { createApp } = require(path.join(ROOT, 'src', 'server'));
const PF = require(path.join(__dirname, '..', '..', '..', 'test', 'pdfcorpus', 'portfolio'));
const SC = path.join(__dirname, '..', 'pdfcorpus-scenarios'); const SEPT = 'sc-b-checking-2026-09.pdf';
const ENDPOINTS = ['/api/picture', '/api/state', '/api/payday', '/api/forecast', '/api/moneyflow', '/api/dna', '/api/income', '/api/roadmap', '/api/evidence'];
/* leaves that change on every run or name database rows, not money */
const SKIP = /(^|\.)(id|ids|docId|billId|accountId|key|snapshot\w*|token|created\w*|updated\w*|generatedAt|asOf\w*|at|ts|ms|version\w*|billRowIds|billQuestions)$|\.\d+\.(id|key)$/i;
const flat = (o, pre = '', out = {}) => { if (o == null || typeof o !== 'object') { if (!SKIP.test(pre)) out[pre] = o; return out; } for (const [k, v] of Object.entries(o)) flat(v, pre ? pre + '.' + k : k, out); return out; };
let base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const fresh = async () => call((await call()('/api/signup', 'POST', { name: 'Downstream ' + (++n), password: 'downstream-pass-1' })).j.token);
const sept = c => c('/api/upload', 'POST', { name: SEPT, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + SEPT).toString('base64'), text: fs.readFileSync(path.join(SC, SEPT.replace(/\.pdf$/, '.txt')), 'utf8') });
const snap = async c => { const o = {}; for (const e of ENDPOINTS) { const r = await c(e); o[e] = r.status === 200 ? flat(r.j) : { status: r.status }; } return o; };
const PROBE = [['City Power and Water', 92.18, 23], ['Netwave Internet', 64.99, 12], ['Market Street Parking', 45, 1], ['Harbor Electric', 110, 15], ['Depot Self Storage', 60, 10], ['Home Insurance', 80, 14], ['Pronto Gym', 41, 7], ['Water Softener Rental', 41.5, 7], ['Kestrel Lawn Care', 86, 10], ['Kestrel Lawn Care', 41.5, 7]];
(async () => {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
  const out = { root: ROOT, today: TODAY, scenarios: {} };
  /* household portfolio (Requirement 8): every document, then every proposed regular payment confirmed under its own name */
  let c = await fresh(); await PF.fileAll(c); const pr = (await c('/api/picture')).j.obligations.proposals;
  await c('/api/obligations/confirm', 'POST', { confirm: pr.map(p => ({ key: p.key, name: p.name })) }); out.scenarios['household, regular payments confirmed'] = await snap(c);
  /* the same household, bills entered by hand under names a person might use instead */
  c = await fresh(); await PF.fileAll(c);
  for (const b of [{ name: 'Netwave', amount: 64.99, due_day: 9 }, { name: 'Guardpoint Insurance', amount: 131.25, due_day: 14 }, { name: 'City Power', amount: 95, due_day: 23 }]) await c('/api/bills', 'POST', b);
  out.scenarios['household, bills typed by hand'] = await snap(c);
  /* the household with a bill whose name shares a word with a shop (three current months, so Payday, safe-to-spend and the MRI compute) */
  for (const [name, amount, due_day] of [['Market Street Parking', 45, 1], ['Home Insurance', 80, 14]]) { c = await fresh(); await PF.fileAll(c); const pr2 = (await c('/api/picture')).j.obligations.proposals;
    await c('/api/obligations/confirm', 'POST', { confirm: pr2.map(p => ({ key: p.key, name: p.name })) }); await c('/api/bills', 'POST', { name, amount, due_day }); out.scenarios[`household + bill "${name}" ${amount} due ${due_day}`] = await snap(c); }
  /* the household with its rent entered by hand as "Landlord", a name the statements never use: the rent payments match it only
     by amount and date (owner decision 2026-12-06: such a payment is possible only, never silently the bill) */
  c = await fresh(); await PF.fileAll(c); await c('/api/bills', 'POST', { name: 'Landlord', amount: 1240, due_day: 1 });
  { const pr3 = (await c('/api/picture')).j.obligations.proposals; await c('/api/obligations/confirm', 'POST', { confirm: pr3.map(p => ({ key: p.key, name: p.name })) }); }
  out.scenarios['household + rent entered as "Landlord" 1240 due 1'] = await snap(c);
  /* one September statement, no bill, then each bill of the probe */
  c = await fresh(); await sept(c); out.scenarios['September statement, no bill'] = await snap(c);
  for (const [name, amount, due_day] of PROBE) { c = await fresh(); await sept(c); await c('/api/bills', 'POST', { name, amount, due_day }); out.scenarios[`September statement + bill "${name}" ${amount} due ${due_day}`] = await snap(c); }
  srv.close(); fs.writeFileSync(OUT, JSON.stringify(out)); console.log('scenarios', Object.keys(out.scenarios).length);
})().catch(e => { console.error(e); process.exit(1); });
