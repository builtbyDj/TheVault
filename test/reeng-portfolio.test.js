'use strict';
// Requirement 8: the whole path from documents to plan. One invented household (test/pdfcorpus/household.js) is drawn as 19
// real PDFs in several layouts; their pdf.js texts (kept under reengineering/evidence/pdfcorpus-household) are filed through
// the same calls the upload screen makes. Every downstream figure is then compared with the value worked out independently in
// household.js expected(), by plain arithmetic on the lists used to draw the PDFs, never by calling the app's code.
// "Today" is pinned to 2026-12-04 so the dated figures (next payday, 30-day forecast, data age) do not drift.
const test = require('node:test'); const assert = require('node:assert/strict');
const TODAY = '2026-12-04';
test.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY + 'T15:00:00Z') });
const D = require('../src/db'); const { createApp } = require('../src/server'); const PF = require('./pdfcorpus/portfolio'); const HH = require('./pdfcorpus/household');
const X = HH.expected(TODAY); const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol;
let db, srv, base, c, F; const R = {};
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const money = (got, want, what) => assert.ok(near(got, want), `${what}: got ${got}, want ${want}`);

test.before(async () => {
  db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
  const t = (await call()('/api/signup', 'POST', { name: 'Household portfolio', password: 'household-pass-1' })).j.token; c = call(t);
  F = await PF.fileAll(c);
  R.applied = [];
  for (const x of F.review) { const fields = Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [k, v.value])); R.applied.push([x._file, x.type, (await c('/api/extract/apply', 'POST', { type: x.type, loanType: x.loanType, name: x.issuerGuess || undefined, fields, docId: x._docId })).status]); }
  R.proposals = (await c('/api/obligations')).j.proposals; R.confirmed = (await c('/api/obligations/confirm', 'POST', { confirm: R.proposals.map(p => ({ key: p.key })) })).j;
  R.accounts = (await c('/api/accounts')).j; R.accounts = R.accounts.accounts || R.accounts; R.state = (await c('/api/state')).j; R.pic = (await c('/api/picture')).j;
  R.dna = (await c('/api/dna')).j; R.pay = (await c('/api/payday')).j; R.plan = (await c('/api/debt/plan')).j; R.fc = (await c('/api/forecast?days=30')).j;
  R.coach = {}; for (const q of ['When will I be debt-free?', 'What is my credit utilization?', 'Should I save or pay down my card?', 'I got an extra $500, what should I do with it?', 'How much is safe to spend?', 'Can I afford a $300 purchase?']) R.coach[q] = (await c('/api/coach2', 'POST', { q })).j;
});
test.after(() => { srv.close(); test.mock.timers.reset(); });

test('PF-01 every document is filed, reviewed or held for the right reason; nothing is left waiting', () => {
  assert.equal(F.docs.length, 19);
  for (const l of F.log) assert.ok([200, 409].includes(l.status), `${l.name}: ${l.status} ${l.warning}`);
  assert.equal(F.confirm && F.confirm.groups ? F.confirm.groups.every(g => !g.error) : true, true, JSON.stringify(F.confirm).slice(0, 300));
  assert.deepEqual(R.applied.map(a => a[2]), R.applied.map(() => 200), JSON.stringify(R.applied));
  assert.deepEqual(F.review.map(r => r.type).sort(), ['loan_statement', 'paystub', 'paystub', 'paystub']);
});

test('PF-02 five separate accounts with the exact closing balances and row counts; the cards never take over checking (F-63)', () => {
  const act = R.accounts.filter(a => a.active !== 0 && !a.alias_of); assert.equal(act.length, X.accounts.length, JSON.stringify(act.map(a => [a.name, a.type])));
  for (const e of X.accounts) { const a = act.find(z => String(z.institution || '').toLowerCase() === e.institution.toLowerCase() && (z.last4 || null) === e.last4);
    assert.ok(a, `account for ${e.institution} ${e.last4}`); assert.equal(a.type, e.type, a.name); money(a.balance, e.balance, a.name + ' balance'); assert.equal(a.txCount, e.rows, a.name + ' rows'); }
  const chk = act.find(a => a.type === 'checking'); assert.equal(chk.id, 1, 'the starting account is the checking account'); assert.equal(act.filter(a => a.type === 'checking').length, 1);
  for (const card of act.filter(a => a.type === 'credit card')) assert.ok(card.balance < 0 && card.id !== 1, card.name);
});

