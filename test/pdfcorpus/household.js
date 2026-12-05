'use strict';
// Requirement 8: one coherent household over three months (September to November 2026), drawn as real PDF statements in
// several layouts, so the whole path can be checked: documents -> accounts -> income -> recurring obligations -> debts ->
// flexible spending -> margin -> Financial DNA and MRI -> Payday plan -> debt plan -> Coach.
//   Brightwater Federal Bank checking ******5521 (separate Withdrawals and Deposits columns, running balance, two pages)
//   Brightwater Federal Bank savings ******5539 (signed amounts, balance rows inside the table)
//   Tandem Wallet (Balance on lines, + and - amounts, a Details column)
//   Juniper Card Services ending 6114 (labels above values, "-$" credits)
//   Copperline Bank card XXXX-XXXX-XXXX-0937 (leader dots, "CR" credits)
//   Alder Ridge Logistics paystubs (3) and a Summit Auto Finance loan statement
// Every name, number and amount is invented. The money moves between the documents the way it does in life: each payday
// sends $60 to savings, checking funds the wallet, checking pays both cards on the day the card statements show the payment.
// expected() works every downstream figure out from these lists with plain arithmetic and the published definitions below,
// never by calling the app's code.
const { helpers: H } = require('./corpus'); const { r2, usd, sgn, MONS, MONL, iso, mdY, md, monD, longD, page, html, wrap, daysIn } = H;
const sum = a => a.reduce((x, y) => x + y, 0);
const HOLDER = ['Sam R. Placeholder', '48 Elm Row', 'Springdale, ZZ 00000'];
const MONTHS = [[2026, 9], [2026, 10], [2026, 11]];

// ---------- the household's money (every row, by account) ----------
const PAY = [['2026-09-11', 1684.32], ['2026-09-25', 1684.32], ['2026-10-09', 1742.16], ['2026-10-23', 1684.32], ['2026-11-06', 1684.32], ['2026-11-20', 1684.32]];
const POWER = { 9: 92.18, 10: 104.66, 11: 88.40 };
const FLEX = { // from checking: [day, merchant, amount, category it belongs to]
  9: [[5, 'GREENLEAF MARKET #114', 84.12, 'Groceries'], [7, 'PRONTO FUEL 2290', 41.20, 'Gas'], [13, 'GREENLEAF MARKET #114', 76.40, 'Groceries'], [16, 'RIVERSIDE PHARMACY', 18.60, 'Medical'], [19, 'GREENLEAF MARKET #114', 91.08, 'Groceries'], [21, 'PRONTO FUEL 2290', 44.85, 'Gas'], [27, 'GREENLEAF MARKET #114', 68.75, 'Groceries'], [29, 'HOMEWARE DEPOT', 37.49, 'Shopping']],
  10: [[3, 'GREENLEAF MARKET #114', 79.30, 'Groceries'], [5, 'PRONTO FUEL 2290', 43.10, 'Gas'], [11, 'GREENLEAF MARKET #114', 88.64, 'Groceries'], [13, 'RIVERSIDE PHARMACY', 22.35, 'Medical'], [17, 'GREENLEAF MARKET #114', 72.15, 'Groceries'], [19, 'PRONTO FUEL 2290', 46.75, 'Gas'], [25, 'GREENLEAF MARKET #114', 95.02, 'Groceries'], [31, 'GREENLEAF MARKET #114', 61.40, 'Groceries']],
  11: [[2, 'PRONTO FUEL 2290', 39.90, 'Gas'], [7, 'GREENLEAF MARKET #114', 81.95, 'Groceries'], [14, 'GREENLEAF MARKET #114', 70.20, 'Groceries'], [16, 'PRONTO FUEL 2290', 47.60, 'Gas'], [21, 'GREENLEAF MARKET #114', 99.48, 'Groceries'], [24, 'HOMEWARE DEPOT', 54.99, 'Shopping'], [28, 'GREENLEAF MARKET #114', 66.30, 'Groceries']]
};
const WALLET_SPEND = { 9: [[6, 'Noodle House', 14.25, 'Dining'], [20, 'Taco Stand', 9.80, 'Dining']], 10: [[10, 'Noodle House', 16.40, 'Dining'], [24, 'Taco Stand', 11.15, 'Dining']], 11: [[8, 'Noodle House', 13.75, 'Dining'], [14, 'Movie Palace', 24.00, 'Entertainment'], [22, 'Taco Stand', 10.60, 'Dining']] };
const BILLS = [ // recurring obligations: [name as printed, amount (or by month), day, paid from, kind]
  ['OAKHAVEN PROPERTY MGMT RENT', 1240, 1, 'checking', 'bill'], ['NETWAVE INTERNET AUTOPAY', 64.99, 9, 'checking', 'bill'], ['GUARDPOINT AUTO INSURANCE', 131.25, 14, 'checking', 'bill'],
  ['SUMMIT AUTO LOAN PMT', 318.44, 18, 'checking', 'loan'], ['CITY POWER AND WATER', POWER, 23, 'checking', 'bill'], ['LUMACELL WIRELESS', 55, 12, 'wallet', 'bill']];
