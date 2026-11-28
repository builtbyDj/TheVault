'use strict';
// Made-up Chime-format statements for the demo account and the tests. Every name, place and amount is fictional.
let seed = 20260301; const reseed = n => { seed = n; }; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = a => a[Math.floor(rnd() * a.length)];
const cents = (lo, hi) => Math.round((lo + rnd() * (hi - lo)) * 100) / 100;
const fmt = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length));

const MERCH = {
  Groceries: [['Kroger', 'KROGER #120 MAIN ST SPRINGFIELD ILUS', 18, 95], ['Aldi', 'ALDI 72 SPRINGFIELD ILUS', 12, 70], ['Walmart', 'WAL-MART #2211 SPRINGFIELD ILUS', 15, 120]],
  Dining: [['Chick-fil-A', 'CHICK-FIL-A #0442 SPRINGFIELD ILUS', 8, 22], ['Starbucks', 'STARBUCKS STORE 1180 SPRINGFIELD ILUS', 4, 11], ['Doordash', 'DOORDASH*DASHPASS SAN FRANCISCO CAUS', 18, 42], ['Taco Bell', 'TACO BELL #3321 SPRINGFIELD ILUS', 6, 18]],
  Gas: [['Speedway', 'SPEEDWAY 0441 SPRINGFIELD ILUS', 20, 52], ['Shell', 'SHELL OIL 5741 SPRINGFIELD ILUS', 18, 48]],
  Shopping: [['Amazon', 'AMAZON MKTPL*2K4 SEATTLE WAUS', 9, 65], ['Ross', 'ROSS STORES #811 SPRINGFIELD ILUS', 14, 60], ['Dollar Tree', 'DOLLAR TREE SPRINGFIELD ILUS', 1.25, 12]]
};

function month(y, m, beginning, opts = {}) {
  const days = new Date(y, m, 0).getDate(), tx = [];
  const add = (d, desc, detail, type, amt) => tx.push({ d, desc, detail, type, amt: Math.round(amt * 100) / 100 });
  for (const d of (opts.payDays || [3, 17, 31]).filter(x => x <= days)) add(d, 'Payroll Deposit - Acme Logistics', 'ACME LOGISTICS PAYROLL', 'Deposit', cents(...(opts.pay || [1120, 1190])));
  add(1, 'Rent - Maple Court Apts', 'MAPLE COURT APTS WEB PMT', 'Purchase', -1050);
  add(6, 'Comcast', 'COMCAST CABLE COMM 800-266-2278 PAUS', 'Purchase', -70.58);
  add(9, 'Verizon Wireless', 'VZWRLSS*APOCC VISB 800-922-0204 FLUS', 'Purchase', -85);
  add(12, 'City Utilities', 'CITY UTILITIES ONLINE PMT ILUS', 'Purchase', -cents(88, 140));
  add(14, 'Progressive Insurance', 'PROGRESSIVE INS 800-776-4737 OHUS', 'Purchase', -142.3);
  add(15, 'Netflix', 'NETFLIX.COM LOS GATOS CAUS', 'Purchase', -15.49);
  add(20, 'Spotify', 'SPOTIFY USA NEW YORK NYUS', 'Purchase', -11.99);
  add(18, 'VW Credit', 'VW CREDIT INC ONLINE PMT', 'Purchase', m % 2 ? -292 : (m === 4 ? -584.13 : -292.13));
  add(22, 'Capital One', 'CAPITAL ONE MOBILE PMT', 'Purchase', -cents(40, 60));
  add(24, 'Credit One Bank', 'CREDIT ONE BANK PAYMENT', 'Purchase', -cents(35, 45));
  for (let i = 0; i < (opts.cashOut ?? 4); i++) add(1 + Math.floor(rnd() * days), 'Cash App*Jordan Sample', 'CASH APP*JORDAN SAMPLE OAKLAND CAUS', 'Transfer', -cents(15, 120));
  for (let i = 0; i < 2; i++) add(1 + Math.floor(rnd() * days), 'Cash App*Jordan Sample', 'CASH APP*JORDAN SAMPLE OAKLAND CAUS', 'Transfer', cents(20, 90));
  for (const [cat, n] of (opts.counts || [['Groceries', 9], ['Dining', 22], ['Gas', 6], ['Shopping', 8]]))
    for (let i = 0; i < n; i++) { const [nm, det, lo, hi] = pick(MERCH[cat]); add(1 + Math.floor(rnd() * days), nm, det, 'Purchase', -cents(lo, hi)); }
  for (let i = 0; i < 12; i++) add(1 + Math.floor(rnd() * days), 'Round Up Transfer to Savings', '', 'Round Up Transfer', -cents(0.1, 0.99));
  add(25, 'Amazon', 'AMAZON MKTPL REFUND SEATTLE WAUS', 'Refund', cents(8, 30));
  add(2, 'Transfer from Chime Savings Account', '', 'Transfer', cents(10, 60));
  tx.sort((a, b) => b.d - a.d);
  const sum = k => Math.round(tx.filter(k).reduce((s, t) => s + t.amt, 0) * 100) / 100;
  const ending = Math.round((beginning + tx.reduce((s, t) => s + t.amt, 0)) * 100) / 100;
  const mn = new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long' }), ds = d => `${m}/${String(d).padStart(2, '0')}/${y}`;
  let out = `${' '.repeat(120)}Member Services\n\nJordan Sample\n100 Example Lane, Apt 1\nSpringfield, IL 62701\n\n\nChecking Account Statement\nAccount number\n000000000000\n\nStatement period\n${mn} ${y} (${mn} 01, ${y} - ${mn} ${days}, ${y})\nSYNTHETIC SAMPLE - NOT A REAL STATEMENT\n\n\nSummary\n`;
  out += `Beginning balance on ${mn} 01, ${y}${' '.repeat(26)}${fmt(beginning)}\n`;
  for (const [k, f] of [['Deposits', t => t.type === 'Deposit' || t.type === 'Refund'], ['ATM Withdrawals', () => false], ['Purchases', t => t.type === 'Purchase'], ['Adjustments', () => false], ['Transfers', t => t.type === 'Transfer'], ['Round Up Transfers', t => t.type === 'Round Up Transfer'], ['Fees', () => false], ['SpotMe Tips', () => false]])
    out += pad(k, 52) + pad(fmt(sum(f)), 12) + '\n';
  out += `\nEnding balance on ${mn} ${days}, ${y}${' '.repeat(26)}${fmt(ending)}\n\n\nTransactions\nTRANSACTION DATE           DESCRIPTION                                                            TYPE       AMOUNT     NET AMOUNT SETTLEMENT DATE\n\n`;
  for (const t of tx) out += pad(ds(t.d), 27) + pad(t.desc, 71) + pad(t.type, 19) + pad(fmt(t.amt), 14) + pad(fmt(t.amt), 11) + ds(t.d) + '\n' + (t.detail ? ' '.repeat(27) + t.detail + '\n' : '') + '\n';
  out += '\n\nYearly Summary\nSpotMe Tips                                                $0.00\n';
  return { text: out, ending, count: tx.length };
}
module.exports = { month, reseed };

