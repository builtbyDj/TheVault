'use strict';
// Wallet statements (re-engineering Phase 1, RE-11): P2P / stored-value accounts that print a "Balance on <date>" at the
// start and end, totals for money in and money out, and rows written "<Mon> <day>  <description>  <details>  <fee>  <amount>"
// where money in is marked with "+". The layout is described generically - no provider is named in the logic. A
// statement is only accepted when its rows reconcile to its own balances; otherwise it is reported, never stored quietly.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const r2 = n => Math.round(n * 100) / 100; const num = s => Number(String(s).replace(/[$,\s+]/g, ''));
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const monNo = s => MON[String(s).slice(0, 4).toLowerCase().replace(/\.$/, '')] || MON[String(s).slice(0, 3).toLowerCase()];
function parseWallet(text) {
  const t = String(text || ''); const bals = [...t.matchAll(/balance on\s+([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})[^\n$\d-]*(-?)\s*\$\s?(-?[\d,]+\.\d{2})/gi)];
  if (bals.length < 2 || !/money in/i.test(t)) return null;
  const at = b => ({ date: iso(+b[3], monNo(b[1]), +b[2]), amount: (b[4] === '-' ? -1 : 1) * num(b[5]) }); const all = bals.map(at).sort((a, b) => a.date.localeCompare(b.date)); const start = all[0], end = all[all.length - 1];
  const sy = Number(start.date.slice(0, 4)), ey = Number(end.date.slice(0, 4)), em = Number(end.date.slice(5, 7));
  const rowRe = /^\s*([A-Za-z]{3,9})\.?\s+(\d{1,2})\s+(.+?)\s{2,}(.+?)\s{2,}(-?\$?\s?[\d,]+\.\d{2})\s+(\+?\s?-?\$\s?[\d,]+\.\d{2})\s*$/;
  const txs = []; for (const line of t.split(/\r?\n/)) { const m = line.match(rowRe); if (!m || !monNo(m[1])) continue; const mo = monNo(m[1]); const y = sy !== ey && mo > em ? sy : ey;
    const fee = num(m[5]); const raw = m[6].replace(/\s/g, ''); const amt = num(raw); const credit = /^\+/.test(raw); const date = iso(y, mo, +m[2]);
    const desc = m[3].trim(), det = m[4].trim(); txs.push({ date, description: desc, detail: det, amount: r2(credit ? Math.abs(amt) : -Math.abs(amt)), type: credit ? 'Deposit' : 'Payment', how: 'wallet statement' });
    if (fee) txs.push({ date, description: `Fee: ${desc}`, detail: det, amount: r2(-Math.abs(fee)), type: 'Fee', category: 'Fees & interest', how: 'wallet statement' }); }
  if (!txs.length) return null;
  const sum = txs.reduce((s, x) => s + x.amount, 0); const computed = r2(start.amount + sum); const reconciles = Math.abs(computed - end.amount) < 0.005;
  const tin = (t.match(/money in[^\n$\d]*\+?\s*\$\s?([\d,]+\.\d{2})/i) || [])[1], tout = (t.match(/money out[^\n$\d]*-?\s*\$\s?([\d,]+\.\d{2})/i) || [])[1];
  const warnings = reconciles ? [] : [`The rows add up to ${computed.toFixed(2)}, but the statement says it ended at ${end.amount.toFixed(2)}. It was not stored - check the file or add it by hand.`];
  return { format: 'wallet', bank: null, period: { start: start.date, end: end.date }, beginning: start.amount, ending: end.amount, computedEnding: computed, reconciles, transactions: txs, warnings, totals: { moneyIn: tin ? num(tin) : null, moneyOut: tout ? num(tout) : null } };
}
module.exports = { parseWallet };
