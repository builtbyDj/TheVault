'use strict';
// Re-engineering Phase 2 acceptance tests: cross-document reconciliation (RE-14, AT-05, AT-06, AT-01), income
// normalisation and the payday anchor (RE-17, AT-07), the recurring-obligation detector (RE-15, AT-08), the financial
// picture with its integrity checks (RE-16, RE-07, AT-09), one MRI (RE-18, AT-11) and multi-goal Payday (RE-22).
// Synthetic replica statements only (test/replica.js household()). Expected figures are worked out BY HAND from the
// replica's own lists (HAND below) - never by calling the app's code. Developer tests: not held-out, not independent.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server');
const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Phase2 person ' + (++n), password: 'phase2-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  const up = (name, text) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text }); return { c, uid, up }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const S = R.household(), H = R.H;
const FILES = () => [...S.checking.map((t, i) => ['checking-' + i + '.txt', t]), ...S.wallet.map((t, i) => ['wallet-' + i + '.txt', t]), ...S.cardA.map((t, i) => ['card-a-' + i + '.txt', t]), ...S.cardB.map((t, i) => ['card-b-' + i + '.txt', t])];
async function load(Pp, files = FILES()) { const res = []; for (const [name, text] of files) res.push({ name, text, r: await Pp.up(name, text) });
  const pending = res.filter(x => x.r.status === 409 && x.r.j.docId).map(x => ({ docId: x.r.j.docId, text: x.text })); if (!pending.length) return res;
  const plan = (await Pp.c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(p => [p.docId, p.text]));
  const groups = plan.groups.map(g => ({ files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), accountId: g.existing && g.existing.confidence === 'high' ? g.existing.id : null, newAccount: g.existing && g.existing.confidence === 'high' ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }));
  const conf = (await Pp.c('/api/upload/confirm', 'POST', { groups })).j; assert.ok(conf.results.every(x => x.status === 'filed'), JSON.stringify(conf.results)); return res; }

// HAND: worked out from the replica's lists only
const HAND = (() => {
  const pays = H.pays.map(p => p[1]); const payMean = sum(pays) / pays.length; // 7 biweekly paychecks
  const incomeMonthly = r2(payMean * 26 / 12); // frequency first: 26 paychecks a year / 12 months
  const calendarAvg = r2(sum(pays) / 3); // what the old calendar-month average gives (2, 3 and 2 paychecks in Sep, Oct, Nov)
  const power = r2(sum(H.power.map(p => p[1])) / 3);
  const obligations = { rent: 1180, car: 410.6, power, phone: 82.1, insurance: 128 }; const oblMonthly = r2(sum(Object.values(obligations)));
  const minimums = { northwind: 38, lumen: 52 }; // newest statements
  const pastDue = 40; // Lumen's newest statement: past due
  const flexByMonth = ['2026-09', '2026-10', '2026-11'].map(m => r2(sum([...H.groceries, ...H.dining, ...H.gas, ...H.deli].filter(([d]) => d.startsWith(m)).map(x => x[1])) + (H.zelle[0].startsWith(m) ? H.zelle[1] : 0)));
  const flexMonthly = r2(sum(flexByMonth) / 3);
  const margin = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - flexMonthly);
  const marginLow = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - Math.max(...flexByMonth));
  const marginHigh = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - Math.min(...flexByMonth));
  return { payMean, incomeMonthly, calendarAvg, obligations, oblMonthly, minimums, pastDue, flexByMonth, flexMonthly, margin, marginLow, marginHigh, nextPayday: '2026-12-11', savingsOut: r2(25 * 7), savingsIn: 90 };
})();
module.exports = { HAND };

test('P2-01 transfers between your own accounts pair across documents and are never spending or income, even with a category rule (RE-14, AT-05)', async () => {
  const Pp = await person();
  // the defect: a remembered category rule filed the wallet top-ups as Housing
  db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(Pp.uid, 'pocketpay', 'Housing', '2026-08-01');
  await load(Pp);
  const rc = (await Pp.c('/api/reconcile')).j; const top = rc.ownTransfers.filter(x => x.amount === 1200);
  assert.equal(top.length, 3, 'each checking -> wallet top-up pairs 1:1 with the wallet credit');
  const acc = Object.fromEntries(db.prepare('SELECT id, type FROM accounts WHERE user_id=?').all(Pp.uid).map(a => [a.id, a.type]));
  assert.ok(top.every(x => acc[x.from] === 'checking' && acc[x.to] === 'wallet'));
  const pairedRows = db.prepare("SELECT count(*) n FROM transactions WHERE user_id=? AND abs(amount)=1200 AND xfer IN ('auto','yes') AND pair_id IS NOT NULL").get(Pp.uid).n; assert.equal(pairedRows, 6);
  const st = (await Pp.c('/api/state')).j; const cats = st.categoryMonthlyAvg; assert.ok(cats, 'state has category averages');
  assert.equal(cats.Housing, 1180, 'Housing is the rent paid from the wallet only, not rent plus the $1,200 top-ups: ' + JSON.stringify(cats));
  assert.ok(!(st.income.byMonth && Object.values(st.income.byMonth).some(v => v % 1200 === 0 && v > 0)), 'top-ups are not income');
  // opposite: a payment to another person is not paired, and is spending
  const z = db.prepare("SELECT pair_id, xfer FROM transactions WHERE user_id=? AND description LIKE 'Zelle to Jordan%'").get(Pp.uid); assert.equal(z.pair_id, null); assert.notEqual(z.xfer, 'auto');
});