test('PF-03 debts: two cards from their statements and the car loan from its statement, each with its own terms', () => {
  const ds = R.state.debts; assert.equal(ds.length, 3, JSON.stringify(ds.map(d => d.name)));
  for (const e of X.debts) { const d = ds.find(z => z.name.startsWith(e.name)); assert.ok(d, e.name); money(d.balance, e.balance, e.name + ' balance'); assert.equal(d.apr, e.apr, e.name + ' APR'); money(d.min_payment, e.min, e.name + ' minimum'); assert.equal(d.card_limit ?? null, e.limit, e.name + ' limit'); }
  assert.equal(R.proposals.filter(p => /SUMMIT/i.test(p.name)).length, 0, 'the loan payment is not proposed again as a bill once the loan is on file');
});

test('PF-04 recurring obligations: the five bills, at their own amounts', () => {
  const bills = R.state.bills; assert.equal(bills.length, Object.keys(X.bills).length, JSON.stringify(bills.map(b => b.name)));
  for (const [name, amt] of Object.entries(X.bills)) { const b = bills.find(z => z.name.toUpperCase() === name.toUpperCase()); assert.ok(b, name); money(b.amount, amt, name); }
  money(R.pic.obligations.billsMonthly, X.billsMonthly, 'bills a month'); money(R.pic.obligations.debtMinimums, X.debtMinimums, 'debt minimums a month');
});

test('PF-05 income: every paycheck found, biweekly on Fridays, normalized to a month, next payday', () => {
  const i = R.pic.income; money(i.monthly, X.incomeMonthly, 'monthly income'); assert.equal(i.frequency, X.frequency); assert.equal(i.weekday, X.weekday); money(i.perPaycheck, X.payMean, 'average paycheck');
  assert.equal(i.nextPayday, X.nextPayday); money(i.calendarAvg, X.calendarAvg, 'calendar-month average'); X.months.forEach((m, k) => money(i.byMonth[m], X.incomeByMonth[k], 'income ' + m));
});

test('PF-06 flexible spending, margin and essentials match the hand calculation', () => {
  const s = R.pic.spending; money(s.flexibleMonthly, X.flexMonthly, 'flexible a month'); X.months.forEach((m, k) => money(s.flexByMonth[m], X.flexByMonth[k], 'flexible ' + m));
  for (const [k, v] of Object.entries(X.essentials)) money(s.essentials[k], v, 'essential ' + k); money(s.essentialsMonthly, X.essentialsMonthly, 'essential spending');
  money(R.pic.margin.monthly, X.margin.monthly, 'margin'); money(R.pic.margin.low, X.margin.low, 'margin low'); money(R.pic.margin.high, X.margin.high, 'margin high');
  money(R.pic.essentialsMonthly, X.billsMonthly + X.debtMinimums + X.essentialsMonthly, 'essentials incl. bills and minimums'); money(s.cardChargesMonthly, X.cardChargesMonthly, 'card purchases a month');
  money(R.pic.cash.known, X.accounts[0].balance + X.accounts[1].balance + X.accounts[2].balance, 'cash'); money(R.state.flow.remaining, X.margin.monthly, 'money-flow remaining');
  assert.equal(R.pic.transfers.waitingForYou, 0); assert.equal(R.pic.integrity.level, 'ok');
});

test('PF-07 the one MRI: every area by its published formula; no DNA pattern without evidence', () => {
  const sc = Object.fromEntries(R.dna.mri.scores.map(s => [s.key, s.score]));
  for (const k of ['income', 'spending', 'savings', 'debt', 'emergency']) assert.equal(sc[k], X.mri[k], `MRI ${k}: got ${sc[k]}, want ${X.mri[k]}`);
  assert.equal(sc.cashflow, X.mri.cashflowShare, 'every month money in covered money out, and the forecast shows no shortage');
  const known = Object.values(sc).filter(v => v != null); assert.equal(R.dna.mri.overall, Math.round(known.reduce((a, b) => a + b, 0) / known.length));
  assert.deepEqual(R.dna.profiles, []); assert.equal(R.dna.monthsCovered, 3);
});

test('PF-08 debt plan: the app simulation agrees with an independent month-by-month simulation', () => {
  const a = R.plan.results.avalanche; const e = X.debtPlan.minimumsOnly; assert.equal(a.months, e.months); money(a.totalInterest, e.totalInterest, 'total interest');
  for (const [name, m] of Object.entries(e.payoffMonth)) { const k = Object.keys(a.perDebt).find(z => z.startsWith(name)); assert.equal(a.perDebt[k].payoffMonth, m, name + ' payoff month'); money(a.perDebt[k].interest, e.interest[name], name + ' interest'); }
  const p100 = R.plan.scenarios.find(s => s.extra === 100); assert.equal(p100.months, X.debtPlan.plus100.months); money(p100.totalInterest, X.debtPlan.plus100.totalInterest, '+$100 interest');
  assert.deepEqual(Object.keys(a.perDebt).sort((x, y) => a.perDebt[x].payoffMonth - a.perDebt[y].payoffMonth).map(k => X.debts.find(d => k.startsWith(d.name)).name), ['Copperline Bank', 'Summit Auto Finance', 'Juniper Card Services']);
});

