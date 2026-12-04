'use strict';
// A corpus of realistic synthetic financial documents, rendered to real PDF files and read through the production PDF reader.
// Every institution, person and number is invented. Each document is laid out the way printed statements are: text placed at
// absolute positions in a proportional font, right-aligned amount columns, label/value pairs far apart in summary boxes, two
// boxes side by side, descriptions that wrap onto a second line, several pages with repeated headers, page footers and
// "continued" lines. The expected values come from the data used to draw the page, never from reading it back.
const r2 = n => Math.round(n * 100) / 100;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const usd = (n, o = {}) => { const a = Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (o.noDollar ? '' : '$') + a; };
const sgn = (n, o) => (n < 0 ? '-' : '') + usd(n, o);
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mdY = s => `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(0, 4)}`; const md = s => `${s.slice(5, 7)}/${s.slice(8, 10)}`; const mdy2 = s => `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(2, 4)}`;
const monD = s => `${MONS[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}`; const longD = s => `${MONL[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------- page drawing: absolute positions in points on a Letter page (612 x 792) ----------
function page() { const items = []; const api = {
  t: (x, y, s, o = {}) => items.push({ x, y, s, ...o }), // left-aligned at x
  r: (x, y, s, o = {}) => items.push({ x, y, s, right: true, ...o }), // right edge at x
  line: (x1, y, x2) => items.push({ x: x1, y, w: x2 - x1, rule: true }), box: (x, y, w, h) => items.push({ x, y, w, h, box: true }) }; return { items, api }; }
function html(pages) {
  const el = it => it.rule ? `<div style="position:absolute;left:${it.x}pt;top:${it.y}pt;width:${it.w}pt;border-top:0.6pt solid #888"></div>`
    : it.box ? `<div style="position:absolute;left:${it.x}pt;top:${it.y}pt;width:${it.w}pt;height:${it.h}pt;border:0.8pt solid #999;border-radius:3pt"></div>`
    : `<div style="position:absolute;${it.right ? `right:${612 - it.x}pt;text-align:right` : `left:${it.x}pt`};top:${it.y}pt;font-size:${it.size || 8.5}pt;${it.bold ? 'font-weight:700;' : ''}white-space:nowrap">${esc(it.s)}</div>`;
  return `<!doctype html><html><head><style>@page{size:612pt 792pt;margin:0}body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#111}.pg{position:relative;width:612pt;height:792pt;overflow:hidden;page-break-after:always}</style></head><body>${pages.map(p => `<div class="pg">${p.items.map(el).join('')}</div>`).join('')}</body></html>`;
}
// a description longer than the column wraps onto a second line under itself
const wrap = (s, n) => { if (s.length <= n) return [s]; const cut = s.lastIndexOf(' ', n); return [s.slice(0, cut > 10 ? cut : n), s.slice(cut > 10 ? cut + 1 : n)]; };

