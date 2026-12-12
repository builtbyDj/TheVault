'use strict';
// Layout-aware reading (re-engineering requirement 6). A statement is a page of positioned text, not a stream of words:
// a label and its value sit on the same row or one under the other, and a table's amounts sit under their column heading.
// This module turns layout text (pdf.js output in the browser, `pdftotext -layout` on a server, or pasted text) into rows
// of CELLS, each with its horizontal position, and reads it by position:
//   - field(): a label cell takes the value in its own cell ("Pay Date: 10/16/2026"), the next cell to its right on the same
//     row, or the cell directly under it. A label is a cell that STARTS with the label words, so a sentence that mentions
//     "minimum payment" in passing is never read as the label.
//   - table(): column headings give each column's position; each dated row's amounts are assigned to the nearest column;
//     wrapped description lines join the row above; section headings ("Deposits", "Payments and other credits") and
//     balance lines are recognised; page breaks and repeated headings are followed.
// Nothing is invented: a value that cannot be placed stays unknown.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const monNo = s => { const k = String(s || '').toLowerCase().replace(/\.$/, ''); return MON[k.slice(0, 4)] || MON[k.slice(0, 3)] || null; };
const r2 = n => Math.round(n * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => (y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null);

/* ---------- cells ---------- */
// A cell is a run of text with single spaces inside; two or more spaces (a column gap) end it. Positions are character columns.
function model(text) {
  const rows = []; let page = 1;
  String(text || '').replace(/\r/g, '').split('\n').forEach((raw, i) => {
    if (raw.includes('\f')) { page += (raw.match(/\f/g) || []).length; raw = raw.replace(/\f/g, ''); }
    const cells = []; const re = /\S+(?: \S+)*/g; let m; while ((m = re.exec(raw))) cells.push({ x0: m.index, x1: m.index + m[0].length, text: m[0] });
    if (cells.length) rows.push({ i, page, cells, raw });
  });
  return { rows };
}

/* ---------- values ---------- */
// a cell that is wholly one amount: "$1,234.56", "-$12.00", "+ $60.00", "- $42.17", "(12.00)", "$35.00 CR", "12.00-", "150.00"
const MONEY_CELL = /^([+-])?\s?(\()?\s?([+-])?\s?\$?\s?([+-])?\s?(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})\s?(\))?\s?(-|CR|DR|cr|dr|Cr|Dr)?$/;
function money(s) {
  const m = String(s || '').replace(/[\u2212\u2012\u2013\u2014\uFE63\uFF0D]/g, '-').trim().match(MONEY_CELL); if (!m) return null; /* typographic minus signs and dashes count as minus */
  const value = r2(Number(m[5].replace(/,/g, '') + '.' + m[6])); const signs = [m[1], m[3], m[4]].filter(Boolean);
  let mark = null; if (m[2] && m[7]) mark = '()'; else if (/^cr$/i.test(m[8] || '')) mark = 'CR'; else if (/^dr$/i.test(m[8] || '')) mark = 'DR'; else if (m[8] === '-' || signs.includes('-')) mark = '-'; else if (signs.includes('+')) mark = '+';
  const sign = mark === '+' ? 1 : mark === '-' || mark === '()' || mark === 'DR' ? -1 : mark === 'CR' ? 1 : null;
  return { value, mark, sign, signed: sign === -1 ? -value : value };
}
const PCT = /^(\d{1,2}(?:\.\d{1,3})?)\s?%/;
// a date at the start of a cell; returns {m, d, y|null, rest}
function leadDate(s) {
  const t = String(s || '').trim(); let m;
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})\b\s*(.*)$/))) return { y: +m[1], m: +m[2], d: +m[3], rest: m[4] };
  if ((m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?![\d/])\s*(.*)$/))) return { y: m[3].length === 2 ? 2000 + +m[3] : +m[3], m: +m[1], d: +m[2], rest: m[4] };
  if ((m = t.match(/^(\d{1,2})\/(\d{1,2})(?![\d/])\s*(.*)$/))) return +m[1] <= 12 && +m[2] <= 31 ? { y: null, m: +m[1], d: +m[2], rest: m[3] } : null;
  if ((m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?(?![\d:])\s*(.*)$/)) && monNo(m[1])) return { y: m[3] ? +m[3] : null, m: monNo(m[1]), d: +m[2], rest: m[4] };
  /* day first: "01 Aug", "1 August 2026" (held-out set 2) */
  if ((m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:,?\s+(\d{4}))?(?![\w:])\s*(.*)$/)) && monNo(m[2]) && +m[1] >= 1 && +m[1] <= 31) return { y: m[3] ? +m[3] : null, m: monNo(m[2]), d: +m[1], rest: m[4] };
  return null;
}
function dateValue(s) { const d = leadDate(s); return d && d.y && !d.rest.replace(/[\s.,]/g, '') ? iso(d.y, d.m, d.d) : null; }
const parse = { money: s => money(s), date: s => dateValue(s), pct: s => { const m = String(s || '').trim().match(PCT); return m ? Number(m[1]) : null; } };