test('PF-09 Payday: the next paycheck funds what is due before the one after, essentials per paycheck, and every dollar is assigned', () => {
  const [p1, p2] = R.pay.plans; assert.equal(p1.payDate, X.nextPayday); money(p1.income, X.paystubs[2].net, 'income per paycheck (latest paystub)');
  const sumL = pl => pl.lines.reduce((s, l) => s + l.amount, 0); money(sumL(p1), p1.income, 'plan 1 lines add up'); money(sumL(p2), p2.income, 'plan 2 lines add up');
  for (const [k, v] of Object.entries(X.essentials)) money(p1.lines.find(l => l.kind === 'essential' && (l.name || '').includes(k)).amount, Math.round(v * 12 / 26 * 100) / 100, 'per-paycheck ' + k);
  for (const l of p1.lines.filter(l => ['bill', 'min'].includes(l.kind))) money(l.amount, l.needed, 'funded: ' + l.name);
  const mins = p1.lines.filter(l => l.kind === 'min'); assert.equal(mins.length, 3, 'all three minimums fall before the next paycheck'); money(mins.reduce((s, l) => s + l.amount, 0), X.debtMinimums, 'minimums');
  const rent = [p1, p2].flatMap(p => p.lines.filter(l => /RENT/i.test(l.name || ''))).reduce((s, l) => s + l.amount, 0); money(rent, X.bills['OAKHAVEN PROPERTY MGMT RENT'], 'rent set aside across the two paychecks');
  const ex = p1.lines.find(l => l.kind === 'extra_debt'); assert.ok(ex && ex.debt.startsWith(X.avalanche[0]), 'extra goes to the highest rate');
});

test('PF-10 safe to spend: the 30-day forecast agrees with the hand calculation, counting the paychecks Payday counts (F-72)', () => {
  assert.equal(R.fc.gate.level, 'ok'); money(R.fc.safeToSpend.amount, X.safe.amount, 'safe to spend'); assert.equal(R.fc.safeToSpend.through, X.safe.through); assert.equal(R.fc.lowest.date, X.safe.limitedBy.date);
  assert.equal(R.fc.events.filter(e => e.kind === 'income').length, 2);
});

test('PF-11 the Coach answers from the same figures', () => {
  const a = q => R.coach[q].answer;
  assert.match(a('When will I be debt-free?'), /Jun 2030/); assert.match(a('When will I be debt-free?'), new RegExp('\\$' + X.debtPlan.minimumsOnly.totalInterest.toLocaleString('en-US', { minimumFractionDigits: 2 }).replace('.', '\\.')));
  assert.match(a('What is my credit utilization?'), /67\.33%/); const pay = Math.round((X.cardTotal - X.limitTotal * 0.3) * 100) / 100; assert.match(a('What is my credit utilization?'), new RegExp('\\$' + pay.toLocaleString('en-US', { minimumFractionDigits: 2 }).replace('.', '\\.')));
  assert.match(a('Should I save or pay down my card?'), /Copperline/, 'savings of $1,081.14 on the savings statement counts as the starter fund');
  assert.doesNotMatch(a('Should I save or pay down my card?'), /you have \$0\.00/);
  assert.match(a('I got an extra $500, what should I do with it?'), /\$500\.00 to Copperline/);
  assert.match(a('How much is safe to spend?'), new RegExp('\\$' + X.safe.amount.toLocaleString('en-US', { minimumFractionDigits: 2 }).replace('.', '\\.')));
  const left = Math.round((X.safe45.amount - 300) * 100) / 100; assert.match(a('Can I afford a $300 purchase?'), new RegExp('fits\\. \\$' + left.toLocaleString('en-US', { minimumFractionDigits: 2 }).replace('.', '\\.') + ' would still be safe to spend through ' + X.safe45.through));
  for (const q of Object.keys(R.coach)) assert.equal(R.coach[q].validation, 'passed', q);
});