// ---------- the money: one month of a household's accounts, invented ----------
function daysIn(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function ledger(seed, y, m, opening, spec) {
  const R = rng(seed); const out = []; const nd = daysIn(y, m);
  for (const s of spec.fixed || []) out.push({ date: iso(y, m, s.day), desc: s.desc, amount: s.amount, type: s.type });
  for (let i = 0; i < (spec.n || 0); i++) { const p = spec.pool[Math.floor(R() * spec.pool.length)]; const amt = r2(p.min + R() * (p.max - p.min)); out.push({ date: iso(y, m, 1 + Math.floor(R() * nd)), desc: p.desc + (p.ref ? ' ' + String(Math.floor(R() * 9e5) + 1e5) : ''), amount: p.sign > 0 ? amt : -amt, type: p.type }); }
  out.sort((a, b) => a.date.localeCompare(b.date)); let bal = opening; for (const t of out) { bal = r2(bal + t.amount); t.bal = bal; }
  return { txs: out, opening, closing: bal };
}
const POOL = [{ desc: 'Debit Card Purchase FRESH MARKET GROCERY #2231 SPRINGDALE', min: 18, max: 140, sign: -1, type: 'Purchase' }, { desc: 'POS PURCHASE QUICKSTOP FUEL 0042', min: 25, max: 60, sign: -1, type: 'Purchase' },
  { desc: 'Card Purchase CORNER CAFE AND BAKERY', min: 4, max: 22, sign: -1, type: 'Purchase' }, { desc: 'ONLINE PMT STREAMFLIX MEMBERSHIP', min: 15.49, max: 15.49, sign: -1, type: 'Purchase' },
  { desc: 'Purchase HOMEGOODS OUTLET STORE 118 RIVERTON', min: 12, max: 90, sign: -1, type: 'Purchase' }, { desc: 'Transfer to Pocketpay wallet', min: 20, max: 120, sign: -1, type: 'Transfer', ref: true }];

// ---------- 1. a bank ledger statement: date, description (wraps), type, amount, balance; three pages ----------
function bankLedger() {
  const y = 2026, m = 9; const L = ledger(11, y, m, 842.19, { n: 70, pool: POOL, fixed: [{ day: 4, desc: 'ACH Deposit HARBORVIEW LOGISTICS PAYROLL PPD ID 4410023', amount: 1612.44, type: 'Deposit' }, { day: 18, desc: 'ACH Deposit HARBORVIEW LOGISTICS PAYROLL PPD ID 4410023', amount: 1612.44, type: 'Deposit' }, { day: 1, desc: 'ACH Debit MAPLE COURT APARTMENTS RENT WEB PMT', amount: -1150, type: 'Payment' }, { day: 12, desc: 'ACH Debit SUMMIT AUTO FINANCE LOAN PMT', amount: -389.27, type: 'Payment' }, { day: 22, desc: 'Online Payment to NORTHWIND CARD ending 4821', amount: -200, type: 'Payment' }] });
  const pages = []; const per = 30; const n = Math.ceil(L.txs.length / per);
  for (let p = 0; p < n; p++) { const { items, api } = page(); pages.push({ items });
    api.t(40, 36, 'Northfield Digital Banking', { size: 14, bold: true }); api.r(572, 38, `Page ${p + 1} of ${n}`); api.t(40, 56, 'Checking Account Statement', { size: 10 });
    api.t(40, 70, 'Account number: •••• •••• 7314'); api.r(572, 70, `Statement period: ${longD(iso(y, m, 1))} - ${longD(iso(y, m, daysIn(y, m)))}`);
    let top = 96;
    if (p === 0) { api.box(40, 90, 532, 74); api.t(52, 98, 'Summary', { bold: true, size: 10 }); const dep = r2(L.txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0)), wd = r2(L.txs.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0));
      [[`Beginning balance on ${longD(iso(y, m, 1))}`, sgn(L.opening)], ['Deposits and credits', usd(dep)], ['Withdrawals and debits', '-' + usd(wd)], [`Ending balance on ${longD(iso(y, m, daysIn(y, m)))}`, sgn(L.closing)]].forEach(([a, b], i) => { api.t(52, 114 + i * 11, a); api.r(330, 114 + i * 11, b); });
      api.t(372, 114, 'Questions? Call 1-800-555-0142'); api.t(372, 125, 'northfield.example/help'); top = 176; }
    api.t(40, top, 'TRANSACTION DATE', { bold: true, size: 7.5 }); api.t(118, top, 'DESCRIPTION', { bold: true, size: 7.5 }); api.t(352, top, 'TYPE', { bold: true, size: 7.5 }); api.r(482, top, 'AMOUNT', { bold: true, size: 7.5 }); api.r(572, top, 'BALANCE', { bold: true, size: 7.5 }); api.line(40, top + 10, 572);
    let yy = top + 16; for (const t of L.txs.slice(p * per, (p + 1) * per)) { const w = wrap(t.desc, 46); api.t(40, yy, mdY(t.date)); api.t(118, yy, w[0]); api.t(352, yy, t.type); api.r(482, yy, (t.amount < 0 ? '-' : '') + usd(t.amount)); api.r(572, yy, sgn(t.bal)); if (w[1]) { yy += 10; api.t(118, yy, w[1], { size: 7.5 }); } yy += 13; }
    api.t(40, 760, 'Northfield Digital Banking is a fictional institution created for testing. Member FDIC (not really).', { size: 6.5 }); }
  return { name: 'bank-ledger.pdf', pages, expected: { kind: 'bank_statement', role: 'asset', institution: 'Northfield Digital Banking', last4: '7314', period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: L.opening, ending: L.closing, txs: L.txs.map(t => ({ date: t.date, amount: t.amount })) } };
}