const CARDS = {
  juniper: { issuer: 'Juniper Card Services', last4: '6114', apr: 22.99, limit: 3000, opening: 1850.40, payDay: 20, payment: 60,
    stmts: [{ start: '2026-08-29', end: '2026-09-28', min: 55, due: '2026-10-23', rows: [['2026-09-03', 'VIDSTREAM SUBSCRIPTION', 15.99], ['2026-09-10', 'GREENLEAF MARKET #114', 52.30], ['2026-09-20', 'PAYMENT - THANK YOU', -60], ['2026-09-28', 'INTEREST CHARGE ON PURCHASES', 35.43]] },
      { start: '2026-09-29', end: '2026-10-28', min: 56, due: '2026-11-22', rows: [['2026-10-03', 'VIDSTREAM SUBSCRIPTION', 15.99], ['2026-10-14', 'CORNER BOOKS', 28.45], ['2026-10-20', 'PAYMENT - THANK YOU', -60], ['2026-10-28', 'INTEREST CHARGE ON PURCHASES', 36.21]] },
      { start: '2026-10-29', end: '2026-11-28', min: 57, due: '2026-12-23', rows: [['2026-11-03', 'VIDSTREAM SUBSCRIPTION', 15.99], ['2026-11-11', 'GREENLEAF MARKET #114', 47.80], ['2026-11-20', 'PAYMENT - THANK YOU', -60], ['2026-11-28', 'INTEREST CHARGE ON PURCHASES', 35.90]] }] },
  copperline: { issuer: 'Copperline Bank', last4: '0937', apr: 29.24, limit: 900, opening: 612.75, payDay: 24, payment: 35,
    stmts: [{ start: '2026-09-01', end: '2026-09-30', min: 35, due: '2026-10-25', rows: [['2026-09-12', 'PRONTO FUEL 2290', 38.00], ['2026-09-24', 'ONLINE PAYMENT', -35], ['2026-09-30', 'INTEREST CHARGE', 15.12]] },
      { start: '2026-10-01', end: '2026-10-31', min: 35, due: '2026-11-25', rows: [['2026-10-12', 'PRONTO FUEL 2290', 42.50], ['2026-10-24', 'ONLINE PAYMENT', -35], ['2026-10-31', 'INTEREST CHARGE', 15.70]] },
      { start: '2026-11-01', end: '2026-11-30', min: 35, due: '2026-12-25', rows: [['2026-11-10', 'PRONTO FUEL 2290', 36.25], ['2026-11-24', 'ONLINE PAYMENT', -35], ['2026-11-30', 'INTEREST CHARGE', 16.02]] }] }
};
const LOAN = { lender: 'Summit Auto Finance', last4: '3307', balance: 11482.16, apr: 6.9, payment: 318.44, due: '2026-12-18', remaining: 38 };
const SAVINGS_OPEN = 820, CHECKING_OPEN = 1412.60, WALLET_OPEN = 24.10, SAVE_PER_PAY = 60, WALLET_TOPUP = 150;
const SAVINGS_BACK = ['2026-10-16', 100]; const DIVIDEND = { 9: 0.34, 10: 0.39, 11: 0.41 };

function ledgers() {
  const chk = [], sav = [], wal = [];
  for (const [y, m] of MONTHS) {
    for (const [d, a] of PAY.filter(([d]) => +d.slice(5, 7) === m)) { chk.push({ date: d, desc: 'ALDER RIDGE LOGISTICS PAYROLL DIR DEP', amount: a, kind: 'pay' }); chk.push({ date: d, desc: 'TRANSFER TO SAVINGS ******5539', amount: -SAVE_PER_PAY, kind: 'own' }); sav.push({ date: d, desc: 'TRANSFER FROM CHECKING ******5521', amount: SAVE_PER_PAY, kind: 'own' }); }
    chk.push({ date: iso(y, m, 2), desc: 'TRANSFER TO TANDEM WALLET', amount: -WALLET_TOPUP, kind: 'own' }); wal.push({ date: iso(y, m, 2), desc: 'Add money from Brightwater ••5521', det: 'Bank transfer', amount: WALLET_TOPUP, kind: 'own' });
    for (const [name, amt, day, from, kind] of BILLS) { const a = typeof amt === 'object' ? amt[m] : amt; const row = { date: iso(y, m, day), desc: name, amount: -a, kind: kind === 'loan' ? 'loan' : 'bill', bill: name }; if (from === 'wallet') wal.push({ ...row, desc: 'Lumacell Wireless', det: 'Bill pay' }); else chk.push(row); }
    for (const c of Object.values(CARDS)) chk.push({ date: iso(y, m, c.payDay), desc: `${c.issuer.toUpperCase()} ${c === CARDS.juniper ? 'PAYMENT' : 'CARD ONLINE PMT'}`, amount: -c.payment, kind: 'cardpay', card: c.last4 });
    for (const [d, desc, a, cat] of FLEX[m]) chk.push({ date: iso(y, m, d), desc, amount: -a, kind: 'flex', cat });
    for (const [d, desc, a, cat] of WALLET_SPEND[m]) wal.push({ date: iso(y, m, d), desc, det: 'Card purchase', amount: -a, kind: 'flex', cat });
    sav.push({ date: iso(y, m, daysIn(y, m)), desc: 'DIVIDEND EARNED', amount: DIVIDEND[m], kind: 'interest' });
    if (m === 10) { chk.push({ date: SAVINGS_BACK[0], desc: 'TRANSFER FROM SAVINGS ******5539', amount: SAVINGS_BACK[1], kind: 'own' }); sav.push({ date: SAVINGS_BACK[0], desc: 'TRANSFER TO CHECKING ******5521', amount: -SAVINGS_BACK[1], kind: 'own' }); }
  }
  const order = rows => rows.sort((a, b) => a.date.localeCompare(b.date) || (b.amount > 0) - (a.amount > 0));
  return { chk: order(chk), sav: order(sav), wal: order(wal) };
}
const monthOf = (rows, y, m) => rows.filter(t => t.date.startsWith(`${y}-${String(m).padStart(2, '0')}`));
function running(rows, opening) { let b = opening; return rows.map(t => ({ ...t, bal: (b = r2(b + t.amount)) })); }

