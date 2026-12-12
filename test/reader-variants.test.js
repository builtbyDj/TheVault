'use strict';
/* Phase B, generalisation of the statement readers. Fifteen synthetic layouts (five wallet, five card, five bank account)
   written for this test, each in fixed columns the way the production PDF reader writes a page. They differ in where the
   balances sit (same line, a summary table, the next line), how money in and out is shown (signs, separate columns,
   CR marks, parentheses), how rows are grouped (sections, newest first, wrapped descriptions) and how the period is printed
   (a range, a closing date with the days in the cycle). Every one must read with the printed period, reconcile, and give
   back exactly the rows that were written. None of these layouts is a customer's document. */
const test = require('node:test'); const assert = require('node:assert/strict');
const ST = require('../src/statement'); const Lw = require('./system/layouts');

const SETS = [
  ['wallet', Lw.walletTruth(), Lw.WALLET, r => r[3]],
  ['card', Lw.cardTruth(), Lw.CARD, r => -r[2]],
  ['bank', Lw.bankTruth(), Lw.BANK, r => r[2]],
];

for (const [kind, T, B, signed] of SETS) {
  test(`B-V ${kind}: ${Object.keys(B).length} layouts read the same truth`, () => {
    assert.ok(Object.keys(B).length >= 5, 'at least five layouts for each kind');
    for (const [name, make] of Object.entries(B)) {
      const r = ST.readStatement(make(T));
      const label = `${kind} ${name}`;
      assert.ok(r.period, `${label}: a period is read`);
      assert.equal(r.period.start, T.start, `${label}: period start`);
      assert.equal(r.period.end, T.end, `${label}: period end`);
      assert.equal(r.reconciles, true, `${label}: the rows add up to the printed balances`);
      const got = (r.transactions || []).filter(x => x.type !== 'Fee' || kind === 'card').map(x => x.amount).sort((a, b) => a - b);
      const want = T.rows.map(signed).sort((a, b) => a - b);
      assert.deepEqual(got, want, `${label}: every written row, and nothing else`);
      if (kind === 'card') { assert.equal(r.identity.kind, 'card_statement', `${label}: read as a card`); assert.equal(r.identity.last4, T.last4, `${label}: last four`); }
      else assert.notEqual(r.identity.kind, 'card_statement', `${label}: an account you hold is never read as a debt`);
    }
  });
}
