const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs');
const ST = require('../src/statement'); const CSV = require('../src/csv');
const pad = (s, n) => String(s).padEnd(n);
const sum = a => Math.round(a.reduce((s, t) => s + t.amount, 0) * 100) / 100;

// Style A: sections, MM/DD without year, statement crosses a year boundary (Chase-like layout, made-up data)
const A = `SAMPLE NATIONAL BANK
Account Number: 000000000
December 15, 2025 through January 14, 2026

CHECKING SUMMARY
Beginning Balance                              $1,000.00
Deposits and Additions                         $2,400.00
Electronic Withdrawals                          -$1,312.40
Ending Balance                                 $2,087.60

DEPOSITS AND ADDITIONS
DATE        DESCRIPTION                                          AMOUNT
12/31       Payroll Acme Corp PPD ID: 0000000                  1,200.00
01/14       Payroll Acme Corp PPD ID: 0000000                  1,200.00
Total Deposits and Additions                                    $2,400.00

ELECTRONIC WITHDRAWALS
DATE        DESCRIPTION                                          AMOUNT
12/16       Maple Court Apts Web Pmt                           1,050.00
12/20       Card Purchase Kroger #120 Springfield                  87.40
            Springfield IL
01/03       Netflix.Com                                            15.49
01/05       Zelle Payment To Sam                                  159.51
Total Electronic Withdrawals                                    $1,312.40
`;
// Style B: one table with Deposits / Withdrawals / Balance columns (layout text)
const rowB = (d, desc, dep, wd, bal) => pad(d, 12) + pad(desc, 44) + (dep ? dep : '').padStart(12) + (wd ? wd : '').padStart(14) + (bal ? bal : '').padStart(14);
const B = ['Example Credit Union', 'Statement Period 03/01/2026 - 03/31/2026', 'Beginning balance on 3/1   $500.00', 'Ending balance on 3/31   $1,236.75', '',
  pad('Date', 12) + pad('Description', 44) + 'Deposits/Credits'.padStart(12) + 'Withdrawals/Debits'.padStart(20) + 'Balance'.padStart(10),
  rowB('03/02/2026', 'Direct Deposit Employer', '1,500.00', '', '2,000.00'), rowB('03/05/2026', 'Electric Co Autopay', '', '120.25', '1,879.75'),
  rowB('03/09/2026', 'Grocery Mart #44', '', '63.00', '1,816.75'), rowB('03/20/2026', 'Refund Online Store', '20.00', '', '1,836.75'), rowB('03/28/2026', 'Rent Payment Landlord LLC', '', '600.00', '1,236.75')].join('\n');
// Style C: signed amounts + running balance, ISO dates, no section headings
const C = `Online Bank   Opening balance 250.00
2026-04-01  Coffee Shop                 -4.50     245.50
2026-04-02  Paycheck ACME               900.00    1,145.50
2026-04-03  Phone Bill                  (65.00)   1,080.50
Closing balance 1,080.50`;
// Style D: month-name dates, amounts with CR/DR, no balances
const D = `Statement period Jan 1, 2026 to Jan 31, 2026
Jan 3   POS PURCHASE GAS STATION 12      42.10 DR
Jan 9   MOBILE DEPOSIT                   300.00 CR
Jan 12  ATM WITHDRAWAL                   60.00 DR`;

test('style A: sections decide direction, years cross Dec->Jan, continuation lines kept, reconciles', () => {
  const r = ST.readStatement(A); assert.equal(r.format, 'statement'); assert.equal(r.bank, 'SAMPLE NATIONAL BANK'); /* the header names the bank; it is read from the header, not from a list of known banks (requirement 1) */
  assert.equal(r.transactions.length, 6); assert.equal(r.reconciles, true, r.warnings.join(' '));
  assert.equal(r.transactions[0].date, '2025-12-31'); assert.equal(r.transactions[1].date, '2026-01-14'); assert.equal(r.transactions[2].amount, -1050);
  assert.ok(r.transactions.find(t => /Kroger/.test(t.description)).detail.includes('Springfield IL'));
});
test('style B: column headings place deposits vs withdrawals; running balance confirms', () => {
  const r = ST.readStatement(B); assert.equal(r.transactions.length, 5); assert.equal(r.reconciles, true, r.warnings.join(' '));
  assert.deepEqual(r.transactions.map(t => t.amount), [1500, -120.25, -63, 20, -600]); assert.equal(r.period.start, '2026-03-01');
});
test('style C: explicit signs and parentheses, ISO dates', () => {
  const r = ST.readStatement(C); assert.deepEqual(r.transactions.map(t => t.amount), [-4.5, 900, -65]); assert.equal(r.reconciles, true);
});
test('style D: month names + DR/CR, no balances -> honest "could not double-check"', () => {
  const r = ST.readStatement(D); assert.deepEqual(r.transactions.map(t => [t.date, t.amount]), [['2026-01-03', -42.1], ['2026-01-09', 300], ['2026-01-12', -60]]);
  assert.equal(r.reconciles, null); assert.ok(r.warnings.some(w => /could not double-check/.test(w)));
});
test('a wrong reading is reported, not hidden', () => {
  const r = ST.readStatement(A.replace('Ending Balance                                 $2,087.60', 'Ending Balance                                 $2,000.00')); assert.equal(r.reconciles, false); assert.ok(r.warnings[0].includes('off by'));
});
test('Chime statements still use the exact Chime parser', () => {
  const r = ST.readStatement(fs.readFileSync(__dirname + '/../fixtures/March.txt', 'utf8')); assert.equal(r.format, 'chime'); assert.equal(r.reconciles, true);
});
test('CSV: header below account info, month-name and d-Mon-yy dates, CR/DR, flip for card exports, manual map', () => {
  const t = 'Account: 0000\nExported 2026-05-01\nTransaction Date,Details,Withdrawal Amount,Deposit Amount\n"May 2, 2026",Corner Store,12.50,\n3-May-26,Paycheck,,800.00\n';
  const r = ST.readStatement(t); assert.equal(r.format, 'csv'); assert.deepEqual(r.transactions.map(x => [x.date, x.amount]), [['2026-05-02', -12.5], ['2026-05-03', 800]]);
  const card = 'Date,Description,Amount\n05/04/2026,Amazon,25.99\n05/06/2026,Payment Thank You,-100.00\n';
  assert.deepEqual(CSV.parseCsv(card, { flip: true }).transactions.map(x => x.amount), [-25.99, 100]);
  const odd = 'When,What,How much\n2026-05-01,Bakery,-5.00\n'; assert.ok(CSV.parseCsv(odd).error); assert.equal(CSV.parseCsv(odd, { date: 0, desc: 1, amount: 2 }).transactions.length, 1);
  assert.equal(CSV.toNum('45.10 DR'), -45.1); assert.equal(CSV.toNum('45.10 CR'), 45.1);
});
