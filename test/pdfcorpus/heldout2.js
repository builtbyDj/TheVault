'use strict';
// SECOND HELD-OUT SET (requirement 8): nine layouts written after every reader change so far, never used to tune a reader. The
// first run is recorded as it came out, before any change (reengineering/REQ8-PORTFOLIO-EVIDENCE.md). The layouts are ones no
// earlier set used: "Money out / Money in" headings with day-month dates, trailing minus signs, a card statement whose credits
// and charges sit in separate sections with unsigned amounts, a statement listed newest first, a wallet whose sign is given only
// by a Type column, a card with a reference-number column beside the amount, a paystub with "Total Gross" and "Payment Date" in
// a two-column table, a vehicle-loan statement and a brokerage summary that must not be filed as an account.
// Every institution, person and number is invented. Expected values come from the data used to draw each page.
const { helpers: H } = require('./corpus');
const { r2, rng, usd, sgn, MONS, MONL, iso, md, mdY, page, html, wrap, ledger, daysIn } = H;
const plain = n => usd(n, { noDollar: true }); const sum = a => a.reduce((x, y) => x + y, 0);
const dMon = s => `${s.slice(8, 10)} ${MONS[+s.slice(5, 7) - 1]}`; const longD = s => `${MONL[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`;
const monDY = s => `${MONS[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`;

// N1. a savings-and-loan checking statement: "Money out" and "Money in" columns, dates as "05 Aug", amounts without "$", two pages
function harborlight() {
  const y = 2026, m = 8; const pool = [{ desc: 'CARD PURCHASE TIDEWATER GROCERY 2210', min: 14, max: 130, sign: -1 }, { desc: 'CARD PURCHASE BAYLINE FUEL', min: 22, max: 64, sign: -1 }, { desc: 'CARD PURCHASE HARBOR NOODLE BAR', min: 9, max: 31, sign: -1 }, { desc: 'ATM CASH WITHDRAWAL PIER 4', min: 20, max: 80, sign: -1 }, { desc: 'MOBILE CHEQUE DEPOSIT', min: 35, max: 180, sign: 1 }];
  const L = ledger(202, y, m, 2210.35, { n: 38, pool, fixed: [{ day: 7, desc: 'SALARY KESTREL VALLEY FOODS', amount: 1730.66 }, { day: 21, desc: 'SALARY KESTREL VALLEY FOODS', amount: 1730.66 }, { day: 1, desc: 'STANDING ORDER LANTERN COURT LETTINGS', amount: -1320 }, { day: 15, desc: 'DIRECT DEBIT ORBITAL BROADBAND', amount: -59.99 }] });
  const pages = []; const per = 26; const n = Math.ceil(L.txs.length / per); const out = r2(-sum(L.txs.filter(t => t.amount < 0).map(t => t.amount))), inn = r2(sum(L.txs.filter(t => t.amount > 0).map(t => t.amount)));
  for (let p = 0; p < n; p++) { const { items, api } = page(); pages.push({ items });
    api.t(40, 32, 'Harborlight Savings & Loan', { size: 15, bold: true }); api.t(40, 50, 'Everyday Checking', { size: 9 }); api.r(572, 32, 'Acct no. ending 4471'); api.r(572, 44, '1 August 2026 to 31 August 2026'); api.r(572, 56, `Sheet ${p + 1} of ${n}`, { size: 7.5 });
    let top = 80;
    if (p === 0) { api.t(40, 72, 'Morgan T. Example', { size: 9 }); api.t(40, 83, '7 Wharf Road, Port Example', { size: 7.5 });
      [['Balance at start', plain(L.opening)], ['Money out', plain(out)], ['Money in', plain(inn)], ['Balance at end', plain(L.closing)]].forEach(([a, b], i) => { api.t(330 + (i % 2) * 125, 74 + Math.floor(i / 2) * 26, a, { size: 7.5 }); api.t(330 + (i % 2) * 125, 85 + Math.floor(i / 2) * 26, b, { size: 11, bold: true }); }); top = 140; }
    api.t(40, top, 'Date', { bold: true }); api.t(86, top, 'Details', { bold: true }); api.r(420, top, 'Money out', { bold: true }); api.r(495, top, 'Money in', { bold: true }); api.r(572, top, 'Balance', { bold: true }); api.line(40, top + 11, 572);
    let yy = top + 18; for (const t of L.txs.slice(p * per, (p + 1) * per)) { api.t(40, yy, dMon(t.date)); api.t(86, yy, t.desc); if (t.amount < 0) api.r(420, yy, plain(t.amount)); else api.r(495, yy, plain(t.amount)); api.r(572, yy, plain(t.bal)); yy += 14; }
    api.t(40, 770, 'Harborlight Savings & Loan is fictional.', { size: 6.5 }); }
  return { name: 'harborlight-checking.pdf', pages, expected: { kind: 'bank_statement', institution: 'Harborlight Savings & Loan', last4: '4471', beginning: L.opening, ending: L.closing, txs: L.txs.map(t => ({ date: t.date, amount: t.amount })) } };
}

