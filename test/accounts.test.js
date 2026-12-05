// Multiple accounts: detection, per-account import/dedupe/reconciliation, transfers, debt payments,
// per-account payday plans, clarifying questions, backup/restore and migration. Synthetic data only.
const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server'); const SAMPLE = require('../src/sample');
const AC = require('../src/accounts'), XF = require('../src/transfers'), AP = require('../src/accountplan'), QN = require('../src/questions'), ST = require('../src/statement');
let base, srv, db, T;
const call = async (p, m = 'GET', b, tok = T) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; T = (await call('/api/signup', 'POST', { name: 'Jordan', password: 'jordan-long-pass' }, null)).json.token; });
test.after(() => srv.close());
const MAR = SAMPLE.twoAccounts(2026, 3); const APR = SAMPLE.twoAccounts(2026, 4, MAR.endA, MAR.endB);
let A, B; // account ids

// ---------- engines ----------
test('detection reads only the header; matching explains itself and asks when unsure', () => {
  const da = AC.detectAccount(MAR.a, 'a.pdf', ST.readStatement(MAR.a)), db2 = AC.detectAccount(MAR.b, 'b.pdf', ST.readStatement(MAR.b));
  assert.deepEqual([da.institution, da.last4, db2.last4], [null, '1111', '2222'], 'a payee "savings ending 9999" must not be taken as the account; a bank the statement does not name is not guessed from its layout (re-engineering Phase 2)');
  const accts = [{ id: 1, name: 'Chime checking', institution: 'Chime', last4: '1111', active: 1, txCount: 10 }];
  const hit = AC.matchAccount(da, accts); assert.equal(hit.confidence, 'high'); assert.match(hit.reason, /ending 1111/);
  const miss = AC.matchAccount(db2, accts); assert.equal(miss.match, null); assert.equal(miss.needsChoice, true);
  assert.equal(AC.matchAccount({ role: 'asset', evidence: [] }, [{ id: 1, name: 'Main', active: 1, txCount: 0 }]).confidence, 'high', 'a brand-new first account is the obvious home for a statement of money you hold');
  assert.equal(AC.matchAccount({ kind: 'csv', evidence: [] }, [{ id: 1, name: 'Main', active: 1, txCount: 0 }]).confidence, 'high', 'and for an account export');
  assert.equal(AC.matchAccount({ evidence: [] }, [{ id: 1, name: 'Main', active: 1, txCount: 0 }]).needsChoice, true, 'F-74: a document nobody could identify does not claim it');
  assert.equal(AC.matchAccount({ evidence: [] }, [{ id: 1, name: 'Main', active: 1, txCount: 5 }, { id: 2, name: 'Other', active: 1, txCount: 3 }]).needsChoice, true);
});
test('transfer engine: exact + signal auto-pairs; near-misses and silent matches are questions; card payments are debt payments', () => {
  let id = 0; const tx = (acct, d, desc, amt, cat = 'Other') => ({ id: ++id, account_id: acct, date: d, description: desc, amount: amt, category: cat });
  const txs = [tx(1, '2026-03-02', 'Transfer to Sample CU checking', -400), tx(2, '2026-03-02', 'Transfer from Chime', 400), tx(1, '2026-03-10', 'Online transfer to Sample CU', -150), tx(2, '2026-03-11', 'Deposit from Chime', 150),
    tx(1, '2026-03-20', 'Zelle to Pat', -75), tx(2, '2026-03-21', 'Mobile deposit', 74), tx(1, '2026-03-06', 'Payment', -60), tx(2, '2026-03-12', 'Deposit', 60), tx(1, '2026-03-08', 'Corner Coffee', -4.5), tx(2, '2026-03-08', 'Corner Coffee', -4.5),
    tx(1, '2026-03-15', 'Transfer to savings ending 9999', -50), tx(1, '2026-03-18', 'Capital One Mobile Pmt', -55, 'Debt payment'), tx(1, '2026-03-19', 'Synchrony Bank Payment', -30, 'Debt payment')];
  const r = XF.detect({ txs, accounts: [{ id: 1, type: 'checking' }, { id: 2, type: 'checking' }], debts: [{ id: 9, name: 'Capital One' }] });
  assert.deepEqual(r.autoPairs.map(p => p.in.amount).sort(), [150, 400]);
  assert.ok(r.askPairs.some(p => p.out.amount === -75 && p.near), 'different amount -> question'); assert.ok(r.askPairs.some(p => p.out.amount === -60 && p.near), '6 days apart -> question');
  assert.ok(!r.autoPairs.concat(r.askPairs).some(p => p.out.amount === -4.5), 'same-day identical charges in two accounts are both real spending');
  assert.equal(r.oneSided.map(t => t.amount).join(), '-50'); assert.equal(r.debtPayments[0].debt.id, 9); assert.equal(r.debtUnknown[0].amount, -30);
  const r2 = XF.detect({ txs, accounts: [{ id: 1, type: 'checking' }, { id: 2, type: 'checking' }], rules: { 'acct:1-2': 'no' } }); assert.equal(r2.autoPairs.length, 0, '"not both mine" is respected');
});
test('per-account payday: totals add up, moves never overdraw the source, shortfalls are stated', () => {
  const plan = { payDate: '2026-12-01', income: 1500, lines: [{ key: 'bill:rent|2026-12-03', kind: 'bill', name: 'Rent', amount: 900, due: '2026-12-03' }, { key: 'bill:phone|2026-12-09', kind: 'bill', name: 'Phone', amount: 85, due: '2026-12-09' }, { key: 'min:card', kind: 'min', name: 'Card minimum', amount: 55, debt: 'Card', due: '2026-12-05' }, { key: 'personal', kind: 'personal', name: 'Spending', amount: 300 }] };
  const accounts = [{ id: 1, name: 'A', balance: 40, balanceProv: 'verified', balanceDate: '2026-11-30' }, { id: 2, name: 'B', balance: 100, balanceProv: 'verified', balanceDate: '2026-11-30' }];
  const la = l => ({ Rent: 2, Phone: 2 }[l.name] || 1);
  const r = AP.perAccount(plan, { accounts, lineAccount: la, deposit: 1 });
  assert.equal(r.combined.obligations, 1340); assert.equal(r.accounts.reduce((s, a) => s + a.obligations, 0), r.combined.obligations); assert.equal(r.combined.end, r.accounts.reduce((s, a) => Math.round((s + a.end) * 100) / 100, 0));
  assert.equal(r.moves[0].amount, 885); assert.equal(r.moves[0].by, '2026-12-03'); assert.match(r.text[0], /Move \$885\.00 from A to B by 2026-12-03 so Rent, Phone can clear/); assert.ok(r.accounts.every(a => a.end >= -0.001));
  const tight = AP.perAccount({ ...plan, income: 700 }, { accounts, lineAccount: la, deposit: 1 });
  assert.ok(tight.accounts.find(a => a.id === 1).end >= -0.001 || tight.shortfall > 0); assert.ok(tight.moves.every(m => m.amount <= 700 + 40 - 355 + 0.001), 'never moves money A needs for its own lines'); assert.ok(tight.shortfall > 0); assert.match(tight.text.join(' '), /short for this paycheck/);
  assert.equal(AP.suggestAccount('City Utilities', 110, [{ account_id: 2, amount: -110, description: 'City Utilities', date: '2026-03-12' }, { account_id: 2, amount: -112, description: 'CITY UTILITIES ONLINE', date: '2026-04-12' }]).accountId, 2);
});
test('question engine: evidence attached, answered never re-asked, dismissed returns only on new evidence', () => {
  const accounts = [{ id: 1, name: 'A', cash: true }, { id: 2, name: 'B', cash: true }];
  const ctx = { accounts, gaps: [{ account_id: 2, prevEnd: '2026-03-31', next: '2026-05-01', closing: 10, opening: 50 }], dupSubs: [{ key: 'netflix', name: 'Netflix', month: '2026-03', count: 2, accounts: [1, 2], examples: [] }], p2p: [{ key: 'cash app', label: 'Cash App', monthly: 400, examples: [{ amount: -100 }] }], debtUnknown: [{ id: 5, description: 'Synchrony Pmt', amount: -30, date: '2026-03-19', account_id: 1 }], bills: [{ id: 3, name: 'Rent', amount: 900, suggestion: { accountId: 2, count: 2, total: 2, confidence: 'high', last: '2026-04-03' } }] };
  const q = QN.build(ctx); const types = q.map(x => x.type);
  for (const t of ['gap', 'dupsub', 'p2p', 'debtnew', 'billacct', 'deposit']) assert.ok(types.includes(t), t);
  const bill = q.find(x => x.type === 'billacct'); assert.equal(bill.options[0].label, 'B (suggested)'); assert.match(bill.why, /2 of 2/);
  assert.ok(q.every(x => x.why && x.impact && x.options.length && Array.isArray(x.evidence)));
  assert.ok(types.indexOf('deposit') < types.indexOf('p2p'), 'answers that change the plan most come first');
  const stored = { [bill.id]: { status: 'answered', evidence_hash: bill.hash }, [q.find(x => x.type === 'gap').id]: { status: 'dismissed', evidence_hash: q.find(x => x.type === 'gap').hash } };
  const q2 = QN.build({ ...ctx, stored }); assert.ok(!q2.some(x => x.type === 'billacct')); assert.ok(!q2.some(x => x.type === 'gap'));
  const q3 = QN.build({ ...ctx, gaps: [{ ...ctx.gaps[0], opening: 75 }], stored }); assert.ok(q3.some(x => x.type === 'gap'), 'new evidence brings a dismissed question back');
});

