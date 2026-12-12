'use strict';
// Credit-card statements as a ledger. A card account's rows use the same sign as every other account:
// money spent or owed (purchases, fees, interest, cash advances) is negative; payments and credits are positive.
// So the account balance is minus what you owe: previous -500, purchase -100, payment +200 -> -400 (you owe $400).
// Purchases are spending. Fees and interest are a cost of borrowing (their own category). A cash advance is borrowed
// cash, not spending. A payment is money moving from checking to the card - it reduces the debt and is never spending.
const L = require('./layout');
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const MONEY = '(-?[ \\t]?\\(?\\$?[ \\t]?-?[\\d,]+\\.\\d{2}\\)?-?)'; /* never across a line break */
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 }; const monNo = s => MON[String(s).toLowerCase().replace(/\.$/, '').slice(0, 4)] || MON[String(s).toLowerCase().slice(0, 3)];
const toNum = s => { const raw = String(s).trim(); const neg = /^-|-$|^\(.*\)$/.test(raw) || /^\$?\s?-/.test(raw.replace(/^\(/, '')); const v = Number(raw.replace(/[()$,\s-]/g, '')); return neg ? -v : v; };
const grabMoney = (text, re) => { const m = text.match(re); return m ? toNum(m[1]) : null; };
function iso(m, d, y) { if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function kindOf(desc, chargeAmount) {
  const d = desc.toLowerCase();
  if (chargeAmount < 0) return /payment|thank you|autopay|pymt|pmt/.test(d) ? 'Payment' : 'Refund';
  if (/interest charge|finance charge|interest on|purchase interest|cash advance interest/.test(d)) return 'Interest';
  if (/\bfee\b|late fee|annual fee|returned payment|foreign transaction/.test(d)) return 'Fee';
  if (/cash advance|\batm\b|cash withdrawal/.test(d)) return 'Cash advance';
  return 'Purchase';
}
const CAT = { Payment: 'Card payment', Refund: 'Refund', Interest: 'Fees & interest', Fee: 'Fees & interest', 'Cash advance': 'Cash advance' };

/** Returns null when this is not a card statement with transaction rows; otherwise the same shape readStatement returns. */
function parseCard(text) {
  const t = String(text || '');
  if (!(/minimum payment/i.test(t) && /new balance|previous balance|credit limit|payment due date/i.test(t))) return null;
  /* a balance is read next to its label, or under it when the summary is a table (labels on one row, values below: finding 15) */
  const M = L.model(t); const under = re => { const f = L.field(M, re, 'money', { below: true }); return f ? f.value.signed : null; };
  let previous = grabMoney(t, new RegExp('previous (?:statement )?balance[^\\d$(\\-\\n]{0,25}' + MONEY, 'i')); if (previous == null) previous = under(/previous (?:statement )?balance|balance last statement|beginning balance/);
  let newBal = grabMoney(t, new RegExp('new balance[^\\d$(\\-\\n]{0,25}' + MONEY, 'i')); if (newBal == null) newBal = under(/new balance|statement balance|ending balance/);
  // statement dates: "closing date 10/31/2026" or a period "09/18/2026 - 10/17/2026"
  let end = null, start = null, periodBasis = 'printed'; const yr = y => (String(y).length === 2 ? 2000 + Number(y) : Number(y));
  let m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*(?:-|to|through)\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); // a period "09/18/26 - 10/17/26" wins
  if (m) { start = iso(+m[1], +m[2], yr(m[3])); end = iso(+m[4], +m[5], yr(m[6])); }
  else if ((m = t.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\s*(?:-|–|to|through)\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/)) && monNo(m[1]) && monNo(m[4])) { start = iso(monNo(m[1]), +m[2], +m[3]); end = iso(monNo(m[4]), +m[5], +m[6]); } // a period written with month names: "Sep 20, 2026 - Oct 20, 2026"
  else if ((m = t.match(/(?:statement\s+)?closing date[:\s]*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i))) end = iso(+m[1], +m[2], yr(m[3]));
  if (!start || !end) { const per = L.periodOf(t); if (per.start && per.end) { start = per.start; end = per.end; } else if (!end && per.end) end = per.end; }
  const endY = end ? Number(end.slice(0, 4)) : new Date().getUTCFullYear(), endM = end ? Number(end.slice(5, 7)) : 12;
  const txs = []; const lineRe = new RegExp('^\\s*(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\s+(?:\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?\\s+)?(.+?)\\s+' + MONEY + '\\s*$');
  // rows written with numeric dates ("9/14") or month names ("Sep 14  Sep 15  Description  $12.34", credits as "- $40.00")
  const monRe = new RegExp('^\\s*([A-Za-z]{3,9})\\.?\\s+(\\d{1,2})\\s+(?:[A-Za-z]{3,9}\\.?\\s+\\d{1,2}\\s+)?(.+?)\\s+' + MONEY + '\\s*$');
  for (const line of t.split(/\r?\n/)) {
    let x = line.match(lineRe); if (!x) { const y2 = line.match(monRe); if (y2 && monNo(y2[1])) x = [y2[0], String(monNo(y2[1])), y2[2], null, y2[3], y2[4]]; } if (!x) continue; const desc = x[4].replace(/\s{2,}/g, ' ').trim(); if (/previous balance|new balance|minimum payment|credit limit|total|balance subject|payment due date|past due amount|billing cycle/i.test(desc)) continue;
    const mo = +x[1], dd = +x[2]; const y = x[3] ? yr(x[3]) : (mo > endM ? endY - 1 : endY); const date = iso(mo, dd, y); if (!date) continue;
    const charge = toNum(x[5]); if (!Number.isFinite(charge) || charge === 0) continue; const kind = kindOf(desc, charge);
    txs.push({ date, description: desc, amount: r2(-charge), type: kind, category: CAT[kind] || null, how: 'card statement' });
  }
  if (!txs.length) return null;
  const beginning = previous == null ? null : r2(-previous), ending = newBal == null ? null : r2(-newBal);
  const computedEnding = beginning == null ? null : r2(beginning + txs.reduce((s, x) => s + x.amount, 0));
  const reconciles = beginning == null || ending == null ? null : Math.abs(computedEnding - ending) < 0.005;
  const warnings = []; if (reconciles === false) warnings.push(`Previous balance + charges - payments = ${-computedEnding}, but the statement says the new balance is ${-ending}. Check the rows.`);
  if (reconciles === null) warnings.push('I could not find both the previous and the new balance, so I could not double-check this card statement.');
  const ds = txs.map(x => x.date).sort();
  if (!start || !end) { periodBasis = 'rows'; warnings.push(`The statement period is not printed in a form I know, so the period shown is the first and last row date (${start || ds[0]} to ${end || ds[ds.length - 1]}).`); }
  return { format: 'card', bank: null, periodBasis, period: { start: start || ds[0], end: end || ds[ds.length - 1] }, beginning, ending, computedEnding, reconciles, transactions: txs, warnings, card: { previous, newBalance: newBal } };
}
module.exports = { parseCard, kindOf };