// N2. a state bank's checking statement: one Amount column with a TRAILING minus for withdrawals ("45.20-"), "Balance Forward"
function pinecrest() {
  const y = 2026, m = 7; const pool = [{ desc: 'POS DEBIT CEDAR HOLLOW MARKET', min: 11, max: 120, sign: -1 }, { desc: 'POS DEBIT TRAILHEAD GAS', min: 20, max: 58, sign: -1 }, { desc: 'CHECK', min: 40, max: 210, sign: -1, ref: true }, { desc: 'POS DEBIT MAPLE LEAF PHARMACY', min: 6, max: 38, sign: -1 }];
  const L = ledger(303, y, m, 615.02, { n: 24, pool, fixed: [{ day: 3, desc: 'DEPOSIT PAYROLL ASPENWOOD CLINIC', amount: 1402.88 }, { day: 17, desc: 'DEPOSIT PAYROLL ASPENWOOD CLINIC', amount: 1402.88 }, { day: 31, desc: 'DEPOSIT PAYROLL ASPENWOOD CLINIC', amount: 1402.88 }, { day: 5, desc: 'ACH DEBIT RIDGELINE HOMES MORTGAGE', amount: -1188.40 }] });
  const { items, api } = page(); api.t(40, 30, 'PINECREST STATE BANK', { size: 16, bold: true }); api.t(40, 48, 'Member FDIC (fictional)', { size: 7 }); api.r(572, 30, 'Statement Date 07/31/2026'); api.r(572, 42, 'Account Number 00-7781-3359');
  api.t(40, 70, 'Avery K. Example'); api.t(40, 81, '300 Spruce Street'); api.t(330, 70, 'Balance Forward'); api.r(572, 70, plain(L.opening)); api.t(330, 82, 'Ending Balance'); api.r(572, 82, plain(L.closing));
  api.t(40, 112, 'Posted', { bold: true }); api.t(100, 112, 'Transaction', { bold: true }); api.r(470, 112, 'Amount', { bold: true }); api.r(572, 112, 'Balance', { bold: true }); api.line(40, 123, 572);
  let yy = 130; for (const t of L.txs) { api.t(40, yy, mdY(t.date)); api.t(100, yy, t.desc); api.r(470, yy, plain(t.amount) + (t.amount < 0 ? '-' : '')); api.r(572, yy, plain(t.bal)); yy += 12.5; }
  return { name: 'pinecrest-checking.pdf', pages: [{ items }], expected: { kind: 'bank_statement', institution: 'PINECREST STATE BANK', last4: '3359', beginning: L.opening, ending: L.closing, txs: L.txs.map(t => ({ date: t.date, amount: t.amount })) } };
}

