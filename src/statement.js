'use strict';
// Reads bank statements from ANY bank (text from pdftotext -layout, pdf.js, OCR or copy/paste).
// Order of evidence for each line's sign: explicit sign (-, (), DR/CR) > running-balance change > column
// heading position > section heading (Deposits / Withdrawals) > wording. The result is checked against the
// statement's own beginning and ending balances; if it does not reconcile, the person is told and can fix
// individual rows before anything is saved. Nothing is invented: lines without a readable date and amount are skipped.
const { parseStatement } = require('./parse');
const CSV = require('./csv'); const TR = require('./tableread'); const CARD = require('./card'); const ID = require('./identify'); const WALLET = require('./wallet');
const r2 = n => Math.round(n * 100) / 100;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MONEY = /(?<![\w.])(\(?-?\$?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?|\(?-?\$?\s?\d+\.\d{2}\)?)(\s?(?:CR|DR|-)(?![\w]))?/g;
const money = tok => { const neg = /^\(|^-|\)$|-$|DR$/i.test(tok.trim()) || /-\$/.test(tok); const n = Number(tok.replace(/[^0-9.]/g, '')); return { value: n, neg, cr: /CR$/i.test(tok.trim()), explicit: neg || /CR$/i.test(tok.trim()) }; };
const BANKS = [[/\bchase\b/i, 'Chase'], [/\bbank of america\b/i, 'Bank of America'], [/\bwells fargo\b/i, 'Wells Fargo'], [/\bcapital one\b/i, 'Capital One'], [/\bcitibank\b/i, 'Citi'], [/\bu\.?s\.? bank\b/i, 'U.S. Bank'], [/\bpnc\b/i, 'PNC'], [/\btd bank\b/i, 'TD Bank'], [/\btruist\b/i, 'Truist'], [/\bnavy federal\b/i, 'Navy Federal'], [/\bfifth third\b/i, 'Fifth Third'], [/\bally bank\b/i, 'Ally'], [/\bvaro\b/i, 'Varo'], [/\bsofi\b/i, 'SoFi'], [/\bhuntington\b/i, 'Huntington'], [/\bregions bank\b/i, 'Regions'], [/\bcredit union\b/i, 'Credit union'], [/\bcash app\b/i, 'Cash App'], [/\bpaypal\b/i, 'PayPal']];

function period(text) {
  const D = '(\\d{1,2})[/-](\\d{1,2})[/-](\\d{2,4})'; const N = '([A-Za-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})';
  const y4 = y => (y.length === 2 ? 2000 + Number(y) : Number(y));
  let m = text.match(new RegExp(D + '\\s*(?:-|–|to|through|thru)\\s*' + D, 'i'));
  if (m) return { start: iso(y4(m[3]), +m[1], +m[2]), end: iso(y4(m[6]), +m[4], +m[5]) };
  m = text.match(new RegExp(N + '\\s*(?:-|–|to|through|thru)\\s*' + N, 'i'));
  if (m && MON[m[1].slice(0, 3).toLowerCase()] && MON[m[4].slice(0, 3).toLowerCase()]) return { start: iso(+m[3], MON[m[1].slice(0, 3).toLowerCase()], +m[2]), end: iso(+m[6], MON[m[4].slice(0, 3).toLowerCase()], +m[5]) };
  m = text.match(/(?:closing|ending|statement)\s+date[:\s]+(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/i); if (m) return { start: null, end: iso(y4(m[3]), +m[1], +m[2]) };
  const any = [...text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)].map(x => iso(+x[3], +x[1], +x[2])).filter(Boolean).sort();
  return any.length ? { start: any[0], end: any[any.length - 1] } : { start: null, end: null };
}
function iso(y, mo, d) { if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y > 1990 && y < 2100)) return null; return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function balances(text) {
  const grab = re => { const m = text.match(re); return m ? (money(m[1]).neg ? -1 : 1) * money(m[1]).value : null; };
  const AMT = '(\\(?-?\\$?\\s?[\\d,]+\\.\\d{2}\\)?(?:\\s?(?:CR|DR|-))?)';
  return { beginning: grab(new RegExp('(?:beginning|opening|previous|starting)\\s+balance[^\\n]{0,40}?' + AMT, 'i')), ending: grab(new RegExp('(?:ending|closing|new)\\s+balance[^\\n]{0,40}?' + AMT, 'i')) };
}
// date token at the start of a line -> {date, rest}
function leadDate(line, per) {
  const s = line.replace(/^\s+/, ''); let m;
  const fixYear = (mo, d) => { const end = per.end || per.start; if (!end) return null; let y = Number(end.slice(0, 4)); if (per.start && per.start.slice(0, 4) !== end.slice(0, 4) && mo > Number(end.slice(5, 7))) y = Number(per.start.slice(0, 4)); else if (!per.start && mo > Number(end.slice(5, 7)) + 1) y -= 1; return iso(y, mo, d); };
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})\b\s*(.*)$/))) return { date: iso(+m[1], +m[2], +m[3]), rest: m[4] };
  if ((m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b\s*(.*)$/))) return { date: iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]), rest: m[4] };
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\b(?!\/)\s*(.*)$/))) return { date: fixYear(+m[1], +m[2]), rest: m[3] };
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b\s*(.*)$/)) && MON[m[1].slice(0, 3).toLowerCase()] && m[1].length <= 9) { const mo = MON[m[1].slice(0, 3).toLowerCase()]; return { date: m[3] ? iso(+m[3], mo, +m[2]) : fixYear(mo, +m[2]), rest: m[4] }; }
  return null;
}
const SKIP = /\b(beginning|opening|ending|closing|previous|new|daily|average|ledger|available)\s+(ledger\s+)?balance|^\s*total\b|balance\s+forward|subtotal|statement period|page \d+ of|^\s*(date|trans(action)? date|posting date)\b/i;
const IN_SEC = /^(deposits?|credits?|additions?|deposits and (other )?(additions|credits)|money in|incoming|other credits|electronic deposits|interest (paid|earned))\b/i;
const OUT_SEC = /^(withdrawals?|debits?|subtractions?|checks?( paid)?|payments?|purchases?|card (transactions|purchases)|atm|fees|service charges|money out|outgoing|electronic (withdrawals|payments)|other (debits|withdrawals)|atm (&|and) debit card withdrawals|withdrawals and (other )?(subtractions|debits))\b/i;
const IN_WORDS = /deposit|payroll|direct dep|salary|refund|reversal|interest paid|transfer from|xfer from|zelle from|received|credit\b|cashback|reimburse|tax ref|mobile dep|incoming/i;