/* ---------- fields ---------- */
// field(M, /new balance/i, 'money') -> { value, label, text, row, how } or null. The label must start its cell.
function field(M, label, kind, opts = {}) {
  const re = new RegExp('^(?:' + label.source + ')(?![a-z])\\s*:?\\s*(.*)$', 'i'); const P = parse[kind]; const out = [];
  M.rows.forEach((row, ri) => row.cells.forEach((c, ci) => {
    const m = c.text.match(re); if (!m) return; const lab = c.text.slice(0, c.text.length - m[m.length - 1].length).trim();
    const own = m[m.length - 1].replace(/^(?:[._·…]\s?){3,}/, '').trim(); /* leader dots ("New Balance ...... $718.09") are not part of the value */ const take = (txt, how, at) => { const v = P(txt); if (v == null) return false; out.push({ value: v, label: lab, text: `${lab} ${txt}`.replace(/\s+/g, ' ').trim(), row: at, how, groups: m.slice(1, -1) }); return true; };
    if (own) { take(own, 'same cell', row); return; }
    const right = row.cells[ci + 1]; if (right && take(right.text, 'same row', row)) return; if (right && !opts.below) return;
    for (let k = ri + 1; k <= Math.min(ri + 2, M.rows.length - 1); k++) { const r2_ = M.rows[k]; if (r2_.page !== row.page) break; const under = r2_.cells.find(u => u.x1 > c.x0 - 2 && u.x0 < c.x1 + 12); if (under) { take(under.text, 'below', r2_); break; } }
  }));
  return opts.all ? out : out[0] || null;
}

