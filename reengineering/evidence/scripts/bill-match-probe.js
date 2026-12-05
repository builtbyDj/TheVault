'use strict';
/* Investigation probe (2026-12-05, owner request): how a bill's name can claim payments that are not that bill.
   Read-only on the app's code: it runs the production server in memory, uploads one synthetic statement
   (reengineering/evidence/pdfcorpus-scenarios/sc-b-checking-2026-09.txt) to a fresh profile per case, adds one bill,
   and reports which September withdrawals stop counting as flexible spending, compared with no bill at all.
   Since the F-85 correction it reads the app's own list of the bill's rows and the questions it asks. Verdicts: right (figure right,
   nothing claimed wrongly), asked (a row is taken by the unchanged amount rule and the person is asked about it), WRONG (a figure moved
   wrongly, or a row is claimed without asking).
   Usage: node reengineering/evidence/scripts/bill-match-probe.js [out.json] */
const fs = require('fs'); const path = require('path');
const TODAY = '2026-12-04'; const realNow = Date.now; const shift = Date.parse(TODAY + 'T15:00:00Z') - realNow(); Date.now = () => realNow() + shift;
const D = require('../../../src/db'); const { createApp } = require('../../../src/server');
const NAME = 'sc-b-checking-2026-09.pdf'; const TEXT = fs.readFileSync(path.join(__dirname, '..', 'pdfcorpus-scenarios', NAME.replace(/\.pdf$/, '.txt')), 'utf8');
/* each case: a bill a person could plausibly enter, and the rows that really are that bill (by hand, from the statement) */
const CASES = [
  { bill: { name: 'City Power and Water', amount: 92.18, due_day: 23 }, really: ['CITY POWER AND WATER'], note: 'control: the bill named as the statement names it' },
  { bill: { name: 'Netwave Internet', amount: 64.99, due_day: 12 }, really: ['NETWAVE INTERNET AUTOPAY'], note: 'control: F-81 case' },
  { bill: { name: 'Market Street Parking', amount: 45, due_day: 1 }, really: [], note: 'a common word ("market") shared with the grocery store' },
  { bill: { name: 'Harbor Electric', amount: 110, due_day: 15 }, really: [], note: 'a common word ("harbor") shared with an unrelated shop' },
  { bill: { name: 'Depot Self Storage', amount: 60, due_day: 10 }, really: [], note: 'a common word ("depot") shared with two shops' },
  { bill: { name: 'Home Insurance', amount: 80, due_day: 14 }, really: [], note: 'a part of a word: "home" inside "HOMEWARE"; "insurance" inside the car insurance' },
  { bill: { name: 'Pronto Gym', amount: 41, due_day: 7 }, really: [], note: 'the merchant word of a fuel station' },
  { bill: { name: 'Water Softener Rental', amount: 41.5, due_day: 7 }, really: [], note: 'a utility word ("water") inside another utility payee' },
  { bill: { name: 'Kestrel Lawn Care', amount: 86, due_day: 10 }, really: [], note: 'no shared word; a purchase of about the amount on the due day (F-70/F-81 amount rule)' },
  { bill: { name: 'Kestrel Lawn Care', amount: 41.5, due_day: 7 }, really: [], note: 'no shared word; a fuel purchase of about the amount on the due day (fuel is protected as discretionary)' }
];
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const fresh = async () => call((await call()('/api/signup', 'POST', { name: 'Probe ' + (++n), password: 'probe-pass-12' })).j.token);
const upload = c => c('/api/upload', 'POST', { name: NAME, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + NAME).toString('base64'), text: TEXT });
const filed = async c => { await upload(c); return c; };
(async () => {
  db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
  const out = { statement: NAME, today: TODAY, cases: [] };
  const c0 = await filed(await fresh()); const tx0 = (await c0('/api/transactions?limit=500')).j; const rows0 = (tx0.rows || tx0.transactions || tx0 || []).filter(t => t.amount < 0);
  const p0 = (await c0('/api/picture')).j; out.baseline = { flexibleMonthly: p0.spending.flexibleMonthly, withdrawals: rows0.length, months: p0.monthsCovered };
  for (const k of CASES) { const c = await filed(await fresh()); await c('/api/bills', 'POST', k.bill); const p = (await c('/api/picture')).j;
    const drop = +(out.baseline.flexibleMonthly - p.spending.flexibleMonthly).toFixed(2);
    const reallyAmt = rows0.filter(t => k.really.some(r => t.description.toUpperCase().includes(r))).reduce((s, t) => s - t.amount, 0);
    /* which withdrawals the app now counts as the bill (the picture's own list), and what it asks you */
    const ids = new Set((p.obligations && p.obligations.billRowIds) || []); const claimed = rows0.filter(t => ids.has(t.id)).map(t => `${t.date} ${t.description} ${(-t.amount).toFixed(2)}`);
    const wrongRows = claimed.filter(r => !k.really.some(x => r.includes(x))); const asked = (p.questions || []).filter(q => /^billmatch:/.test(q.id)).map(q => q.text);
    const unmatched = (p.spending.moneyBack.notMatched || []).map(t => `${t.date} ${t.description} ${t.amount.toFixed(2)}`); const unmatched0 = (p0.spending.moneyBack.notMatched || []).map(t => `${t.date} ${t.description} ${t.amount.toFixed(2)}`);
    const newlyUnmatched = unmatched.filter(x => !unmatched0.includes(x)); const flexWrong = Math.abs(drop - reallyAmt) > 0.005;
    /* a payment taken by amount is not silent when the person is asked about it; a figure that moved wrongly, or a silent claim, is wrong */
    const silent = wrongRows.filter(r => !asked.some(q => q.includes(r.split(' ').slice(1, -1).join(' '))));
    out.cases.push({ bill: k.bill, note: k.note, flexibleMonthly: p.spending.flexibleMonthly, flexibleDrop: drop, rightDrop: +reallyAmt.toFixed(2), countedAsBill: claimed, countedWrongly: wrongRows, asked, moneyBackNowUnmatched: newlyUnmatched,
      verdict: flexWrong || silent.length ? 'WRONG' : wrongRows.length || newlyUnmatched.length ? 'asked' : 'right' }); }
  out.summary = out.cases.map(k => `${k.verdict}  ${k.bill.name}: flexible spending fell by ${k.flexibleDrop.toFixed(2)} (should fall by ${k.rightDrop.toFixed(2)})${k.countedWrongly.length ? '; counts ' + k.countedWrongly.join(' | ') : ''}${k.moneyBackNowUnmatched.length ? '; refund awaiting the answer: ' + k.moneyBackNowUnmatched.join(' | ') : ''}; ${k.asked.length} question(s)`);
  srv.close(); const txt = JSON.stringify(out, null, 1); if (process.argv[2]) fs.writeFileSync(process.argv[2], txt); console.log(txt);
})().catch(e => { console.error(e); process.exit(1); });
