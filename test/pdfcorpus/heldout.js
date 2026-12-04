'use strict';
// HELD-OUT documents: layouts written after the reader changes, to check the readers are general rather than fitted to the
// first corpus. The first run's result is recorded as it came out (reengineering/PDF-INGESTION-EVIDENCE.md), before any change.
// Every institution, person and number is invented. Expected values come from the data used to draw each page.
const { helpers: H } = require('./corpus');
const { r2, rng, usd, sgn, MONS, iso, md, mdY, page, html, wrap, ledger, daysIn } = H;
const plain = n => usd(n, { noDollar: true });

// H1. a bank statement with separate Debits and Credits columns, amounts without "$", month/day dates, two pages
function granite() {
  const y = 2026, m = 3; const pool = [{ desc: 'DEBIT CARD PURCHASE SUNRISE FOODS MARKET #118 GRANITE FALLS', min: 12, max: 160, sign: -1 }, { desc: 'POS WITHDRAWAL PEAKSIDE FUEL STOP', min: 20, max: 70, sign: -1 }, { desc: 'ONLINE BANKING TRANSFER TO SAVINGS', min: 25, max: 100, sign: -1 }, { desc: 'DEBIT CARD PURCHASE RIVERBEND PHARMACY', min: 6, max: 45, sign: -1 }, { desc: 'MOBILE DEPOSIT', min: 40, max: 220, sign: 1 }];
  const L = ledger(41, y, m, 1306.77, { n: 44, pool, fixed: [{ day: 6, desc: 'PAYROLL DIRECT DEPOSIT GRANITE SCHOOLS', amount: 1544.10 }, { day: 20, desc: 'PAYROLL DIRECT DEPOSIT GRANITE SCHOOLS', amount: 1544.10 }, { day: 2, desc: 'ACH WITHDRAWAL SUMMIT VIEW PROPERTIES RENT', amount: -1095 }] });
  const pages = []; const per = 28; const n = Math.ceil(L.txs.length / per); const deb = r2(-L.txs.filter(t => t.amount < 0).reduce((s, t) => s + t.amount, 0)), cre = r2(L.txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0));
  for (let p = 0; p < n; p++) { const { items, api } = page(); pages.push({ items });
    api.t(40, 34, 'Granite Peak Community Bank', { size: 15, bold: true }); api.t(40, 52, 'PO Box 4410, Granite Falls, ST 55001', { size: 7.5 });
    api.r(572, 34, 'Statement Period: 03/01/2026 - 03/31/2026'); api.r(572, 46, 'Account # XXXXXX1180'); api.r(572, 58, `Page ${p + 1} of ${n}`, { size: 7.5 });
    let top = 84;
    if (p === 0) { api.t(40, 74, 'Jordan Example', { size: 9 }); api.t(40, 85, '12 Quarry Lane, Granite Falls ST 55001', { size: 7.5 });
      api.box(330, 72, 242, 62); [['Opening Balance', sgn(L.opening, { noDollar: true })], ['Total Credits', plain(cre)], ['Total Debits', plain(deb)], ['Closing Balance', sgn(L.closing, { noDollar: true })]].forEach(([a, b], i) => { api.t(340, 80 + i * 12, a); api.r(562, 80 + i * 12, b); }); top = 150; }
    api.t(40, top, 'Date', { bold: true }); api.t(80, top, 'Description', { bold: true }); api.r(410, top, 'Debits', { bold: true }); api.r(490, top, 'Credits', { bold: true }); api.r(572, top, 'Balance', { bold: true }); api.line(40, top + 11, 572);
    let yy = top + 17; for (const t of L.txs.slice(p * per, (p + 1) * per)) { const w = wrap(t.desc, 44); api.t(40, yy, md(t.date)); api.t(80, yy, w[0]); if (t.amount < 0) api.r(410, yy, plain(t.amount)); else api.r(490, yy, plain(t.amount)); api.r(572, yy, sgn(t.bal, { noDollar: true })); if (w[1]) { yy += 10; api.t(80, yy, w[1]); } yy += 13; }
    api.t(40, 768, 'Granite Peak Community Bank is fictional. Deposits are not insured by anyone.', { size: 6.5 }); }
  return { name: 'granite-bank.pdf', pages, expected: { kind: 'bank_statement', institution: 'Granite Peak Community Bank', last4: '1180', beginning: L.opening, ending: L.closing, txs: L.txs.map(t => ({ date: t.date, amount: t.amount })) } };
}

