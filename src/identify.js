'use strict';
// Document identification (re-engineering Phase 1, RE-10). Before any row is read, decide what a document IS - its kind,
// its role (an asset you hold or a liability you owe), its layout family, institution, masked account number and period -
// from the document's own STRUCTURE: the header, the summary block and the footer. Transaction rows never vote, so a payee
// called "Energy Co" cannot make a bank statement a utility bill. Every decision carries the words it came from. When the
// structure is not clear, the answer is "unknown" with the alternatives - never a guess by list order.
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const ROW = new RegExp(`^\\s*(?:\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}|${MON}\\s+\\d{1,2})(?![,\\d])\\s+\\S`, 'i');
// a line that is a transaction row: a leading date followed by text (a summary line such as "Balance on Oct 1, 2026" has the date later or a comma after the day)
const isRow = l => ROW.test(l) && !/balance on|statement (?:date|period)|billing (?:cycle|period)|payment due|closing date/i.test(l);

// the regions that describe the document itself: everything before the first transaction row, and the last lines
// the transaction table (from the first row to the last, including each row's detail lines) is left out entirely: what a
// merchant is called never decides what the document is
function regions(text) { const lines = String(text || '').replace(/\r/g, '').split('\n'); const first = lines.findIndex(isRow); let last = -1; lines.forEach((l, i) => { if (isRow(l)) last = i; });
  const head = (first < 0 ? lines.slice(0, 80) : lines.slice(0, first)).join('\n'); let tail = last < 0 ? [] : lines.slice(last + 1); if (tail.length && /^\s{6,}\S/.test(tail[0])) tail = tail.slice(1);
  const foot = tail.slice(0, 60).join('\n'); return { head, foot, summary: (head + '\n' + foot).slice(0, 8000), rows: first < 0 ? 0 : lines.filter(isRow).length }; }