test('PF-12 (F-73) a payment matches a debt only on a whole, distinctive word of its name', () => {
  const { debtFor } = require('../src/transfers'); const ds = [{ id: 1, name: 'Juniper Card Services card ending 6114' }, { id: 2, name: 'Copperline Bank card ending 0937' }, { id: 3, name: 'Summit Auto Finance' }, { id: 4, name: 'Capital One card' }, { id: 5, name: 'Auto loan' }];
  const id = s => (debtFor({ description: s }, ds) || {}).id;
  assert.equal(id('NETWAVE INTERNET AUTOPAY'), undefined, '"auto" inside "AUTOPAY" is not the car loan'); assert.equal(id('GUARDPOINT AUTO INSURANCE AUTOPAY'), undefined, 'a generic word alone matches nothing');
  assert.equal(id('SUMMIT AUTO LOAN PMT'), 3); assert.equal(id('JUNIPER CARD SERVICES PAYMENT'), 1); assert.equal(id('COPPERLINE BANK CARD ONLINE PMT'), 2); assert.equal(id('CAPITAL ONE ONLINE PMT'), 4); assert.equal(id('ACME AUTO LOAN PAYMENT'), 5, 'a name made only of common words still matches as a whole');
});

test('PF-13 (F-74) a document nobody could identify is never filed into an invented account; choosing an account still files it', async () => {
  const t = (await call()('/api/signup', 'POST', { name: 'Unknown document person', password: 'unknown-doc-pass-1' })).j.token; const u = call(t);
  const text = require('fs').readFileSync(require('path').join(__dirname, '..', 'reengineering', 'evidence', 'pdfcorpus-heldout2', 'steadfast-brokerage.txt'), 'utf8');
  const r = await u('/api/upload', 'POST', { name: 'steadfast-brokerage.pdf', mime: 'application/pdf', data: Buffer.from('%PDF synthetic').toString('base64'), text });
  assert.equal(r.status, 409); const before = (await u('/api/accounts')).j; const n0 = (before.accounts || before).length;
  const plan = (await u('/api/upload/plan', 'POST', { docs: [{ docId: r.j.docId, text }] })).j; const g = plan.groups[0];
  assert.equal(g.kind, 'unknown'); assert.equal(g.leaveStored, true); assert.match(g.needsConfirmation, /could not tell what this document is/);
  const res = (await u('/api/upload/confirm', 'POST', { groups: [{ files: [{ docId: r.j.docId, text }], accountId: null, newAccount: { name: g.suggestedName, type: g.type, institution: null, last4: null } }] })).j;
  assert.equal(res.results[0].status, 'left stored'); const after = (await u('/api/accounts')).j; assert.equal((after.accounts || after).length, n0, 'no account was made');
  const chosen = (await u('/api/upload/confirm', 'POST', { groups: [{ files: [{ docId: r.j.docId, text }], accountId: null, newAccount: { name: 'My investments', type: 'checking' } }] })).j;
  assert.notEqual(chosen.results[0].status, 'left stored', 'an account the person chose is honoured');
});

test('PF-14 (F-63) card statements uploaded first into an empty Vault never take over the empty checking account; the finished portfolio is the same', async () => {
  const t = (await call()('/api/signup', 'POST', { name: 'Cards first person', password: 'cards-first-pass-1' })).j.token; const u = call(t);
  const isCard = d => /^(juniper|copperline)-/.test(d.name); let a0 = (await u('/api/accounts')).j; a0 = a0.accounts || a0; assert.equal(a0.length, 1, 'a new Vault starts with one empty account'); const startId = a0[0].id;
  const first = await PF.fileAll(u, isCard); assert.equal(first.docs.length, 6);
  let acc = (await u('/api/accounts')).j; acc = (acc.accounts || acc).filter(a => a.active !== 0 && !a.alias_of);
  const start = acc.find(a => a.id === startId); assert.ok(start, 'the starting account still exists'); assert.notEqual(start.type, 'credit card', 'the empty starting account was not turned into a card'); assert.equal(start.txCount, 0, 'no card row was filed into it');
  assert.deepEqual(acc.filter(a => a.type === 'credit card').map(a => a.last4).sort(), ['0937', '6114'], 'each card got its own separate account');
  await PF.fileAll(u, d => !isCard(d));
  acc = (await u('/api/accounts')).j; acc = (acc.accounts || acc).filter(a => a.active !== 0 && !a.alias_of); assert.equal(acc.length, X.accounts.length, JSON.stringify(acc.map(a => [a.name, a.type])));
  for (const e of X.accounts) { const a = acc.find(z => String(z.institution || '').toLowerCase() === e.institution.toLowerCase() && (z.last4 || null) === e.last4); assert.ok(a, e.institution + ' ' + e.last4); assert.equal(a.type, e.type); money(a.balance, e.balance, a.name); assert.equal(a.txCount, e.rows, a.name + ' rows'); }
  assert.equal(acc.find(a => a.type === 'checking').id, startId, 'the bank statement, not a card, filled the starting account');
});
