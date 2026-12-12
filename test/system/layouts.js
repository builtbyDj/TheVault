'use strict';
/* Layout variants for the reader tests (Phase B, root cause R1). Each builder takes the same truth (opening balance, rows,
   closing balance, period) and lays it out the way a different provider might: column order, signs, separate in/out
   columns, running balances, summary tables, wrapped descriptions, day-first dates, newest-first order. Every value is
   synthetic and every name invented. The rows are written in fixed character columns, the way the production PDF reader
   (web/pdf.js) writes a page, and the same builders render HTML for the real-PDF run. */
const r2 = n => Math.round(n * 100) / 100;
const usd = n => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (s, n) => String(s).padEnd(n); const lpad = (s, n) => String(s).padStart(n);
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mon = d => `${MONS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`; const monY = d => `${mon(d)}, ${d.slice(0, 4)}`; const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`; const mdY = d => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
const dayFirst = d => `${d.slice(8, 10)} ${MONS[+d.slice(5, 7) - 1]}`;

/* the truth every wallet variant prints: money in is positive */
function walletTruth() {
  const rows = [['2026-10-01', 'From JORDAN Q TESTER', 'Received', 640.00], ['2026-10-02', 'To LANTERN PROPERTY MGMT', 'Sent', -575.00], ['2026-10-05', 'Card purchase CORNER MARKET 18', 'Card', -23.41],
    ['2026-10-09', 'To SKYLINE WIRELESS', 'Sent', -65.00], ['2026-10-15', 'From JORDAN Q TESTER', 'Received', 600.00], ['2026-10-16', 'To RIVERBEND AUTO LENDING', 'Sent', -310.00], ['2026-10-21', 'Cash out to bank ****0471', 'Cash out', -150.00],
    ['2026-10-27', 'Card purchase NORTHGATE FUEL 7', 'Card', -38.20]];
  const opening = 42.17; const closing = r2(opening + rows.reduce((s, r) => s + r[3], 0)); return { start: '2026-10-01', end: '2026-10-31', opening, closing, rows };
}
const head = (title, extra = []) => ['PEBBLEPAY', title, 'Jordan Q. Tester', ...extra];

const WALLET = {
  /* 1. the layout the wallet reader was written for: "Balance on" lines, money in marked +, a fee column */
  balanceOn: T => [...head('Monthly Statement'), `Balance on ${monY(T.start)}    ${usd(T.opening)}`, `Money in     +${usd(T.rows.filter(r => r[3] > 0).reduce((s, r) => s + r[3], 0))}`, `Money out    -${usd(-T.rows.filter(r => r[3] < 0).reduce((s, r) => s + r[3], 0))}`, `Balance on ${monY(T.end)}    ${usd(T.closing)}`, '',
    pad('Date', 9) + pad('Description', 36) + pad('Details', 12) + pad('Fee', 9) + 'Amount', ...T.rows.map(([d, desc, type, a]) => pad(mon(d), 9) + pad(desc, 36) + pad(type, 12) + pad('$0.00', 9) + (a > 0 ? '+' : '') + usd(a))].join('\n'),
  /* 2. a summary table (labels on one row, values under them) and a signed amount column with a running balance */
  summaryTable: T => [...head('Account Statement', [`Statement period: ${monY(T.start)} - ${monY(T.end)}`]), '', pad('Starting balance', 22) + pad('Total in', 14) + pad('Total out', 14) + 'Ending balance',
    pad(usd(T.opening), 22) + pad(usd(T.rows.filter(r => r[3] > 0).reduce((s, r) => s + r[3], 0)), 14) + pad(usd(-T.rows.filter(r => r[3] < 0).reduce((s, r) => s + r[3], 0)), 14) + usd(T.closing), '', 'Activity',
    pad('Date', 12) + pad('Description', 36) + pad('Amount', 14) + 'Balance', ...(() => { let b = T.opening; return T.rows.map(([d, desc, , a]) => { b = r2(b + a); return pad(mdY(d), 12) + pad(desc, 36) + pad((a < 0 ? '-' : '') + usd(a), 14) + usd(b); }); })()].join('\n'),
  /* 3. separate money in and money out columns, no signs */
  inOutColumns: T => [...head('Statement', [`${FULL[+T.start.slice(5, 7) - 1]} 1 - ${FULL[+T.end.slice(5, 7) - 1]} 31, 2026`]), `Opening balance ${usd(T.opening)}`, `Closing balance ${usd(T.closing)}`, '',
    pad('Date', 9) + pad('Description', 38) + pad('Money in', 13) + 'Money out', ...T.rows.map(([d, desc, , a]) => pad(mon(d), 9) + pad(desc, 38) + (a > 0 ? pad(usd(a), 13) : pad('', 13) + usd(a)))].join('\n'),
  /* 4. rows typed Sent / Received with unsigned amounts, descriptions wrapped onto a second line */
  typedWrapped: T => [...head('Activity Statement', [`Period: ${mdY(T.start)} to ${mdY(T.end)}`]), `Beginning balance ${usd(T.opening)}`, `Ending balance ${usd(T.closing)}`, '',
    pad('Date', 9) + pad('Type', 12) + pad('Description', 30) + 'Amount', ...T.rows.flatMap(([d, desc, type, a]) => { const w = desc.length > 26 ? [desc.slice(0, desc.lastIndexOf(' ', 26)), desc.slice(desc.lastIndexOf(' ', 26) + 1)] : [desc]; return [pad(md(d), 9) + pad(type, 12) + pad(w[0], 30) + usd(a), ...(w[1] ? [pad('', 21) + w[1]] : [])]; })].join('\n'),
  /* 5. newest first, day-first dates, running balance only (no opening balance printed) */
  newestFirstDayFirst: T => [...head('Statement', [`1 October 2026 to 31 October 2026`]), `Closing balance ${usd(T.closing)}`, '',
    pad('Date', 9) + pad('Description', 38) + pad('Amount', 13) + 'Balance', ...(() => { let b = T.opening; const out = T.rows.map(([d, desc, , a]) => { b = r2(b + a); return pad(dayFirst(d), 9) + pad(desc, 38) + pad((a < 0 ? '-' : '+') + usd(a), 13) + usd(b); }); return out.reverse(); })()].join('\n'),
};

/* the truth every card variant prints: charges positive, payments and credits negative (as a card statement shows them) */
function cardTruth() {
  const rows = [['2026-10-24', 'PAYMENT - THANK YOU', -50.00], ['2026-10-29', 'CORNER MARKET 18', 23.41], ['2026-11-06', 'NORTHGATE FUEL 7', 61.20], ['2026-11-10', 'RETURN CORNER MARKET 18', -12.00], ['2026-11-19', 'LATE FEE', 29.00], ['2026-11-19', 'INTEREST CHARGE ON PURCHASES', 11.42]];
  const previous = 640.10; const nb = r2(previous + rows.reduce((s, r) => s + r[2], 0)); return { start: '2026-10-21', end: '2026-11-19', previous, newBalance: nb, rows, last4: '2288', minDue: 40.00 };
}
const cardHead = (T, extra) => ['WILLOWCREST BANK', 'Jordan Q. Tester', `Account ending in ${T.last4}`, ...extra];
const CARD = {
  /* 1. labels and values on one line, numeric dates */
  sameLine: T => [...cardHead(T, [`Statement Period: ${mdY(T.start)} - ${mdY(T.end)}`]), `Previous Balance ${usd(T.previous)}`, `New Balance ${usd(T.newBalance)}`, `Minimum Payment Due ${usd(T.minDue)}`, 'Payment Due Date 12/14/2026', 'Credit Limit $1,500.00', '',
    pad('Date', 9) + pad('Description', 36) + 'Amount', ...T.rows.map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + (a < 0 ? '-' : '') + usd(a))].join('\n'),
  /* 2. a summary table (labels on one row, values under them), month-name transaction and posting dates */
  summaryTable: T => [...cardHead(T, [`${monY(T.start)} - ${monY(T.end)}`]), 'Payment Information', pad('New Balance', 19) + pad('Minimum Payment Due', 26) + 'Payment Due Date', pad(usd(T.newBalance), 19) + pad(usd(T.minDue), 26) + 'Dec 14, 2026', 'Account Summary',
    pad('Previous Balance', 20) + pad('Payments', 12) + pad('Other Credits', 16) + pad('Purchases', 13) + pad('Fees Charged', 15) + pad('Interest Charged', 19) + 'New Balance',
    pad(usd(T.previous), 20) + pad('-' + usd(50), 12) + pad('-' + usd(12), 16) + pad('+' + usd(84.61), 13) + pad('+' + usd(29), 15) + pad('+' + usd(11.42), 19) + '=' + usd(T.newBalance), 'Credit Limit $1,500.00', 'Transactions',
    pad('Trans Date', 14) + pad('Post Date', 13) + pad('Description', 32) + 'Amount', ...T.rows.map(([d, desc, a]) => pad(mon(d), 14) + pad(mon(d), 13) + pad(desc, 32) + (a < 0 ? '-' : '') + usd(a))].join('\n'),
  /* 3. sections for credits and for charges, amounts unsigned */
  sections: T => [...cardHead(T, [`Opening/Closing Date ${mdY(T.start).replace(/\/20(\d\d)$/, '/$1')} - ${mdY(T.end).replace(/\/20(\d\d)$/, '/$1')}`]), `Previous Balance ${usd(T.previous)}`, `New Balance ${usd(T.newBalance)}`, `Minimum Payment Due ${usd(T.minDue)}`, 'Payment Due Date 12/14/2026', '',
    pad('Date', 9) + pad('Description', 36) + 'Amount', 'PAYMENTS AND OTHER CREDITS', ...T.rows.filter(r => r[2] < 0).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + usd(a)), 'PURCHASES', ...T.rows.filter(r => r[2] > 0 && !/fee|interest/i.test(r[1])).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + usd(a)),
    'FEES', ...T.rows.filter(r => /fee/i.test(r[1])).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + usd(a)), 'INTEREST CHARGED', ...T.rows.filter(r => /interest/i.test(r[1])).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + usd(a))].join('\n'),
  /* 4. credits marked CR, only a closing date and the days in the billing cycle */
  creditMarkCycle: T => [...cardHead(T, [`Statement Closing Date ${mdY(T.end)}`, 'Days in Billing Cycle 30']), `Previous Balance ${usd(T.previous)}`, `New Balance ${usd(T.newBalance)}`, `Minimum Payment Due ${usd(T.minDue)}`, 'Payment Due Date 12/14/2026', '',
    pad('Date', 9) + pad('Description', 36) + 'Amount', ...T.rows.map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 36) + usd(a) + (a < 0 ? ' CR' : ''))].join('\n'),
  /* 5. credits in parentheses, the period with the year only on the end date, "Statement Balance" wording */
  parensYearEnd: T => [...cardHead(T, [`Billing Period: ${mon(T.start)} - ${monY(T.end)}`]), `Previous Statement Balance ${usd(T.previous)}`, `Statement Balance ${usd(T.newBalance)}`, `Minimum Payment Due ${usd(T.minDue)}`, 'Payment Due Date 12/14/2026', '',
    pad('Date', 9) + pad('Description', 36) + 'Amount', ...T.rows.map(([d, desc, a]) => pad(mon(d), 9) + pad(desc, 36) + (a < 0 ? '(' + usd(a).slice(1) + ')' : usd(a).slice(1)))].join('\n'),
};

/* the truth every bank variant prints: money in positive */
function bankTruth() {
  const rows = [['2026-10-02', 'PAYROLL DIRECT DEP NORTHWIND LOGISTICS', 1702.44], ['2026-10-03', 'LANTERN PROPERTY MGMT RENT', -1150.00], ['2026-10-07', 'CITY WATER UTILITY', -48.12], ['2026-10-12', 'CORNER MARKET 18 DEBIT CARD', -84.37],
    ['2026-10-16', 'PAYROLL DIRECT DEP NORTHWIND LOGISTICS', 1702.44], ['2026-10-20', 'SKYLINE WIRELESS AUTOPAY', -65.00], ['2026-10-27', 'ATM WITHDRAWAL 7TH ST', -100.00]];
  const opening = 318.55; const closing = r2(opening + rows.reduce((s, r) => s + r[2], 0)); return { start: '2026-10-01', end: '2026-10-31', opening, closing, rows, last4: '6610' };
}
const bankHead = (T, extra) => ['LAKESHORE COMMUNITY BANK', 'Jordan Q. Tester', `Checking Account ending in ${T.last4}`, ...extra];
const BANK = {
  /* 1. signed amounts and a running balance, balances on one line */
  signedRunning: T => [...bankHead(T, [`Statement Period: ${mdY(T.start)} through ${mdY(T.end)}`]), `Beginning Balance ${usd(T.opening)}`, `Ending Balance ${usd(T.closing)}`, '',
    pad('Date', 12) + pad('Description', 44) + pad('Amount', 14) + 'Balance', ...(() => { let b = T.opening; return T.rows.map(([d, desc, a]) => { b = r2(b + a); return pad(mdY(d), 12) + pad(desc, 44) + pad((a < 0 ? '-' : '') + usd(a), 14) + usd(b); }); })()].join('\n'),
  /* 2. deposits and withdrawals in their own sections, unsigned */
  sections: T => [...bankHead(T, [`${monY(T.start)} - ${monY(T.end)}`]), `Beginning balance ${usd(T.opening)}`, `Ending balance ${usd(T.closing)}`, '',
    'DEPOSITS AND ADDITIONS', pad('Date', 9) + pad('Description', 44) + 'Amount', ...T.rows.filter(r => r[2] > 0).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 44) + usd(a)),
    'WITHDRAWALS AND SUBTRACTIONS', pad('Date', 9) + pad('Description', 44) + 'Amount', ...T.rows.filter(r => r[2] < 0).map(([d, desc, a]) => pad(md(d), 9) + pad(desc, 44) + usd(a))].join('\n'),
  /* 3. deposits and withdrawals columns */
  inOutColumns: T => [...bankHead(T, [`Statement Period: ${monY(T.start)} - ${monY(T.end)}`]), `Opening Balance ${usd(T.opening)}`, `Closing Balance ${usd(T.closing)}`, '',
    pad('Date', 9) + pad('Description', 44) + pad('Deposits', 13) + pad('Withdrawals', 14) + 'Balance', ...(() => { let b = T.opening; return T.rows.map(([d, desc, a]) => { b = r2(b + a); return pad(md(d), 9) + pad(desc, 44) + (a > 0 ? pad(usd(a), 13) + pad('', 14) : pad('', 13) + pad(usd(a), 14)) + usd(b); }); })()].join('\n'),
  /* 4. a summary table with the values under the labels, posting and transaction dates */
  summaryTable: T => [...bankHead(T, [`Statement Period ${mdY(T.start)} - ${mdY(T.end)}`]), 'Account Summary', pad('Beginning Balance', 22) + pad('Deposits', 14) + pad('Withdrawals', 16) + 'Ending Balance',
    pad(usd(T.opening), 22) + pad(usd(T.rows.filter(r => r[2] > 0).reduce((s, r) => s + r[2], 0)), 14) + pad(usd(-T.rows.filter(r => r[2] < 0).reduce((s, r) => s + r[2], 0)), 16) + usd(T.closing), '',
    pad('Posted', 9) + pad('Trans', 9) + pad('Description', 44) + 'Amount', ...T.rows.map(([d, desc, a]) => pad(md(d), 9) + pad(md(d), 9) + pad(desc, 44) + (a < 0 ? '-' : '') + usd(a))].join('\n'),
  /* 5. descriptions wrapped onto a second line, balance rows inside the table */
  wrappedBalanceRows: T => [...bankHead(T, [`Statement Period: ${mdY(T.start)} to ${mdY(T.end)}`]), '',
    pad('Date', 9) + pad('Description', 30) + pad('Amount', 14) + 'Balance', pad(md(T.start), 9) + pad('Beginning Balance', 30) + pad('', 14) + usd(T.opening),
    ...(() => { let b = T.opening; return T.rows.flatMap(([d, desc, a]) => { b = r2(b + a); const cut = desc.length > 26 ? desc.lastIndexOf(' ', 26) : -1; const w = cut > 0 ? [desc.slice(0, cut), desc.slice(cut + 1)] : [desc]; return [pad(md(d), 9) + pad(w[0], 30) + pad((a < 0 ? '-' : '') + usd(a), 14) + usd(b), ...(w[1] ? [pad('', 9) + w[1]] : [])]; }); })(),
    pad(md(T.end), 9) + pad('Ending Balance', 30) + pad('', 14) + usd(T.closing)].join('\n'),
};

module.exports = { walletTruth, WALLET, cardTruth, CARD, bankTruth, BANK, usd, r2 };