// N3. a card statement whose rows sit in sections ("Payments and Other Credits", "Purchases and Adjustments", "Interest Charged"),
// every amount unsigned; due date written out ("September 21, 2026"); the APR in a rate table
function meridian() {
  const R = rng(404); const pays = [['2026-07-28', 'PAYMENT RECEIVED - THANK YOU', 200]], creds = [['2026-08-09', 'RETURN LOOMWORKS HOME', 23.40]]; const buys = [];
  for (let i = 0; i < 12; i++) buys.push([iso(2026, i < 3 ? 7 : 8, i < 3 ? 26 + i : 1 + (i - 3) * 2), ['LOOMWORKS HOME', 'SILVERLINE CINEMA', 'TIDEWATER GROCERY 2210', 'ORBIT RIDESHARE', 'QUILL & PAGE BOOKS'][i % 5], r2(7 + R() * 88)]);
  const interest = 18.73; const prev = 1204.55; const pTot = r2(sum(pays.map(p => p[2]))), cTot = r2(sum(creds.map(c => c[2]))), bTot = r2(sum(buys.map(b => b[2]))); const nb = r2(prev - pTot - cTot + bTot + interest);
  const { items, api } = page(); api.t(40, 30, 'Meridian Trust Card', { size: 15, bold: true }); api.t(40, 48, 'Account ending 2290'); api.r(572, 30, 'Statement Closing Date 08/24/2026'); api.r(572, 42, 'Billing Period 07/25/2026 - 08/24/2026');
  api.box(40, 66, 260, 92); [['Statement Balance', usd(nb)], ['Minimum Payment', '$41.00'], ['Payment Due', longD('2026-09-21')], ['Credit Line', '$4,500.00']].forEach(([a, b], i) => { api.t(50, 76 + i * 20, a); api.r(290, 76 + i * 20, b, { bold: true }); });
  api.t(320, 66, 'Summary of Account Activity', { bold: true }); [['Previous Balance', usd(prev)], ['Payments', usd(pTot)], ['Other Credits', usd(cTot)], ['Purchases', usd(bTot)], ['Interest Charged', usd(interest)], ['Statement Balance', usd(nb)]].forEach(([a, b], i) => { api.t(320, 80 + i * 12, a); api.r(572, 80 + i * 12, b); });
  let yy = 180; const sect = (title, rows) => { api.t(40, yy, title, { bold: true, size: 9.5 }); yy += 14; api.t(40, yy, 'Date', { bold: true }); api.t(100, yy, 'Merchant / Description', { bold: true }); api.r(572, yy, 'Amount', { bold: true }); api.line(40, yy + 10, 572); yy += 16;
    for (const [d, desc, a] of rows) { api.t(40, yy, md(d)); api.t(100, yy, desc); api.r(572, yy, plain(a)); yy += 12; } api.t(100, yy, `Total ${title.toLowerCase()}`); api.r(572, yy, plain(sum(rows.map(r => r[2])))); yy += 22; };
  sect('Payments and Other Credits', [...pays, ...creds]); sect('Purchases and Adjustments', buys); sect('Interest Charged', [['2026-08-24', 'INTEREST CHARGE ON PURCHASES', interest]]);
  api.t(40, yy, 'Annual Percentage Rate (APR)', { bold: true }); api.t(40, yy + 13, 'Purchases'); api.r(330, yy + 13, '25.49%'); api.t(40, yy + 25, 'Cash Advances'); api.r(330, yy + 25, '29.99%');
  const rows = [...pays.map(([d, desc, a]) => ({ date: d, amount: a })), ...creds.map(([d, desc, a]) => ({ date: d, amount: a })), ...buys.map(([d, desc, a]) => ({ date: d, amount: -a })), { date: '2026-08-24', amount: -interest }];
  return { name: 'meridian-card.pdf', pages: [{ items }], expected: { kind: 'card_statement', institution: 'Meridian Trust Card', last4: '2290', beginning: -prev, ending: -nb, txs: rows, card: { newBalance: nb, minPayment: 41, apr: 25.49, limit: 4500, dueDate: '2026-09-21' } } };
}