// H2. a card statement crossing December into January: labels ABOVE their values, upper-case month names, posting dates, credits as "-150.00"
function orchard() {
  const R = rng(77); const rows = []; const add = (y, m, d, desc, amt) => rows.push({ date: iso(y, m, d), desc, amt });
  add(2025, 12, 16, 'GREENLEAF GROCERS 0441 MAPLETON', 64.18); add(2025, 12, 19, 'CITYLINE TRANSIT FARE', 22.50); add(2025, 12, 22, 'PAYMENT - THANK YOU', -150); add(2025, 12, 23, 'HOLLOWAY BOOKS AND GIFTS', 38.97);
  for (let i = 0; i < 9; i++) add(i < 4 ? 2025 : 2026, i < 4 ? 12 : 1, i < 4 ? 26 + i : i - 2, ['GREENLEAF GROCERS 0441 MAPLETON', 'BRIGHTWAVE MOBILE AUTOPAY', 'CORNERSTONE DINER', 'PEAKSIDE FUEL STOP'][i % 4], r2(8 + R() * 70));
  add(2026, 1, 9, 'RETURN HOLLOWAY BOOKS AND GIFTS', -12.40); add(2026, 1, 14, 'INTEREST CHARGE ON PURCHASES', 21.06);
  const prev = 980.10; const pay = 150, credits = 12.40; const purch = r2(rows.filter(r => r.amt > 0 && !/INTEREST/.test(r.desc)).reduce((s, r) => s + r.amt, 0)); const interest = 21.06; const newBal = r2(prev - pay - credits + purch + interest);
  const { items, api } = page(); api.t(40, 34, 'Orchard Card Services', { size: 15, bold: true }); api.t(40, 52, 'Account Number ending in 7702', { size: 8 }); api.r(572, 34, 'Billing Cycle: 12/15/2025 - 01/14/2026');
  [['New Balance', usd(newBal)], ['Minimum Payment Due', '$40.00'], ['Payment Due Date', '02/08/2026']].forEach(([a, b], i) => { api.box(40 + i * 178, 70, 170, 40); api.t(50 + i * 178, 78, a, { size: 7.5 }); api.t(50 + i * 178, 92, b, { size: 12, bold: true }); });
  api.t(40, 126, 'Account Summary', { bold: true }); [['Previous Balance', usd(prev)], ['Payments', '-' + usd(pay)], ['Other Credits', '-' + usd(credits)], ['Purchases', '+' + usd(purch)], ['Fees Charged', '+$0.00'], ['Interest Charged', '+' + usd(interest)], ['New Balance', usd(newBal)]].forEach(([a, b], i) => { api.t(40, 140 + i * 11, a); api.r(260, 140 + i * 11, b); });
  api.t(320, 126, 'Credit Limit', { size: 8 }); api.r(572, 126, '$1,500.00'); api.t(320, 138, 'Available Credit', { size: 8 }); api.r(572, 138, usd(1500 - newBal));
  api.t(40, 230, 'Trans', { bold: true }); api.t(90, 230, 'Post', { bold: true }); api.t(140, 230, 'Description', { bold: true }); api.r(572, 230, 'Amount', { bold: true }); api.line(40, 241, 572);
  let yy = 248; const up = s => `${MONS[+s.slice(5, 7) - 1].toUpperCase()} ${s.slice(8, 10)}`;
  for (const r of rows) { api.t(40, yy, up(r.date)); api.t(90, yy, up(r.date)); api.t(140, yy, r.desc); api.r(572, yy, (r.amt < 0 ? '-' : '') + plain(r.amt)); yy += 12; }
  api.t(40, yy + 16, 'Interest Charge Calculation', { bold: true }); api.t(40, yy + 28, 'Purchases'); api.r(300, yy + 28, '24.74%'); api.r(420, yy + 28, usd(1033.17)); api.r(572, yy + 28, usd(interest));
  return { name: 'orchard-card.pdf', pages: [{ items }], expected: { kind: 'card_statement', institution: 'Orchard Card Services', last4: '7702', beginning: -prev, ending: -newBal, txs: rows.map(r => ({ date: r.date, amount: -r.amt })), card: { newBalance: newBal, minPayment: 40, dueDate: '2026-02-08', apr: 24.74, limit: 1500 } } };
}

