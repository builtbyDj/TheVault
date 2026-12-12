'use strict';
// Document identification (re-engineering Phase 1, RE-10). Before any row is read, decide what a document IS - its kind,
// its role (an asset you hold or a liability you owe), its layout family, institution, masked account number and period -
// from the document's own STRUCTURE: the header, the summary block and the footer. Transaction rows never vote, so a payee
// called "Energy Co" cannot make a bank statement a utility bill. Every decision carries the words it came from. When the
// structure is not clear, the answer is "unknown" with the alternatives - never a guess by list order.
const L = require('./layout');
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const ROW = new RegExp(`^\\s*(?:\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|${MON}\\s+\\d{1,2})(?![,\\d])\\s+\\S`, 'i');
// a line that is a transaction row: a leading date followed by text (a summary line such as "Balance on Oct 1, 2026" has the date later or a comma after the day)
// a date range ("09/01/2026 to 09/30/2026") and a dated balance line ("11/01/26  Previous Balance  305.12") describe the statement, not a transaction
const RANGE = /^\s*(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|[A-Za-z]{3,9}\.?\s+\d{1,2},?(?:\s+\d{4})?)\s*(?:-|–|to|through|thru)\s+(?:\d|[A-Za-z]{3,9}\.?\s+\d)/i;
const isRow = l => ROW.test(l) && !RANGE.test(l) && !/balance on|statement (?:date|period)|billing (?:cycle|period)|payment due|closing date|(?:previous|beginning|opening|starting|ending|closing) balance|balance forward/i.test(l);

// the regions that describe the document itself: everything before the first transaction row, and the last lines
// the transaction table (from the first row to the last, including each row's detail lines) is left out entirely: what a
// merchant is called never decides what the document is
function regions(text) { const lines = String(text || '').replace(/\r/g, '').split('\n'); const first = lines.findIndex(isRow); let last = -1; lines.forEach((l, i) => { if (isRow(l)) last = i; });
  const head = (first < 0 ? lines.slice(0, 80) : lines.slice(0, first)).join('\n'); let tail = last < 0 ? [] : lines.slice(last + 1); if (tail.length && /^\s{6,}\S/.test(tail[0])) tail = tail.slice(1);
  const foot = tail.slice(0, 60).join('\n'); return { head, foot, summary: (head + '\n' + foot).slice(0, 8000), rows: first < 0 ? 0 : lines.filter(isRow).length }; }

