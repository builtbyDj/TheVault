'use strict';
/* Synthetic customers for the system tests (system corrective plan, Phases A-H). Every person, institution, merchant and
   amount here is invented. Each customer is a list of documents (the text a browser's pdf.js reading would send) plus the facts
   the documents were drawn from, so expected values are worked out from these lists, never from the app's own code.

   The customers differ on purpose: complete and incomplete records, cards waiting to be filed, P2P transfers to the person's
   own wallet, debts with no statements, overdrafts, stray rows dated before a statement period, and a person with no debt. */
const pad = (s, n) => String(s).padEnd(n); const lp = (s, n) => String(s).padStart(n);
const m2 = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const r2 = n => Math.round(n * 100) / 100;

/* a checking statement laid out in fixed columns, the way the reader receives a bank PDF's text */
function checking({ bank, last4, owner, start, end, open, rows }) {
  let bal = open, wd = 0, dp = 0; const lines = [];
  for (const [d, desc, amt] of rows) { bal = r2(bal + amt); if (amt < 0) wd += -amt; else dp += amt;
    lines.push(pad(d, 12) + pad(desc, 63) + lp(amt < 0 ? m2(-amt) : '', 12) + lp(amt > 0 ? m2(amt) : '', 21) + lp(m2(bal), 22)); }
  return { text: [bank, lp(`Statement Period ${start} through ${end}`, 98), 'Checking Account', lp(`Account Number ******${last4}`, 100), owner,
    pad('', 64) + `Beginning Balance  $${m2(open)}   Total Withdrawals   $${m2(r2(wd))}`, pad('', 64) + `Total Deposits     $${m2(r2(dp))}   Ending Balance      $${m2(bal)}`,
    pad('Date', 12) + pad('Description', 63) + 'Withdrawals          Deposits               Balance', ...lines, `${bank} is a fictional institution created for testing.`].join('\n') + '\n', closing: bal };
}
const mmdd = (mm, d) => `${mm}/${String(d).padStart(2, '0')}`;

/* Customer 1: moves most of each paycheck to a wallet in their own name, pays three cards and a car loan from checking, starts
   overdrawn, and has four card statements in three layouts that wait for an account (the partial state of the real-world test). */
function p2pCardsWaiting() {
  const owner = 'Jordan Q. Tester', months = [['08', '08/01/2026', '08/31/2026'], ['09', '09/01/2026', '09/30/2026'], ['10', '10/01/2026', '10/31/2026']];
  const payDays = { '08': [7, 21], '09': [4, 18], '10': [2, 16, 30] }; let open = -40; const docs = [];
  for (const [mm, s, e] of months) {
    const rows = [];
    if (mm === '08') rows.push(['07/31', 'MAPLEWOOD BURGERS 221', -23.10], ['07/31', 'QUICKFRY CHICKEN', -8.71]);
    for (const p of payDays[mm]) rows.push([mmdd(mm, p), 'ALDERWOOD HEALTH PAYROLL DIR DEP', 1814.81], [mmdd(mm, p), 'PEERPAY*JORDAN TESTER', -1150.00]);
    rows.push([mmdd(mm, 3), 'MERIDIAN AUTO CREDIT DIRECT DEBIT', -584.13], [mmdd(mm, 5), 'SUNBELT INSURANCE PREMIUM', -204.18], [mmdd(mm, 6), 'LEADBANK SELFLEND PMT', -26.00], [mmdd(mm, 9), 'NORTHSTAR BANK CARD PAYMENT', -37.00],
      [mmdd(mm, 11), 'COPPERLINE CARD ONLINE PMT', -40.00], [mmdd(mm, 12), 'VALLEY POWER CO', -(110 + Number(mm))], [mmdd(mm, 14), 'GREENLEAF MARKET 114', -61.40], [mmdd(mm, 15), 'MAPLEWOOD BURGERS 221', -20.68],
      [mmdd(mm, 17), 'RIVERBEND FUEL 9', -38.20], [mmdd(mm, 22), 'STREAMCO SUBSCRIPTION', -11.99], [mmdd(mm, 25), 'GREENLEAF MARKET 114', -55.10]);
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    const c = checking({ bank: 'NORTHWIND MOBILE BANKING', last4: '0471', owner, start: s, end: e, open, rows }); docs.push({ name: `checking-2026-${mm}.pdf`, text: c.text }); open = c.closing;
  }
  const cardA = (ps, pe, prev, pay, pur, fee, due) => { const nb = r2(prev - pay + pur + fee); return ['Available Credit                                  Payment Due Date ' + due, 'NORTHSTAR BANK', 'Platinum Visa  Account ending in 5031', `Billing Period: ${ps} - ${pe}`,
    `Previous Balance  $${m2(prev)}`, `Payments  -$${m2(pay)}`, `Purchases  +$${m2(pur)}`, `Fees and Interest  +$${m2(fee)}`, `New Balance  $${m2(nb)}`, 'Minimum Payment Due  $37.00', 'Credit Limit  $750.00',
    'Transactions', `${ps.slice(0, 5)}   PAYMENT THANK YOU   -$${m2(pay)}`, `${ps.slice(0, 3)}12   STREAMCO SUBSCRIPTION   $${m2(pur)}`, `${pe.slice(0, 5)}   LATE FEE   $${m2(fee)}`].join('\n') + '\n'; };
  docs.push({ name: 'card-a-2026-09.pdf', text: cardA('08/02/2026', '09/01/2026', 700.00, 37.00, 21.84, 25.00, '09/26/2026') }, { name: 'card-a-2026-10.pdf', text: cardA('09/02/2026', '10/01/2026', 709.84, 37.00, 21.84, 29.85, '10/26/2026') });
  docs.push({ name: 'card-b-2026-09.pdf', text: ['Payments', 'Statement Period: Aug 23 - Sep 21, 2026', 'Secured Visa Credit Card   Account ending in 9421', 'Payments', 'Previous Balance $330.00', 'New Balance $338.10', 'Minimum Payment Due $78.00', 'Payment Due Date 10/16/2026',
    'Date   Description   Amount', 'Sep 21  MONTHLY FEE  $8.10'].join('\n') + '\n' });
  docs.push({ name: 'card-c-2026-09.pdf', text: ['COPPERLINE', 'Account ending in 3135      Aug 21, 2026 - Sep 19, 2026', 'Payment Information', 'New Balance        Minimum Payment Due        Payment Due Date', '$549.70            $25.00                     Oct 14, 2026',
    'Account Summary', 'Previous Balance    Payments    Other Credits    Transactions    Fees Charged    Interest Charged    New Balance', '$551.36             -$40.00     $0.00            $0.00           +$25.00         +$13.34             =$549.70', 'Credit Limit $600.00',
    'Transactions', 'Trans Date    Post Date    Description               Amount', 'Sep 3         Sep 3        PAYMENT - THANK YOU       -$40.00', 'Sep 19        Sep 19       PAST DUE FEE              $25.00', 'Sep 19        Sep 19       INTEREST CHARGE:PURCHASES $13.34'].join('\n') + '\n' });
  return { key: 'p2p-cards-waiting', today: '2026-11-04', owner, docs, fileCards: false,
    facts: { months: ['2026-08', '2026-09', '2026-10'], paycheck: 1814.81, payFrequency: 'biweekly', ownWalletPayee: 'PEERPAY*JORDAN TESTER', lenderPayees: ['MERIDIAN AUTO CREDIT DIRECT DEBIT', 'LEADBANK SELFLEND PMT', 'NORTHSTAR BANK CARD PAYMENT', 'COPPERLINE CARD ONLINE PMT'], cardsWaiting: 4, hasDebt: true } };
}