test('P2-02 a savings account seen only in transfers is proposed once, added on confirmation, and its sweeps never count as income or subscriptions (AT-01, AT-06)', async () => {
  const Pp = await person(); await load(Pp);
  const rc = (await Pp.c('/api/reconcile')).j; assert.equal(rc.mentioned.length, 1, JSON.stringify(rc.mentioned.map(m => m.key)));
  const m = rc.mentioned[0]; assert.equal(m.type, 'savings'); assert.equal(m.last4, '4410'); assert.equal(m.rows.length, 9); assert.equal(m.out, HAND.savingsOut); assert.equal(m.in, HAND.savingsIn);
  assert.equal((await Pp.c('/api/reconcile/mentioned', 'POST', { key: m.key })).status, 400, 'never added without confirmation');
  const add = (await Pp.c('/api/reconcile/mentioned', 'POST', { key: m.key, confirm: true })).j; assert.equal(add.rows, 9);
  const accts = db.prepare('SELECT type FROM accounts WHERE user_id=? AND active=1').all(Pp.uid).map(a => a.type).sort();
  assert.deepEqual(accts, ['checking', 'credit card', 'credit card', 'savings', 'wallet'], 'AT-01: 2 cash + 2 cards here + 1 savings mentioned (the household set has two cards)');
  const a = db.prepare("SELECT balance_prov, current_balance FROM accounts WHERE user_id=? AND type='savings'").get(Pp.uid); assert.equal(a.current_balance, null, 'its balance stays unknown');
  assert.equal(db.prepare("SELECT count(*) n FROM transactions WHERE user_id=? AND description LIKE '%Savings 4410%' AND coalesce(xfer,'') <> 'yes'").get(Pp.uid).n, 0);
  const st = (await Pp.c('/api/state')).j; assert.ok(st.subscriptions, 'state has subscriptions'); const subs = st.subscriptions.items.map(s => s.name);
  assert.ok(!Object.keys(st.income.byMonth).length || Object.values(st.income.byMonth).every(v => v >= 3500), 'savings sweeps are not income');
  assert.ok(!subs.some(s => /savings/i.test(s)), 'AT-06: not a subscription'); assert.equal((await Pp.c('/api/reconcile')).j.mentioned.length, 0, 'proposed once');
  // re-importing the same months does not bring it back
  await load(Pp, [['checking-1-again.txt', S.checking[1]]]); assert.equal((await Pp.c('/api/reconcile')).j.mentioned.length, 0);
});