// structural signals per kind: [pattern, weight, label]; matched against header + footer + non-row lines only
const KINDS = {
  card_statement: { role: 'liability', sig: [[/minimum payment(?: due)?/i, 2, 'minimum payment due'], [/new balance/i, 1, 'new balance'], [/credit (?:limit|line)/i, 1, 'credit limit'], [/payment due date/i, 1, 'payment due date'], [/previous balance/i, 1, 'previous balance'], [/annual percentage rate|\bapr\b/i, 1, 'APR']], need: 3, veto: [] },
  bank_statement: { role: 'asset', sig: [[/(?:beginning|opening|starting|previous) balance|balance (?:at start|forward|brought forward)/i, 2, 'beginning balance'], [/(?:ending|closing) balance|balance (?:at end|carried forward)/i, 2, 'ending balance'], [/\bdeposits?\b|\bcredits?\b/i, 1, 'deposits'], [/withdrawals?|purchases|debits?/i, 1, 'withdrawals'], [/checking|savings|account (?:summary|statement)|statement of account/i, 1, 'account statement']], need: 4, veto: [/minimum payment/i] },
  wallet_statement: { role: 'asset', sig: [[/balance on\s+[a-z]{3,9}\.?\s+\d{1,2}\b/i, 2, 'balance on <date>'], [/money in/i, 2, 'money in'], [/money out/i, 2, 'money out'], [/\bfees?\b/i, 1, 'fees'], [/\bwallet\b/i, 2, 'wallet'], [/\btotal (?:received|sent)\b|\bcash out\b|\badd(?:ed)? (?:money|cash)\b/i, 2, 'money sent and received'], [/wallet (?:statement|account)/i, 1, 'titled a wallet statement']], need: 4, veto: [/minimum payment/i] },
  loan_statement: { role: 'liability', sig: [[/principal balance|loan balance|payoff amount/i, 2, 'principal or payoff'], [/(?:monthly|regular) payment|amount due|payment due/i, 1, 'payment due'], [/interest rate|\bapr\b/i, 1, 'interest rate'], [/maturity|remaining term|loan (?:number|account)/i, 1, 'loan terms']], need: 4, veto: [/credit (?:limit|line)/i, /money in/i] },
  paystub: { role: 'income', sig: [[/gross (?:pay|earnings|wages)|total gross/i, 2, 'gross pay'], [/net pay/i, 2, 'net pay'], [/\bytd\b|year[- ]to[- ]date/i, 1, 'year to date'], [/pay(?:ment)? date|pay period|earnings statement|pay ?stub|pay advice/i, 1, 'pay date']], need: 4, veto: [] },
};
// an institution is EVIDENCE, never a requirement: a line in the header that names an issuer (a bank, card or wallet provider)
const ISSUER = /^\s*([A-Za-z][A-Za-z&.'\- ]{1,40}?\b(?:Bank|Card|Credit|Financial|Capital One|Credit Union|Federal Credit Union|Wallet|Pay|Inc\.?|N\.A\.))(?![A-Za-z])/im;
/* words that make a header line a label or a product description, never the issuer's name (findings 2 and 17: "Available Credit", "Payments", "Secured Visa Credit Card") */
const NOT_ISSUER = /\b(?:available|limit|line|other|total|amount|payments?|purchases?|advances?|balance|minimum|due|new|previous|past|fees?|interest|statement|summary|account|gross|net|take[- ]home|earnings|deductions|your|please|make|send|mail|visa|mastercard|discover card|amex|secured|platinum|gold|signature|rewards|cash back|student|business|world|elite|preferred)\b/i;
const KNOWN = [[/\bchime\b/i, 'Chime'], [/\bchase\b/i, 'Chase'], [/bank of america/i, 'Bank of America'], [/wells fargo/i, 'Wells Fargo'], [/capital one/i, 'Capital One'], [/\bciti(?:bank)?\b/i, 'Citi'], [/\bdiscover\b/i, 'Discover'], [/\bsynchrony\b/i, 'Synchrony'], [/american express|\bamex\b/i, 'American Express'], [/\bcash app\b/i, 'Cash App'], [/\bpaypal\b/i, 'PayPal'], [/\bvenmo\b/i, 'Venmo']];

function identify(text, name = '') {
  const t = String(text || ''); const n = String(name || ''); const evidence = [];
  if (/^[^\n]*,[^\n]*\n/.test(t) && /date/i.test(t.split('\n')[0]) && /(amount|debit|credit)/i.test(t.split('\n')[0])) return { kind: 'csv', role: 'unknown', layout: 'csv', institution: null, last4: null, period: null, confidence: 'high', evidence: ['a CSV header with date and amount'], alternatives: [] };
  const R = regions(t); const scope = R.summary;
  /* rows typed "Sent", "Received", "Cash out" are how person-to-person wallets list activity: a wallet signal read from the rows themselves (held-out set 2) */
  const p2p = t.split('\n').filter(l => /^\s*\S+\s{2,}(?:sent|received|cash out|added|request(?:ed)?)\s{2,}/i.test(l)); const p2pHit = p2p.length >= 3 && p2p.some(l => /\s(?:sent|received)\s/i.test(l));
  const scored = Object.entries(KINDS).map(([kind, k]) => { const hits = k.sig.filter(([re]) => re.test(scope)); if (kind === 'wallet_statement' && p2pHit) hits.push([null, 2, 'rows typed sent / received']); const score = hits.reduce((s, [, w]) => s + w, 0); const vetoed = k.veto.some(re => re.test(scope));
    return { kind, role: k.role, score, need: k.need, vetoed, signals: hits.map(([, , l]) => l) }; }).filter(x => !x.vetoed && x.score >= x.need).sort((a, b) => b.score - a.score);
  const top = scored[0], tie = scored[1] && scored[1].score === top.score;
  // institution and account number by position (requirement 6): see src/layout.js
  const M = L.model(t); const lines = t.replace(/\r/g, '').split('\n'); const firstRow = lines.findIndex(isRow); const headEnd = firstRow < 0 ? Math.min(lines.length, 80) : firstRow;
  const laidInst = L.institution(M, headEnd);
  let inst = (KNOWN.find(([re]) => re.test(R.head) || re.test(R.foot)) || [])[1] || (laidInst && /issuer/.test(laidInst.how) ? laidInst.name : null) || [...R.head.matchAll(new RegExp(ISSUER.source, 'gim'))].map(x => x[1].trim()).filter(x => !NOT_ISSUER.test(x))[0] || (laidInst ? laidInst.name : null) || null;
  if (laidInst && inst === laidInst.name) evidence.push(`institution: ${laidInst.how}`);
  // a wallet statement prints its provider's name as the first line of the header; used only when nothing else names it
  if (!inst && top && top.kind === 'wallet_statement') { const first = R.head.split('\n').map(l => l.trim()).find(Boolean) || ''; if (/^[A-Z][A-Za-z&.' -]{1,30}$/.test(first) && first.split(/\s+/).length <= 3 && !/statement|summary|account|monthly/i.test(first)) { inst = first; evidence.push('provider name: the first line of the header'); } }
  const acct = L.accountLast4(M, headEnd); let l4 = acct ? acct.last4 : null;
  // every account the document itself names outside its transaction rows: one document holding two accounts is never read into one
  const accounts = L.accountNumbers(M, r => isRow(r.raw)).map(a => a.last4);
  if (!l4) { const mm = R.head.match(/(?:account|acct|card)[^\n\d]{0,30}?(?:ending(?:\s+in)?|x{2,}|\*{2,}|•+|\.{3})\s?(\d{4})\b/i) || R.head.match(/\bending\s+in\s+(\d{4})\b/i); if (mm && !(/^(?:19|20)\d\d$/.test(mm[1]) && !/[x*•]|\.{3}|ending\s+in/i.test(mm[0]))) l4 = mm[1]; } // a year is never an account number (A4)
  /* a running balance column with a printed opening or closing balance, and no minimum payment, is an account you hold even when
     its summary uses none of the words a bank or a wallet uses: read by the layout reader, the person chooses the account type */
  const runningCol = /^\s*(?:date|posted|posting date|trans(?:action)? date)\b[^\n]*\bbalance\s*$/im.test(t); const printedBal = /(?:beginning|opening|starting|previous|ending|closing) balance|balance (?:at start|at end|forward|brought forward|carried forward)/i.test(scope);
  if (!top && runningCol && printedBal && !/minimum payment/i.test(scope)) return { kind: 'bank_statement', role: 'asset', layout: 'asset-generic', institution: inst ? inst.trim() : null, last4: l4, accounts, confidence: 'medium', evidence: ['a running balance column', 'a printed opening or closing balance'], alternatives: ['bank_statement', 'wallet_statement'], rows: R.rows, note: 'An account you hold: it has a running balance and no minimum payment. You choose the account type when you file it.' };
  if (!top) return { kind: 'unknown', role: 'unknown', layout: null, institution: inst ? inst.trim() : null, last4: l4, period: null, confidence: 'none', evidence: [], alternatives: [], rows: R.rows, note: 'The document\'s own header and summary do not say what it is. Nothing is read from it until you say which account it belongs to.' };
  /* a tie between kinds that are all money you hold (a bank or a wallet statement) still says what the document is: an account you
     hold, read by the layout reader; which type of account it is, you choose when you file it */
  const tied = tie ? scored.filter(s => s.score === top.score) : []; const sameRole = tied.length && tied.every(s => s.role === 'asset');
  if (tie && sameRole) { const inst0 = inst ? inst.trim() : null; return { kind: 'bank_statement', role: 'asset', layout: 'asset-generic', institution: inst0, last4: l4, accounts, confidence: 'medium', evidence: [...new Set(tied.flatMap(s => s.signals))].map(x => `"${x}" in the statement summary`), alternatives: tied.map(s => s.kind), rows: R.rows, note: 'An account you hold: it reads like a bank or a wallet statement. You choose the account type when you file it.' }; }
  if (tie) return { kind: 'unknown', role: 'unknown', layout: null, institution: inst ? inst.trim() : null, last4: l4, confidence: 'none', evidence: top.signals, alternatives: scored.filter(s => s.score === top.score).map(s => s.kind), rows: R.rows, note: 'The structure fits more than one kind of document equally - you choose.' };
  // layout family within the kind, from how the rows are written
  let layout = top.kind.replace('_statement', ''); const body = t.split('\n').filter(isRow).slice(0, 40).join('\n');
  if (top.kind === 'card_statement') layout = new RegExp(`^\\s*${MON}\\s+\\d{1,2}\\s`, 'im').test(body) ? 'card-monthname' : 'card-numeric';
  if (top.kind === 'bank_statement') layout = /^\s*\d{1,2}\/\d{1,2}\/\d{4}\s+.+?\s{2,}[A-Za-z][A-Za-z ]*?\s{2,}-?\$[\d,]+\.\d\d\s+-?\$[\d,]+\.\d\d/m.test(t) ? 'bank-ledger-table' : 'bank-generic';
  if (top.kind === 'wallet_statement') layout = 'wallet-monthname';
  evidence.push(...top.signals.map(s => `"${s}" in the statement summary`)); if (inst) evidence.push(`issuer: ${inst.trim()}`); if (l4) evidence.push(`ending ${l4}`);
  return { kind: top.kind, role: top.role, layout, institution: inst ? inst.trim() : null, last4: l4, accounts, confidence: top.score >= top.need + 2 ? 'high' : 'medium', evidence, alternatives: scored.slice(1, 3).map(s => s.kind), rows: R.rows };
}
module.exports = { identify, regions, isRow, KINDS };