/* Customer 2: one checking account, paid twice a month, no cards or loans anywhere, rent and utilities, no overdraft */
function noDebtSaver() {
  const owner = 'Avery N. Sample'; let open = 2410.55; const docs = [];
  for (const [mm, s, e] of [['08', '08/01/2026', '08/31/2026'], ['09', '09/01/2026', '09/30/2026'], ['10', '10/01/2026', '10/31/2026']]) {
    const rows = [[mmdd(mm, 1), 'HARBORVIEW LOFTS RENT', -1100.00], [mmdd(mm, 15), 'CEDARLINE SCHOOLS PAYROLL', 1702.44], [mmdd(mm, 30), 'CEDARLINE SCHOOLS PAYROLL', 1702.44], [mmdd(mm, 8), 'BRIGHTWAVE INTERNET', -65.00],
      [mmdd(mm, 10), 'METRO WATER AND POWER', -(88 + Number(mm) / 2)], [mmdd(mm, 12), 'GREENLEAF MARKET 114', -142.30], [mmdd(mm, 19), 'GREENLEAF MARKET 114', -98.75], [mmdd(mm, 21), 'RIVERBEND FUEL 9', -41.00], [mmdd(mm, 26), 'CORNER BOOKS', -24.99]];
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    const c = checking({ bank: 'LAKESHORE COMMUNITY BANK', last4: '2208', owner, start: s, end: e, open, rows }); docs.push({ name: `lakeshore-2026-${mm}.pdf`, text: c.text }); open = c.closing;
  }
  return { key: 'no-debt-saver', today: '2026-11-04', owner, docs, fileCards: true, facts: { months: ['2026-08', '2026-09', '2026-10'], paycheck: 1702.44, payFrequency: 'semimonthly', hasDebt: false } };
}

/* Customer 3: pays a lender every month from checking but has uploaded no statement for it (a debt with no records) */
function debtNoStatements() {
  const owner = 'Riley T. Example'; let open = 312.10; const docs = [];
  for (const [mm, s, e] of [['09', '09/01/2026', '09/30/2026'], ['10', '10/01/2026', '10/31/2026']]) {
    const payDays = mm === '09' ? [4, 18] : [2, 16, 30];
    const rows = [...payDays.map(d => [mmdd(mm, d), 'FOXGLOVE LOGISTICS DIRECT DEP', 1288.00]), [mmdd(mm, 4), 'BIRCHWOOD STUDENT LOAN PMT', -212.40],
      [mmdd(mm, 5), 'PINE COURT APARTMENTS', -950.00], [mmdd(mm, 9), 'GREENLEAF MARKET 114', -120.00], [mmdd(mm, 20), 'RIVERBEND FUEL 9', -35.00], [mmdd(mm, 23), 'TALLGRASS PHONE CO', -55.00]];
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    const c = checking({ bank: 'SUMMITPOINT CREDIT UNION', last4: '7781', owner, start: s, end: e, open, rows }); docs.push({ name: `summitpoint-2026-${mm}.pdf`, text: c.text }); open = c.closing;
  }
  return { key: 'debt-no-statements', today: '2026-11-04', owner, docs, fileCards: true, facts: { months: ['2026-09', '2026-10'], hasDebt: true, lenderPayees: ['BIRCHWOOD STUDENT LOAN PMT'] } };
}

const ALL = () => [p2pCardsWaiting(), noDebtSaver(), debtNoStatements()];
module.exports = { ALL, p2pCardsWaiting, noDebtSaver, debtNoStatements, checking };