// ---------- 2. a traditional bank: sections (deposits / withdrawals / checks), positive amounts, a daily-balance table that is NOT transactions ----------
function bankSections() {
  const y = 2026, m = 10; const L = ledger(23, y, m, 2210.5, { n: 26, pool: POOL.slice(0, 5), fixed: [{ day: 15, desc: 'DIRECT DEP RIVERSIDE SCHOOL DIST PAYROLL', amount: 2104.9, type: 'Deposit' }, { day: 30, desc: 'DIRECT DEP RIVERSIDE SCHOOL DIST PAYROLL', amount: 2104.9, type: 'Deposit' }, { day: 3, desc: 'CHECK 1042', amount: -1325, type: 'Check' }, { day: 9, desc: 'ONLINE TRANSFER TO SAVINGS XXXXXX8890', amount: -250, type: 'Transfer' }, { day: 21, desc: 'GREENLINE POWER & LIGHT AUTOPAY', amount: -118.4, type: 'Payment' }] });
  const { items, api } = page(); const p2 = page(); const pages = [{ items }, { items: p2.items }];
  api.t(40, 40, 'Riverbend Savings Bank, N.A.', { size: 13, bold: true }); api.t(40, 58, 'EVERYDAY CHECKING'); api.t(40, 70, 'Account Number: 0004 5512 6609'); api.r(572, 58, `${MONL[m - 1].toUpperCase()} 1 THROUGH ${MONL[m - 1].toUpperCase()} ${daysIn(y, m)}, ${y}`);
  const dep = L.txs.filter(t => t.amount > 0), wd = L.txs.filter(t => t.amount < 0 && t.type !== 'Check'), ck = L.txs.filter(t => t.type === 'Check'); const sum = a => r2(a.reduce((s, t) => s + Math.abs(t.amount), 0));
  api.t(40, 96, 'CHECKING SUMMARY', { bold: true }); [['Beginning Balance', usd(L.opening)], ['Deposits and Additions', usd(sum(dep))], ['Checks Paid', '-' + usd(sum(ck))], ['Electronic Withdrawals', '-' + usd(sum(wd))], ['Ending Balance', sgn(L.closing)]].forEach(([a, b], i) => { api.t(40, 110 + i * 11, a); api.r(300, 110 + i * 11, b); });
  let yy = 180; const section = (pg, title, rows) => { pg.api.t(40, yy, title, { bold: true }); yy += 13; pg.api.t(40, yy, 'DATE', { size: 7 }); pg.api.t(90, yy, 'DESCRIPTION', { size: 7 }); pg.api.r(572, yy, 'AMOUNT', { size: 7 }); yy += 12;
    for (const t of rows) { pg.api.t(40, yy, md(t.date)); pg.api.t(90, yy, t.desc); pg.api.r(572, yy, usd(t.amount)); yy += 12; } pg.api.t(90, yy, `Total ${title.toLowerCase()}`, { bold: true }); pg.api.r(572, yy, usd(sum(rows)), { bold: true }); yy += 22; };
  const P1 = { api }; section(P1, 'DEPOSITS AND ADDITIONS', dep); section(P1, 'CHECKS PAID', ck); section(P1, 'ELECTRONIC WITHDRAWALS', wd.slice(0, 12)); api.t(40, 770, 'Page 1 of 2', { size: 7 });
  yy = 60; p2.api.t(40, 36, 'Riverbend Savings Bank, N.A.  ·  EVERYDAY CHECKING  ·  continued', { size: 8 }); const P2 = { api: p2.api }; if (wd.length > 12) section(P2, 'ELECTRONIC WITHDRAWALS (continued)', wd.slice(12));
  p2.api.t(40, yy, 'DAILY ENDING BALANCE', { bold: true }); yy += 14; const days = [...new Set(L.txs.map(t => t.date))]; days.forEach((d, i) => { const col = i % 3, row = Math.floor(i / 3); const bal = L.txs.filter(t => t.date <= d).slice(-1)[0].bal; p2.api.t(40 + col * 180, yy + row * 12, md(d)); p2.api.r(180 + col * 180, yy + row * 12, sgn(bal)); });
  p2.api.t(40, 770, 'Page 2 of 2', { size: 7 });
  // section totals are printed for wd as a whole only once; the reader must not count totals or daily balances as rows
  return { name: 'bank-sections.pdf', pages, expected: { kind: 'bank_statement', role: 'asset', institution: 'Riverbend Savings Bank, N.A.', last4: '6609', period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: L.opening, ending: L.closing, txs: L.txs.map(t => ({ date: t.date, amount: t.amount })) } };
}