// ---------- drawings ----------
function checkingDoc(y, m, rows, opening, o = {}) {
  const S0 = o.start || iso(y, m, 1), E0 = o.end || iso(y, m, daysIn(y, m));
  const R = running(rows, opening); const closing = R.length ? R[R.length - 1].bal : opening; const dep = r2(sum(rows.filter(t => t.amount > 0).map(t => t.amount))), wd = r2(-sum(rows.filter(t => t.amount < 0).map(t => t.amount)));
  const per = 22, n = Math.ceil(R.length / per), pages = [];
  for (let p = 0; p < n; p++) { const { items, api } = page(); pages.push({ items });
    api.t(40, 34, 'BRIGHTWATER FEDERAL BANK', { size: 14, bold: true }); api.t(40, 52, 'Everyday Checking'); api.r(572, 34, `Page ${p + 1} of ${n}`); api.r(572, 46, `Statement Period ${mdY(S0)} through ${mdY(E0)}`); api.r(572, 58, 'Account Number ******5521');
    let top = 84;
    if (p === 0) { HOLDER.forEach((l, i) => api.t(40, 72 + i * 11, l)); api.box(300, 84, 272, 52);
      [['Beginning Balance', sgn(opening)], ['Total Deposits', usd(dep)]].forEach(([a, b], i) => { api.t(310, 92 + i * 12, a); api.r(430, 92 + i * 12, b); }); [['Total Withdrawals', usd(wd)], ['Ending Balance', sgn(closing)]].forEach(([a, b], i) => { api.t(442, 92 + i * 12, a); api.r(566, 92 + i * 12, b); }); top = 150; }
    api.t(40, top, 'Date', { bold: true, size: 7.5 }); api.t(90, top, 'Description', { bold: true, size: 7.5 }); api.r(400, top, 'Withdrawals', { bold: true, size: 7.5 }); api.r(480, top, 'Deposits', { bold: true, size: 7.5 }); api.r(572, top, 'Balance', { bold: true, size: 7.5 }); api.line(40, top + 10, 572);
    let yy = top + 16; for (const t of R.slice(p * per, (p + 1) * per)) { api.t(40, yy, md(t.date)); api.t(90, yy, t.desc); if (t.amount < 0) api.r(400, yy, usd(t.amount, { noDollar: true })); else api.r(480, yy, usd(t.amount, { noDollar: true })); api.r(572, yy, sgn(t.bal, { noDollar: true })); yy += 13; }
    api.t(40, 760, 'Brightwater Federal Bank is a fictional institution created for testing.', { size: 6.5 }); }
  return { name: o.name || `checking-${y}-${String(m).padStart(2, '0')}.pdf`, pages, expected: { kind: 'bank_statement', role: 'asset', institution: 'BRIGHTWATER FEDERAL BANK', last4: '5521', period: { start: S0, end: E0 }, beginning: opening, ending: closing, txs: rows.map(t => ({ date: t.date, amount: t.amount })) }, closing };
}
function savingsDoc(y, m, rows, opening) {
  const R = running(rows, opening); const closing = R.length ? R[R.length - 1].bal : opening; const { items, api } = page();
  api.t(40, 34, 'BRIGHTWATER FEDERAL BANK', { size: 14, bold: true }); api.t(40, 52, 'Statement Savings'); api.r(572, 34, 'Account Number ******5539'); api.r(572, 46, `${longD(iso(y, m, 1))} - ${longD(iso(y, m, daysIn(y, m)))}`); HOLDER.forEach((l, i) => api.t(40, 72 + i * 11, l));
  api.t(40, 120, 'Date', { bold: true, size: 7.5 }); api.t(100, 120, 'Description', { bold: true, size: 7.5 }); api.r(450, 120, 'Amount', { bold: true, size: 7.5 }); api.r(572, 120, 'Balance', { bold: true, size: 7.5 }); api.line(40, 130, 572);
  api.t(40, 136, mdY(iso(y, m, 1))); api.t(100, 136, 'Beginning Balance'); api.r(572, 136, usd(opening)); let yy = 149;
  for (const t of R) { api.t(40, yy, mdY(t.date)); api.t(100, yy, t.desc); api.r(450, yy, sgn(t.amount)); api.r(572, yy, usd(t.bal)); yy += 13; }
  api.t(40, yy, mdY(iso(y, m, daysIn(y, m)))); api.t(100, yy, 'Ending Balance'); api.r(572, yy, usd(closing)); api.t(40, yy + 22, `Annual Percentage Yield Earned 0.45%`, { size: 7 });
  return { name: `savings-${y}-${String(m).padStart(2, '0')}.pdf`, pages: [{ items }], expected: { kind: 'bank_statement', role: 'asset', institution: 'BRIGHTWATER FEDERAL BANK', last4: '5539', period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: opening, ending: closing, txs: rows.map(t => ({ date: t.date, amount: t.amount })) }, closing };
}
function walletDoc(y, m, rows, opening) {
  const closing = r2(opening + sum(rows.map(t => t.amount))); const inn = r2(sum(rows.filter(t => t.amount > 0).map(t => t.amount))), out = r2(-sum(rows.filter(t => t.amount < 0).map(t => t.amount))); const { items, api } = page();
  api.t(40, 40, 'Tandem Wallet', { size: 16, bold: true }); api.t(40, 60, 'Monthly Statement'); api.t(40, 72, `${MONL[m - 1]} ${y}`); api.t(40, 90, HOLDER[0]);
  api.box(330, 36, 242, 74); api.t(340, 44, 'Summary', { bold: true }); [[`Balance on ${longD(iso(y, m, 1))}`, usd(opening)], ['Money in', '+ ' + usd(inn)], ['Money out', '- ' + usd(out)], [`Balance on ${longD(iso(y, m, daysIn(y, m)))}`, sgn(closing)]].forEach(([a, b], i) => { api.t(340, 58 + i * 12, a); api.r(562, 58 + i * 12, b); });
  api.t(40, 130, 'Date', { bold: true, size: 7.5 }); api.t(100, 130, 'Description', { bold: true, size: 7.5 }); api.t(320, 130, 'Details', { bold: true, size: 7.5 }); api.r(572, 130, 'Amount', { bold: true, size: 7.5 }); api.line(40, 140, 572);
  let yy = 146; for (const t of rows) { api.t(40, yy, monD(t.date)); api.t(100, yy, t.desc); api.t(320, yy, t.det); api.r(572, yy, (t.amount > 0 ? '+ ' : '- ') + usd(t.amount)); yy += 13; }
  api.t(40, 770, 'Tandem Wallet is a fictional service created for testing.', { size: 6.5 });
  return { name: `wallet-${y}-${String(m).padStart(2, '0')}.pdf`, pages: [{ items }], expected: { kind: 'wallet_statement', role: 'asset', institution: 'Tandem Wallet', last4: null, period: { start: iso(y, m, 1), end: iso(y, m, daysIn(y, m)) }, beginning: opening, ending: closing, txs: rows.map(t => ({ date: t.date, amount: t.amount })) }, closing };
}
// Juniper: a strip of labels with the values printed under them; credits "-$60.00"
function juniperDoc(s, prev) {
  const c = CARDS.juniper; const tx = s.rows.map(([date, desc, amount]) => ({ date, desc, amount })); const newBal = r2(prev + sum(tx.map(t => t.amount)));
  const pay = r2(-sum(tx.filter(t => t.amount < 0).map(t => t.amount))), pur = r2(sum(tx.filter(t => t.amount > 0 && !/INTEREST/.test(t.desc)).map(t => t.amount))), int = r2(sum(tx.filter(t => /INTEREST/.test(t.desc)).map(t => t.amount)));
  const { items, api } = page(); api.t(40, 34, 'Juniper Card Services', { size: 15, bold: true }); api.t(40, 52, 'Juniper Everyday Visa'); api.r(572, 34, `Account ending ${c.last4}`); api.r(572, 46, `Statement period ${mdY(s.start)} - ${mdY(s.end)}`); HOLDER.forEach((l, i) => api.t(40, 70 + i * 11, l));
  const cols = [['Previous Balance', usd(prev)], ['Payments', '-' + usd(pay)], ['Purchases', '+' + usd(pur)], ['Interest', '+' + usd(int)], ['New Balance', usd(newBal)]];
  cols.forEach(([a, b], i) => { api.t(40 + i * 108, 116, a, { size: 7.5, bold: true }); api.t(40 + i * 108, 128, b); }); api.line(40, 142, 572);
  [['Minimum Payment Due', usd(s.min)], ['Payment Due Date', mdY(s.due)], ['Credit Limit', usd(c.limit)], ['Available Credit', usd(r2(c.limit - newBal))]].forEach(([a, b], i) => { api.t(40 + i * 135, 152, a, { size: 7.5, bold: true }); api.t(40 + i * 135, 164, b); });
  api.t(40, 196, 'Trans. Date', { size: 7, bold: true }); api.t(100, 196, 'Post Date', { size: 7, bold: true }); api.t(160, 196, 'Description', { size: 7, bold: true }); api.r(572, 196, 'Amount', { size: 7, bold: true }); api.line(40, 205, 572);
  let yy = 212; for (const t of tx) { api.t(40, yy, md(t.date)); api.t(100, yy, md(t.date)); api.t(160, yy, t.desc); api.r(572, yy, (t.amount < 0 ? '-' : '') + usd(t.amount)); yy += 12; }
  yy += 14; api.t(40, yy, 'Interest Charge Calculation', { bold: true }); yy += 12; api.t(40, yy, 'Balance Type', { size: 7 }); api.r(300, yy, 'Annual Percentage Rate (APR)', { size: 7 }); api.r(572, yy, 'Interest Charge', { size: 7 }); yy += 11; api.t(40, yy, 'Purchases'); api.r(300, yy, `${c.apr}%`); api.r(572, yy, usd(int));
  return { name: `juniper-${s.end.slice(0, 7)}.pdf`, pages: [{ items }], expected: { kind: 'card_statement', role: 'liability', institution: 'Juniper Card Services', last4: c.last4, period: { start: s.start, end: s.end }, beginning: -prev, ending: -newBal, txs: tx.map(t => ({ date: t.date, amount: -t.amount })), card: { newBalance: newBal, minPayment: s.min, dueDate: s.due, apr: c.apr, limit: c.limit } }, closing: newBal };
}
// Copperline: leader dots between labels and values, credits written "35.00 CR", month-name dates
function copperlineDoc(s, prev) {
  const c = CARDS.copperline; const tx = s.rows.map(([date, desc, amount]) => ({ date, desc, amount })); const newBal = r2(prev + sum(tx.map(t => t.amount)));
  const { items, api } = page(); api.t(40, 34, 'Copperline Bank', { size: 15, bold: true }); api.t(40, 52, 'Secured Mastercard Statement'); api.r(572, 34, 'Account Number XXXX-XXXX-XXXX-0937'); api.r(572, 46, `${MONS[+s.start.slice(5, 7) - 1]} ${+s.start.slice(8, 10)}, 2026 to ${MONS[+s.end.slice(5, 7) - 1]} ${+s.end.slice(8, 10)}, 2026`);
  const dots = (lab, val, y) => { api.t(40, y, `${lab} ${'.'.repeat(Math.max(4, 44 - lab.length))}`); api.r(320, y, val); };
  dots('Previous Balance', usd(prev), 80); dots('Payments and Credits', usd(r2(-sum(tx.filter(t => t.amount < 0).map(t => t.amount)))) + ' CR', 92); dots('Purchases', usd(r2(sum(tx.filter(t => t.amount > 0 && !/INTEREST/.test(t.desc)).map(t => t.amount)))), 104); dots('Interest Charged', usd(r2(sum(tx.filter(t => /INTEREST/.test(t.desc)).map(t => t.amount)))), 116); dots('New Balance', usd(newBal), 128);
  api.box(350, 76, 222, 64); [['Minimum Payment Due', usd(s.min)], ['Payment Due Date', longD(s.due)], ['Credit Limit', usd(c.limit)], ['Annual Percentage Rate (APR)', `${c.apr}%`]].forEach(([a, b], i) => { api.t(358, 84 + i * 13, a); api.r(566, 84 + i * 13, b); });
  api.t(40, 160, 'Date', { size: 7, bold: true }); api.t(100, 160, 'Transaction', { size: 7, bold: true }); api.r(572, 160, 'Amount', { size: 7, bold: true }); api.line(40, 169, 572);
  let yy = 176; for (const t of tx) { api.t(40, yy, monD(t.date)); api.t(100, yy, t.desc); api.r(572, yy, t.amount < 0 ? usd(t.amount, { noDollar: true }) + ' CR' : usd(t.amount, { noDollar: true })); yy += 12; }
  return { name: `copperline-${s.end.slice(0, 7)}.pdf`, pages: [{ items }], expected: { kind: 'card_statement', role: 'liability', institution: 'Copperline Bank', last4: c.last4, period: { start: s.start, end: s.end }, beginning: -prev, ending: -newBal, txs: tx.map(t => ({ date: t.date, amount: -t.amount })), card: { newBalance: newBal, minPayment: s.min, dueDate: s.due, apr: c.apr, limit: c.limit } }, closing: newBal };
}
function paystubDoc(payDate, net, gross) {
  const start = new Date(Date.parse(payDate + 'T00:00:00Z') - 13 * 864e5).toISOString().slice(0, 10); const { items, api } = page();
  api.t(40, 40, 'ALDER RIDGE LOGISTICS', { size: 12, bold: true }); api.t(40, 56, 'Employee Pay Statement'); api.t(40, 70, HOLDER[0]);
  api.t(330, 40, 'Pay Date'); api.r(572, 40, mdY(payDate)); api.t(330, 52, 'Pay Period'); api.r(572, 52, `${mdY(start)} - ${mdY(payDate)}`); api.t(330, 64, 'Pay Frequency'); api.r(572, 64, 'Biweekly');
  api.t(40, 100, 'Earnings', { bold: true }); api.r(380, 100, 'Current', { size: 7 }); api.r(480, 100, 'Year to Date', { size: 7 });
  const tax = r2(gross - net); const parts = [r2(tax * 0.42), r2(tax * 0.31), r2(tax * 0.07)]; parts.push(r2(tax - sum(parts)));
  api.t(40, 112, 'Regular Earnings'); api.r(380, 112, usd(gross, { noDollar: true })); api.t(40, 124, 'Gross Pay', { bold: true }); api.r(380, 124, usd(gross));
  api.t(40, 150, 'Deductions', { bold: true }); ['Federal Income Tax', 'Social Security', 'Medicare', 'State Income Tax'].forEach((a, i) => { api.t(40, 162 + i * 12, a); api.r(380, 162 + i * 12, usd(parts[i], { noDollar: true })); });
  api.box(40, 218, 340, 22); api.t(48, 225, 'Net Pay', { bold: true }); api.r(372, 225, usd(net), { bold: true });
  return { name: `paystub-${payDate}.pdf`, pages: [{ items }], expected: { kind: 'paystub', role: 'income', paystub: { gross, net, payDate } } };
}
function loanDoc() {
  const L = LOAN; const { items, api } = page(); api.t(40, 36, L.lender, { size: 14, bold: true }); api.t(40, 54, 'Auto Loan Statement'); api.r(572, 36, `Loan Number ******${L.last4}`); api.r(572, 48, 'Statement Date 11/25/2026'); HOLDER.forEach((l, i) => api.t(40, 72 + i * 11, l));
  [['Principal Balance', usd(L.balance)], ['Interest Rate', `${L.apr.toFixed(2)}%`], ['Monthly Payment', usd(L.payment)], ['Payment Due Date', mdY(L.due)], ['Payments Remaining', String(L.remaining)]].forEach(([a, b], i) => { api.t(300, 80 + i * 13, a); api.r(572, 80 + i * 13, b); });
  api.t(40, 170, 'Recent Payments', { bold: true }); ['2026-09-18', '2026-10-18', '2026-11-18'].forEach((d, i) => { api.t(40, 184 + i * 12, mdY(d)); api.t(120, 184 + i * 12, 'Payment received'); api.r(360, 184 + i * 12, usd(L.payment)); });
  return { name: 'auto-loan-2026-11.pdf', pages: [{ items }], expected: { kind: 'loan', loan: L } };
}

