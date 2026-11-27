'use strict';
// Generic bank CSV import. Works with most "Download transactions" exports:
//   Date, Description, Amount            (negative = money out)
//   Date, Description, Debit, Credit     (two columns)
//   Posting Date, Payee, Amount, Type    (Type says debit/credit)
// Nothing is guessed: rows without a readable date and amount are skipped and counted.
function splitLine(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim()); return out;
}
function looksLikeCsv(text) {
  const lines = String(text || '').split(/\r?\n/).filter(l => l.trim()).slice(0, 5); if (lines.length < 2) return false;
  const sep = sepOf(lines[0]); const n = splitLine(lines[0], sep).length;
  return n >= 3 && /date/i.test(lines[0]) && lines.slice(1).every(l => Math.abs(splitLine(l, sep).length - n) <= 1);
}
const sepOf = l => (l.split(';').length > l.split(',').length ? ';' : l.split('\t').length > l.split(',').length ? '\t' : ',');
function toDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
  return null;
}
function toNum(s) {
  s = String(s ?? '').trim(); if (!s) return null; const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
  const n = Number(s.replace(/[()$,\s-]/g, '').replace(/^\+/, '')); if (!Number.isFinite(n) || s.replace(/[^0-9]/g, '') === '') return null; return Math.round((neg ? -n : n) * 100) / 100;
}
function parseCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); if (!lines.length) return { transactions: [], skipped: 0, columns: null };
  const sep = sepOf(lines[0]); const head = splitLine(lines[0], sep).map(h => h.toLowerCase());
  const find = re => head.findIndex(h => re.test(h));
  const col = { date: find(/^(transaction |posted |posting |trans\.? )?date$|^date/), desc: find(/description|merchant|payee|name|memo|details/), amount: find(/^amount|^transaction amount/), debit: find(/debit|withdrawal|outflow|money out|spent/), credit: find(/credit|deposit|inflow|money in|received/), type: find(/^type$|transaction type|^dr\/cr/) };
  if (col.date < 0 || col.desc < 0 || (col.amount < 0 && col.debit < 0 && col.credit < 0)) return { transactions: [], skipped: lines.length - 1, columns: null, error: 'I could not find Date, Description and Amount (or Debit/Credit) columns.' };
  const txs = []; let skipped = 0;
  for (const line of lines.slice(1)) {
    const c = splitLine(line, sep); const date = toDate(c[col.date]); let amt = null;
    if (col.amount >= 0) { amt = toNum(c[col.amount]); if (amt != null && col.type >= 0 && /debit|dr|withdraw|purchase/i.test(c[col.type] || '') && amt > 0) amt = -amt; }
    if (amt == null) { const d = col.debit >= 0 ? toNum(c[col.debit]) : null, cr = col.credit >= 0 ? toNum(c[col.credit]) : null; if (d) amt = -Math.abs(d); else if (cr) amt = Math.abs(cr); }
    const desc = (c[col.desc] || '').trim();
    if (!date || amt == null || !desc) { skipped++; continue; }
    txs.push({ date, description: desc.slice(0, 120), type: amt >= 0 ? 'Deposit' : 'Purchase', amount: amt, detail: '' });
  }
  return { transactions: txs, skipped, columns: col };
}
module.exports = { parseCsv, looksLikeCsv, splitLine, toDate, toNum };