// ---------- 3. a P2P wallet: month-name dates, "+ $" for money in, a fee column, balance-on-date summary at the right ----------
function walletA() {
  const y = 2026, m = 10; const R = rng(5); const txs = [];
  const add = (d, desc, det, amt, fee = 0) => txs.push({ date: iso(y, m, d), desc, det, amount: amt, fee });
  add(2, 'From Jordan T.', 'Payment received', 60); add(3, 'Fresh Market Grocery', 'Card purchase', -42.17); add(5, 'Transfer from bank ••7314', 'Add cash', 120); add(8, 'To M. Rivera', 'Rent share', -300);
  for (let i = 0; i < 14; i++) add(9 + i, ['Corner Cafe', 'QuickStop Fuel', 'Bus Pass Kiosk', 'Movie Night Tickets'][i % 4], 'Card purchase', -r2(5 + R() * 40));
  add(24, 'Instant deposit to bank ••7314', 'Instant transfer', -75, 1.13); add(27, 'From Casey L.', 'Payment received', 35);
  const opening = 210.04; const sum = r2(txs.reduce((s, t) => s + t.amount - t.fee, 0)); const closing = r2(opening + sum); const inn = r2(txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0)); const out = r2(txs.filter(t => t.amount < 0).reduce((s, t) => s - t.amount, 0) + txs.reduce((s, t) => s + t.fee, 0));
  const { items, api } = page(); api.t(40, 40, 'Pocketpay', { size: 16, bold: true }); api.t(40, 60, 'Monthly Statement'); api.t(40, 72, `${MONL[m - 1]} ${y}`); api.t(40, 90, 'Alex Q. Example'); api.t(40, 101, '$alexqexample');
  api.box(330, 36, 242, 74); api.t(340, 44, 'Account summary', { bold: true }); [[`Balance on ${longD(iso(y, m, 1))}`, usd(opening)], ['Money in', '+ ' + usd(inn)], ['Money out', '- ' + usd(out)], [`Balance on ${longD(iso(y, m, daysIn(y, m)))}`, sgn(closing)]].forEach(([a, b], i) => { api.t(340, 58 + i * 12, a); api.r(562, 58 + i * 12, b); });
  api.t(40, 130, 'Date', { bold: true, size: 7.5 }); api.t(100, 130, 'Description', { bold: true, size: 7.5 }); api.t(300, 130, 'Details', { bold: true, size: 7.5 }); api.r(480, 130, 'Fee', { bold: true, size: 7.5 }); api.r(572, 130, 'Amount', { bold: true, size: 7.5 }); api.line(40, 140, 572);
  let yy = 146; for (const t of txs) { api.t(40, yy, monD(t.date)); api.t(100, yy, t.desc); api.t(300, yy, t.det); api.r(480, yy, usd(t.fee)); api.r(572, yy, (t.amount > 0 ? '+ ' : '- ') + usd(t.amount)); yy += 13; }
  api.t(40, 770, 'Pocketpay is a fictional service created for testing.', { size: 6.5 });
  const exp = []; for (const t of txs) { exp.push({ date: t.date, amount: t.amount }); if (t.fee) exp.push({ date: t.date, amount: -t.fee }); }
  return { name: 'wallet-a.pdf', pages: [{ items }], expected: { kind: 'wallet_statement', role: 'asset', institution: 'Pocketpay', last4: null, period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: opening, ending: closing, txs: exp } };
}
// ---------- 4. a different wallet: starting/ending balance words, signed amounts, a type column, no fee column ----------
function walletB() {
  const y = 2026, m = 9; const R = rng(9); const rows = []; const add = (d, type, desc, amt) => rows.push({ date: iso(y, m, d), type, desc, amount: amt });
  add(1, 'Received', 'Payment from Sam Okafor', 45); add(4, 'Card', 'Purchase at Fresh Market Grocery', -31.5); add(6, 'Sent', 'Payment to Lee Park for utilities', -64.22); add(10, 'Deposit', 'Add money from linked bank', 200);
  for (let i = 0; i < 9; i++) add(11 + i * 2, 'Card', 'Purchase at ' + ['Corner Cafe', 'Metro Transit', 'QuickStop Fuel'][i % 3], -r2(3 + R() * 30)); add(29, 'Withdrawal', 'Cash out to linked bank', -90);
  const opening = 77.1; let bal = opening; for (const t of rows) bal = r2(bal + t.amount); const closing = bal;
  const { items, api } = page(); api.t(40, 40, 'Waypoint Wallet', { size: 15, bold: true }); api.r(572, 42, 'Account statement'); api.r(572, 54, `${mdY(iso(y, m, 1))} to ${mdY(iso(y, m, daysIn(y, m)))}`);
  api.t(40, 80, 'Starting balance'); api.r(200, 80, usd(opening)); api.t(40, 92, 'Ending balance'); api.r(200, 92, sgn(closing)); api.t(260, 80, 'Money in'); api.r(420, 80, usd(rows.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0))); api.t(260, 92, 'Money out'); api.r(420, 92, usd(rows.filter(t => t.amount < 0).reduce((s, t) => s - t.amount, 0)));
  api.t(40, 124, 'DATE', { size: 7, bold: true }); api.t(110, 124, 'TYPE', { size: 7, bold: true }); api.t(180, 124, 'DESCRIPTION', { size: 7, bold: true }); api.r(572, 124, 'AMOUNT', { size: 7, bold: true });
  let yy = 138; for (const t of rows) { api.t(40, yy, mdY(t.date)); api.t(110, yy, t.type); api.t(180, yy, t.desc); api.r(572, yy, (t.amount < 0 ? '-' : '+') + usd(t.amount)); yy += 13; }
  return { name: 'wallet-b.pdf', pages: [{ items }], expected: { kind: 'wallet_statement', role: 'asset', institution: 'Waypoint Wallet', last4: null, period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: opening, ending: closing, txs: rows.map(t => ({ date: t.date, amount: t.amount })) } };
}

