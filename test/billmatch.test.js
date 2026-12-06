'use strict';
// F-85 bill matching (owner-approved correction 2026-12-05). Ten bills a person could plausibly enter, against one synthetic
// September checking statement (reengineering/evidence/pdfcorpus-scenarios/sc-b-checking-2026-09.txt). Expected values are worked
// out by hand from the statement's rows, never by calling the app:
//   - a bill named as its payee is counted as that payee's payments (controls)
//   - a payee that shares only some words with a bill, or one of two payees that both match, is NOT counted and is asked about
//   - an answer is kept: yes counts that payee as the bill from then on, no keeps it as spending and stops any match to that bill
//   - the amount rule (F-70, F-81) is unchanged, and each payment it takes is listed for confirmation
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const TODAY = '2026-12-04';
test.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY + 'T15:00:00Z') });
const D = require('../src/db'); const { createApp } = require('../src/server'); const BM = require('../src/billmatch');
const NAME = 'sc-b-checking-2026-09.pdf'; const TEXT = fs.readFileSync(path.join(__dirname, '..', 'reengineering', 'evidence', 'pdfcorpus-scenarios', NAME.replace(/\.pdf$/, '.txt')), 'utf8');
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const fresh = async () => { const c = call((await call()('/api/signup', 'POST', { name: 'Bills ' + (++n), password: 'bills-pass-123' })).j.token); await c('/api/upload', 'POST', { name: NAME, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + NAME).toString('base64'), text: TEXT }); return c; };
const pic = async c => (await c('/api/picture')).j;
const near = (a, b) => a != null && Math.abs(a - b) < 0.005;
/* the September withdrawals, from the statement (hand list) */
const GROCERIES = 84.12 + 76.40 + 91.08 + 68.75; /* GREENLEAF MARKET x4 = 320.35 */
let BASE;
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; BASE = (await pic(await fresh())).spending; });
test.after(() => srv.close());
const withBill = async bill => { const c = await fresh(); const r = await c('/api/bills', 'POST', bill); const id = r.j.id ?? r.j.bill?.id ?? (await c('/api/state')).j.bills.find(b => b.name === bill.name).id; return { c, id, p: await pic(c) }; };
const qs = p => p.questions.filter(q => /^billmatch:/.test(q.id));
const unmatched = p => p.spending.moneyBack.notMatched.map(t => t.description);

test('F-85 controls: a bill named as its payee counts exactly that payee', async () => {
  let { p } = await withBill({ name: 'City Power and Water', amount: 92.18, due_day: 23 }); assert.ok(near(BASE.flexibleMonthly - p.spending.flexibleMonthly, 92.18)); assert.equal(qs(p).length, 0);
  ({ p } = await withBill({ name: 'Netwave Internet', amount: 64.99, due_day: 12 })); assert.ok(near(BASE.flexibleMonthly - p.spending.flexibleMonthly, 64.99)); assert.equal(qs(p).length, 0);
  ({ p } = await withBill({ name: 'Rent', amount: 1240, due_day: 1 })); assert.ok(near(BASE.flexibleMonthly - p.spending.flexibleMonthly, 1240), 'OAKHAVEN PROPERTY MGMT RENT names the bill in full');
});

test('F-85 one shared word never takes a payment: it is asked instead, and spending is unchanged', async () => {
  for (const [bill, payees] of [[{ name: 'Market Street Parking', amount: 45, due_day: 1 }, ['GREENLEAF MARKET']], [{ name: 'Harbor Electric', amount: 110, due_day: 15 }, ['HARBOR GOODS']], [{ name: 'Home Insurance', amount: 80, due_day: 14 }, ['GUARDPOINT AUTO INSURANCE']],
    [{ name: 'Pronto Gym', amount: 41, due_day: 7 }, ['PRONTO FUEL']], [{ name: 'Water Softener Rental', amount: 41.5, due_day: 7 }, ['CITY POWER AND WATER']], [{ name: 'Depot Self Storage', amount: 60, due_day: 10 }, ['HOMEWARE DEPOT', 'OFFICE DEPOT']]]) {
    const { p } = await withBill(bill);
    assert.ok(near(p.spending.flexibleMonthly, BASE.flexibleMonthly), `${bill.name}: spending unchanged (${p.spending.flexibleMonthly} vs ${BASE.flexibleMonthly})`);
    assert.deepEqual(unmatched(p), unmatched({ spending: BASE }), `${bill.name}: no refund or reimbursement loses its purchase`);
    for (const pay of payees) assert.ok(qs(p).some(q => q.text.includes(pay) && q.text.includes(bill.name)), `${bill.name}: asks about ${pay}: ${JSON.stringify(qs(p).map(q => q.text))}`);
    assert.ok(!qs(p).some(q => /HOMEWARE/.test(q.text)) || bill.name.includes('Depot'), `${bill.name}: "home" is not matched inside "HOMEWARE"`);
  }
});