// ---------- API: two accounts end to end ----------
test('1+3: two statements, same month: the second is a new account -> import blocks until you choose; both reconcile on their own', async () => {
  const pa = (await call('/api/import/preview', 'POST', { name: 'chime-march.txt', text: MAR.a })).json;
  assert.equal(pa.account.match.confidence, 'high'); assert.equal(pa.reconciles, true);
  const ca = (await call('/api/import/commit', 'POST', { name: 'chime-march.txt', text: MAR.a, accountId: pa.account.chosen, transactions: pa.transactions })).json; A = ca.accountId; assert.equal(ca.added, 11);
  const pb = (await call('/api/import/preview', 'POST', { name: 'cu-march.txt', text: MAR.b })).json;
  assert.equal(pb.account.match.needsChoice, true); assert.ok(pb.account.question.options.some(o => o.value === 'new')); assert.equal(pb.reconciles, true);
  assert.ok(pb.transactions.find(t => t.amount === 400).xfer, 'transfer marker pre-checked: matches the other account + says transfer');
  const blocked = await call('/api/import/commit', 'POST', { name: 'cu-march.txt', text: MAR.b, transactions: pb.transactions }); assert.equal(blocked.status, 400); assert.equal(blocked.json.needsAccount, true);
  assert.equal((await call('/api/paste', 'POST', { text: MAR.b })).status, 409, 'the old paste path also refuses to guess');
  const cb = (await call('/api/import/commit', 'POST', { name: 'cu-march.txt', text: MAR.b, newAccount: { name: 'Credit union checking', type: 'checking', institution: 'Credit union', last4: '2222' }, transactions: pb.transactions })).json; B = cb.accountId; assert.equal(cb.added, 8);
  const ac = (await call('/api/accounts')).json; const a = ac.accounts.find(x => x.id === A), b = ac.accounts.find(x => x.id === B);
  assert.equal(a.institution, 'Chime'); assert.equal(a.last4, '1111'); assert.equal(a.statements[0].reconciles, 1); assert.equal(b.statements[0].reconciles, 1);
  assert.equal(a.balance, MAR.endA); assert.equal(a.balanceProv, 'verified'); assert.equal(b.balance, MAR.endB);
  const tx = (await call('/api/transactions')).json; assert.equal(tx.filter(t => t.description === 'Corner Coffee').length, 2, 'identical charges in two accounts are both kept');
  assert.equal((await call('/api/transactions?account=' + B)).json.length, 8);
});
test('2: re-adding the same month for the same account adds nothing (both paths)', async () => {
  const p = (await call('/api/import/preview', 'POST', { name: 'chime-march.txt', text: MAR.a })).json; assert.equal(p.transactions.filter(t => t.duplicate).length, 11);
  assert.equal((await call('/api/import/commit', 'POST', { name: 'x', text: MAR.a, accountId: A, transactions: p.transactions })).json.added, 0);
  assert.equal((await call('/api/paste', 'POST', { text: MAR.a })).json.added, 0, 'high-confidence match (Chime + 1111) -> same account -> duplicates');
});
test('4: transfers leave income, spending, categories, budgets, subscriptions and essentials; stay visible and summarized', async () => {
  const tx = (await call('/api/transactions')).json; const x400 = tx.filter(t => Math.abs(t.amount) === 400); assert.ok(x400.every(t => ['auto', 'yes'].includes(t.xfer) && t.pair_id && t.pair_id === x400[0].pair_id));
  assert.ok(tx.filter(t => Math.abs(t.amount) === 150).every(t => ['auto', 'yes'].includes(t.xfer) && t.pair_id));
  const st = (await call('/api/state')).json; assert.equal(st.income.byMonth['2026-03'], 3000, 'only payroll counts as income'); assert.ok(!(st.categoryMonthlyAvg['Other deposit'] >= 550));
  const bud = (await call('/api/budget?month=2026-03')).json; assert.ok(bud.rows.every(r => r.actual < 400 || r.category === 'Housing'));
  const ac = (await call('/api/accounts')).json; const mv = ac.moved.find(x => x.month === '2026-03' && x.from === A && x.to === B); assert.equal(mv.total, 550); assert.equal(mv.count, 2);
  const subs = (await call('/api/subscriptions')).json; assert.ok(!subs.items.some(i => /transfer/i.test(i.name)));
});
test('5: near-miss pairs are not auto-paired and become questions; answering yes pairs them and is remembered', async () => {
  const tx = (await call('/api/transactions')).json; assert.ok(tx.filter(t => [75, 74].includes(Math.abs(t.amount))).every(t => !t.pair_id));
  const qs = (await call('/api/questions')).json.questions; const q75 = qs.find(q => q.type === 'xfer' && q.evidence.some(e => e.amount === -75)); const q60 = qs.find(q => q.type === 'xfer' && q.evidence.some(e => e.amount === -60));
  assert.ok(q75 && q60); assert.match(q75.why, /differ/); assert.match(q60.why, /6 days apart/);
  assert.equal((await call('/api/questions/answer', 'POST', { id: q60.id, value: 'yes' })).status, 200);
  const t60 = (await call('/api/transactions')).json.filter(t => Math.abs(t.amount) === 60); assert.ok(t60.every(t => t.xfer === 'yes' && t.pair_id));
  assert.ok(!(await call('/api/questions')).json.questions.some(q => q.id === q60.id), 'answered -> never asked again');
  await call('/api/questions/answer', 'POST', { id: q75.id, value: 'no' }); assert.ok((await call('/api/transactions')).json.filter(t => Math.abs(t.amount) === 75).every(t => t.xfer === 'no'));
});
test('6: a debit payment to your card is a debt payment; the balance only changes when you confirm', async () => {
  await call('/api/debts', 'POST', { name: 'Capital One', balance: 1000, apr: 29.99, min_payment: 55, due_day: 20 });
  const tx = (await call('/api/transactions')).json.find(t => /Capital One/.test(t.description)); assert.ok(tx.debt_id); assert.equal(tx.category, 'Debt payment'); assert.ok(!tx.pair_id);
  assert.equal((await call('/api/state')).json.debts.find(d => d.name === 'Capital One').balance, 1000, 'no silent balance change');
  const q = (await call('/api/questions')).json.questions.find(x => x.type === 'debtpay'); assert.ok(q); await call('/api/questions/answer', 'POST', { id: q.id, value: 'yes' });
  assert.equal((await call('/api/state')).json.debts.find(d => d.name === 'Capital One').balance, 945);
});
test('8 + 9: bill paying account is only a suggestion until confirmed; questions fire with evidence and are not re-asked', async () => {
  await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 3 }); await call('/api/bills', 'POST', { name: 'Verizon phone', amount: 85, due_day: 9 });
  let qs = (await call('/api/questions')).json.questions; const qr = qs.find(q => q.type === 'billacct' && /Rent/.test(q.text));
  assert.equal(qr.options[0].value, String(B)); assert.match(qr.options[0].label, /suggested/); assert.equal((await call('/api/bills')).json.find(b => b.name === 'Rent').paid_from_account_id, null);
  for (const t of ['onesided', 'deposit', 'acctpair']) assert.ok(qs.some(q => q.type === t), t);
  assert.equal((await call('/api/questions/answer', 'POST', { id: qr.id, value: 'not-an-option' })).status, 400);
  await call('/api/questions/answer', 'POST', { id: qr.id, value: String(B) }); assert.equal((await call('/api/bills')).json.find(b => b.name === 'Rent').paid_from_account_id, B);
  const qv = (await call('/api/questions')).json.questions.find(q => q.type === 'billacct' && /Verizon/.test(q.text)); await call('/api/questions/answer', 'POST', { id: qv.id, value: String(B) });
  const qd = (await call('/api/questions')).json.questions.find(q => q.type === 'deposit'); await call('/api/questions/answer', 'POST', { id: qd.id, value: String(A) });
  const qo = (await call('/api/questions')).json.questions.find(q => q.type === 'onesided'); assert.match(qo.text, /only see one side/); await call('/api/questions/answer', 'POST', { id: qo.id, value: 'mine' });
  qs = (await call('/api/questions')).json.questions; for (const id of [qr.id, qv.id, qd.id, qo.id]) assert.ok(!qs.some(q => q.id === id));
  assert.equal((await call('/api/transactions')).json.find(t => /savings ending/.test(t.description)).xfer, 'mark', 'one-sided transfer you confirmed stops counting as spending');
  // April for A only -> B is missing April
  await call('/api/import/commit', 'POST', { name: 'chime-april.txt', text: APR.a, accountId: A, transactions: (await call('/api/import/preview', 'POST', { name: 'chime-april.txt', text: APR.a, accountId: A })).json.transactions });
  const qm = (await call('/api/questions')).json.questions.find(q => q.type === 'missing'); assert.ok(qm); assert.match(qm.text, /no April statement/); assert.equal(qm.evidence[0].account_id, B);
  const qa = (await call('/api/questions')).json.questions; assert.ok(qa.length >= 1); assert.ok(qa.every((q, i) => i === 0 || qa[i - 1].priority <= q.priority), 'ordered by how much they improve the plan');
});
test('7: payday plan per account - B gets a move before rent; per-account totals equal the combined totals', async () => {
  for (const [k, v] of [['pay_schedule', 'semi-monthly'], ['pay_days', '1,16'], ['paycheck_amount', 1500], ['next_payday', new Date().toISOString().slice(0, 8) + '01']]) await call('/api/profile', 'POST', { key: k, value: v, provenance: 'verified' });
  const pd = (await call('/api/payday')).json; assert.equal(pd.depositAccountId, A);
  for (const pl of pd.plans) { const ba = pl.byAccount; assert.ok(ba); assert.equal(Math.round(ba.accounts.reduce((s, a) => s + a.obligations, 0) * 100) / 100, ba.combined.obligations); assert.equal(ba.combined.obligations, Math.round(pl.lines.filter(l => l.amount > 0).reduce((s, l) => s + l.amount, 0) * 100) / 100); assert.ok(ba.accounts.every(a => a.end >= -0.001)); }
  const withRent = pd.plans.find(pl => pl.lines.some(l => l.kind === 'bill' && /Rent/.test(l.name) && l.amount > 0));
  const mv = withRent.byAccount.moves.find(m => m.to === B); assert.ok(mv && mv.from === A && mv.amount > 0); assert.ok(withRent.byAccount.text.some(t => /Move \$[\d,.]+ from/.test(t)), 'a move is advised (an overdraft note may come first when a statement balance is negative)');
});
test('10: backup/restore keeps accounts, pairs, answers and per-account totals', async () => {
  const ex = (await call('/api/export')).json; assert.equal(ex.accounts.length, 2); assert.ok(ex.statements.length >= 3); assert.ok(ex.questions.length >= 4); assert.ok(ex.xfer_rules.length);
  const T2 = (await call('/api/signup', 'POST', { name: 'Copy', password: 'copy-long-password' }, null)).json.token; assert.equal((await call('/api/import', 'POST', { data: ex }, T2)).status, 200);
  const sum = async tok => { const tx = (await call('/api/transactions', 'GET', null, tok)).json; const acc = (await call('/api/accounts', 'GET', null, tok)).json.accounts; return acc.map(a => [a.name, a.last4, tx.filter(t => t.account_id === a.id).length, Math.round(tx.filter(t => t.account_id === a.id).reduce((s, t) => s + t.amount, 0) * 100) / 100, a.balance]).sort(); };
  assert.deepEqual(await sum(T2), await sum(T));
  const pairs = tok => call('/api/transactions', 'GET', null, tok).then(r => r.json.filter(t => t.pair_id).length); assert.equal(await pairs(T2), await pairs(T));
  const open = async tok => (await call('/api/questions', 'GET', null, tok)).json.questions.map(q => q.type).sort();
  assert.ok(!(await open(T2)).includes('deposit'), 'answered questions stay answered after restore');
  assert.equal((await call('/api/payday', 'GET', null, T2)).json.depositAccountId, (await call('/api/accounts', 'GET', null, T2)).json.accounts.find(a => a.last4 === '1111').id, 'deposit account follows the remapped id');
});
test('accounts screen: rename, set balance, merge (duplicates removed), archive', async () => {
  const id = (await call('/api/accounts', 'POST', { name: 'Old card account', type: 'checking', last4: '12345' })).json.id; const acc = (await call('/api/accounts')).json.accounts.find(a => a.id === id); assert.equal(acc.last4, null, 'only 4 digits are ever stored');
  assert.equal((await call('/api/accounts/' + id, 'PUT', { last4: '123456789' })).status, 400);
  await call('/api/accounts/' + B, 'PUT', { name: 'CU checking', balance: 321.5 }); const b = (await call('/api/accounts')).json.accounts.find(a => a.id === B); assert.equal(b.name, 'CU checking'); assert.equal(b.balanceProv, 'verified');
  await call('/api/paste', 'POST', { text: 'Date,Description,Amount\n2026-03-08,Corner Coffee,-4.50\n2026-03-09,Bakery,-3.00\n', accountId: id });
  // Changed in Phase 0 (audit defect 6): duplicates are removed only when you choose to, and a merge can be undone.
  const m = (await call('/api/accounts/merge', 'POST', { from: id, to: B, dedupe: true })).json; assert.equal(m.moved, 1); assert.equal(m.removedDuplicates, 1);
  assert.ok(!(await call('/api/accounts')).json.accounts.some(a => a.id === id));
  assert.equal((await call('/api/accounts/merge/undo', 'POST', { id: m.mergeId })).status, 200); const back = (await call('/api/accounts')).json.accounts.find(a => a.name === 'Old card account');
  assert.ok(back); assert.equal((await call('/api/transactions?account=' + back.id)).json.length, 2, 'undo restores the removed duplicate too');
  const m2 = (await call('/api/accounts/merge', 'POST', { from: back.id, to: B })).json; assert.equal(m2.moved, 2); assert.equal(m2.removedDuplicates, 0, 'by default both are kept');
  await call('/api/accounts/' + B, 'PUT', { active: false }); assert.equal((await call('/api/accounts')).json.accounts.find(a => a.id === B).active, 0);
});
test('11: migration - an old single-pool profile upgrades without losing data', () => {
  const { DatabaseSync } = require('node:sqlite'); const old = new DatabaseSync(':memory:');
  old.exec(`CREATE TABLE transactions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, doc_id INTEGER, date TEXT, description TEXT, type TEXT, amount REAL, category TEXT, seq INTEGER DEFAULT 0, UNIQUE(user_id,date,description,amount,type,seq));
    INSERT INTO transactions(user_id,date,description,type,amount,category,seq) VALUES(1,'2026-03-01','Payroll','Deposit',1500,'Income',0),(1,'2026-03-02','Kroger','Purchase',-40,'Groceries',0),(1,'2026-03-02','Kroger','Purchase',-40,'Groceries',1),(2,'2026-03-05','Shell','Purchase',-30,'Gas',0);`);
  D.schema(old); D.schema(old); // twice: must be idempotent
  const rows = old.prepare('SELECT * FROM transactions ORDER BY id').all(); assert.equal(rows.length, 4); assert.ok(rows.every(r => r.account_id));
  const accts = old.prepare('SELECT * FROM accounts ORDER BY user_id').all(); assert.deepEqual(accts.map(a => [a.user_id, a.name]), [[1, 'Main account'], [2, 'Main account']]);
  assert.match(old.prepare("SELECT sql FROM sqlite_master WHERE name='transactions'").get().sql, /UNIQUE\(user_id,account_id/);
  old.prepare('INSERT INTO accounts(user_id,name) VALUES(1,?)').run('Second'); const second = old.prepare("SELECT id FROM accounts WHERE name='Second'").get().id;
  assert.equal(Number(old.prepare("INSERT OR IGNORE INTO transactions(user_id,date,description,type,amount,category,seq,account_id) VALUES(1,'2026-03-02','Kroger','Purchase',-40,'Groceries',0,?)").run(second).changes), 1, 'same charge in another account is not a duplicate');
  assert.equal(Number(old.prepare("INSERT OR IGNORE INTO transactions(user_id,date,description,type,amount,category,seq,account_id) VALUES(1,'2026-03-02','Kroger','Purchase',-40,'Groceries',0,?)").run(rows[1].account_id).changes), 0, 'same account -> duplicate');
});
test('saving a statement into an account whose last 4 digits disagree is refused', async () => {
  const t = (await call('/api/signup', 'POST', { name: 'Kai', password: 'kai-long-password' }, null)).json.token; const S2 = SAMPLE.twoAccounts(2026, 5);
  const p = (await call('/api/import/preview', 'POST', { name: 'a', text: S2.a }, t)).json; const c = (await call('/api/import/commit', 'POST', { name: 'a', text: S2.a, accountId: p.account.chosen, transactions: p.transactions }, t)).json;
  const pb = (await call('/api/import/preview', 'POST', { name: 'b', text: S2.b }, t)).json; const r = await call('/api/import/commit', 'POST', { name: 'b', text: S2.b, accountId: c.accountId, transactions: pb.transactions }, t);
  assert.equal(r.status, 409); assert.match(r.json.error, /ending 2222/);
});