/* ---------- account number ---------- */
// Only a value written in an account-number field counts: digits and masking characters ending in four digits. A year, a
// date or a phone number is never an account number; four bare digits count only after "ending in".
function accountLast4(M, scope) {
  return accountNumbers(M, r => scope && r.i > scope, true)[0] || null;
}
const LAB = /(?:\b(?:card|account|acct|member|share|loan)\s*(?:number|no\.?|#|num\.?)|\b(?:account|card)\s+ending(?:\s+in)?|\bending\s+in|\b(?:account|acct)(?=\s*(?:[Xx*•·]{2,}|\.{3})))(?![a-z])\s*:?\s*/i;
// every account number written in an account-number field; skip(row) leaves rows out (transaction rows); first=true stops at the first
function accountNumbers(M, skip, first) {
  const found = [];
  for (const row of M.rows) { if (skip && skip(row)) continue;
    for (let ci = 0; ci < row.cells.length; ci++) { const c = row.cells[ci]; const m = c.text.match(LAB); if (!m) continue;
      const after = c.text.slice(m.index + m[0].length); const cand = after.trim() ? after : (row.cells[ci + 1] || {}).text || '';
      const v = (cand.match(/^[\dXx*•·.\- ]{4,30}/) || [''])[0].trim(); const fin = v.match(/(\d{4})$/); if (!fin) continue;
      const masked = /[Xx*•·]|\.{2,}/.test(v); const digits = v.replace(/\D/g, '').length; const ending = /ending/i.test(m[0]);
      if (masked || digits >= 8 || (ending && digits === 4)) { if (!found.some(f => f.last4 === fin[1])) found.push({ last4: fin[1], text: `${m[0].trim()} ${v}`.trim(), row: row.i }); if (first) return found; } } }
  return found;
}

/* ---------- institution ---------- */
const ISSUER_WORDS = /(?:bank(?:ing)?|credit union|credit|financial|finance|lending|loan servicing|wallet|pay|card services|bancorp)$/i;
const NOT_NAME = /\b(?:statement|summary|account|page|period|date|balance|member|customer|billing|payments?|purchases?|credits?|available|activity|fees? charged|interest charged|visa|mastercard|secured|transactions?|description|amount|questions?|continued|monthly|information|number|ending|total|fees?|interest|rewards card|platinum|gold|signature|earnings|gross|net|deductions|taxes|employee|hours|rate|current|ytd)\b|\d|[:@$%]/i;
// The institution is a name in the header: preferably one ending in an issuer word (Bank, Banking, Credit Union, Wallet,
// Pay...), otherwise the first name-like cell of the page when the same name appears again elsewhere in the document
// (a disclaimer, a footer, a page-2 header) - a person's name or a slogan does not repeat as a name.
function institution(M, headEnd) {
  const head = M.rows.filter(r => r.i < headEnd); const all = M.rows.map(r => r.raw).join('\n');
  for (const r of head) for (const c of r.cells) { const t = c.text.replace(/,?\s+N\.?A\.?$/i, m => m).trim(); const core = t.replace(/,?\s+N\.?A\.?$/i, '');
    if (core.split(/\s+/).length <= 6 && /^[A-Za-z][A-Za-z&.'\- ]+$/.test(core) && ISSUER_WORDS.test(core) && !/\b(?:statement|summary|account|balance|payment|credit limit|available credit|credit line|other credits|deposits|money|checking|savings account|gross|net|take[- ]home|earnings|deductions|total|finance charges?)\b/i.test(core)) return { name: t, how: 'issuer name in the header' }; }
  for (const r of head.slice(0, 6)) for (const c of r.cells.slice(0, 1)) { const t = c.text.trim();
    if (t.split(/\s+/).length <= 4 && /^[A-Za-z][A-Za-z&.'\- ]+$/.test(t) && !NOT_NAME.test(t)) { const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const n = (all.match(new RegExp('\\b' + esc + '\\b', 'g')) || []).length; if (n >= 2) return { name: t, how: 'the header name, repeated in the document' }; } }
  return null;
}

/* ---------- tables ---------- */
const COLKIND = [[/balance/i, 'balance'], [/^fees?$/i, 'fee'], [/deposits?|credits?|additions|money in|paid in|receipts/i, 'in'], [/withdrawals?|debits?|subtractions|money out|paid out|charges/i, 'out'], [/amount/i, 'amount'], [/post(?:ing|ed)?\s+date|^post(?:ing|ed)?$/i, 'post'], [/date|^trans(?:action)?\.?$|^tran$/i, 'date'], [/^type$|^details?$|^category$/i, 'type'], [/description|transaction|payee|merchant|details/i, 'desc']];
const NUMERIC = ['balance', 'fee', 'in', 'out', 'amount'];
function headerOf(row) {
  if (row.cells.some(c => money(c.text) || leadDate(c.text))) return null;
  const cols = row.cells.map(c => { const k = (COLKIND.find(([re]) => re.test(c.text)) || [])[1] || null; return k ? { kind: k, x0: c.x0, x1: c.x1, text: c.text } : null; }).filter(Boolean);
  const hasDate = cols.some(c => c.kind === 'date'), hasNum = cols.some(c => NUMERIC.includes(c.kind));
  if (!hasDate || !hasNum || row.cells.length > 9 || row.cells.some(c => c.text.length > 40)) return null;
  // a heading cell that names two columns ("Transaction Date Description") also marks where the description starts
  return cols;
}
const BAL_START = /^(?:previous|beginning|opening|starting)\s+balance|^balance\s+(?:forward|brought forward)/i;
const BAL_END = /^(?:ending|closing|new)\s+balance/i;
const TOTAL = /^(?:total|subtotal|totals)\b/i;
const NOISE = /^(?:page \d+(?: of \d+)?|continued(?: on next page)?|\(continued\))$/i;

// table(M) -> { rows: [{ date:{y,m,d}, description, detail, type, amount:{value, mark, sign, col}, fee, balance, section }], beginningRow, endingRow }
function table(M) {
  let cols = null, section = null, last = null, pendingRow = null; const out = []; let beginningRow = null, endingRow = null;
  const nearest = c => { if (!cols) return null; const mid = (c.x0 + c.x1) / 2; let best = null, bd = 1e9; for (const h of cols) { const d = Math.min(Math.abs(c.x1 - h.x1), Math.abs(c.x0 - h.x0), Math.abs(mid - (h.x0 + h.x1) / 2)); if (d < bd) { bd = d; best = h; } } return best; };
  for (let ri = 0; ri < M.rows.length; ri++) {
    const row = M.rows[ri]; const h = headerOf(row); if (h) { cols = h; last = null; section = null; continue; } /* a new table heading starts a new table: an earlier section no longer applies */
    const first = row.cells[0]; const ld = leadDate(first.text);
    const datedRow = ld && (!cols || first.x0 <= Math.min(...cols.map(c => c.x0)) + 3 || cols.some(c => (c.kind === 'date' || c.kind === 'post') && Math.abs(c.x0 - first.x0) <= 3));
    if (!datedRow) {
      const anyMoney = row.cells.some(c => money(c.text)); const txt = row.cells.map(c => c.text).join(' ');
      if (!anyMoney && pendingRow == null && !TOTAL.test(txt) && !NOISE.test(txt)) {
        if (row.cells.length === 1 && txt.length <= 60 && !/\d[\d,]*\.\d{2}\b/.test(txt) && (/^[A-Z0-9 &()'.,/-]+$/.test(txt) || /\(continued\)$/i.test(txt) || !last || last.row.i !== row.i - 1)) { section = txt.replace(/\s*\(continued\)$/i, ''); last = null; continue; }
        // a wrapped description: directly under the row above, inside the description column, on the same page
        if (last && last.row.i === row.i - 1 && last.row.page === row.page && cols) { const numX = Math.min(...cols.filter(c => NUMERIC.includes(c.kind)).map(c => c.x0)); const descX = last.descX;
          if (row.cells.every(c => c.x0 >= descX - 3 && c.x1 <= numX + 2)) { last.tx.detail = (last.tx.detail ? last.tx.detail + ' ' : '') + txt; last.row = row; continue; } }
      }
      if (pendingRow && anyMoney && row.page === pendingRow.row.page && row.cells.every(c => money(c.text))) { const merged = { ...pendingRow.row, cells: [...pendingRow.row.cells, ...row.cells.filter(c => money(c.text))] }; pendingRow = null; addRow(merged, leadDate(merged.cells[0].text)); }
      else if (!anyMoney && !TOTAL.test(txt)) { /* not a row */ } else { last = null; pendingRow = null; }
      continue;
    }
    if (/^(?:-|–|to|through|thru)\s+\S/i.test(ld.rest)) { last = null; pendingRow = null; continue; } // a date range ("09/01/2026 to 09/30/2026") is the statement period
    pendingRow = null; addRow(row, ld, ri);
  }
  function addRow(row, ld) {
    let cells = row.cells.slice(1); let descParts = []; if (ld.rest) descParts.push(ld.rest);
    if (cells[0] && leadDate(cells[0].text) && !leadDate(cells[0].text).rest) cells = cells.slice(1); // a posting date beside the transaction date
    const amounts = []; let type = null; let descX = cells[0] ? cells[0].x0 : row.cells[0].x1 + 1; if (ld.rest) descX = row.cells[0].x0;
    for (const c of cells) { const mv = money(c.text); const col = nearest(c);
      if (mv) { amounts.push({ ...mv, col: col && NUMERIC.includes(col.kind) ? col.kind : null, x1: c.x1 }); continue; }
      if (col && col.kind === 'type' && (descParts.length || cols.some(h => h.kind === 'desc'))) type = c.text; else descParts.push(c.text); }
    if (!amounts.length) { pendingRow = { row }; return; }
    const description = descParts.join(' ').replace(/\s+/g, ' ').trim();
    if (BAL_START.test(description) || BAL_END.test(description)) { const b = amounts[amounts.length - 1]; const rec = { date: ld, value: b.signed, text: description }; if (BAL_START.test(description)) beginningRow = beginningRow || rec; else endingRow = rec; last = null; return; }
    // totals, and grids of dates and balances ("Daily ending balance") are not transactions
    if (TOTAL.test(description) || !/[A-Za-z]/.test(description.replace(/\b[A-Za-z]{3,9}\.?\s+\d{1,2}\b/g, m => (monNo(m) ? '' : m))) || (section && /\bbalances?\b/i.test(section))) { last = null; return; }
    // without headings: the last of two or more amounts is the running balance
    if (!cols) { if (amounts.length >= 2) amounts[amounts.length - 1].col = 'balance'; for (const a of amounts) if (!a.col) a.col = 'amount'; }
    const pick = k => amounts.find(a => a.col === k) || null;
    const amount = pick('amount') || pick('in') || pick('out') || amounts.find(a => a.col !== 'balance' && a.col !== 'fee') || null; if (!amount) { last = null; return; }
    const tx = { date: ld, description, detail: '', type, amount, fee: pick('fee'), balance: pick('balance'), section, page: row.page };
    out.push(tx); last = { tx, row, descX };
  }
  return { rows: out, beginningRow, endingRow, hasHeader: !!cols };
}

/* ---------- statement period and years ---------- */
function periodOf(text) {
  const t = String(text || ''); const N = '([A-Za-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})'; let m;
  if ((m = t.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\s*(?:-|–|to|through|thru)\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})/i))) { const y = s => (s.length === 2 ? 2000 + +s : +s); return { start: iso(y(m[3]), +m[1], +m[2]), end: iso(y(m[6]), +m[4], +m[5]) }; }
  if ((m = t.match(new RegExp(N + '\\s*(?:-|–|to|through|thru)\\s*' + N, 'i'))) && monNo(m[1]) && monNo(m[4])) return { start: iso(+m[3], monNo(m[1]), +m[2]), end: iso(+m[6], monNo(m[4]), +m[5]) };
  if ((m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})\s*(?:-|–|to|through|thru)\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/i)) && monNo(m[1]) && monNo(m[3])) { const sm = monNo(m[1]), em = monNo(m[3]); return { start: iso(sm > em ? +m[5] - 1 : +m[5], sm, +m[2]), end: iso(+m[5], em, +m[4]) }; }
  const bal = [...t.matchAll(/balance on\s+([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/gi)].map(x => iso(+x[3], monNo(x[1]), +x[2])).filter(Boolean).sort();
  if (bal.length >= 2) return { start: bal[0], end: bal[bal.length - 1] };
  /* day-first ranges ("1 August 2026 to 31 August 2026") and a statement month printed on its own ("September 2026") (held-out set 2) */
  const DN = '(\\d{1,2})\\s+([A-Za-z]{3,9})\\.?,?\\s+(\\d{4})';
  if ((m = t.match(new RegExp(DN + '\\s*(?:-|–|to|through|thru)\\s*' + DN, 'i'))) && monNo(m[2]) && monNo(m[5])) return { start: iso(+m[3], monNo(m[2]), +m[1]), end: iso(+m[6], monNo(m[5]), +m[4]) };
  if ((m = t.match(/(?:closing|ending|statement)\s+date[:\s]+(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})/i))) { const end = iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
    /* a closing date with the number of days in the billing cycle gives the start too */
    const days = (t.match(/days in (?:the )?billing (?:cycle|period)[:\s]+(\d{2})\b/i) || [])[1]; const start = end && days && +days >= 20 && +days <= 35 ? new Date(Date.parse(end + 'T00:00:00Z') - (+days - 1) * 864e5).toISOString().slice(0, 10) : null; return { start, end }; }
  if ((m = t.match(/^\s*(?:statement (?:for|month)[:\s]+)?([A-Za-z]{3,9})\s+(\d{4})(?:\s{2,}|\s*$)/im)) && monNo(m[1])) { const y = +m[2], mo = monNo(m[1]); return { start: iso(y, mo, 1), end: iso(y, mo, new Date(Date.UTC(y, mo, 0)).getUTCDate()) }; }
  return { start: null, end: null };
}
// a row date without a year takes the statement's year (the year before, for a month after the closing month)
function rowDate(d, per) {
  if (d.y) return iso(d.y, d.m, d.d); const end = per && (per.end || per.start); if (!end) return null;
  let y = +end.slice(0, 4); const em = +end.slice(5, 7); if (per.start && per.start.slice(0, 4) !== end.slice(0, 4) && d.m > em) y = +per.start.slice(0, 4); else if (!per.start && d.m > em + 1) y -= 1; return iso(y, d.m, d.d);
}

module.exports = { model, money, leadDate, dateValue, field, accountLast4, accountNumbers, institution, table, periodOf, rowDate, monNo };