// H3. a wallet statement: ISO dates, a running balance, real typographic minus signs (U+2212), "Total received / Total sent"
function breezepay() {
  const R = rng(9); const rows = []; let bal = 56.20; const open = bal;
  const add = (d, desc, amt) => { bal = r2(bal + amt); rows.push({ date: iso(2026, 5, d), desc, amt, bal }); };
  add(1, 'Received from Morgan P.', 40); add(3, 'Sent to Riley S. - groceries split', -23.75); add(6, 'Card: Sunrise Foods Market', -18.42); add(9, 'Added from linked bank', 100);
  for (let i = 0; i < 8; i++) add(11 + i * 2, ['Card: Peakside Fuel Stop', 'Card: Cornerstone Diner', 'Sent to Avery L.', 'Card: Cityline Transit'][i % 4], -r2(4 + R() * 25));
  add(29, 'Received from Morgan P.', 25); add(30, 'Transfer to linked bank', -60);
  const recv = r2(rows.filter(r => r.amt > 0).reduce((s, r) => s + r.amt, 0)), sent = r2(-rows.filter(r => r.amt < 0).reduce((s, r) => s + r.amt, 0)); const M = '−';
  const { items, api } = page(); api.t(40, 34, 'Breezepay', { size: 18, bold: true }); api.t(40, 56, 'Wallet statement'); api.t(40, 68, 'May 1 – May 31, 2026'); api.t(40, 86, 'Casey R. Example');
  [['Opening balance', usd(open)], ['Total received', '+' + usd(recv)], ['Total sent', M + usd(sent)], ['Closing balance', usd(bal)]].forEach(([a, b], i) => { api.t(340, 40 + i * 12, a); api.r(562, 40 + i * 12, b); });
  api.t(40, 130, 'Date', { bold: true }); api.t(110, 130, 'Description', { bold: true }); api.r(470, 130, 'Amount', { bold: true }); api.r(572, 130, 'Balance', { bold: true }); api.line(40, 140, 572);
  let yy = 147; for (const r of rows) { api.t(40, yy, r.date); api.t(110, yy, r.desc); api.r(470, yy, (r.amt < 0 ? M : '+') + usd(r.amt)); api.r(572, yy, usd(r.bal)); yy += 12; }
  api.t(40, 770, 'Breezepay is a fictional service.', { size: 6.5 });
  return { name: 'breezepay-wallet.pdf', pages: [{ items }], expected: { kind: 'wallet_statement', institution: 'Breezepay', last4: null, beginning: open, ending: bal, txs: rows.map(r => ({ date: r.date, amount: r.amt })) } };
}

// H4. one credit-union statement holding TWO accounts (savings and checking), each with its own balances
function twoAccounts() {
  const { items, api } = page(); api.t(40, 34, 'Lakeshore Members Credit Union', { size: 14, bold: true }); api.r(572, 34, 'Statement Period 04/01/26 - 04/30/26');
  let yy = 70; const sect = (title, acct, open, txs) => { api.t(40, yy, `${title}   Account ******${acct}`, { bold: true }); yy += 14; api.t(40, yy, 'Date', { bold: true }); api.t(100, yy, 'Description', { bold: true }); api.r(470, yy, 'Amount', { bold: true }); api.r(572, yy, 'Balance', { bold: true }); yy += 13;
    let b = open; api.t(40, yy, '04/01/26'); api.t(100, yy, 'Previous Balance'); api.r(572, yy, plain(b)); yy += 12; for (const [d, desc, a] of txs) { b = r2(b + a); api.t(40, yy, `04/${String(d).padStart(2, '0')}/26`); api.t(100, yy, desc); api.r(470, yy, (a < 0 ? '-' : '') + plain(a)); api.r(572, yy, plain(b)); yy += 12; }
    api.t(40, yy, '04/30/26'); api.t(100, yy, 'Ending Balance'); api.r(572, yy, plain(b)); yy += 26; };
  sect('REGULAR SAVINGS', '3301', 812.40, [[5, 'Deposit Transfer From Checking', 100], [30, 'Dividend', 0.62]]);
  sect('FREE CHECKING', '3302', 455.18, [[2, 'POS Sunrise Foods Market', -61.09], [5, 'Withdrawal Transfer To Savings', -100], [15, 'Payroll Deposit Lakeside Health', 1288.40], [18, 'ACH Brightwave Mobile', -54.99]]);
  return { name: 'cu-two-accounts.pdf', pages: [{ items }], expected: { kind: 'multi-account', accounts: 2 } };
}