// N4. an online bank's savings statement listed NEWEST FIRST, dates as "Aug 31, 2026", the balance after each row
function clearwater() {
  const rows = []; let bal = 3105.70; const open = bal; const add = (d, desc, amt) => { bal = r2(bal + amt); rows.push({ date: iso(2026, 8, d), desc, amt, bal }); };
  add(2, 'Transfer from Checking x4471', 150); add(9, 'Transfer to Checking x4471', -400); add(16, 'Transfer from Checking x4471', 150); add(23, 'Transfer from Checking x4471', 150); add(31, 'Interest Paid', 9.81);
  const { items, api } = page(); api.t(40, 30, 'Clearwater Online Bank', { size: 15, bold: true }); api.t(40, 48, 'High Yield Savings  •  Account ••••8826'); api.r(572, 30, 'Statement period: Aug 1 – Aug 31, 2026');
  [['Starting balance', usd(open)], ['Ending balance', usd(bal)], ['Interest earned this period', usd(9.81)], ['Annual percentage yield earned', '3.80%']].forEach(([a, b], i) => { api.t(40, 74 + i * 12, a); api.r(300, 74 + i * 12, b); });
  api.t(40, 140, 'Activity (most recent first)', { bold: true }); api.t(40, 156, 'Date', { bold: true }); api.t(140, 156, 'Description', { bold: true }); api.r(470, 156, 'Amount', { bold: true }); api.r(572, 156, 'Balance', { bold: true }); api.line(40, 166, 572);
  let yy = 174; for (const r of [...rows].reverse()) { api.t(40, yy, monDY(r.date)); api.t(140, yy, r.desc); api.r(470, yy, sgn(r.amt)); api.r(572, yy, usd(r.bal)); yy += 13; }
  return { name: 'clearwater-savings.pdf', pages: [{ items }], expected: { kind: 'bank_statement', institution: 'Clearwater Online Bank', last4: '8826', beginning: open, ending: bal, txs: rows.map(r => ({ date: r.date, amount: r.amt })) } };
}

// N5. a wallet whose amounts carry no sign at all: the Type column ("Received", "Payment", "Sent", "Added", "Cash out") gives it
function nimbus() {
  const R = rng(55); const rows = []; let bal = 31.45; const open = bal; const add = (d, type, desc, amt) => { bal = r2(bal + amt); rows.push({ date: iso(2026, 9, d), type, desc, amt, bal }); };
  add(1, 'Added', 'From bank ••4471', 120); add(2, 'Payment', 'Harbor Noodle Bar', -14.60); add(4, 'Received', 'From Jamie Q.', 35); add(6, 'Sent', 'To Robin E. (rent share)', -60);
  for (let i = 0; i < 7; i++) add(8 + i * 3, i % 2 ? 'Payment' : 'Sent', i % 2 ? ['Bayline Fuel', 'Silverline Cinema', 'Orbit Rideshare'][i % 3] : 'To Robin E.', -r2(5 + R() * 22));
  add(29, 'Received', 'From Jamie Q.', 22.5); add(30, 'Cash out', 'To bank ••4471', -40);
  const { items, api } = page(); api.t(40, 30, 'Nimbus Cash', { size: 18, bold: true }); api.t(40, 52, 'Account activity statement'); api.t(40, 64, 'September 2026'); api.r(572, 30, 'Riley J. Example');
  api.t(330, 52, 'Balance on Sep 1'); api.r(572, 52, usd(open)); api.t(330, 64, 'Balance on Sep 30'); api.r(572, 64, usd(bal));
  api.t(40, 100, 'Date', { bold: true }); api.t(100, 100, 'Type', { bold: true }); api.t(170, 100, 'Description', { bold: true }); api.r(480, 100, 'Amount', { bold: true }); api.r(572, 100, 'Balance', { bold: true }); api.line(40, 110, 572);
  let yy = 118; for (const r of rows) { api.t(40, yy, md(r.date)); api.t(100, yy, r.type); api.t(170, yy, r.desc); api.r(480, yy, usd(r.amt)); api.r(572, yy, usd(r.bal)); yy += 12.5; }
  api.t(40, 770, 'Nimbus Cash is a fictional service.', { size: 6.5 });
  return { name: 'nimbus-wallet.pdf', pages: [{ items }], expected: { kind: 'wallet_statement', institution: 'Nimbus Cash', last4: null, beginning: open, ending: bal, txs: rows.map(r => ({ date: r.date, amount: r.amt })) } };
}