function columnsFrom(line) {
  const cols = []; const L = line.toLowerCase(); const add = (re, kind) => { const m = re.exec(L); if (m) cols.push({ kind, pos: m.index + m[0].length }); };
  add(/deposits?|credits?|additions|money in/, 'in'); add(/withdrawals?|debits?|subtractions|payments|charges|money out/, 'out'); add(/balance/, 'bal'); add(/\bamount\b/, 'amt');
  return cols.length >= 2 ? cols : null;
}

function parseGeneric(text) {
  const per = period(text), bal = balances(text); const lines = String(text).replace(/\r/g, '').split('\n');
  const txs = []; let section = null, cols = null, prevBal = bal.beginning, pending = null; const methods = {};
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\f/g, ''); const t = raw.trim(); if (!t) continue;
    const ld = leadDate(raw, per);
    if (!ld) {
      const c = columnsFrom(raw); if (c && /date/i.test(raw)) { cols = c; continue; }
      const toks = [...t.matchAll(MONEY)];
      if (t.length < 70 && !toks.length) { if (IN_SEC.test(t)) section = 'in'; else if (OUT_SEC.test(t)) section = 'out'; }
      if (!toks.length && txs.length && t.length < 90 && !SKIP.test(t) && !/^(page|account|member|customer)/i.test(t)) { const last = txs[txs.length - 1]; if (last._line === i - 1 || last._cont === i - 1) { last.detail = (last.detail ? last.detail + ' ' : '') + t; last._cont = i; } }
      if (pending && toks.length) { const merged = pending.raw + '   ' + raw.trim(); pending = null; handle(merged, i, leadDate(merged, per)); }
      continue;
    }
    if (SKIP.test(ld.rest)) continue;
    if (!ld.date) continue;
    if (![...ld.rest.matchAll(MONEY)].length) { pending = { raw, i }; continue; }
    pending = null; handle(raw, i, ld);
  }
  function handle(raw, i, ld) {
    let rest = ld.rest.replace(/^\d{1,2}\/\d{1,2}(\/\d{2,4})?\s+/, ''); // posting date + transaction date
    const toks = [...rest.matchAll(MONEY)]; if (!toks.length) return;
    const desc = rest.slice(0, toks[0].index).replace(/\s{2,}/g, '  ').trim(); if (!desc || SKIP.test(desc)) return;
    const base = raw.length - rest.length; // column positions are measured on the raw line
    let amtTok = toks[0], balTok = null, how = 'wording', sign = null;
    if (toks.length >= 2) { balTok = toks[toks.length - 1]; amtTok = toks[toks.length - 2]; }
    if (cols) { // place each token in its nearest column
      const place = tk => { const end = base + tk.index + tk[0].length; return cols.reduce((b, c) => (Math.abs(c.pos - end) < Math.abs(b.pos - end) ? c : b)).kind; };
      const kinds = toks.map(place); const bi = kinds.lastIndexOf('bal'); const ai = kinds.findIndex(k => k === 'in' || k === 'out' || k === 'amt');
      if (ai >= 0) { amtTok = toks[ai]; balTok = bi > ai ? toks[bi] : null; if (kinds[ai] === 'in') { sign = 1; how = 'column'; } else if (kinds[ai] === 'out') { sign = -1; how = 'column'; } }
      else if (toks.length === 1) { balTok = null; }
    }
    const a = money(amtTok[0] + (amtTok[2] || '')); const b = balTok ? money(balTok[0] + (balTok[2] || '')) : null; const bv = b ? (b.neg ? -b.value : b.value) : null;
    if (a.explicit) { sign = a.neg ? -1 : 1; how = 'sign'; }
    else if (bv != null && prevBal != null && Math.abs(Math.abs(bv - prevBal) - a.value) < 0.011) { sign = bv - prevBal >= 0 ? 1 : -1; how = 'balance'; }
    else if (sign == null && section) { sign = section === 'in' ? 1 : -1; how = 'section'; }
    else if (sign == null) { sign = IN_WORDS.test(desc) ? 1 : -1; how = 'wording'; }
    if (bv != null) prevBal = bv; else if (prevBal != null) prevBal = r2(prevBal + sign * a.value);
    methods[how] = (methods[how] || 0) + 1;
    txs.push({ date: ld.date, description: desc.slice(0, 120), type: sign > 0 ? 'Deposit' : 'Purchase', amount: r2(sign * a.value), detail: '', how, _line: i });
  }
  for (const t of txs) { delete t._line; delete t._cont; }
  const sum = r2(txs.reduce((s, t) => s + t.amount, 0)); const computedEnding = bal.beginning != null ? r2(bal.beginning + sum) : null;
  const reconciles = bal.beginning != null && bal.ending != null ? Math.abs(computedEnding - bal.ending) < 0.011 : null;
  const bank = (BANKS.find(([re]) => re.test(text.slice(0, 600))) || [])[1] || null;
  const warnings = [];
  if (reconciles === false) warnings.push(`These ${txs.length} lines add up to ${computedEnding}, but the statement says the ending balance is ${bal.ending} (off by ${r2(bal.ending - computedEnding)}). Check the money-in / money-out direction of any row that looks wrong, or a line I could not read.`);
  if (reconciles === null) warnings.push('I could not find both a beginning and an ending balance, so I could not double-check these totals. Spot-check a few rows.');
  if ((methods.wording || 0) > txs.length / 3) warnings.push('For some rows I guessed money in vs out from the wording. Please check the direction of each row.');
  return { format: 'statement', bank, period: per, beginning: bal.beginning, ending: bal.ending, computedEnding, reconciles, transactions: txs, methods, warnings };
}