test('F-85 two payees that both match a bill name: neither is counted until you say which', async () => {
  const { p } = await withBill({ name: 'Depot', amount: 60, due_day: 10 });
  assert.ok(near(p.spending.flexibleMonthly, BASE.flexibleMonthly)); const q = qs(p); assert.equal(q.length, 2); assert.ok(q.every(x => /More than one payee/.test(x.text)), JSON.stringify(q));
});

test('F-85 your answer is kept: yes counts the payee as the bill, no keeps it as spending', async () => {
  const { c, id, p } = await withBill({ name: 'Market Street Parking', amount: 45, due_day: 1 }); const q = qs(p).find(x => /GREENLEAF/.test(x.text));
  let r = await c('/api/bills/match', 'POST', { billId: id, payee: q.payee, answer: 'yes' }); assert.equal(r.status, 200);
  let p2 = await pic(c); assert.ok(near(BASE.flexibleMonthly - p2.spending.flexibleMonthly, GROCERIES), 'you said GREENLEAF MARKET is that bill: its four payments now count as the bill'); assert.equal(qs(p2).length, 0);
  r = await c('/api/bills/match', 'POST', { billId: id, payee: q.payee, answer: 'no' }); assert.equal(r.status, 200);
  p2 = await pic(c); assert.ok(near(p2.spending.flexibleMonthly, BASE.flexibleMonthly), 'changed to no: back to spending'); assert.equal(qs(p2).length, 0, 'and not asked again');
  assert.equal((await c('/api/bills/match', 'POST', { billId: 99999, payee: q.payee, answer: 'yes' })).status, 404);
  assert.equal((await c('/api/bills/match', 'POST', { billId: id, payee: q.payee, answer: 'maybe' })).status, 400);
});

test('F-85 amount and date alone never make a payment the bill: it stays spending, is asked, and no ends the question', async () => {
  /* OFFICE DEPOT SUPPLIES 86.50 on 09/10 is within 2% of 86.00 on the due day; it was reimbursed on 09/22 */
  const { c, id, p } = await withBill({ name: 'Kestrel Lawn Care', amount: 86, due_day: 10 });
  assert.ok(near(p.spending.flexibleMonthly, BASE.flexibleMonthly), 'still spending, and its reimbursement cancels it');
  assert.ok(!unmatched(p).some(d => /REIMBURSEMENT/.test(d)), 'the reimbursement found its purchase: the purchase was never taken as the bill');
  const q = qs(p).find(x => /OFFICE DEPOT/.test(x.text)); assert.ok(q && /counted as spending until you say/.test(q.text), JSON.stringify(qs(p)));
  assert.equal(p.spending.possibleBillPayments.monthly, 0, 'reimbursed in full, so none of it is left in spending');
  const ev = (await c('/api/evidence')).j; assert.ok(ev.confirm.some(t => t === q.text), 'listed in the Evidence Center under figures to confirm');
  await c('/api/bills/match', 'POST', { billId: id, payee: q.payee, answer: 'no' }); const p2 = await pic(c);
  assert.ok(near(p2.spending.flexibleMonthly, BASE.flexibleMonthly)); assert.equal(qs(p2).length, 0);
});

