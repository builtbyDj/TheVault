'use strict';
// Requirement 2 and 6: the readers are tested on the text the production PDF reader (web/pdf.js) produced from real PDF files
// (test/pdfcorpus: rendered by Chromium, read by pdf.js inside the built app; the texts are kept under reengineering/evidence).
// Expected values come from the data used to draw each page, never from reading it back. Run `node test/pdfcorpus/run.js`
// (and `--set=heldout`, `--set=heldout2`, `--set=household`, `--set=variants`) to re-render the PDFs and refresh these texts.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const { corpus } = require('./pdfcorpus/corpus'); const { heldout } = require('./pdfcorpus/heldout'); const { heldout2 } = require('./pdfcorpus/heldout2'); const { household } = require('./pdfcorpus/household'); const { variants } = require('./pdfcorpus/variants'); const { score } = require('./pdfcorpus/score');
const ST = require('../src/statement'); const L = require('../src/layout'); const ID = require('../src/identify'); const AC = require('../src/accounts'); const X = require('../src/extract');
const EV = path.join(__dirname, '..', 'reengineering', 'evidence');
const withText = (docs, dir) => docs.map(d => ({ ...d, text: fs.readFileSync(path.join(EV, dir, d.name.replace(/\.pdf$/, '.txt')), 'utf8') }));

for (const [set, docs, dir] of [['corpus', corpus, 'pdfcorpus'], ['held-out', heldout, 'pdfcorpus-heldout'], ['second held-out', heldout2, 'pdfcorpus-heldout2'], ['household', household, 'pdfcorpus-household'], ['reader layout variants', variants, 'pdfcorpus-variants']]) {
  test(`PDF-L1 ${set}: every document read from its pdf.js text matches the values used to draw it`, async () => {
    const rows = await score(withText(docs(), dir));
    for (const r of rows) for (const c of r.checks || []) assert.ok(c.good, `${r.doc}: ${c.label}: got ${JSON.stringify(c.got)}, want ${JSON.stringify(c.want)}`);
    assert.equal(rows.length, docs().length);
  });
}

test('PDF-L2 a label takes its value by position: same cell, same row, or the cell under it; leader dots are skipped', () => {
  const M = L.model(['  New Balance                 Minimum Payment Due', '  $1,308.19                   $40.00', 'Previous Balance          $980.10        Credit Limit     $1,500.00', 'Pay Date: 10/16/2026', 'New Balance ............ $718.09'].join('\n'));
  assert.equal(L.field(M, /minimum\s+payment\s+due/, 'money', { below: true }).value.value, 40);
  assert.equal(L.field(M, /previous\s+balance/, 'money').value.value, 980.10);
  assert.equal(L.field(M, /credit\s+limit/, 'money').value.value, 1500);
  assert.equal(L.field(M, /pay\s+date/, 'date').value, '2026-10-16');
  const nb = L.field(M, /new\s+balance/, 'money', { below: true, all: true }).map(f => f.value.value); assert.deepEqual(nb, [1308.19, 718.09]);
  // a sentence that mentions a label is not the label
  const S = L.model('If we do not receive your minimum payment by the date listed above, you may pay a late fee of up to $41.00.');
  assert.equal(L.field(S, /minimum\s+payment/, 'money'), null);
});

test('PDF-L3 amounts: explicit signs, parentheses, CR/DR and typographic minus signs; a cell with words is not an amount', () => {
  const v = s => { const m = L.money(s); return m ? m.signed : null; };
  assert.equal(v('-$1,150.00'), -1150); assert.equal(v('+ $60.00'), 60); assert.equal(v('- $42.17'), -42.17); assert.equal(v('(12.00)'), -12); assert.equal(v('$35.00 CR'), 35); assert.equal(L.money('$35.00 CR').mark, 'CR');
  assert.equal(v('−$213.17'), -213.17); assert.equal(v('– $5.00'), -5); assert.equal(v('60.00 DR'), -60); assert.equal(v('1,920.00'), 1920); assert.equal(v('Entry is $5.00'), null);
});

test('PDF-L4 (A4) a year, a date or a phone number is never an account number; masked and full numbers are', () => {
  const l4 = t => { const r = L.accountLast4(L.model(t)); return r ? r.last4 : null; };
  assert.equal(l4('Account number: •••• •••• 7314'), '7314'); assert.equal(l4('Account Number: 0004 5512 6609'), '6609'); assert.equal(l4('Member Number ******2207'), '2207'); assert.equal(l4('Card account ending in 5590'), '5590'); assert.equal(l4('REGULAR SAVINGS   Account ******3301'), '3301');
  assert.equal(l4('Account summary for October 2026'), null); assert.equal(l4('Account Number 2026'), null); assert.equal(l4('Account Number 10/31/2026'), null); assert.equal(l4('Customer service 1-800-555-0142'), null);
  assert.equal(ID.identify('Some Bank\nChecking Account Statement for the period ending 2026-10-31\nBeginning balance $10.00\nEnding balance $10.00\n').last4, null);
  assert.equal(AC.detectAccount('Some Bank\nChecking account statement for the period ending 2026-10-31\n', 'Statement_2026-10.pdf', {}).last4, null);
  assert.equal(AC.detectAccount('x', 'card_x4821.pdf', {}).last4, '4821');
});

test('PDF-L5 (B5) one document naming two accounts is never read into one account', () => {
  const text = fs.readFileSync(path.join(EV, 'pdfcorpus-heldout', 'cu-two-accounts.txt'), 'utf8'); const r = ST.readStatement(text);
  assert.deepEqual(r.multipleAccounts, ['3301', '3302']); assert.equal(r.transactions.length, 0); assert.match(r.warnings[0], /holds 2 accounts/);
  // the same account named again on a later page is still one account
  const one = 'Granite Peak Community Bank\nAccount # XXXXXX1180\nOpening Balance   10.00\nClosing Balance   5.00\nDate   Description   Debits   Credits   Balance\n03/02   COFFEE   5.00      5.00\n\fGranite Peak Community Bank   Account # XXXXXX1180\n';
  assert.deepEqual(ID.identify(one).accounts, ['1180']);
});

test('PDF-L6 institutions come from the document header, not a list of known banks; unknown stays unknown', () => {
  const inst = t => ID.identify(t).institution;
  const body = '\nAccount summary\nBeginning balance   $1.00\nEnding balance   $1.00\nDeposits  $0.00\nWithdrawals  $0.00\n';
  assert.equal(inst('NORTHWIND BANK\nPlatinum Rewards Card' + body), 'NORTHWIND BANK'); assert.equal(inst('Riverbend Savings Bank, N.A.' + body), 'Riverbend Savings Bank, N.A.');
  assert.equal(inst('Alex Q. Example\n12 Quarry Lane' + body), null); // a person's name is not an institution
});

test('PDF-L7 a card statement that marks its credits reads every unmarked amount as a charge, even "AUTOPAY" merchants', async () => {
  const text = fs.readFileSync(path.join(EV, 'pdfcorpus-heldout', 'orchard-card.txt'), 'utf8'); const r = ST.readStatement(text);
  const mobile = r.transactions.filter(t => /BRIGHTWAVE MOBILE AUTOPAY/.test(t.description)); assert.ok(mobile.length >= 1); for (const t of mobile) assert.ok(t.amount < 0, 'a merchant autopay is a charge');
  assert.equal(r.reconciles, true);
  const ex = await X.extractDocument(text, {}); assert.equal(ex.fields.balance.value, 1308.19); assert.match(ex.fields.balance.how || '', /layout/);
});
