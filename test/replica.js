'use strict';
// Synthetic "replica" statements for the re-engineering acceptance tests. They copy the LAYOUT of the documents in the
// real-world investigation (a neobank checking statement and card statements that print no recognised bank name and only a
// masked card number) with INVENTED institutions, people, merchants, account numbers and amounts. No real document or
// value is used. Every statement here reconciles: beginning + rows = ending, previous + charges - credits = new balance.
const r2 = n => Math.round(n * 100) / 100;
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mdY = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}/${d.slice(0, 4)}`;
const long = d => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(8, 10)}, ${d.slice(0, 4)}`;
const pad = (s, n) => String(s).padEnd(n);

// a checking statement in the neobank layout (rows: date, description, type, amount, net amount, settlement date; a detail line under each)
function bankStatement({ holder = 'Alex Example', start, end, beginning, rows }) {
  let bal = beginning; const lines = []; for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date))) lines.push(`${pad(mdY(r.date), 27)}${pad(r.desc, 71)}${pad(r.type, 19)}${pad(usd(r.amount), 14)}${pad(usd(r.amount), 11)}${mdY(r.date)}`, `                           ${r.detail || r.desc.toUpperCase()}`, '');
  for (const r of rows) bal = r2(bal + r.amount);
  return [`${' '.repeat(100)}Member Services`, '', holder, '200 Sample Street', 'Exampletown, ZZ 00000', '', '', 'Checking Account Statement', 'Account number', '000000000000', '', 'Statement period', `${long(start)} - ${long(end)}`, 'SYNTHETIC REPLICA - NOT A REAL STATEMENT', '', '', 'Summary',
    `Beginning balance on ${long(start)}                          ${usd(beginning)}`, `Ending balance on ${long(end)}                          ${usd(bal)}`, '', '', 'Transactions', 'TRANSACTION DATE           DESCRIPTION                                                            TYPE       AMOUNT     NET AMOUNT SETTLEMENT DATE', '', ...lines].join('\n') + '\n';
}
// a card statement: header printed by the issuer, a masked account number (no last four) unless last4 is given, numeric m/d rows
function cardStatement({ issuer, start, end, previous, rows, minDue, dueDate, apr, limit, last4 = null, holder = 'Alex Example' }) {
  const charges = rows.reduce((s, r) => s + r.amount, 0); const nb = r2(previous + charges);
  return [`${issuer}`, 'SYNTHETIC REPLICA - NOT A REAL STATEMENT', holder, last4 ? `Card ending in ${last4}` : 'Account Number: XXXX XXXX XXXX ****', `Billing period ${mdY(start)} - ${mdY(end)}`, '',
    `Previous Balance ${usd(previous)}`, `New Balance ${usd(nb)}`, `Credit Limit ${usd(limit)}`, `Minimum Payment Due ${usd(minDue)}`, `Payment Due Date ${mdY(dueDate)}`, `Purchases APR ${apr}%`, '', 'Transactions',
    ...rows.map(r => `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8, 10))}  ${r.desc}  ${r.amount < 0 ? '-' : ''}$${Math.abs(r.amount).toFixed(2)}`), ''].join('\n');
}
// the case-shaped set: 3 months of checking (biweekly pay, a negative month-end), and two cards from issuers whose names are
// not in any bank list, with masked numbers, different closing days, balances that chain, and an APR that changes
function caseSet() {
  const pay = d => ({ date: d, desc: 'Payroll Deposit - Example Services Co', type: 'Deposit', amount: 1750.5, detail: 'EXAMPLE SERVICES PAYROLL' });
  const spend = (d, desc, a) => ({ date: d, desc, type: 'Purchase', amount: -a });
  const checking = [
    bankStatement({ start: '2026-08-01', end: '2026-08-31', beginning: -42.15, rows: [pay('2026-08-05'), pay('2026-08-19'), spend('2026-08-03', 'Fresh Market', 120.4), spend('2026-08-10', 'Rent - Maple Court', 1180), spend('2026-08-12', 'Fuel Stop', 48.25), spend('2026-08-20', 'Auto Finance Payment', 410.6), spend('2026-08-25', 'Power and Light', 96.3), spend('2026-08-28', 'Phone Co', 82.1), spend('2026-08-30', 'Burger Spot', 1700)] }),
    bankStatement({ start: '2026-09-01', end: '2026-09-30', beginning: -178.8, rows: [pay('2026-09-02'), pay('2026-09-16'), pay('2026-09-30'), spend('2026-09-04', 'Fresh Market', 140), spend('2026-09-10', 'Rent - Maple Court', 1180), spend('2026-09-18', 'Auto Finance Payment', 410.6), spend('2026-09-22', 'Power and Light', 88.4), spend('2026-09-27', 'Phone Co', 82.1)] }),
    bankStatement({ start: '2026-10-01', end: '2026-10-31', beginning: 3171.6, rows: [pay('2026-10-14'), pay('2026-10-28'), spend('2026-10-02', 'Fresh Market', 160.2), spend('2026-10-10', 'Rent - Maple Court', 1180), spend('2026-10-17', 'Auto Finance Payment', 410.6), spend('2026-10-22', 'Power and Light', 101.9), spend('2026-10-26', 'Phone Co', 82.1), spend('2026-10-29', 'Electronics Hub', 4799.2)] })];
  // card A: no recognised bank name (header "Northwind Bank"), masked number, closes on the 1st, APR rises on the third statement
  const cardA = [
    cardStatement({ issuer: 'Northwind Bank', start: '2026-08-02', end: '2026-09-01', previous: 590.1, rows: [{ date: '2026-08-14', desc: 'Grocery Depot', amount: 31.45 }, { date: '2026-08-20', desc: 'Payment - Thank You', amount: -37 }, { date: '2026-09-01', desc: 'Interest Charge on Purchases', amount: 9.47 }], minDue: 37, dueDate: '2026-09-26', apr: 18.9, limit: 750 }),
    cardStatement({ issuer: 'Northwind Bank', start: '2026-09-02', end: '2026-10-01', previous: 594.02, rows: [{ date: '2026-09-12', desc: 'Streaming Plus', amount: 21.84 }, { date: '2026-09-21', desc: 'Payment - Thank You', amount: -37 }, { date: '2026-10-01', desc: 'Interest Charge on Purchases', amount: 9.67 }], minDue: 37, dueDate: '2026-10-26', apr: 18.9, limit: 750 }),
    cardStatement({ issuer: 'Northwind Bank', start: '2026-10-02', end: '2026-11-01', previous: 588.53, rows: [{ date: '2026-10-09', desc: 'Grocery Depot', amount: 25.12 }, { date: '2026-10-22', desc: 'Payment - Thank You', amount: -37 }, { date: '2026-11-01', desc: 'Interest Charge on Purchases', amount: 13.6 }], minDue: 37, dueDate: '2026-11-26', apr: 28.24, limit: 750 })];
  // card B: a secured card from another issuer (header "Lumen Credit"), masked number, closes around the 21st, past due on the last one
  const cardB = [
    cardStatement({ issuer: 'Lumen Credit', start: '2026-08-22', end: '2026-09-21', previous: 270.05, rows: [{ date: '2026-09-03', desc: 'Fuel Stop', amount: 20 }, { date: '2026-09-21', desc: 'Interest Charge on Purchases', amount: 6 }], minDue: 52, dueDate: '2026-10-16', apr: 27.49, limit: 450 }),
    cardStatement({ issuer: 'Lumen Credit', start: '2026-09-22', end: '2026-10-22', previous: 296.05, rows: [{ date: '2026-10-01', desc: 'Annual Fee', amount: 25 }, { date: '2026-10-16', desc: 'Late Fee', amount: 15 }, { date: '2026-10-22', desc: 'Interest Charge on Purchases', amount: 6.4 }, { date: '2026-10-05', desc: 'Payment - Thank You', amount: -25.8 }], minDue: 52, dueDate: '2026-11-16', apr: 27.49, limit: 450 }),
    cardStatement({ issuer: 'Lumen Credit', start: '2026-10-23', end: '2026-11-21', previous: 316.65, rows: [{ date: '2026-11-21', desc: 'Interest Charge on Purchases', amount: 7.25 }], minDue: 78, dueDate: '2026-12-16', apr: 27.49, limit: 450 })];
  return { checking, cardA, cardB };
}
module.exports = { bankStatement, cardStatement, caseSet, usd };
