'use strict';
// Re-engineering Phase 1 acceptance tests: document identification (RE-10), wallet statements (RE-11), month-name card
// statements (RE-12), the row-detail fix (RE-13), the upload report with one confirmation pass (RE-20), and the mixed
// 15-file upload end to end (AT-01, AT-02, AT-03, AT-04). Synthetic replica statements only (test/replica.js). These are
// developer-written tests against layouts written by the developer: NOT held-out documents and not independent verification.
const test = require('node:test'); const assert = require('node:assert/strict');
const R = require('./replica'); const D = require('../src/db'); const { createApp } = require('../src/server'); const ID = require('../src/identify'); const W = require('../src/wallet'); const CARD = require('../src/card'); const P = require('../src/parse'); const ST = require('../src/statement');
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
async function person() { const t = (await call()('/api/signup', 'POST', { name: 'Phase1 person ' + (++n), password: 'phase1-test-password' })).j.token; const c = call(t); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  const up = (name, text) => c('/api/upload', 'POST', { name, mime: 'text/plain', data: Buffer.from(text).toString('base64'), text }); return { c, uid, up }; }
test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
const S = R.caseSet();

test('P1-01 identification from structure: each kind and role; payee names never vote; no structure -> unknown, never a guess', () => {
  const k = t => { const i = ID.identify(t); return [i.kind, i.role, i.layout]; };
  assert.deepEqual(k(S.checking[0]), ['bank_statement', 'asset', 'bank-ledger-table'], 'a bank statement with power-company and auto-finance payees is still a bank statement');
  assert.deepEqual(k(S.wallet[0]), ['wallet_statement', 'asset', 'wallet-monthname']); assert.deepEqual(k(S.cardA[0]), ['card_statement', 'liability', 'card-numeric']); assert.deepEqual(k(S.cardC[0]), ['card_statement', 'liability', 'card-monthname']);
  assert.equal(ID.identify(S.cardC[0]).last4, '7720'); assert.equal(ID.identify(S.cardA[0]).institution, 'Northwind Bank');
  // opposite: a real utility bill is not a bank statement (no beginning/ending balance, no money in/out)
  assert.notEqual(ID.identify('Riverside Power & Light\nService address: 1 Example Rd\nAccount number 55-1234\nAmount due $82.10\nDue date 12/05/2026\nUsage 640 kWh\n').kind, 'bank_statement');
  assert.equal(ID.identify('Hello, this is a letter about nothing in particular.').kind, 'unknown');
  // a merchant called "Minimum Payment Store" inside the rows does not make a bank statement a card statement
  const tricky = R.bankStatement({ start: '2026-08-01', end: '2026-08-31', beginning: 100, rows: [{ date: '2026-08-03', desc: 'Minimum Payment Store', type: 'Purchase', amount: -10 }, { date: '2026-08-04', desc: 'New Balance Shoes', type: 'Purchase', amount: -20 }] });
  assert.equal(ID.identify(tricky).kind, 'bank_statement');
});
test('P1-02 wallet statements reconcile to their own balances; money in marked "+", fees as their own rows; a broken one is refused, not stored', () => {
  // Aug: 210.40 + 1200 + 40 - 1180 - 42 - 18.40 = 210.00; Sep: 210 + 1180 + 35 - 1180 - 36.75 - 50 - 1.25 fee = 157.00; Oct: 157 + 1180 + 1200 - 1180 = 1357.00
  const r = S.wallet.map(t => W.parseWallet(t)); assert.deepEqual(r.map(x => [x.beginning, x.ending, x.reconciles]), [[210.4, 210, true], [210, 157, true], [157, 1357, true]]);
  assert.ok(r[1].transactions.some(t => t.type === 'Fee' && t.amount === -1.25)); assert.ok(r[0].transactions.some(t => t.amount === 1200 && t.type === 'Deposit'));
  const broken = S.wallet[0].split('\n').filter(l => !/Corner Deli/.test(l)).join('\n'); const st = ST.readStatement(broken); assert.equal(st.reconciles, false); assert.equal(st.transactions.length, 0, 'not reconciled -> nothing read'); assert.match(st.warnings[0], /not stored/);
  // equivalent: another provider name and wider spacing
  const other = R.walletStatement({ provider: 'Zipcoin Wallet', start: '2026-11-01', end: '2026-11-30', beginning: 5, rows: [{ date: '2026-11-03', desc: 'Payroll top-up', details: 'Direct', amount: 300 }, { date: '2026-11-04', desc: 'Groceries', details: 'Card', amount: -45.5 }] }).replace(/    /g, '      ');
  assert.equal(ST.readStatement(other).reconciles, true); assert.equal(ID.identify(other).kind, 'wallet_statement');
});
test('P1-03 month-name card statements: rows with "Sep 14  Sep 15" dates, payments as credits, returned payments and past-due fees as fees; terms from the newest statement', () => {
  // previous 535.00 - 30 + 30 + 40 + 13.40 = 588.40
  const c = CARD.parseCard(S.cardC[2]); assert.equal(c.reconciles, true); assert.equal(c.ending, -588.4); assert.equal(c.period.end, '2026-11-19');
  const t = c.transactions; assert.equal(t.find(x => /PAYMENT - THANK/.test(x.description)).amount, 30); assert.equal(t.find(x => /RETURNED PAYMENT/.test(x.description)).type, 'Fee'); assert.equal(t.find(x => /PAST DUE FEE/.test(x.description)).type, 'Fee');
  const f = require('../src/extract').parseCardStatement(S.cardC[2]).fields; assert.equal(f.apr.value, 29.24); assert.equal(f.min_payment.value, 90); assert.equal(f.payment_due_date.value, '2026-12-14'); assert.equal(f.card_limit.value, 500);
  assert.equal(CARD.parseCard(S.cardA[0]).reconciles, true, 'numeric-date cards still read the same');
});
test('P1-04 a row\'s detail is its own line, never the next transaction (a savings transfer above a paycheck stays a savings transfer)', () => {
  const txt = ['Beginning balance on September 01, 2026          $100.00', 'Ending balance on September 30, 2026          $1,000.00', '',
    '9/16/2026                  Transfer to Savings Account                                       Transfer           -$150.00      -$150.00   9/16/2026',
    '9/16/2026                  Payroll Deposit - Example Services Co                              Deposit            $1,050.00     $1,050.00  9/16/2026', '                           EXAMPLE SERVICES PAYROLL', ''].join('\n');
  const r = P.parseStatement(txt); const tr = r.transactions.find(t => /Transfer to Savings/.test(t.description)); assert.equal(tr.detail, '', 'no detail borrowed from the payroll row'); assert.notEqual(P.categorize(tr), 'Income');
  assert.equal(r.transactions.find(t => /Payroll/.test(t.description)).detail, 'EXAMPLE SERVICES PAYROLL');
});
async function uploadAll(Pp, files) { const out = []; for (const [name, text] of files) { const r = await Pp.up(name, text); out.push({ name, text, r }); } return out; }
const ALL = () => [...S.checking.map((t, i) => ['checking-' + i + '.txt', t]), ...S.wallet.map((t, i) => ['wallet-' + i + '.txt', t]), ...S.cardA.map((t, i) => ['card-a-' + i + '.txt', t]), ...S.cardB.map((t, i) => ['card-b-' + i + '.txt', t]), ...S.cardC.map((t, i) => ['card-c-' + i + '.txt', t])];
async function confirmAll(Pp, res) { const pending = res.filter(x => x.r.status === 409 && x.r.j.docId).map(x => ({ docId: x.r.j.docId, text: x.text })); if (!pending.length) return { plan: { groups: [] }, results: [] };
  const plan = (await Pp.c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(p => [p.docId, p.text]));
  const groups = plan.groups.map(g => ({ files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), confirmedSame: !!g.needsConfirmation, accountId: g.existing && g.existing.confidence === 'high' ? g.existing.id : null, newAccount: g.existing && g.existing.confidence === 'high' ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }));
  const conf = (await Pp.c('/api/upload/confirm', 'POST', { groups })).j; return { plan, results: conf.results }; }