// ---- Two made-up accounts at two banks (two layouts) for the multi-account tests ----
// A: Chime-style checking ending 1111 (pay lands here). B: a credit union checking ending 2222 (pays rent + phone).
function twoAccounts(y, m, begA = 200, begB = 100) {
  const days = new Date(y, m, 0).getDate(), mn = new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long' });
  const A = [[1, 'Payroll Deposit - Acme Logistics', 'Deposit', 1500], [2, 'Transfer to Sample CU checking', 'Transfer', -400], [10, 'Online transfer to Sample CU', 'Transfer', -150],
    [20, 'Zelle to Pat Example', 'Transfer', -75], [6, 'Payment', 'Purchase', -60], [8, 'Corner Coffee', 'Purchase', -4.5], [15, 'Transfer to savings ending 9999', 'Transfer', -50],
    [18, 'Capital One Mobile Pmt', 'Purchase', -55], [22, 'Kroger', 'Purchase', -80], [25, 'Netflix', 'Purchase', -15.49], [16, 'Payroll Deposit - Acme Logistics', 'Deposit', 1500]];
  const B = [[2, 'Transfer from Chime', 400], [11, 'Deposit from Chime', 150], [21, 'Mobile deposit', 74], [12, 'Deposit', 60], [8, 'Corner Coffee', -4.5],
    [3, 'Rent Payment Landlord LLC', -900], [9, 'Verizon Wireless', -85], [14, 'Shell Gas', -40]];
  const r2 = n => Math.round(n * 100) / 100, fmt = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), pad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, Math.max(n, String(s).length));
  const ds = d => `${m}/${String(d).padStart(2, '0')}/${y}`;
  const endA = r2(begA + A.reduce((s, t) => s + t[3], 0));
  let a = `Member Services\n\nJordan Sample\n100 Example Lane\n\nChecking Account Statement\nAccount number\n000000001111\n\nStatement period\n${mn} ${y} (${mn} 01, ${y} - ${mn} ${days}, ${y})\nSYNTHETIC SAMPLE\n\nSummary\nBeginning balance on ${mn} 01, ${y}${' '.repeat(26)}${fmt(begA)}\n`;
  a += `Deposits                                            ${fmt(A.filter(t => t[2] === 'Deposit').reduce((s, t) => s + t[3], 0))}\nPurchases                                           ${fmt(A.filter(t => t[2] === 'Purchase').reduce((s, t) => s + t[3], 0))}\nTransfers                                           ${fmt(A.filter(t => t[2] === 'Transfer').reduce((s, t) => s + t[3], 0))}\n\nEnding balance on ${mn} ${days}, ${y}${' '.repeat(26)}${fmt(endA)}\n\nTransactions\nTRANSACTION DATE           DESCRIPTION                                                            TYPE       AMOUNT     NET AMOUNT SETTLEMENT DATE\n\n`;
  for (const t of [...A].sort((x, z) => z[0] - x[0])) a += pad(ds(t[0]), 27) + pad(t[1], 71) + pad(t[2], 19) + pad(fmt(t[3]), 14) + pad(fmt(t[3]), 11) + ds(t[0]) + '\n\n';
  let bal = begB; const rows = [...B].sort((x, z) => x[0] - z[0]).map(t => { bal = r2(bal + t[2]); return pad(ds(t[0]), 12) + pad(t[1], 44) + (t[2] > 0 ? fmt(t[2]).replace('$', '') : '').padStart(12) + (t[2] < 0 ? fmt(-t[2]).replace('$', '') : '').padStart(14) + fmt(bal).replace('$', '').padStart(14); });
  const b = ['Sample Credit Union', 'Checking account ending in 2222', `Statement Period ${m}/01/${y} - ${m}/${days}/${y}`, `Beginning balance on ${m}/1   ${fmt(begB)}`, `Ending balance on ${m}/${days}   ${fmt(bal)}`, '',
    pad('Date', 12) + pad('Description', 44) + 'Deposits/Credits'.padStart(12) + 'Withdrawals/Debits'.padStart(20) + 'Balance'.padStart(10), ...rows].join('\n');
  return { a, b, endA, endB: bal };
}
module.exports.twoAccounts = twoAccounts;
