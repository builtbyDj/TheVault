'use strict';
// Real-world validation scenarios (2026-12-05): extra statements drawn with the household's own layouts (test/pdfcorpus/household.js),
// so they are read by the production PDF reader like any customer statement. Every name and amount is invented.
//   sc-checking-2026-10-15_2026-11-14.pdf  the household's checking account over a period that overlaps both its October and
//                                          November statements (a mid-cycle statement, or a second download of the same weeks)
//   sc-b-checking-2026-09.pdf / -11.pdf    a second household ("B") whose October statement is missing; September holds a
//                                          refund, a reversed charge and an expense reimbursement; November ends overdrawn
// expectedB() works B's figures out by hand from the same lists, never by calling the app.
const HH = require('./household');
const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
const OVERLAP = { start: '2026-10-15', end: '2026-11-14' };
/* B: the household's checking rows for September and November, plus these */
const B_EXTRA = { 9: [{ date: '2026-09-10', desc: 'OFFICE DEPOT SUPPLIES 0193', amount: -86.50, kind: 'flex', pair: 'reimb' }, { date: '2026-09-12', desc: 'HARBOR GOODS #12', amount: -64.00, kind: 'flex', pair: 'refund' }, { date: '2026-09-14', desc: 'PRONTO FUEL 2290', amount: -40.00, kind: 'flex', pair: 'reversal' },
  { date: '2026-09-15', desc: 'REVERSAL PRONTO FUEL 2290', amount: 40.00, kind: 'reversal' }, { date: '2026-09-19', desc: 'HARBOR GOODS REFUND', amount: 64.00, kind: 'refund' }, { date: '2026-09-22', desc: 'ALDER RIDGE EXPENSE REIMBURSEMENT', amount: 86.50, kind: 'reimbursement' }],
  11: [{ date: '2026-11-27', desc: 'GEARWORKS TRANSMISSION REPAIR', amount: -4200.00, kind: 'flex' }] };
function ledgerB() { const { chk } = HH.ledgers(); const all = [...chk, ...B_EXTRA[9], ...B_EXTRA[11]].sort((a, b) => a.date.localeCompare(b.date) || (b.amount > 0) - (a.amount > 0)); return all; }
function scenarios() {
  const { chk } = HH.ledgers(); const docs = [];
  const before = chk.filter(t => t.date < OVERLAP.start); const open = r2(HH.CHECKING_OPEN + sum(before.map(t => t.amount)));
  docs.push(HH.checkingDoc(2026, 10, chk.filter(t => t.date >= OVERLAP.start && t.date <= OVERLAP.end), open, { ...OVERLAP, name: 'sc-checking-2026-10-15_2026-11-14.pdf' }));
  const B = ledgerB(); const sep = B.filter(t => t.date.startsWith('2026-09')), nov = B.filter(t => t.date.startsWith('2026-11'));
  const openNov = r2(HH.CHECKING_OPEN + sum(B.filter(t => t.date < '2026-11-01').map(t => t.amount)));
  docs.push(HH.checkingDoc(2026, 9, sep, HH.CHECKING_OPEN, { name: 'sc-b-checking-2026-09.pdf' }), HH.checkingDoc(2026, 11, nov, openNov, { name: 'sc-b-checking-2026-11.pdf' }));
  return docs.map(d => ({ ...d, html: HH.html(d.pages) }));
}
/* B, by hand. Refunds, reversals and the reimbursement are money back for a purchase: never income, and they cancel the
   purchase they return. Flexible spending is checking money out other than transfers, card payments and bills. */
function expectedB() {
  const B = ledgerB(); const sep = B.filter(t => t.date.startsWith('2026-09')), nov = B.filter(t => t.date.startsWith('2026-11'));
  const nov0 = r2(HH.CHECKING_OPEN + sum(B.filter(t => t.date < '2026-11-01').map(t => t.amount)));
  const flex = rows => r2(-sum(rows.filter(t => t.kind === 'flex').map(t => t.amount)) - sum(rows.filter(t => ['refund', 'reversal', 'reimbursement'].includes(t.kind)).map(t => t.amount)));
  const pays = B.filter(t => t.kind === 'pay' && (t.date.startsWith('2026-09') || t.date.startsWith('2026-11')));
  return { closingSep: r2(HH.CHECKING_OPEN + sum(sep.map(t => t.amount))), openingNov: nov0, closingNov: r2(nov0 + sum(nov.map(t => t.amount))), rows: sep.length + nov.length, flexSep: flex(sep), flexNov: flex(nov),
    paychecks: pays.length, incomeMonthly: r2(sum(pays.map(t => t.amount)) / pays.length * 26 / 12), gap: { from: '2026-10-01', to: '2026-11-01' }, monthsCovered: ['2026-09', '2026-11'] };
}
module.exports = { scenarios, expectedB, OVERLAP, ledgerB };