const final = uid => ({ accounts: db.prepare('SELECT a.id, a.name, a.type, (SELECT count(*) FROM statements s WHERE s.account_id=a.id) st FROM accounts a WHERE a.user_id=? AND a.active=1 ORDER BY a.id').all(uid), debts: db.prepare('SELECT name, balance, apr, min_payment, card_limit, balance_date FROM debts WHERE user_id=? ORDER BY balance').all(uid) });
for (const [label, order] of [['checking first', x => x], ['cards first', x => [...x].reverse()], ['interleaved', x => x.map((v, i) => [i % 5 * 10 + i, v]).sort((a, b) => a[0] - b[0]).map(v => v[1])]]) {
  test(`P1-05 the mixed 15-file upload (${label}): every statement identified and reconciled, one confirmation pass, 2 cash + 3 card accounts, no account changes type, 3 debts with the newest terms (AT-01, AT-02, AT-03, AT-04)`, async () => {
    const Pp = await person(); const res = await uploadAll(Pp, order(ALL())); const typesAfterUpload = Object.fromEntries(db.prepare('SELECT id, type FROM accounts WHERE user_id=?').all(Pp.uid).map(a => [a.id, a.type]));
    assert.ok(res.every(x => x.r.status === 200 || (x.r.status === 409 && x.r.j.needsAccount)), 'every file is either filed or waiting for confirmation - none lost');
    assert.ok(res.every(x => x.r.j.identity && x.r.j.identity.kind !== 'unknown'), 'every file identified');
    const { plan, results } = await confirmAll(Pp, res); assert.ok(plan.groups.length <= 5); assert.ok(results.every(r2 => r2.status === 'filed'), JSON.stringify(results.filter(r2 => r2.status !== 'filed')));
    const f = final(Pp.uid); const types = f.accounts.map(a => a.type).sort(); assert.deepEqual(types, ['checking', 'credit card', 'credit card', 'credit card', 'wallet'], JSON.stringify(f.accounts));
    for (const [id, t] of Object.entries(typesAfterUpload)) { const now = db.prepare('SELECT type FROM accounts WHERE id=?').get(Number(id)); if (now && t !== 'checking') assert.equal(now.type, t, 'no account changed type'); }
    assert.ok(f.accounts.every(a => a.st === 3), 'three statements on each account'); assert.equal(db.prepare('SELECT count(*) n FROM statements WHERE user_id=? AND reconciles=1').get(Pp.uid).n, 15, 'AT-02: all 15 reconcile');
    // AT-04: newest balance, APR, minimum and limit per card (hand-worked in test/replica.js): A 590.25 @ 28.24, min 37, limit 750; B 323.90 @ 27.49, min 78, limit 450; C 588.40 @ 29.24, min 90, limit 500
    assert.deepEqual(f.debts.map(d => [d.balance, d.apr, d.min_payment, d.card_limit]), [[323.9, 27.49, 78, 450], [588.4, 29.24, 90, 500], [590.25, 28.24, 37, 750]]);
    const cash = f.accounts.filter(a => ['checking', 'wallet'].includes(a.type)).map(a => a.name.toLowerCase()); assert.ok(!f.debts.some(d => cash.includes(String(d.name).toLowerCase())), 'AT-03: no debt named after a cash account');
    const ig = (await Pp.c('/api/integrity')).j; assert.notEqual(ig.level, 'critical');
  });
}
test('P1-06 opposite: two different wallets in one upload stay two accounts; an unreadable or unrelated file is reported, never filed', async () => {
  const Pp = await person(); await Pp.up('checking-0.txt', S.checking[0]);
  const w2 = R.walletStatement({ provider: 'Zipcoin Wallet', start: '2026-09-01', end: '2026-09-30', beginning: 75, rows: [{ date: '2026-09-04', desc: 'Groceries', details: 'Card', amount: -20 }] });
  const res = await uploadAll(Pp, [['w-a.txt', S.wallet[0]], ['w-b.txt', S.wallet[1]], ['zip.txt', w2], ['letter.txt', 'Dear customer, thank you for your letter.']]);
  const letter = res.find(x => x.name === 'letter.txt').r; assert.ok(letter.status === 200 && !letter.j.found, 'stored as a document, nothing read'); assert.equal(letter.j.identity.kind, 'unknown');
  const { plan } = await confirmAll(Pp, res); const wallets = plan.groups.filter(g => g.kind === 'wallet_statement'); assert.equal(wallets.length, 2, 'the two providers are not merged'); assert.deepEqual(wallets.map(g => g.files.length).sort(), [1, 2]);
});
test('P1-07 the upload report says what each file was identified as and why it waits', async () => {
  const Pp = await person(); await Pp.up('checking-0.txt', S.checking[0]); const r = await Pp.up('card.txt', S.cardC[0]);
  assert.equal(r.status, 409); assert.equal(r.j.identity.kind, 'card_statement'); assert.equal(r.j.identity.last4, '7720'); assert.match(r.j.error, /card or loan statement/); assert.ok(r.j.identity.evidence.length >= 2);
});