// N6. a card statement with a REFERENCE NUMBER column between the description and the amount, credits marked "CR",
// a payment coupon on the right of the summary
function larkspur() {
  const R = rng(66); const rows = []; const add = (d, desc, amt) => rows.push({ date: iso(2026, 10, d), desc, amt, ref: String(Math.floor(R() * 9e7) + 1e7) });
  add(3, 'ONLINE PAYMENT', -95); for (let i = 0; i < 9; i++) add(4 + i * 3, ['CEDAR HOLLOW MARKET', 'TRAILHEAD GAS', 'PIXELPLAY GAMES', 'HARBOR NOODLE BAR'][i % 4], r2(9 + R() * 60)); add(22, 'CREDIT PIXELPLAY GAMES', -15.99); add(31, 'PURCHASE INTEREST CHARGE', 11.42);
  const prev = 611.08; const nb = r2(prev + sum(rows.map(r => r.amt)));
  const { items, api } = page(); api.t(40, 30, 'Larkspur Bank', { size: 15, bold: true }); api.t(40, 48, 'World Mastercard ending in 5803'); api.r(572, 30, 'Closing Date 10/31/2026');
  [['Previous Balance', usd(prev)], ['Payments/Credits', usd(95 + 15.99)], ['New Balance', usd(nb)], ['Credit Limit', '$1,800.00'], ['Purchase APR', '26.99%']].forEach(([a, b], i) => { api.t(40, 70 + i * 12, a); api.r(260, 70 + i * 12, b); });
  api.box(330, 64, 242, 64); api.t(340, 72, 'Payment Coupon', { bold: true }); api.t(340, 86, 'Minimum Payment Due'); api.r(562, 86, '$30.00'); api.t(340, 98, 'Payment Due Date'); api.r(562, 98, '11/26/2026'); api.t(340, 110, 'Amount Enclosed  $__________');
  api.t(40, 150, 'Tran Date', { bold: true }); api.t(100, 150, 'Description', { bold: true }); api.t(330, 150, 'Reference Number', { bold: true }); api.r(572, 150, 'Amount', { bold: true }); api.line(40, 160, 572);
  let yy = 168; for (const r of rows) { api.t(40, yy, md(r.date)); api.t(100, yy, r.desc); api.t(330, yy, r.ref); api.r(572, yy, r.amt < 0 ? `${plain(r.amt)} CR` : plain(r.amt)); yy += 12; }
  return { name: 'larkspur-card.pdf', pages: [{ items }], expected: { kind: 'card_statement', institution: 'Larkspur Bank', last4: '5803', beginning: -prev, ending: -nb, txs: rows.map(r => ({ date: r.date, amount: -r.amt })), card: { newBalance: nb, minPayment: 30, apr: 26.99, limit: 1800, dueDate: '2026-11-26' } } };
}

