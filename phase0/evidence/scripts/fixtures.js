// Synthetic statement generator for the audit (generic "credit union" layout the any-bank parser reads).
// Every bank name, person and amount here is made up.
'use strict';
const r2 = n => Math.round(n * 100) / 100;
const fmt = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, Math.max(n, String(s).length));
function stmt({ bank = 'Example Credit Union', last4, kind = 'Checking', y, m, beg, rows }) {
  const days = new Date(y, m, 0).getDate(); const ds = d => `${m}/${String(d).padStart(2, '0')}/${y}`;
  let bal = beg; const sorted = rows.map((r, i) => ({ d: r[0], desc: r[1], amt: r[2], i })).sort((a, b) => a.d - b.d || a.i - b.i);
  const lines = sorted.map(t => { bal = r2(bal + t.amt); return pad(ds(t.d), 12) + pad(t.desc, 44) + (t.amt > 0 ? fmt(t.amt).replace('$', '') : '').padStart(12) + (t.amt < 0 ? fmt(-t.amt).replace('$', '') : '').padStart(14) + fmt(bal).replace('$', '').padStart(14); });
  const text = [bank, `${kind} account ending in ${last4}`, `Statement Period ${m}/01/${y} - ${m}/${days}/${y}`, `Beginning balance on ${m}/1   ${fmt(beg)}`, `Ending balance on ${m}/${days}   ${fmt(bal)}`, '',
    pad('Date', 12) + pad('Description', 44) + 'Deposits/Credits'.padStart(12) + 'Withdrawals/Debits'.padStart(20) + 'Balance'.padStart(10), ...lines].join('\n');
  return { text, ending: bal };
}
module.exports = { stmt, r2 };