// structural signals per kind: [pattern, weight, label]; matched against header + footer + non-row lines only
const KINDS = {
  card_statement: { role: 'liability', sig: [[/minimum payment(?: due)?/i, 2, 'minimum payment due'], [/new balance/i, 1, 'new balance'], [/credit (?:limit|line)/i, 1, 'credit limit'], [/payment due date/i, 1, 'payment due date'], [/previous balance/i, 1, 'previous balance'], [/annual percentage rate|\bapr\b/i, 1, 'APR']], need: 3, veto: [] },
  bank_statement: { role: 'asset', sig: [[/(?:beginning|opening|starting) balance/i, 2, 'beginning balance'], [/(?:ending|closing) balance/i, 2, 'ending balance'], [/\bdeposits?\b|\bcredits?\b/i, 1, 'deposits'], [/withdrawals?|purchases|debits?/i, 1, 'withdrawals'], [/checking|savings|account (?:summary|statement)/i, 1, 'account statement']], need: 4, veto: [/minimum payment/i] },
  wallet_statement: { role: 'asset', sig: [[/balance on\s+[a-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}/i, 2, 'balance on <date>'], [/money in/i, 2, 'money in'], [/money out/i, 2, 'money out'], [/\bfees?\b/i, 1, 'fees']], need: 5, veto: [/minimum payment/i] },
  loan_statement: { role: 'liability', sig: [[/principal balance|loan balance|payoff amount/i, 2, 'principal or payoff'], [/(?:monthly|regular) payment|amount due|payment due/i, 1, 'payment due'], [/interest rate|\bapr\b/i, 1, 'interest rate'], [/maturity|remaining term|loan (?:number|account)/i, 1, 'loan terms']], need: 4, veto: [/credit (?:limit|line)/i, /money in/i] },
  paystub: { role: 'income', sig: [[/gross (?:pay|earnings)/i, 2, 'gross pay'], [/net pay/i, 2, 'net pay'], [/\bytd\b|year[- ]to[- ]date/i, 1, 'year to date'], [/pay (?:date|period)|earnings statement|pay ?stub/i, 1, 'pay date']], need: 4, veto: [] },
};
// an institution is EVIDENCE, never a requirement: a line in the header that names an issuer (a bank, card or wallet provider)
const ISSUER = /^\s*([A-Z][A-Za-z&.'\- ]{1,40}?(?:Bank|Card|Credit|Financial|Capital One|Credit Union|Federal Credit Union|Wallet|Pay|Inc\.?|N\.A\.))\b/m;
const KNOWN = [[/\bchime\b/i, 'Chime'], [/\bchase\b/i, 'Chase'], [/bank of america/i, 'Bank of America'], [/wells fargo/i, 'Wells Fargo'], [/capital one/i, 'Capital One'], [/\bciti(?:bank)?\b/i, 'Citi'], [/\bdiscover\b/i, 'Discover'], [/\bsynchrony\b/i, 'Synchrony'], [/american express|\bamex\b/i, 'American Express'], [/\bcash app\b/i, 'Cash App'], [/\bpaypal\b/i, 'PayPal'], [/\bvenmo\b/i, 'Venmo']];

function identify(text, name = '') {
  const t = String(text || ''); const n = String(name || ''); const evidence = [];
  if (/^[^\n]*,[^\n]*\n/.test(t) && /date/i.test(t.split('\n')[0]) && /(amount|debit|credit)/i.test(t.split('\n')[0])) return { kind: 'csv', role: 'unknown', layout: 'csv', institution: null, last4: null, period: null, confidence: 'high', evidence: ['a CSV header with date and amount'], alternatives: [] };
  const R = regions(t); const scope = R.summary;
  const scored = Object.entries(KINDS).map(([kind, k]) => { const hits = k.sig.filter(([re]) => re.test(scope)); const score = hits.reduce((s, [, w]) => s + w, 0); const vetoed = k.veto.some(re => re.test(scope));
    return { kind, role: k.role, score, need: k.need, vetoed, signals: hits.map(([, , l]) => l) }; }).filter(x => !x.vetoed && x.score >= x.need).sort((a, b) => b.score - a.score);
  const top = scored[0], tie = scored[1] && scored[1].score === top.score;
  let inst = (KNOWN.find(([re]) => re.test(R.head) || re.test(R.foot)) || [])[1] || (R.head.match(ISSUER) || [])[1] || null;
  // a wallet statement prints its provider's name as the first line of the header; used only when nothing else names it
  if (!inst && top && top.kind === 'wallet_statement') { const first = R.head.split('\n').map(l => l.trim()).find(Boolean) || ''; if (/^[A-Z][A-Za-z&.' -]{1,30}$/.test(first) && first.split(/\s+/).length <= 3 && !/statement|summary|account|monthly/i.test(first)) { inst = first; evidence.push('provider name: the first line of the header'); } }
  const l4 = (R.head.match(/(?:account|acct|card)[^\n\d]{0,30}?(?:ending(?:\s+in)?|x{2,}|\*{2,}|•+|\.{3})\s?(\d{4})\b/i) || R.head.match(/\bending\s+in\s+(\d{4})\b/i) || [])[1] || null;
  if (!top) return { kind: 'unknown', role: 'unknown', layout: null, institution: inst ? inst.trim() : null, last4: l4, period: null, confidence: 'none', evidence: [], alternatives: [], rows: R.rows, note: 'The document\'s own header and summary do not say what it is. Nothing is read from it until you say which account it belongs to.' };
  if (tie) return { kind: 'unknown', role: 'unknown', layout: null, institution: inst ? inst.trim() : null, last4: l4, confidence: 'none', evidence: top.signals, alternatives: scored.filter(s => s.score === top.score).map(s => s.kind), rows: R.rows, note: 'The structure fits more than one kind of document equally - you choose.' };
  // layout family within the kind, from how the rows are written
  let layout = top.kind.replace('_statement', ''); const body = t.split('\n').filter(isRow).slice(0, 40).join('\n');
  if (top.kind === 'card_statement') layout = new RegExp(`^\\s*${MON}\\s+\\d{1,2}\\s`, 'im').test(body) ? 'card-monthname' : 'card-numeric';
  if (top.kind === 'bank_statement') layout = /^\s*\d{1,2}\/\d{1,2}\/\d{4}\s+.+?\s{2,}[A-Za-z][A-Za-z ]*?\s{2,}-?\$[\d,]+\.\d\d\s+-?\$[\d,]+\.\d\d/m.test(t) ? 'bank-ledger-table' : 'bank-generic';
  if (top.kind === 'wallet_statement') layout = 'wallet-monthname';
  evidence.push(...top.signals.map(s => `"${s}" in the statement summary`)); if (inst) evidence.push(`issuer: ${inst.trim()}`); if (l4) evidence.push(`ending ${l4}`);
  return { kind: top.kind, role: top.role, layout, institution: inst ? inst.trim() : null, last4: l4, confidence: top.score >= top.need + 2 ? 'high' : 'medium', evidence, alternatives: scored.slice(1, 3).map(s => s.kind), rows: R.rows };
}
module.exports = { identify, regions, isRow, KINDS };