// N7. a paystub with "Total Gross" and "Net Pay" rows in a This Period / Year to Date table, and "Payment Date"
function kestrel() {
  const { items, api } = page(); api.t(40, 30, 'Kestrel Valley Foods', { size: 14, bold: true }); api.t(40, 48, 'Pay Advice'); api.r(572, 30, 'Payment Date 08/21/2026'); api.r(572, 42, 'Period 08/02/2026 - 08/15/2026');
  api.t(40, 70, 'Employee   Morgan T. Example'); api.t(40, 82, 'Employee ID  E-55120');
  api.t(40, 110, 'Description', { bold: true }); api.r(420, 110, 'This Period', { bold: true }); api.r(560, 110, 'Year to Date', { bold: true }); api.line(40, 120, 572);
  [['Hourly Wages 80.00 hrs', '2,240.00', '35,840.00'], ['Overtime 3.50 hrs', '147.00', '1,029.00'], ['Total Gross', '2,387.00', '36,869.00'], ['Federal Income Tax', '198.12', '3,060.11'], ['FICA', '182.61', '2,820.48'], ['State Income Tax', '86.54', '1,336.20'], ['Dental', '18.07', '289.12'], ['Net Pay', '1,901.66', '29,363.09']].forEach(([a, b, c], i) => { const bold = /Total Gross|Net Pay/.test(a); api.t(40, 128 + i * 13, a, { bold }); api.r(420, 128 + i * 13, b, { bold }); api.r(560, 128 + i * 13, c, { bold }); });
  return { name: 'kestrel-paystub.pdf', pages: [{ items }], expected: { kind: 'paystub', paystub: { gross: 2387, net: 1901.66, payDate: '2026-08-21' } } };
}

// N8. a vehicle loan statement: "Current Principal Balance", "Annual Interest Rate", "Monthly Payment Amount", "Payments Remaining"
function bayside() {
  const { items, api } = page(); api.t(40, 30, 'Bayside Motor Credit', { size: 15, bold: true }); api.t(40, 48, 'Vehicle Loan Statement'); api.r(572, 30, 'Loan Number ****6620'); api.r(572, 42, 'Statement Date 09/05/2026');
  [['Current Principal Balance', '$8,904.33'], ['Annual Interest Rate', '4.49%'], ['Monthly Payment Amount', '$289.10'], ['Payment Due Date', '09/28/2026'], ['Payments Remaining', '31'], ['Vehicle', '2021 Example Sedan']].forEach(([a, b], i) => { api.t(40, 74 + i * 14, a); api.r(330, 74 + i * 14, b); });
  api.t(40, 170, 'Last Payment Received 08/28/2026   $289.10   Principal $255.03   Interest $34.07');
  return { name: 'bayside-auto-loan.pdf', pages: [{ items }], expected: { kind: 'loan', loan: { balance: 8904.33, apr: 4.49, payment: 289.10, remaining: 31 } } };
}

// N9. a brokerage quarterly summary: balances and dated activity, but not a bank, card or wallet account the Vault files
function brokerage() {
  const { items, api } = page(); api.t(40, 30, 'Steadfast Investing', { size: 15, bold: true }); api.t(40, 48, 'Quarterly Account Summary  |  Individual Brokerage ****3104'); api.r(572, 30, 'July 1 - September 30, 2026');
  [['Beginning Market Value', '$4,812.55'], ['Contributions', '$300.00'], ['Change in Value', '$118.42'], ['Ending Market Value', '$5,230.97']].forEach(([a, b], i) => { api.t(40, 74 + i * 12, a); api.r(300, 74 + i * 12, b); });
  api.t(40, 140, 'Date', { bold: true }); api.t(110, 140, 'Activity', { bold: true }); api.r(470, 140, 'Amount', { bold: true });
  [['07/15/2026', 'Contribution - bank transfer', '100.00'], ['07/15/2026', 'Buy 0.412 sh TOTAL MARKET INDEX FUND', '-100.00'], ['08/15/2026', 'Contribution - bank transfer', '100.00'], ['08/15/2026', 'Buy 0.398 sh TOTAL MARKET INDEX FUND', '-100.00'], ['09/15/2026', 'Contribution - bank transfer', '100.00'], ['09/30/2026', 'Dividend reinvested', '6.12']].forEach(([d, a, v], i) => { api.t(40, 154 + i * 12, d); api.t(110, 154 + i * 12, a); api.r(470, 154 + i * 12, v); });
  return { name: 'steadfast-brokerage.pdf', pages: [{ items }], expected: { kind: 'not-filed' } };
}

function heldout2() { return [harborlight(), pinecrest(), meridian(), clearwater(), nimbus(), larkspur(), kestrel(), bayside(), brokerage()].map(d => ({ ...d, html: html(d.pages) })); }
module.exports = { heldout2 };