// ---------- 5. a credit card, numeric dates: two summary boxes side by side, sections, interest table, YTD totals, two pages ----------
function cardNumeric() {
  const y = 2026, start = iso(2026, 9, 20), end = iso(2026, 10, 19); const R = rng(31); const tx = []; const add = (d, desc, amt) => tx.push({ date: d, desc, amount: amt });
  add(iso(2026, 9, 26), 'PAYMENT - THANK YOU', -200); add(iso(2026, 10, 2), 'RETURN HOMEGOODS OUTLET 118', -24.99);
  for (let i = 0; i < 34; i++) { const mm = i < 10 ? 9 : 10, dd = i < 10 ? 20 + i : 1 + Math.floor(i / 2); add(iso(2026, mm, Math.min(dd, mm === 9 ? 30 : 19)), ['FRESH MARKET GROCERY #2231', 'QUICKSTOP FUEL 0042 SPRINGDALE', 'ONLINE MARKETPLACE*2K4L19 SEATTLE WA', 'CORNER CAFE AND BAKERY', 'PHARMACY PLUS 0571'][i % 5], r2(6 + R() * 85)); }
  add(iso(2026, 10, 19), 'LATE FEE', 39); add(iso(2026, 10, 19), 'INTEREST CHARGE ON PURCHASES', 27.61); tx.sort((a, b) => a.date.localeCompare(b.date));
  const prev = 1488.3; const pay = r2(tx.filter(t => t.amount < 0).reduce((s, t) => s - t.amount, 0)); const pur = r2(tx.filter(t => t.amount > 0 && !/FEE|INTEREST/.test(t.desc)).reduce((s, t) => s + t.amount, 0));
  const newBal = r2(prev - pay + pur + 39 + 27.61); const minPay = 52, limit = 2500, apr = 29.99, due = iso(2026, 11, 14);
  const { items, api } = page(); const p2 = page();
  api.t(40, 36, 'NORTHWIND BANK', { size: 15, bold: true }); api.t(40, 54, 'Platinum Rewards Card'); api.r(572, 36, `Statement Closing Date ${mdY(end)}`); api.r(572, 48, 'Account Number: XXXX XXXX XXXX 4821');
  api.box(40, 80, 300, 160); api.t(50, 88, 'Account Summary', { bold: true, size: 10 });
  [['Previous Balance', usd(prev)], ['Payments', '- ' + usd(200)], ['Other Credits', '- ' + usd(24.99)], ['Purchases', '+ ' + usd(pur)], ['Cash Advances', '+ $0.00'], ['Fees Charged', '+ ' + usd(39)], ['Interest Charged', '+ ' + usd(27.61)], ['New Balance', usd(newBal)], ['Credit Limit', usd(limit)], ['Available Credit', usd(limit - newBal)], ['Statement Closing Date', mdY(end)], ['Days in Billing Cycle', '30']].forEach(([a, b], i) => { api.t(50, 104 + i * 11, a, { bold: a === 'New Balance' }); api.r(330, 104 + i * 11, b, { bold: a === 'New Balance' }); });
  api.box(360, 80, 212, 100); api.t(370, 88, 'Payment Information', { bold: true, size: 10 }); [['New Balance', usd(newBal)], ['Minimum Payment Due', usd(minPay)], ['Payment Due Date', mdY(due)]].forEach(([a, b], i) => { api.t(370, 106 + i * 14, a); api.r(562, 106 + i * 14, b, { bold: true }); });
  api.t(370, 156, 'Late Payment Warning: If we do not receive your', { size: 6.5 }); api.t(370, 164, 'minimum payment by the date listed above, you may', { size: 6.5 }); api.t(370, 172, 'have to pay a late fee of up to $41.00.', { size: 6.5 });
  let yy = 262; const head = (A, Y) => { A.t(40, Y, 'Trans Date', { size: 7, bold: true }); A.t(95, Y, 'Post Date', { size: 7, bold: true }); A.t(150, Y, 'Description', { size: 7, bold: true }); A.r(572, Y, 'Amount', { size: 7, bold: true }); };
  const sec = (A, title, rows, totalLabel) => { A.t(40, yy, title, { bold: true, size: 8 }); yy += 12; for (const t of rows) { A.t(40, yy, md(t.date)); A.t(95, yy, md(t.date)); A.t(150, yy, t.desc); A.r(572, yy, (t.amount < 0 ? '-' : '') + usd(t.amount)); yy += 11; } if (totalLabel) { A.t(150, yy, totalLabel, { bold: true }); A.r(572, yy, usd(rows.reduce((s, t) => s + t.amount, 0)), { bold: true }); yy += 14; } };
  api.t(40, 248, 'Transactions', { bold: true, size: 10 }); head(api, yy); yy += 12;
  const purchases = tx.filter(t => t.amount > 0 && !/FEE|INTEREST/.test(t.desc)); sec(api, 'PAYMENTS AND OTHER CREDITS', tx.filter(t => t.amount < 0)); sec(api, 'PURCHASES AND ADJUSTMENTS', purchases.slice(0, 26));
  api.t(150, yy, 'Continued on next page', { size: 7 }); api.t(40, 770, 'Page 1 of 2', { size: 7 });
  yy = 60; p2.api.t(40, 36, 'NORTHWIND BANK  Platinum Rewards Card  Account ending in 4821', { size: 8 }); head(p2.api, yy); yy += 12; sec(p2.api, 'PURCHASES AND ADJUSTMENTS (continued)', purchases.slice(26));
  sec(p2.api, 'FEES CHARGED', tx.filter(t => /FEE/.test(t.desc)), 'TOTAL FEES FOR THIS PERIOD'); sec(p2.api, 'INTEREST CHARGED', tx.filter(t => /INTEREST/.test(t.desc)), 'TOTAL INTEREST FOR THIS PERIOD');
  yy += 6; p2.api.t(40, yy, `${y} Totals Year-to-Date`, { bold: true }); p2.api.t(40, yy + 12, `Total fees charged in ${y}`); p2.api.r(300, yy + 12, usd(117)); p2.api.t(40, yy + 23, `Total interest charged in ${y}`); p2.api.r(300, yy + 23, usd(188.4)); yy += 46;
  p2.api.t(40, yy, 'Interest Charge Calculation', { bold: true }); yy += 12; p2.api.t(40, yy, 'Type of Balance', { size: 7 }); p2.api.r(330, yy, 'Annual Percentage Rate (APR)', { size: 7 }); p2.api.r(450, yy, 'Balance Subject to Interest Rate', { size: 7 }); p2.api.r(572, yy, 'Interest Charge', { size: 7 }); yy += 11;
  p2.api.t(40, yy, 'Purchases'); p2.api.r(330, yy, `${apr}% (v)`); p2.api.r(450, yy, usd(1104.62)); p2.api.r(572, yy, usd(27.61)); yy += 11; p2.api.t(40, yy, 'Cash Advances'); p2.api.r(330, yy, '29.99% (v)'); p2.api.r(450, yy, '$0.00'); p2.api.r(572, yy, '$0.00');
  p2.api.t(40, 770, 'Page 2 of 2', { size: 7 });
  return { name: 'card-numeric.pdf', pages: [{ items }, { items: p2.items }], expected: { kind: 'card_statement', role: 'liability', institution: 'NORTHWIND BANK', last4: '4821', period: { start, end }, beginning: -prev, ending: -newBal, txs: tx.map(t => ({ date: t.date, amount: -t.amount })), card: { newBalance: newBal, minPayment: minPay, dueDate: due, apr, limit } } };
}
// ---------- 6. a second card issuer: month-name dates, credits written with CR, wrapped descriptions, different labels ----------
function cardMonthName() {
  const R = rng(47); const start = iso(2026, 10, 6), end = iso(2026, 11, 5); const tx = []; const add = (d, desc, amt) => tx.push({ date: d, desc, amount: amt });
  add(iso(2026, 10, 14), 'AUTOPAY PAYMENT RECEIVED - THANK YOU', -35); for (let i = 0; i < 16; i++) add(iso(2026, i < 8 ? 10 : 11, i < 8 ? 8 + i * 3 : 1 + (i - 8) % 5), ['STREAMFLIX.COM 866-555-0100 CA MONTHLY SUBSCRIPTION RENEWAL', 'QUICKSTOP FUEL 0042', 'FRESH MARKET GROCERY #2231', 'RIDESHARE *TRIP HELP.RIDESHARE.EXAMPLE'][i % 4], r2(8 + R() * 50));
  add(iso(2026, 11, 5), 'PURCHASE INTEREST CHARGE', 9.84); tx.sort((a, b) => a.date.localeCompare(b.date));
  const prev = 412.77; const newBal = r2(prev + tx.reduce((s, t) => s + t.amount, 0)); const minPay = 35, limit = 800, apr = 26.49, due = iso(2026, 12, 1);
  const { items, api } = page(); api.t(40, 36, 'Lumen Credit', { size: 15, bold: true }); api.t(40, 54, 'Card account ending in 5590'); api.r(572, 36, `Billing Period: ${MONS[9]} 6, 2026 - ${MONS[10]} 5, 2026`);
  api.t(40, 80, 'Previous balance'); api.r(250, 80, usd(prev)); api.t(40, 92, 'Payments and credits'); api.r(250, 92, '-' + usd(35)); api.t(40, 104, 'Purchases and other charges'); api.r(250, 104, usd(r2(tx.filter(t => t.amount > 0 && !/INTEREST/.test(t.desc)).reduce((s, t) => s + t.amount, 0)))); api.t(40, 116, 'Interest charged'); api.r(250, 116, usd(9.84)); api.t(40, 130, 'New balance', { bold: true }); api.r(250, 130, usd(newBal), { bold: true });
  api.t(330, 80, 'Minimum payment due'); api.r(572, 80, usd(minPay)); api.t(330, 92, 'Payment due date'); api.r(572, 92, longD(due)); api.t(330, 104, 'Credit line'); api.r(572, 104, usd(limit)); api.t(330, 116, 'Available credit'); api.r(572, 116, usd(r2(limit - newBal)));
  api.t(40, 160, 'Date', { size: 7, bold: true }); api.t(90, 160, 'Description', { size: 7, bold: true }); api.r(572, 160, 'Amount', { size: 7, bold: true }); let yy = 174;
  for (const t of tx) { const w = wrap(t.desc, 40); api.t(40, yy, monD(t.date)); api.t(90, yy, w[0]); api.r(572, yy, t.amount < 0 ? usd(t.amount) + ' CR' : usd(t.amount)); if (w[1]) { yy += 10; api.t(90, yy, w[1], { size: 7.5 }); } yy += 12; }
  yy += 10; api.t(40, yy, 'Interest charge calculation', { bold: true }); api.t(40, yy + 12, 'Purchases'); api.r(330, yy + 12, `${apr}%`); api.r(450, yy + 12, usd(445.18)); api.r(572, yy + 12, usd(9.84));
  return { name: 'card-monthname.pdf', pages: [{ items }], expected: { kind: 'card_statement', role: 'liability', institution: 'Lumen Credit', last4: '5590', period: { start, end }, beginning: -prev, ending: -newBal, txs: tx.map(t => ({ date: t.date, amount: -t.amount })), card: { newBalance: newBal, minPayment: minPay, dueDate: due, apr, limit } } };
}
// ---------- 7. a credit union savings account: two-digit years, no dollar signs, a dividend row ----------
function cuSavings() {
  const y = 2026, m = 11; const rows = [{ date: iso(y, m, 3), desc: 'Deposit Transfer From Checking ••7314', amount: 150 }, { date: iso(y, m, 12), desc: 'Withdrawal Transfer To Checking ••7314', amount: -120 }, { date: iso(y, m, 19), desc: 'Deposit Transfer From Checking ••7314', amount: 150 }, { date: iso(y, m, 30), desc: 'Dividend Earned', amount: 0.41 }];
  const opening = 305.12; let bal = opening; for (const t of rows) { bal = r2(bal + t.amount); t.bal = bal; }
  const { items, api } = page(); api.t(40, 40, 'Cedar Valley Federal Credit Union', { size: 13, bold: true }); api.t(40, 58, 'Statement of Account'); api.r(572, 58, `Statement Period ${mdy2(iso(y, m, 1))} through ${mdy2(iso(y, m, daysIn(y, m)))}`); api.t(40, 70, 'Member Number ******2207');
  api.t(40, 96, 'SHARE SAVINGS  ID 01', { bold: true }); api.t(40, 110, 'Date', { size: 7 }); api.t(100, 110, 'Transaction Description', { size: 7 }); api.r(430, 110, 'Amount', { size: 7 }); api.r(572, 110, 'Balance', { size: 7 });
  api.t(40, 122, mdy2(iso(y, m, 1))); api.t(100, 122, 'Previous Balance'); api.r(572, 122, usd(opening, { noDollar: true }));
  let yy = 134; for (const t of rows) { api.t(40, yy, mdy2(t.date)); api.t(100, yy, t.desc); api.r(430, yy, (t.amount < 0 ? '-' : '') + usd(t.amount, { noDollar: true })); api.r(572, yy, usd(t.bal, { noDollar: true })); yy += 12; }
  api.t(40, yy, mdy2(iso(y, m, daysIn(y, m)))); api.t(100, yy, 'Ending Balance'); api.r(572, yy, usd(bal, { noDollar: true }));
  return { name: 'cu-savings.pdf', pages: [{ items }], expected: { kind: 'bank_statement', role: 'asset', institution: 'Cedar Valley Federal Credit Union', last4: '2207', period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: opening, ending: bal, txs: rows.map(t => ({ date: t.date, amount: t.amount })) } };
}
// ---------- 8. a paystub ----------
function paystub() {
  const { items, api } = page(); api.t(40, 40, 'HARBORVIEW LOGISTICS LLC', { size: 12, bold: true }); api.t(40, 56, 'Earnings Statement'); api.r(572, 40, 'Pay Date: 10/16/2026'); api.r(572, 52, 'Pay Period: 10/01/2026 - 10/14/2026');
  api.t(40, 90, 'Earnings', { bold: true }); api.r(300, 90, 'Hours', { size: 7 }); api.r(380, 90, 'This Period', { size: 7 }); api.r(470, 90, 'Year to Date', { size: 7 });
  api.t(40, 102, 'Regular'); api.r(300, 102, '80.00'); api.r(380, 102, '1,920.00'); api.r(470, 102, '38,400.00'); api.t(40, 114, 'Gross Pay', { bold: true }); api.r(380, 114, '$1,920.00'); api.r(470, 114, '$38,400.00');
  api.t(40, 140, 'Deductions', { bold: true }); [['Federal Income Tax', '142.11'], ['Social Security', '119.04'], ['Medicare', '27.84'], ['State Income Tax', '18.57']].forEach(([a, b], i) => { api.t(40, 152 + i * 12, a); api.r(380, 152 + i * 12, b); });
  api.t(40, 210, 'Net Pay', { bold: true }); api.r(380, 210, '$1,612.44', { bold: true });
  return { name: 'paystub.pdf', pages: [{ items }], expected: { kind: 'paystub', role: 'income', paystub: { gross: 1920, net: 1612.44, payDate: '2026-10-16' } } };
}
// ---------- 9. not a financial statement; 10. a scanned page with no text layer ----------
function letter() { const { items, api } = page(); api.t(40, 40, 'Springdale Community Garden', { size: 13, bold: true }); api.t(40, 70, 'Autumn newsletter'); api.t(40, 90, 'Our harvest fair is on October 18. Entry is $5.00 per family.'); api.t(40, 102, 'Volunteers meet every Saturday at 9:00.'); return { name: 'letter.pdf', pages: [{ items }], expected: { kind: 'unknown' } }; }
function scanned() { return { name: 'scanned.pdf', pages: [{ items: [{ x: 40, y: 40, w: 300, h: 200, box: true }] }], expected: { kind: 'no-text' } }; }

function corpus() { return [bankLedger(), bankSections(), walletA(), walletB(), cardNumeric(), cardMonthName(), cuSavings(), paystub(), letter(), scanned()].map(d => ({ ...d, html: html(d.pages) })); }
module.exports = { corpus, helpers: { r2, rng, usd, sgn, MONS, MONL, iso, mdY, md, mdy2, monD, longD, page, html, wrap, ledger, daysIn } };
