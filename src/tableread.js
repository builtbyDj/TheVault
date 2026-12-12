'use strict';
// Statement reading by layout (re-engineering requirement 6). Uses src/layout.js to find the summary balances by position and
// the transaction table by its column headings, then decides each row's direction from the strongest evidence it has:
//   explicit sign on the amount (-, +, parentheses, CR/DR) > the column it sits in (money in / money out) > the running
//   balance > the section it is listed under > the row's own type word > its wording.
// The result is checked against the statement's own opening and closing balances. It is returned in the same shape as the
// other readers, and readStatement only prefers it when the older reader could not read or reconcile the document.
const L = require('./layout'); const CARD = require('./card');
const r2 = n => Math.round(n * 100) / 100;
const IN_SEC = /^(?:deposits?|credits?|additions?|deposits and (?:other )?(?:additions|credits)|money in|incoming|other credits|electronic deposits|interest (?:paid|earned)|dividends?)\b/i;
const OUT_SEC = /^(?:withdrawals?|debits?|subtractions?|checks?(?: paid)?|payments?|purchases?|card (?:transactions|purchases)|atm|fees|service charges|money out|outgoing|electronic (?:withdrawals|payments)|other (?:debits|withdrawals)|atm (?:&|and) debit card withdrawals|withdrawals and (?:other )?(?:subtractions|debits))\b/i;
const CARD_CREDIT_SEC = /^(?:payments?|credits?|refunds?|returns?)\b/i;
const CARD_CHARGE_SEC = /^(?:purchases?|charges?|fees|interest|cash advances?|transactions|new charges|other charges)\b/i;
const IN_TYPE = /^(?:received|deposit|direct deposit|refund|credit|add(?:ed)? (?:money|cash)|transfer in|interest|dividend|cash in|reversal)\b/i;
const OUT_TYPE = /^(?:sent|card|purchase|withdrawal|payment|debit|fee|transfer out|cash out|atm|bill pay|check)\b/i;
const IN_WORDS = /deposit|payroll|direct dep|salary|refund|reversal|interest paid|dividend|transfer from|xfer from|from checking|received|cashback|reimburse|tax ref|mobile dep|incoming/i;

