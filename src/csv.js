'use strict';
// Generic bank/card CSV import. Works with most "Download transactions" exports:
//   Date, Description, Amount            (negative = money out)
//   Date, Description, Debit, Credit     (two columns)
//   Posting Date, Payee, Amount, Type    (Type says debit/credit)
// If the columns can't be found automatically, the caller passes a map {date, desc, amount|debit|credit, flip}
// chosen by the person. Nothing is guessed: rows without a readable date, description and amount are skipped and counted.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function splitLine(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim()); return out;
}
const sepOf = l => { const c = { ',': l.split(',').length, ';': l.split(';').length, '\t': l.split('\t').length }; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; };
function headerIndex(lines) { // some banks put account info above the header row
  for (let i = 0; i < Math.min(lines.length, 12); i++) { const sep = sepOf(lines[i]); const cells = splitLine(lines[i], sep); if (cells.length >= 3 && cells.some(c => /date/i.test(c)) && cells.some(c => /desc|payee|merchant|name|memo|details|narrative|transaction/i.test(c))) return i; }
  return -1;
}
function looksLikeCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); const h = headerIndex(lines); if (h < 0 || lines.length < h + 2) return false;
  const sep = sepOf(lines[h]); const n = splitLine(lines[h], sep).length; return lines.slice(h + 1, h + 6).every(l => Math.abs(splitLine(l, sep).length - n) <= 1);
}
// A table with the same number of separators on every line (for files whose headers I don't recognize).
function looksTabular(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()).slice(0, 8); if (lines.length < 2) return false;
  const sep = sepOf(lines[0]); const n = splitLine(lines[0], sep).length; return n >= 3 && lines.every(l => splitLine(l, sep).length === n);
}
function toDate(s) {
  s = String(s || '').trim().replace(/^"|"$/g, ''); let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/)) && MON[m[1].slice(0, 3).toLowerCase()]) return `${m[3]}-${String(MON[m[1].slice(0, 3).toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-](\d{2,4})/)) && MON[m[2].toLowerCase()]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${String(MON[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
function toNum(s) {
  s = String(s ?? '').trim(); if (!s) return null; const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bDR$/i.test(s) || /^-?\$?-/.test(s);
  if (s.replace(/[^0-9]/g, '') === '') return null; const n = Number(s.replace(/CR$|DR$/i, '').replace(/[()$,\s+-]/g, '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return null; return Math.round((neg ? -n : n) * 100) / 100;
}
function detect(head) {
  const find = re => head.findIndex(h => re.test(h));
  return { date: find(/^(transaction |trans\.? |posted |posting |post )?date$|^date\b|date$/), desc: find(/description|merchant|payee|^name$|memo|details|narrative|transaction$/), amount: find(/^amount$|^transaction amount|^amount \(|^amt$/), debit: find(/debit|withdrawal|outflow|money out|spent|paid out/), credit: find(/credit|deposit|inflow|money in|received|paid in/), type: find(/^type$|transaction type|^dr\/cr|debit\/credit|^credit\/debit/), flip: false };
}
function parseCsv(text, mapIn) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); if (!lines.length) return { transactions: [], skipped: 0, headers: [], map: null };
  const hi = Math.max(0, headerIndex(lines)); const sep = sepOf(lines[hi]); const headers = splitLine(lines[hi], sep); const head = headers.map(h => h.toLowerCase());
  const col = { ...detect(head), ...(mapIn || {}) }; for (const k of ['date', 'desc', 'amount', 'debit', 'credit', 'type']) col[k] = col[k] == null || col[k] === '' ? -1 : Number(col[k]);
  if (col.amount >= 0 && col.debit === col.amount) col.debit = -1; if (col.amount >= 0 && col.credit === col.amount) col.credit = -1; if (col.credit >= 0 && col.credit === col.debit) col.credit = -1;
  if (col.date < 0 || col.desc < 0 || (col.amount < 0 && col.debit < 0 && col.credit < 0)) return { transactions: [], skipped: lines.length - 1 - hi, headers, map: col, error: 'I could not find Date, Description and Amount (or Debit/Credit) columns. Pick them below.' };
  const txs = [], pendingRows = []; let skipped = 0, pending = 0; const stCol = head.findIndex(h => /^(status|state|transaction status|pending)$/.test(h));
  for (const line of lines.slice(hi + 1)) {
    const c = splitLine(line, sep);
    // a pending row reappears as a posted row in a later export - importing both would count it twice
    // ...so it is kept apart as a hold: it lowers the cash you can spend now, and disappears when the posted row arrives
    const isPending = (stCol >= 0 && /pending|authori[sz]ed|^true$/i.test(String(c[stCol] || '').trim())) || /^\s*pending\b/i.test(c[col.desc] || ''); const date = toDate(c[col.date]); let amt = null;
    if (col.amount >= 0) { amt = toNum(c[col.amount]); if (amt != null && col.type >= 0) { const ty = c[col.type] || ''; if (/debit|^dr$|withdraw|purchase|payment out|sale/i.test(ty) && amt > 0) amt = -amt; else if (/credit|^cr$|deposit/i.test(ty) && amt < 0) amt = -amt; } }
    if (amt == null) { const d = col.debit >= 0 ? toNum(c[col.debit]) : null, cr = col.credit >= 0 ? toNum(c[col.credit]) : null; if (d) amt = -Math.abs(d); else if (cr) amt = Math.abs(cr); }
    if (amt != null && col.flip) amt = -amt;
    const desc = (c[col.desc] || '').trim();
    if (!date || amt == null || !desc) { skipped++; continue; }
    if (isPending) { pending++; pendingRows.push({ date, description: desc.replace(/^\s*pending\s*[:-]?\s*/i, '').slice(0, 120), amount: amt }); continue; }
    txs.push({ date, description: desc.slice(0, 120), type: amt >= 0 ? 'Deposit' : 'Purchase', amount: amt, detail: '' });
  }
  return { transactions: txs, skipped, pending, pendingRows, headers, map: col };
}
module.exports = { parseCsv, looksLikeCsv, looksTabular, splitLine, toDate, toNum };
