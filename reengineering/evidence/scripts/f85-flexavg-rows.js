'use strict';
/* F-85: which rows the older flexible-spending copy (src/brain.js before the correction) removed as bill payments, against the
   rows the corrected shared rule removes. Same scenarios as f85-downstream.js. Usage: node f85-flexavg-rows.js [out.json] */
const fs = require('fs'); const path = require('path');
const TODAY = '2026-12-04'; const realNow = Date.now; const shift = Date.parse(TODAY + 'T15:00:00Z') - realNow(); Date.now = () => realNow() + shift;
const R = path.join(__dirname, '..', '..', '..'); const D = require(path.join(R, 'src', 'db')); const { createApp } = require(path.join(R, 'src', 'server')); const BM = require(path.join(R, 'src', 'billmatch'));
const PF = require(path.join(R, 'test', 'pdfcorpus', 'portfolio')); const SEPT = 'sc-b-checking-2026-09.pdf';
/* the rule exactly as src/brain.js had it before 2026-12-05 */
const oldRule = bills => { const bw = bills.map(b => ({ amt: b.amount, words: String(b.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly'].includes(w)) }));
  return t => t.amount < 0 && bw.some(b => b.words.some(w => t.description.toLowerCase().includes(w)) || (b.amt > 20 && Math.abs(-t.amount - b.amt) <= b.amt * 0.02)); };
const fixedCats = ['Housing', 'Utilities', 'Phone/Internet', 'Insurance', 'Debt payment', 'Car loan', 'Savings transfer', 'Refund', 'Income', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement'];
let base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const fresh = async () => { const s = (await call()('/api/signup', 'POST', { name: 'Rows ' + (++n), password: 'rows-pass-12345' })).j; return { c: call(s.token), uid: s.user ? s.user.id : s.id }; };
const sept = c => c('/api/upload', 'POST', { name: SEPT, mime: 'application/pdf', data: Buffer.from('%PDF ' + SEPT).toString('base64'), text: fs.readFileSync(path.join(__dirname, '..', 'pdfcorpus-scenarios', SEPT.replace(/\.pdf$/, '.txt')), 'utf8') });
(async () => {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; const out = [];
  const record = async (name, c) => { const uid = db.prepare('SELECT max(user_id) AS u FROM bills').get().u; const bills = db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid); const prof = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='bill_links' ORDER BY rowid DESC LIMIT 1").get(uid);
    const all = db.prepare("SELECT id,date,description,amount,category,debt_id FROM transactions WHERE user_id=? AND coalesce(xfer,'') NOT IN ('auto','yes','mark','maybe')").all(uid);
    /* the rule sees every row, as src/brain.js gives it (a bill paid under its own name in a fixed category still blocks the amount rule that month) */
    const o = oldRule(bills); const nw = BM.billRows({ bills, rows: all, links: BM.readLinks(prof && prof.value) }).ids; const txs = all.filter(t => t.amount < 0 && !t.debt_id && !fixedCats.includes(t.category)); const fmt = t => `${t.date} ${t.description} ${(-t.amount).toFixed(2)} [${t.category}]`;
    out.push({ scenario: name, bills: bills.map(b => `${b.name} ${b.amount} due ${b.due_day}`), removedBefore: txs.filter(o).map(fmt), removedNow: txs.filter(t => nw.has(t.id)).map(fmt), flexAvg: (await c('/api/state')).j.flexAvg }); };
  let { c } = await fresh(); await PF.fileAll(c); const pr = (await c('/api/picture')).j.obligations.proposals; await c('/api/obligations/confirm', 'POST', { confirm: pr.map(p => ({ key: p.key, name: p.name })) }); await record('household, regular payments confirmed', c);
  ({ c } = await fresh()); await PF.fileAll(c); for (const b of [{ name: 'Netwave', amount: 64.99, due_day: 9 }, { name: 'Guardpoint Insurance', amount: 131.25, due_day: 14 }, { name: 'City Power', amount: 95, due_day: 23 }]) await c('/api/bills', 'POST', b); await record('household, bills typed by hand', c);
  for (const [name, amount, due_day] of [['City Power and Water', 92.18, 23], ['Netwave Internet', 64.99, 12]]) { ({ c } = await fresh()); await sept(c); await c('/api/bills', 'POST', { name, amount, due_day }); await record(`September + "${name}"`, c); }
  srv.close(); const txt = JSON.stringify(out, null, 1); if (process.argv[2]) fs.writeFileSync(process.argv[2], txt); console.log(txt);
})().catch(e => { console.error(e); process.exit(1); });