function readLaid(text, kind) {
  const M = L.model(text); const T = L.table(M); if (!T.rows.length) return null;
  const card = kind === 'card_statement', wallet = kind === 'wallet_statement';
  let per = L.periodOf(text);
  // the summary balances, found by position
  const D = '\\s+(?:on|as of)\\s+[A-Za-z]{3,9}\\.?\\s+\\d{1,2},?\\s+\\d{4}';
  let beginning = null, ending = null; const evidence = [];
  if (card) { const p = L.field(M, /previous\s+(?:statement\s+)?balance/, 'money', { below: true }), n = L.field(M, /new\s+balance/, 'money', { below: true }) || L.field(M, /statement\s+balance/, 'money', { below: true }); if (p) { beginning = r2(-p.value.signed); evidence.push(p.text); } if (n) { ending = r2(-n.value.signed); evidence.push(n.text); } }
  else {
    const yr = (per.end || per.start || '').slice(0, 4); /* "Balance on Sep 1" without a year takes the statement's year */
    const on = L.field(M, /balance\s+on\s+([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/, 'money', { all: true }).map(f => ({ ...f, date: (f.groups[2] || yr) ? L.dateValue(`${f.groups[0]} ${f.groups[1]}, ${f.groups[2] || yr}`) : null })).filter(f => f.date).sort((a, b) => a.date.localeCompare(b.date));
    /* the summary's own words for the two balances: "Balance at start", "Balance Forward", "Balance at end" are the same fields (held-out set 2) */
    const b = L.field(M, new RegExp('(?:(?:beginning|opening|starting|previous)\\s+balance|balance\\s+(?:at\\s+start|forward|brought\\s+forward))(?:' + D + ')?'), 'money', { below: true }), e = L.field(M, new RegExp('(?:(?:ending|closing)\\s+balance|balance\\s+(?:at\\s+end|carried\\s+forward))(?:' + D + ')?'), 'money', { below: true });
    if (T.beginningRow) { beginning = T.beginningRow.value; evidence.push(T.beginningRow.text); } else if (b) { beginning = b.value.signed; evidence.push(b.text); } else if (on.length >= 2) { beginning = on[0].value.signed; evidence.push(on[0].text); }
    if (T.endingRow) { ending = T.endingRow.value; evidence.push(T.endingRow.text); } else if (e) { ending = e.value.signed; evidence.push(e.text); } else if (on.length >= 2) { ending = on[on.length - 1].value.signed; evidence.push(on[on.length - 1].text); }
    if (on.length >= 2 && !per.start) per = { start: on[0].date, end: on[on.length - 1].date };
  }
  if (!per.end) { const ds = T.rows.filter(r => r.date.y).map(r => L.rowDate(r.date, null)).filter(Boolean).sort(); if (ds.length) per = { start: ds[0], end: ds[ds.length - 1] }; }
  /* a statement listed newest first is read oldest first, so each running balance follows the one before it (held-out set 2) */
  { const ds = T.rows.map(r => L.rowDate(r.date, per)); if (ds.length >= 2 && ds.every(Boolean) && ds[0] > ds[ds.length - 1] && ds.every((d, i) => !i || d <= ds[i - 1])) T.rows.reverse(); }
  const txs = []; const methods = {}; let prev = beginning; const unread = []; const marks = T.rows.some(r => ['-', '()', 'CR'].includes(r.amount.mark));
  for (const r of T.rows) {
    const date = L.rowDate(r.date, per); if (!date) { unread.push(r.description); continue; }
    const a = r.amount; let flow = null, how = null;
    if (card) {
      let credit = null; if (a.mark === '-' || a.mark === '()' || a.mark === 'CR') { credit = true; how = 'sign'; } else if (a.mark === '+' || a.mark === 'DR') { credit = false; how = 'sign'; }
      else if (r.section && CARD_CREDIT_SEC.test(r.section)) { credit = true; how = 'section'; } else if (r.section && CARD_CHARGE_SEC.test(r.section)) { credit = false; how = 'section'; }
      else if (marks) { credit = false; how = 'document convention'; } // this statement marks its credits, so an unmarked amount is a charge
      else { credit = /payment\s*(?:-\s*)?thank you|payment received|autopay payment|^(?:online |mobile )?payment\b|^refund|^return\b|credit adjustment/i.test(r.description) && !/interest|fee/i.test(r.description); how = 'wording'; }
      const charge = credit ? -a.value : a.value; const k = CARD.kindOf(r.description, charge);
      txs.push({ date, description: r.description, detail: r.detail, amount: r2(-charge), type: k, category: ({ Payment: 'Card payment', Refund: 'Refund', Interest: 'Fees & interest', Fee: 'Fees & interest', 'Cash advance': 'Cash advance' })[k] || null, how: 'card statement' });
      methods[how] = (methods[how] || 0) + 1; continue;
    }
    const fee = r.fee && r.fee.value > 0 ? r.fee.value : 0; let sign = a.sign;
    if (sign != null) how = 'sign';
    else if (a.col === 'in' || a.col === 'out') { sign = a.col === 'in' ? 1 : -1; how = 'column'; }
    else if (r.balance && prev != null && Math.abs(Math.abs(r.balance.signed - prev + fee) - a.value) < 0.011) { sign = r.balance.signed - prev + fee >= 0 ? 1 : -1; how = 'balance'; }
    else if (r.section && IN_SEC.test(r.section)) { sign = 1; how = 'section'; } else if (r.section && OUT_SEC.test(r.section)) { sign = -1; how = 'section'; }
    else if (r.type && (IN_TYPE.test(r.type) || OUT_TYPE.test(r.type))) { sign = IN_TYPE.test(r.type) ? 1 : -1; how = 'type'; }
    else { sign = IN_WORDS.test(r.description + ' ' + (r.detail || '')) ? 1 : -1; how = 'wording'; }
    flow = r2(sign * a.value); methods[how] = (methods[how] || 0) + 1;
    const detail = [r.type, r.detail].filter(Boolean).join(' ').trim();
    txs.push({ date, description: r.description.slice(0, 120), detail, amount: flow, type: flow > 0 ? 'Deposit' : wallet ? 'Payment' : 'Purchase', how: wallet ? 'wallet statement' : how });
    if (fee) txs.push({ date, description: `Fee: ${r.description}`.slice(0, 120), detail, amount: r2(-fee), type: 'Fee', category: 'Fees & interest', how: wallet ? 'wallet statement' : 'fee column' });
    prev = r.balance ? r.balance.signed : prev == null ? null : r2(prev + flow - fee);
  }
  if (!txs.length) return null;
  // a statement that prints a running balance but no opening balance: the first row's balance before its own amount
  if (beginning == null && !card) { const f = T.rows.find(r => r.balance); if (f) { const i = T.rows.indexOf(f); const before = txs.slice(0, i + 1).reduce((s, t) => s + t.amount, 0); beginning = r2(f.balance.signed - before); evidence.push('opening balance worked out from the first running balance'); } }
  const sum = r2(txs.reduce((s, t) => s + t.amount, 0)); const computedEnding = beginning == null ? null : r2(beginning + sum);
  const reconciles = beginning == null || ending == null ? null : Math.abs(computedEnding - ending) < 0.005;
  const warnings = [];
  if (reconciles === false) warnings.push(`These ${txs.length} rows add up to ${computedEnding.toFixed(2)}, but the statement says it ended at ${ending.toFixed(2)} (off by ${r2(ending - computedEnding).toFixed(2)}). Check the direction of any row that looks wrong.`);
  if (reconciles === null) warnings.push('I could not find both the opening and the closing balance, so I could not double-check these rows.');
  if ((methods.wording || 0) > txs.length / 3) warnings.push('For some rows the direction came only from the wording. Please check them.');
  if (unread.length) warnings.push(`${unread.length} row${unread.length === 1 ? '' : 's'} had a date I could not place in the statement period and ${unread.length === 1 ? 'was' : 'were'} left out.`);
  const ds = txs.map(t => t.date).sort();
  return { format: card ? 'card' : wallet ? 'wallet' : 'statement', bank: null, period: per.start || per.end ? { start: per.start || ds[0], end: per.end || ds[ds.length - 1] } : { start: ds[0], end: ds[ds.length - 1] }, beginning, ending, computedEnding, reconciles, transactions: txs, methods, warnings, reader: 'layout', evidence, card: card ? { previous: beginning == null ? null : -beginning, newBalance: ending == null ? null : -ending } : undefined };
}
module.exports = { readLaid };