// One entry point for every text source. Returns transactions or tells the caller it is something else.
// the statement's own period, from its "Beginning balance on <date>" and "Ending balance on <date>" lines (null when it does not print them)
function balancePeriod(text) { const d = re => { const m = String(text || '').match(re); if (!m) return null; const mo = MON[m[1].slice(0, 3).toLowerCase()]; return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}` : null; };
  const start = d(/Beginning balance on ([A-Za-z]+)\.? (\d{1,2}), (\d{4})/i), end = d(/Ending balance on ([A-Za-z]+)\.? (\d{1,2}), (\d{4})/i); return start && end ? { start, end } : null; }
// Identification first (re-engineering Phase 1, RE-10): the document's own structure chooses the reader. A card statement is never
// read by a bank reader (or the reverse), and a wallet statement has its own. Unknown documents fall back to the readers in a
// fixed order as before - but a reader's output is only used for the role its layout belongs to.
function readStatement(text, opts = {}) {
  const id = ID.identify(text, opts.name); const withId = r => ({ ...r, identity: id });
  if (id.accounts && id.accounts.length > 1 && ['bank_statement', 'wallet_statement', 'card_statement'].includes(id.kind)) return withId({ format: 'statement', bank: id.institution || null, period: null, beginning: null, ending: null, computedEnding: null, reconciles: null, transactions: [], multipleAccounts: id.accounts, warnings: [`This document holds ${id.accounts.length} accounts (ending ${id.accounts.join(' and ')}). Reading one document into several accounts is not supported yet, so nothing was read from it and nothing was merged into one account. Add each account's own statement, or enter them by hand.`] });
  // the layout reader (src/tableread.js) is used when the older reader for this kind could not read or reconcile the document
  let laidMemo; const laid = () => { if (laidMemo !== undefined) return laidMemo; laidMemo = null; if (['card_statement', 'wallet_statement', 'bank_statement'].includes(id.kind)) { try { laidMemo = TR.readLaid(text, id.kind); } catch (e) { laidMemo = null; } } return laidMemo; };
  const better = old => { if (old && old.transactions && old.transactions.length && old.reconciles === true) return old; const n = laid(); if (!n || !n.transactions.length) return old; if (n.reconciles === true || !old || !old.transactions || !old.transactions.length) return n; return old; };
  if (id.kind === 'card_statement') { const card = better(CARD.parseCard(text)); if (card && card.transactions.length) return withId({ ...card, bank: card.bank || id.institution || null }); const g = parseGeneric(text); return withId({ ...g, transactions: [], warnings: ['This is a card statement, but its rows are in a layout I cannot read yet. Nothing was read from it - you can review its balance and terms, or add the account by hand.'] }); }
  if (id.kind === 'wallet_statement') { const w = better(WALLET.parseWallet(text)); if (w && w.reconciles) return withId({ ...w, bank: id.institution || null }); return withId({ format: 'wallet', bank: id.institution || null, period: w ? w.period : null, beginning: w ? w.beginning : null, ending: w ? w.ending : null, computedEnding: w ? w.computedEnding : null, reconciles: false, transactions: [], warnings: w ? w.warnings : ['This is a wallet statement, but its rows are in a layout I cannot read yet. Nothing was read from it.'] }); }
  const chime = parseStatement(text);
  // the bank-ledger layout reader; the institution comes from the header, or from the layout family when the header names none
  /* the older ledger reader is kept only when it reconciles, or when the layout reader cannot do better (F-67) */
  if (chime.transactions.length && !chime.reconciles && id.kind === 'bank_statement') { const n = laid(); if (n && n.reconciles === true) return withId({ ...n, bank: id.institution || null }); }
  if (chime.transactions.length) return withId({ format: 'chime', bank: id.institution || null, institutionBasis: id.institution ? 'header' : 'not printed', period: balancePeriod(text), beginning: chime.beginning, ending: chime.ending, computedEnding: chime.computedEnding, reconciles: chime.reconciles, transactions: chime.transactions, warnings: chime.reconciles ? [] : ['This statement did not reconcile to its own totals. Check the rows.'] });
  if (id.kind === 'bank_statement') { const n = laid(); if (n && n.reconciles === true) return withId({ ...n, bank: id.institution || null }); }
  if (id.kind !== 'bank_statement') { const card = CARD.parseCard(text); if (card) return withId(card); } // a card layout the identification could not confirm
  if (CSV.looksLikeCsv(text) || opts.isCsv || CSV.looksTabular(text)) { const c = CSV.parseCsv(text, opts.csvMap); if (c.pending) c.error = [c.error, `${c.pending} pending row${c.pending === 1 ? ' was' : 's were'} kept apart as pending holds - they count against the cash you can spend now and are replaced when they post.`].filter(Boolean).join(' '); return withId({ format: 'csv', bank: null, period: null, beginning: null, ending: null, computedEnding: null, reconciles: null, transactions: c.transactions, skipped: c.skipped, pendingRows: c.pendingRows || [], csv: { headers: c.headers, map: c.map }, warnings: [c.error, 'CSV exports have no statement totals, so I could not double-check them against a balance. Spot-check a few rows.'].filter(Boolean) }); }
  const g = parseGeneric(text); if (id.kind === 'bank_statement') { const pick = better(g); return withId({ ...pick, bank: pick.bank || id.institution || null }); }
  return withId(g);
}
module.exports = { readStatement, parseGeneric, period, balances, leadDate };