test('P2-03 income is frequency first: 7 biweekly paychecks -> mean x 26 / 12; the next payday on the observed weekday; a reimbursement is not pay (RE-17, AT-07)', async () => {
  const Pp = await person(); await load(Pp); const pc = (await Pp.c('/api/picture')).j;
  assert.equal(pc.income.frequency, 'biweekly'); assert.ok(Math.abs(pc.income.monthly - HAND.incomeMonthly) <= 5, `${pc.income.monthly} vs hand ${HAND.incomeMonthly}`); assert.equal(pc.income.monthly, HAND.incomeMonthly);
  assert.equal(pc.income.calendarAvg, HAND.calendarAvg, 'the old calendar-month average is kept only for comparison'); assert.ok(HAND.calendarAvg - HAND.incomeMonthly > 250, 'the replica shows the overstatement the old method made');
  assert.equal(pc.income.weekday, 'Friday'); assert.equal(pc.income.lastPayday, '2026-11-27');
  const next = (await Pp.c('/api/picture')).j.income.nextPayday; const exp = (() => { let d = Date.parse('2026-11-27T00:00:00Z'); const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z'); while (d <= today) d += 14 * 864e5; return new Date(d).toISOString().slice(0, 10); })();
  assert.equal(next, exp); assert.equal(new Date(next + 'T00:00:00Z').getUTCDay(), 5, 'a Friday');
  assert.ok(!pc.income.streams.some(s => /reimburs/i.test(s.label)), 'the reimbursement is not a pay stream');
  // opposite cases, from the income engine alone
  const INC = require('../src/income'); const mk = ds => ds.map(([d, a]) => ({ date: d, amount: a, description: 'Payroll ACME', category: 'Income' }));
  assert.equal(INC.paySchedule(mk([['2026-09-01', 1000], ['2026-09-15', 1000], ['2026-10-01', 1000], ['2026-10-15', 1000], ['2026-11-01', 1000], ['2026-11-15', 1000]]), '2026-11-20').primary.frequency, 'semi-monthly');
  const sm = INC.paySchedule(mk([['2026-09-01', 1000], ['2026-09-15', 1000], ['2026-10-01', 1000], ['2026-10-15', 1000], ['2026-11-01', 1000], ['2026-11-15', 1000]]), '2026-11-20'); assert.equal(sm.monthly, 2000); assert.equal(sm.next, '2026-12-01');
  const mo = INC.paySchedule(mk([['2026-08-28', 3000], ['2026-09-28', 3000], ['2026-10-28', 3000]]), '2026-11-01'); assert.equal(mo.primary.frequency, 'monthly'); assert.equal(mo.monthly, 3000); assert.equal(mo.next, '2026-11-28');
  const wk = INC.paySchedule(mk([['2026-11-02', 500], ['2026-11-09', 500], ['2026-11-16', 500], ['2026-11-23', 500]]), '2026-11-25'); assert.equal(wk.primary.frequency, 'weekly'); assert.equal(wk.monthly, r2(500 * 52 / 12));
  const irr = INC.paySchedule(mk([['2026-09-03', 400], ['2026-09-29', 250], ['2026-10-04', 900]]), '2026-11-01'); assert.equal(irr.monthly, null, 'no schedule -> no invented monthly income'); assert.match(irr.basis, /No regular paycheck/);
});

test('P2-04 regular payments are proposed from every cash account with their rows; purchases are not; nothing becomes a bill until confirmed (RE-15, AT-08, F-56)', async () => {
  const Pp = await person(); await load(Pp);
  const ob = (await Pp.c('/api/obligations')).j; assert.equal(ob.state, 'incomplete'); const by = Object.fromEntries(ob.proposals.map(p => [p.name, p]));
  assert.deepEqual(Object.keys(by).sort(), ['Auto Finance Payment', 'Harbor Mutual Insurance', 'Phone Co', 'Power and Light', 'Rent - Maple Court']);
  assert.equal(by['Rent - Maple Court'].amount, HAND.obligations.rent, 'rent from the wallet, once - not the $1,200 top-up from checking');
  assert.equal(db.prepare('SELECT type FROM accounts WHERE id=?').get(by['Rent - Maple Court'].paidFrom).type, 'wallet'); assert.equal(by['Rent - Maple Court'].rows.length, 3);
  assert.equal(by['Auto Finance Payment'].kind, 'loan'); assert.equal(by['Power and Light'].amountBand, 'varies'); assert.equal(by['Power and Light'].amount, HAND.obligations.power);
  for (const nm of ['Fresh Market', 'Burger Spot', 'Fuel Stop', 'Corner Deli', 'Zelle to Jordan Sample', 'Streaming Plus']) assert.ok(!by[nm], nm + ' is spending, not an obligation');
  assert.equal(db.prepare('SELECT count(*) n FROM bills WHERE user_id=?').get(Pp.uid).n, 0, 'nothing added before confirmation');
  const ig = (await Pp.c('/api/integrity')).j; assert.ok(ig.issues.some(i => i.code === 'OBLIGATIONS_INCOMPLETE')); assert.ok(ig.suspend.margins && ig.suspend.freeToSpend);
  // confirm four, dismiss one: four on file, the dismissed one never comes back
  const keys = ob.proposals.map(p => p.key); const phone = by['Phone Co'].key;
  const r = (await Pp.c('/api/obligations/confirm', 'POST', { confirm: keys.filter(k => k !== phone).map(key => ({ key })), dismiss: [phone] })).j; assert.equal(r.state, 'on file'); assert.equal(r.proposals, 0);
  const bills = db.prepare('SELECT name, amount, due_day, prov, paid_from_account_id FROM bills WHERE user_id=? ORDER BY amount').all(Pp.uid); assert.deepEqual(bills.map(b => [b.name, b.amount]), [['Power and Light', HAND.obligations.power], ['Harbor Mutual Insurance', 128], ['Rent - Maple Court', 1180]]);
  const loan = db.prepare("SELECT name, balance, min_payment, due_day, prov_balance FROM debts WHERE user_id=? AND name LIKE 'Auto%'").get(Pp.uid); assert.deepEqual([loan.min_payment, loan.due_day, loan.balance, loan.prov_balance], [410.6, 17, null, 'missing'], 'the loan balance stays unknown, not $0');
  assert.equal((await Pp.c('/api/obligations')).j.proposals.length, 0, 'the dismissed one stays dismissed');
  // the three states are kept apart: unknown (nothing on file), you confirmed none, incomplete (statements show regular payments)
  const OBL = require('../src/obligations'); assert.equal(OBL.state({ billCount: 0, noBills: false, proposals: [] }), 'unknown'); assert.equal(OBL.state({ billCount: 0, noBills: true, proposals: [] }), 'you confirmed none'); assert.equal(OBL.state({ billCount: 0, noBills: true, proposals: [{}] }), 'incomplete', 'saying "no bills" does not hide rent the statements show');
});