function household() {
  const { chk, sav, wal } = ledgers(); const docs = []; let cb = CHECKING_OPEN, sb = SAVINGS_OPEN, wb = WALLET_OPEN;
  for (const [y, m] of MONTHS) { const c = checkingDoc(y, m, monthOf(chk, y, m), cb); cb = c.closing; const s = savingsDoc(y, m, monthOf(sav, y, m), sb); sb = s.closing; const w = walletDoc(y, m, monthOf(wal, y, m), wb); wb = w.closing; docs.push(c, s, w); }
  let jb = CARDS.juniper.opening, kb = CARDS.copperline.opening; for (const s of CARDS.juniper.stmts) { const d = juniperDoc(s, jb); jb = d.closing; docs.push(d); } for (const s of CARDS.copperline.stmts) { const d = copperlineDoc(s, kb); kb = d.closing; docs.push(d); }
  docs.push(paystubDoc('2026-09-25', 1684.32, 2150), paystubDoc('2026-10-09', 1742.16, 2228.40), paystubDoc('2026-11-20', 1684.32, 2150), loanDoc());
  return docs.map(d => ({ ...d, html: html(d.pages) }));
}

// ---------- the expected figures, by hand from the lists above ----------
// Definitions used (the published ones in the app; each is ordinary personal-finance arithmetic):
//  income monthly = mean paycheck x 26 / 12 (biweekly); next payday = the next Friday on the 14-day cycle after today
//  bills monthly = fixed bills + the average of a bill that varies; debt minimums = newest card minimums + loan payment
//  flexible spending = money that left checking or the wallet, other than transfers between own accounts, debt payments and bills
//  margin = income - bills - minimums - average flexible spending (range: the highest and lowest month)
//  utilization = card balances / card limits; MRI areas as published in src/dna.js (100 - 2 x variation, months with savings, ...)
function expected(today = new Date().toISOString().slice(0, 10)) {
  const { chk, sav, wal } = ledgers(); const months = ['2026-09', '2026-10', '2026-11'];
  const pays = PAY.map(p => p[1]); const payMean = sum(pays) / pays.length; const incomeMonthly = r2(payMean * 26 / 12);
  let next = PAY[PAY.length - 1][0]; while (next <= today) next = new Date(Date.parse(next + 'T00:00:00Z') + 14 * 864e5).toISOString().slice(0, 10);
  const incomeByMonth = months.map(m => r2(sum(PAY.filter(p => p[0].startsWith(m)).map(p => p[1]))));
  const power = r2(sum(Object.values(POWER)) / 3);
  const bills = { 'OAKHAVEN PROPERTY MGMT RENT': 1240, 'NETWAVE INTERNET AUTOPAY': 64.99, 'GUARDPOINT AUTO INSURANCE': 131.25, 'CITY POWER AND WATER': power, 'LUMACELL WIRELESS': 55 };
  const billsMonthly = r2(sum(Object.values(bills)));
  const cardMins = { juniper: CARDS.juniper.stmts[2].min, copperline: CARDS.copperline.stmts[2].min }; const debtMinimums = r2(cardMins.juniper + cardMins.copperline + LOAN.payment);
  const flexRows = [...chk, ...wal].filter(t => t.kind === 'flex'); const flexByMonth = months.map(m => r2(-sum(flexRows.filter(t => t.date.startsWith(m)).map(t => t.amount))));
  const flexMonthly = r2(sum(flexByMonth) / 3);
  const margin = { monthly: r2(incomeMonthly - billsMonthly - debtMinimums - flexMonthly), low: r2(incomeMonthly - billsMonthly - debtMinimums - Math.max(...flexByMonth)), high: r2(incomeMonthly - billsMonthly - debtMinimums - Math.min(...flexByMonth)) };
  const byCat = cat => r2(-sum(flexRows.filter(t => t.cat === cat).map(t => t.amount)) / 3);
  const essentials = { Groceries: byCat('Groceries'), Gas: byCat('Gas'), Medical: byCat('Medical') }; const essentialsMonthly = r2(sum(Object.values(essentials)));
  const necessities = r2(billsMonthly + essentialsMonthly);
  // accounts and balances (statement closings)
  const close = (rows, open) => r2(open + sum(rows.map(t => t.amount)));
  const cardBal = k => r2(CARDS[k].opening + sum(CARDS[k].stmts.flatMap(s => s.rows.map(r => r[2]))));
  const accounts = [{ institution: 'BRIGHTWATER FEDERAL BANK', last4: '5521', type: 'checking', balance: close(chk, CHECKING_OPEN), rows: chk.length },
    { institution: 'BRIGHTWATER FEDERAL BANK', last4: '5539', type: 'savings', balance: close(sav, SAVINGS_OPEN), rows: sav.length },
    { institution: 'Tandem Wallet', last4: null, type: 'wallet', balance: close(wal, WALLET_OPEN), rows: wal.length },
    { institution: 'Juniper Card Services', last4: '6114', type: 'credit card', balance: -cardBal('juniper'), rows: sum(CARDS.juniper.stmts.map(s => s.rows.length)) },
    { institution: 'Copperline Bank', last4: '0937', type: 'credit card', balance: -cardBal('copperline'), rows: sum(CARDS.copperline.stmts.map(s => s.rows.length)) }];
  const debts = [{ name: 'Juniper Card Services', last4: '6114', balance: cardBal('juniper'), apr: CARDS.juniper.apr, min: cardMins.juniper, limit: CARDS.juniper.limit },
    { name: 'Copperline Bank', last4: '0937', balance: cardBal('copperline'), apr: CARDS.copperline.apr, min: cardMins.copperline, limit: CARDS.copperline.limit },
    { name: 'Summit Auto Finance', balance: LOAN.balance, apr: LOAN.apr, min: LOAN.payment, limit: null }];
  const cardTotal = r2(debts[0].balance + debts[1].balance), limitTotal = debts[0].limit + debts[1].limit; const utilization = Math.round(cardTotal / limitTotal * 1000) / 10;
  const monthlyInterest = debts.map(d => ({ name: d.name, interest: r2(d.balance * d.apr / 100 / 12) }));
  const avalanche = [...debts].sort((a, b) => b.apr - a.apr).map(d => d.name);
  // what the card statements charged in interest over the three months, from the rows
  const interestCharged = r2(sum(Object.values(CARDS).flatMap(c => c.stmts.flatMap(s => s.rows.filter(r => /INTEREST/.test(r[1])).map(r => r[2])))));
  const cardChargesByMonth = months.map(m => r2(sum(Object.values(CARDS).flatMap(c => c.stmts.flatMap(s => s.rows.filter(r => r[0].startsWith(m) && r[2] > 0 && !/INTEREST|FEE/.test(r[1])).map(r => r[2]))))));
  // MRI (published formulas)
  const cv = a => { const mu = sum(a) / a.length; const sd = Math.sqrt(sum(a.map(x => (x - mu) ** 2)) / a.length); return Math.round(sd / mu * 100); };
  const spendByMonth = months.map(m => r2(-sum([...chk, ...wal].filter(t => t.date.startsWith(m) && ['flex', 'bill'].includes(t.kind)).map(t => t.amount))));
  const savingsBalance = accounts[1].balance; const emergencyMonths = Math.round(savingsBalance / necessities * 10) / 10;
  const all = [...chk, ...sav, ...wal, ...Object.values(CARDS).flatMap(c => c.stmts.flatMap(s => s.rows.map(([date, desc, amount]) => ({ date, desc, amount: -amount }))))];
  const monthsNet = months.map(m => r2(sum(all.filter(t => t.date.startsWith(m)).map(t => t.amount))));
  const clampR = x => Math.max(0, Math.min(100, Math.round(x)));
  const mri = { income: clampR(100 - 2 * cv(incomeByMonth)), spending: clampR(100 - 2 * cv(spendByMonth)), savings: clampR(months.filter(m => sav.some(t => t.amount > 0 && t.kind === 'own' && t.date.startsWith(m))).length / 3 * 100),
    debt: clampR(100 - utilization), emergency: clampR(emergencyMonths / 3 * 100), cashflowShare: monthsNet.filter(x => x >= 0).length / monthsNet.length * 100, knowledge: null, goals: null };
  // the debt plan, simulated here month by month: interest at APR/12 on each balance, then every minimum, then whatever is
  // left of the monthly budget to the highest rate first (avalanche); a paid-off debt's minimum stays in the budget
  const payoff = budget => { const ds = debts.map(d => ({ ...d, bal: d.balance, interest: 0, done: null })); let m = 0, tot = 0;
    while (ds.some(d => d.bal > 0.005) && m < 600) { m++; let pool = budget;
      for (const d of ds) if (d.bal > 0.005) { const i = d.bal * d.apr / 1200; d.bal += i; d.interest += i; tot += i; }
      for (const d of ds) if (d.bal > 0.005) { const p = Math.min(d.bal, d.min); d.bal -= p; pool -= p; }
      for (const d of [...ds].sort((a, b) => b.apr - a.apr)) if (d.bal > 0.005 && pool > 0.005) { const p = Math.min(d.bal, pool); d.bal -= p; pool -= p; }
      for (const d of ds) if (d.bal <= 0.005 && d.done == null) { d.bal = 0; d.done = m; } }
    return { months: m, totalInterest: r2(tot), payoffMonth: Object.fromEntries(ds.map(d => [d.name, d.done])), interest: Object.fromEntries(ds.map(d => [d.name, r2(d.interest)])) }; };
  const debtPlan = { minimumsOnly: payoff(debtMinimums), plus100: payoff(r2(debtMinimums + 100)) };
  // safe to spend (published definition): the lowest combined cash balance over the next 30 days, starting from the statement
  // balances, with every bill and minimum on its due date and every paycheck (the latest paystub's net pay) on its payday; a
  // charge due after the statements end but before today has not been seen paid, so it counts today; outflows go first on a day
  const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); const asOf = '2026-11-30';
  const safeOver = days => { const end = addD(today, days);
  const ev = []; const onDays = (day, amt, name) => { for (let d = addD(asOf, 1); d <= end; d = addD(d, 1)) if (+d.slice(8) === day) ev.push({ date: d < today ? today : d, amount: amt, name }); };
  for (const [name, amt, day] of BILLS) onDays(day, -(typeof amt === 'object' ? power : amt), name);
  onDays(+CARDS.juniper.stmts[2].due.slice(8), -cardMins.juniper, 'Juniper minimum'); onDays(+CARDS.copperline.stmts[2].due.slice(8), -cardMins.copperline, 'Copperline minimum');
  const netPay = PAY[PAY.length - 1][1]; for (let d = next; d <= end; d = addD(d, 14)) ev.push({ date: d, amount: netPay, name: 'Paycheck' });
  ev.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount); let run = r2(accounts[0].balance + accounts[1].balance + accounts[2].balance), low = { balance: run, date: today, name: 'today' };
  for (const e of ev) { run = r2(run + e.amount); if (run < low.balance) low = { balance: run, date: e.date, name: e.name }; }
  return { amount: Math.max(0, low.balance), limitedBy: low, through: end, events: ev.length }; };
  const safe = safeOver(30), safe45 = safeOver(45);
  return { today, months, payMean: r2(payMean), debtPlan, safe, safe45, incomeMonthly, frequency: 'biweekly', weekday: 'Friday', paychecks: PAY.length, nextPayday: next, incomeByMonth, calendarAvg: r2(sum(incomeByMonth) / 3),
    bills, billsMonthly, loan: { name: 'SUMMIT AUTO LOAN PMT', amount: LOAN.payment }, cardMins, debtMinimums, flexByMonth, flexMonthly, margin, essentials, essentialsMonthly, necessities,
    accounts, debts, cardTotal, limitTotal, utilization, monthlyInterest, avalanche, interestCharged, cardChargesByMonth, cardChargesMonthly: r2(sum(cardChargesByMonth) / 3),
    spendByMonth, savingsBalance, emergencyMonths, monthsNet, mri, ownTransfers: { toSavings: PAY.length, fromSavings: 1, toWallet: 3, cardPayments: 6 },
    paystubs: [{ payDate: '2026-09-25', net: 1684.32, gross: 2150 }, { payDate: '2026-10-09', net: 1742.16, gross: 2228.40 }, { payDate: '2026-11-20', net: 1684.32, gross: 2150 }] };
}
module.exports = { household, expected, ledgers, CARDS, LOAN, PAY, BILLS, checkingDoc, savingsDoc, walletDoc, juniperDoc, copperlineDoc, running, html, CHECKING_OPEN, MONTHS };