test('F-85 a payment whose name does not show the bill is counted as spending until you confirm it, and the figures say so', async () => {
  /* OAKHAVEN PROPERTY MGMT RENT 1,240.00 on 09/01; the bill is entered as "Landlord", a name the statement never uses */
  const { c, id, p } = await withBill({ name: 'Landlord', amount: 1240, due_day: 1 });
  assert.ok(near(p.spending.flexibleMonthly, BASE.flexibleMonthly), 'not taken out of spending by amount and date alone');
  assert.ok(near(p.spending.possibleBillPayments.monthly, 1240), JSON.stringify(p.spending.possibleBillPayments));
  assert.match(p.spending.basis, /about \$1240\.00 a month that may be your bills' payments/);
  assert.ok(near(p.margin.possibleBillPayments, 1240)); assert.ok((p.margin.held || []).includes('BILL_PAYMENT_UNCONFIRMED'), 'the monthly margin is held until you answer: ' + JSON.stringify(p.margin.held));
  assert.ok(p.integrity.suspend.recommendations.includes('BILL_PAYMENT_UNCONFIRMED'), 'and so is the advice built on it');
  const q = qs(p).find(x => /OAKHAVEN/.test(x.text)); assert.ok(q, JSON.stringify(qs(p)));
  await c('/api/bills/match', 'POST', { billId: id, payee: q.payee, answer: 'yes' }); const p2 = await pic(c);
  assert.ok(near(BASE.flexibleMonthly - p2.spending.flexibleMonthly, 1240), 'once you confirm it, it is the bill and leaves spending');
  assert.equal(p2.spending.possibleBillPayments.monthly, 0); assert.doesNotMatch(p2.spending.basis, /may be your bills/); assert.equal(qs(p2).length, 0);
  assert.ok(!p2.integrity.issues.some(i => i.code === 'BILL_PAYMENT_UNCONFIRMED'), 'answered: nothing is held for it any more');
  /* "no" also ends the hold: the payment is then plain spending */
  const { c: c3, id: id3, p: p3 } = await withBill({ name: 'Landlord', amount: 1240, due_day: 1 }); const q3 = qs(p3).find(x => /OAKHAVEN/.test(x.text));
  await c3('/api/bills/match', 'POST', { billId: id3, payee: q3.payee, answer: 'no' }); const p4 = await pic(c3);
  assert.ok(!p4.integrity.issues.some(i => i.code === 'BILL_PAYMENT_UNCONFIRMED')); assert.ok(near(p4.spending.flexibleMonthly, BASE.flexibleMonthly)); assert.equal(p4.spending.possibleBillPayments.monthly, 0);
});

test('F-85 a bill confirmed from your regular payments keeps its payee, even under a name that shares no word with it', async () => {
  const c = call((await call()('/api/signup', 'POST', { name: 'Bills ' + (++n), password: 'bills-pass-123' })).j.token);
  for (const m of ['09', '10', '11']) { const nm = `checking-2026-${m}.pdf`; await c('/api/upload', 'POST', { name: nm, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + nm).toString('base64'), text: fs.readFileSync(path.join(__dirname, '..', 'reengineering', 'evidence', 'pdfcorpus-household', nm.replace(/\.pdf$/, '.txt')), 'utf8') }); }
  const before = await pic(c); const pr = before.obligations.proposals.find(x => /NETWAVE/.test(x.name)); assert.ok(pr, JSON.stringify(before.obligations.proposals.map(x => x.name)));
  const r = await c('/api/obligations/confirm', 'POST', { confirm: [{ key: pr.key, name: 'Wifi' }] }); assert.equal(r.status, 200);
  const links = BM.readLinks(db.prepare("SELECT value FROM profile WHERE key='bill_links' ORDER BY rowid DESC LIMIT 1").get().value); const billId = r.j.done[0].billId;
  assert.deepEqual(links[String(billId)].yes, [pr.key], 'the payee is kept with the bill');
  const after = await pic(c); assert.ok(!after.obligations.proposals.some(x => x.key === pr.key), 'not proposed again');
  assert.equal(qs(after).length, 0, 'nothing to ask: you confirmed it');
  /* a proposed regular payment is already outside flexible spending; once confirmed it stays outside because it is the bill */
  const net = (await c('/api/transactions')).j.filter(t => /NETWAVE/.test(t.description)); assert.equal(net.length, 3);
  assert.ok(near(after.spending.flexibleMonthly, before.spending.flexibleMonthly), `${before.spending.flexibleMonthly} -> ${after.spending.flexibleMonthly}`);
  assert.ok(net.every(t => after.obligations.billRowIds.includes(t.id)), 'all three Netwave payments are now the bill\'s payments');
});

test('F-85 the rule itself: whole words only, generic words ignored', () => {
  assert.deepEqual(BM.nameWords('Home Insurance Monthly Payment'), ['home', 'insurance']);
  const rows = [{ id: 1, date: '2026-09-29', amount: -37.49, description: 'HOMEWARE DEPOT' }, { id: 2, date: '2026-09-14', amount: -131.25, description: 'GUARDPOINT AUTO INSURANCE' }];
  const M = BM.matcher({ bills: [{ id: 7, name: 'Home Insurance', amount: 80, due_day: 14 }], rows });
  assert.equal(rows.some(t => M.byName({ id: 7 }, t)), false, '"home" is not inside "HOMEWARE", and the car insurance names only one of the two words');
  const G = BM.matcher({ bills: [{ id: 8, name: 'Guardpoint Auto Insurance', amount: 131.25, due_day: 14 }], rows });
  assert.deepEqual(rows.map(t => G.byName({ id: 8 }, t)), [false, true], 'every distinctive word present ("auto" is generic)');
});

test('F-85 the life calendar shows a bill as paid only for a payment the bill-matching rule counts as that bill', async () => {
  /* GREENLEAF MARKET 45.10 on 12/02, three days before a 45.00 bill due on the 5th; the old calendar rule took six shared letters
     ("market") and a close amount as the bill's payment */
  const status = async (bill) => { const c = call((await call()('/api/signup', 'POST', { name: 'Bills ' + (++n), password: 'bills-pass-123' })).j.token);
    const a = (await c('/api/accounts')).j.accounts[0]; const csv = 'Date,Description,Amount\n12/02/2026,GREENLEAF MARKET,-45.10\n';
    const pv = (await c('/api/import/preview', 'POST', { name: 'g.csv', data: Buffer.from(csv).toString('base64'), mime: 'text/csv', accountId: a.id })).j;
    await c('/api/import/commit', 'POST', { name: 'g.csv', text: csv, transactions: pv.transactions, accountId: a.id }); await c('/api/bills', 'POST', bill);
    const e = (await c('/api/life-calendar?days=30')).j.entries.find(x => x.name === bill.name && x.date === '2026-12-05'); assert.ok(e, bill.name); return e.status; };
  assert.notEqual(await status({ name: 'Market Street Parking', amount: 45, due_day: 5 }), 'paid', 'one shared word is not the bill');
  assert.equal(await status({ name: 'Greenleaf Market', amount: 45, due_day: 5 }), 'paid', 'control: the bill named as its payee');
});