// H5. a paystub with the net pay in a box at the right (label above its value) and "Check Date"
function paystubB() {
  const { items, api } = page(); api.t(40, 34, 'Lakeside Health Partners', { size: 14, bold: true }); api.t(40, 52, 'Earnings Statement');
  api.t(40, 70, 'Employee: Taylor Example'); api.t(40, 82, 'Pay Period: 02/22/2026 to 03/07/2026'); api.t(40, 94, 'Check Date: 03/13/2026');
  api.box(420, 64, 152, 46); api.t(430, 72, 'NET PAY', { size: 8, bold: true }); api.t(430, 88, '$1,873.19', { size: 14, bold: true });
  api.t(40, 130, 'Earnings', { bold: true }); api.r(300, 130, 'Rate', { bold: true }); api.r(360, 130, 'Hours', { bold: true }); api.r(460, 130, 'Current', { bold: true }); api.r(572, 130, 'YTD', { bold: true });
  api.t(40, 144, 'Regular'); api.r(300, 144, '30.625'); api.r(360, 144, '80.00'); api.r(460, 144, '2,450.00'); api.r(572, 144, '12,250.00');
  api.t(40, 158, 'Gross Earnings', { bold: true }); api.r(460, 158, '2,450.00'); api.r(572, 158, '12,250.00');
  api.t(40, 180, 'Taxes and Deductions', { bold: true }); [['Federal Withholding', '211.40'], ['Social Security', '151.90'], ['Medicare', '35.53'], ['Retirement 401(k)', '122.50'], ['Health Plan', '55.48']].forEach(([a, b], i) => { api.t(40, 194 + i * 12, a); api.r(460, 194 + i * 12, b); });
  return { name: 'paystub-b.pdf', pages: [{ items }], expected: { kind: 'paystub', paystub: { gross: 2450, net: 1873.19, payDate: '2026-03-13' } } };
}

// H6. a utility bill: it has a previous balance, a payment and an amount due, but it is not an account you hold or a card
function utility() {
  const { items, api } = page(); api.t(40, 34, 'Bluewater Utilities', { size: 15, bold: true }); api.t(40, 52, 'Service address: 12 Quarry Lane'); api.r(572, 34, 'Account Number 220-118-445'); api.r(572, 46, 'Bill Date 02/14/2026');
  [['Previous Balance', '$84.12'], ['Payment Received 02/10 - Thank You', '-$84.12'], ['Current Charges', '$91.37'], ['Amount Due', '$91.37'], ['Due Date', '03/05/2026']].forEach(([a, b], i) => { api.t(40, 80 + i * 13, a); api.r(330, 80 + i * 13, b); });
  api.t(40, 160, 'Water usage: 4,200 gallons. Sewer: flat rate.');
  return { name: 'utility-bill.pdf', pages: [{ items }], expected: { kind: 'not-filed' } };
}

// H7. a card statement with leader dots in the summary and credits in parentheses, amounts without "$"
function parenCard() {
  const R = rng(3); const rows = []; const y = 2026, m = 6; const add = (d, desc, amt) => rows.push({ date: iso(y, m, d), desc, amt });
  add(3, 'AUTOPAY PAYMENT', -120); for (let i = 0; i < 10; i++) add(4 + i * 2, ['SUNRISE FOODS MARKET', 'PEAKSIDE FUEL STOP', 'STREAMWAVE VIDEO', 'CORNERSTONE DINER'][i % 4], r2(6 + R() * 55)); add(25, 'REFUND CORNERSTONE DINER', -9.15); add(28, 'LATE FEE', 29);
  const prev = 455.60; const newBal = r2(prev + rows.reduce((s, r) => s + r.amt, 0));
  const { items, api } = page(); api.t(40, 34, 'Summit Ridge Bank', { size: 15, bold: true }); api.t(40, 52, 'Visa Signature Card  |  Card number XXXX XXXX XXXX 0915', { size: 8 }); api.r(572, 34, 'Statement Closing Date 06/30/2026');
  const dots = (a, b) => `${a} ${'.'.repeat(Math.max(4, 40 - a.length - b.length))} ${b}`;
  [['Previous Balance', usd(prev)], ['New Balance', usd(newBal)], ['Minimum Payment Due', '$35.00'], ['Payment Due Date', '07/25/2026'], ['Credit Limit', '$2,000.00']].forEach(([a, b], i) => api.t(40, 74 + i * 12, dots(a, b)));
  api.t(40, 150, 'Purchase APR 27.24%');
  api.t(40, 176, 'Date', { bold: true }); api.t(110, 176, 'Description', { bold: true }); api.r(572, 176, 'Amount', { bold: true });
  let yy = 190; for (const r of rows) { api.t(40, yy, md(r.date)); api.t(110, yy, r.desc); api.r(572, yy, r.amt < 0 ? `(${plain(r.amt)})` : plain(r.amt)); yy += 12; }
  return { name: 'card-paren.pdf', pages: [{ items }], expected: { kind: 'card_statement', institution: 'Summit Ridge Bank', last4: '0915', beginning: -prev, ending: -newBal, txs: rows.map(r => ({ date: r.date, amount: -r.amt })), card: { newBalance: newBal, minPayment: 35, dueDate: '2026-07-25', apr: 27.24, limit: 2000 } } };
}

function heldout() { return [granite(), orchard(), breezepay(), twoAccounts(), paystubB(), utility(), parenCard()].map(d => ({ ...d, html: html(d.pages) })); }
module.exports = { heldout };
