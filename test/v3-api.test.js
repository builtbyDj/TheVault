const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs');
const D = require('../src/db'); const { createApp } = require('../src/server'); const PD = require('../src/payday');
let base, srv, db, T;
const call = async (p, m = 'GET', b, tok = T) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { db = D.open(':memory:'); const { server } = createApp(db); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; T = (await call('/api/signup', 'POST', { name: 'Riley', password: 'riley-long-pass' }, null)).json.token; });
test.after(() => srv.close());
const stmt = m => fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8');
const B64 = s => Buffer.from(s).toString('base64');

test('add a month: preview saves nothing, flags duplicates, commit adds only what you keep', async () => {
  const pv = (await call('/api/import/preview', 'POST', { name: 'March.txt', mime: 'text/plain', data: B64(stmt('March')) })).json;
  assert.equal(pv.kind, 'transactions'); assert.equal(pv.format, 'chime'); assert.equal(pv.reconciles, true); assert.equal(pv.transactions.length, 78); assert.equal(pv.months[0].month, '2026-03');
  assert.equal((await call('/api/transactions')).json.length, 0, 'preview stores nothing');
  const keep = pv.transactions.filter((t, i) => i !== 0).map(t => ({ ...t, category: /kroger/i.test(t.description) ? 'Food' : t.category }));
  const c = (await call('/api/import/commit', 'POST', { name: 'March.txt', text: pv.text, transactions: keep, rules: [{ pattern: 'Kroger', category: 'Food' }] })).json;
  assert.equal(c.added, 77); assert.ok(c.moneyOut > 0);
  const again = (await call('/api/import/preview', 'POST', { name: 'March.txt', mime: 'text/plain', data: B64(stmt('March')) })).json;
  assert.equal(again.transactions.filter(t => t.duplicate).length, 77); assert.equal(again.transactions.filter(t => !t.duplicate).length, 1, 'the row you skipped is still new');
  assert.ok(again.transactions.filter(t => /kroger/i.test(t.description)).every(t => t.category === 'Food'), 'remembered rule applies on the next import');
});
test('a card statement with rows previews as card transactions (a liability ledger) and still offers its APR/minimum for review', async () => {
  // Changed in Phase 0 (audit defect 5): this used to assert kind 'extraction' - i.e. card purchases were never imported, which hid real spending.
  const card = 'Capital One\nPayment Due Date: 11/12/2026\nNew Balance: $1,840.22\nMinimum Payment Due: $55.00\nPurchase Annual Percentage Rate (APR) 29.99%\nCredit Limit: $2,500.00\n10/02 AMAZON MKTPL 25.99\n';
  const r = (await call('/api/import/preview', 'POST', { text: card })).json; assert.equal(r.kind, 'transactions'); assert.equal(r.format, 'card'); assert.equal(r.transactions[0].amount, -25.99); assert.equal(r.extraction.fields.apr.value, 29.99);
  const noRows = 'Capital One\nPayment Due Date: 11/12/2026\nNew Balance: $1,840.22\nMinimum Payment Due: $55.00\nPurchase Annual Percentage Rate (APR) 29.99%\n';
  assert.equal((await call('/api/import/preview', 'POST', { text: noRows })).json.kind, 'extraction', 'no rows: review card only');
});
test('CSV preview reports its columns and accepts a manual column map', async () => {
  const csv = 'When,What,How much\n2026-05-01,Bakery,-5.00\n';
  const r1 = (await call('/api/import/preview', 'POST', { text: csv })).json; assert.equal(r1.format, 'csv'); assert.equal(r1.transactions.length, 0); assert.deepEqual(r1.csv.headers, ['When', 'What', 'How much']);
  const r2 = (await call('/api/import/preview', 'POST', { text: csv, csvMap: { date: 0, desc: 1, amount: 2 } })).json; assert.equal(r2.transactions.length, 1);
});
test('categories: remembered rule from a single edit, rename, and merge (with budgets following)', async () => {
  for (const m of ['April', 'May', 'June']) await call('/api/paste', 'POST', { text: stmt(m) });
  const tx = (await call('/api/transactions')).json; const sb = tx.find(t => /starbucks/i.test(t.description));
  await call('/api/transactions/recategorize', 'POST', { id: sb.id, category: 'Coffee', remember: true });
  const after = (await call('/api/transactions')).json; assert.ok(after.filter(t => /starbucks/i.test(t.description)).every(t => t.category === 'Coffee'));
  const cats = (await call('/api/categories')).json; assert.ok(cats.rules.some(r => /starbucks/i.test(r.pattern))); assert.ok(cats.categories.find(c => c.name === 'Coffee').count > 1);
  await call('/api/budgets', 'POST', { category: 'Coffee', amount: 20 }); await call('/api/budgets', 'POST', { category: 'Dining', amount: 200 });
  const mv = (await call('/api/categories/rename', 'POST', { from: 'Coffee', to: 'Dining' })).json; assert.ok(mv.moved > 1);
  const c2 = (await call('/api/categories')).json; assert.equal(c2.categories.find(c => c.name === 'Coffee'), undefined); assert.equal(c2.categories.find(c => c.name === 'Dining').budget, 220);
  assert.ok(c2.rules.every(r => r.category !== 'Coffee'), 'rules follow the merge');
  const pv = (await call('/api/import/preview', 'POST', { text: 'Date,Description,Amount\n2026-07-01,Starbucks Store 9,-6.00\n' })).json; assert.equal(pv.transactions[0].category, 'Dining');
  assert.equal((await call('/api/rules', 'POST', { pattern: 'ab', category: 'X' })).status, 400);
});
test('subscriptions: Cancel removes the charge from the plan and sends the savings to a job on payday', async () => {
  await call('/api/profile', 'POST', { key: 'pay_schedule', value: 'semi-monthly', provenance: 'verified' }); await call('/api/profile', 'POST', { key: 'pay_days', value: '1,15', provenance: 'verified' });
  await call('/api/profile', 'POST', { key: 'paycheck_amount', value: 1600, provenance: 'verified' }); await call('/api/profile', 'POST', { key: 'next_payday', value: new Date().toISOString().slice(0, 8) + '01', provenance: 'verified' });
  await call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); await call('/api/bills', 'POST', { name: 'Gym membership', amount: 30, due_day: 5 });
  // a current balance (re-engineering Phase 0: with only months-old data and no known balance, Payday holds optional money)
  { const a0 = (await call('/api/accounts')).json.accounts[0]; await call('/api/accounts/' + a0.id, 'PUT', { name: a0.name, balance: 2500 }); }
  const s0 = (await call('/api/subscriptions')).json; const net = s0.items.find(i => /netflix/i.test(i.name)), gym = s0.items.find(i => /gym/i.test(i.name));
  assert.ok(net && net.monthly === 15.49); assert.ok(gym && gym.source === 'bill'); assert.ok(s0.unreviewed >= 2);
  // re-engineering Phase 2: the statements show regular payments (insurance, utilities, phone, internet, card payments) that are not
  // bills yet; until they are confirmed or dismissed the monthly flow is held. Confirm them, as a person would on the review screen.
  { const ob = (await call('/api/obligations')).json; assert.equal(ob.state, 'incomplete'); assert.equal((await call('/api/state')).json.flow, null, 'held while incomplete');
    const r = (await call('/api/obligations/confirm', 'POST', { confirm: ob.proposals.map(p => ({ key: p.key })) })).json; assert.equal(r.proposals, 0); }
  const flowBefore = (await call('/api/state')).json.flow.remaining;
  await call('/api/subscriptions', 'POST', { key: net.key, name: net.name, amount: net.monthly, decision: 'cancel' }); await call('/api/subscriptions', 'POST', { key: gym.key, name: gym.name, amount: 30, decision: 'cancel' });
  const s1 = (await call('/api/subscriptions', 'POST', { key: s0.items.find(i => /spotify/i.test(i.name)).key, decision: 'could', target: 'emergency' })).json;
  assert.equal(s1.cancelMonthly, 45.49); assert.equal(s1.cancelYearly, 545.88); assert.equal(s1.couldMonthly, 11.99); assert.equal(s1.target.targetName, 'Emergency fund');
  const st = (await call('/api/state')).json; assert.ok(st.flow.remaining > flowBefore + 45, 'cancelled charges stop counting'); assert.equal(st.bills.find(b => b.name === 'Gym membership').cancelled, true);
  const pd = (await call('/api/payday')).json; const plan = pd.plans.find(p => p.status !== 'shortfall');
  assert.ok(plan, 'some paycheck is covered'); const line = plan.lines.find(l => l.kind === 'sub_savings'); assert.equal(line.amount, 22.75); assert.ok(line.name.includes('Emergency fund'));
  assert.ok(!pd.plans.some(p => p.lines.some(l => /gym/i.test(l.name))), 'cancelled bill no longer reserved');
  const g = (await call('/api/game')).json; assert.ok(g.recent.some(e => e.key.startsWith('sub_cancel:')));
});
test('giving: off the top or after bills, as a percent of each paycheck', async () => {
  await call('/api/profile', 'POST', { key: 'giving_pct', value: 10, provenance: 'verified' }); await call('/api/profile', 'POST', { key: 'giving_name', value: 'Tithe', provenance: 'verified' }); await call('/api/profile', 'POST', { key: 'giving_when', value: 'first', provenance: 'verified' });
  let pl = (await call('/api/payday')).json.plans[0]; assert.equal(pl.lines[0].kind, 'giving'); assert.equal(pl.lines[0].amount, 160); assert.ok(pl.actions.some(a => a.includes('Tithe')), 'the giving action is listed (a shortfall note may come first now that confirmed bills count - re-engineering Phase 2)');
  await call('/api/profile', 'POST', { key: 'giving_when', value: 'after', provenance: 'verified' });
  pl = (await call('/api/payday')).json.plans.find(p => p.status !== 'shortfall'); const gi = pl.lines.findIndex(l => l.kind === 'giving'), mi = pl.lines.findIndex(l => l.kind === 'bill'); assert.ok(gi > mi);
  const shortPlan = PD.generatePlans({ frequency: 'monthly', anchor: '2026-12-01', expected: 1000, bills: [{ name: 'Rent', amount: 950, dueDay: 2 }], giving: { pct: 10, name: 'Giving', first: true }, count: 1 }).plans[0];
  assert.equal(shortPlan.status, 'shortfall'); assert.ok(PD.actionList(shortPlan).some(a => /after bills/.test(a)), 'honest note when giving first makes a check short');
});
test('budgets warn in yellow at 80% and red when over; trends flag spikes with the biggest charge', async () => {
  const bd = (await call('/api/budget')).json; const din = bd.rows.find(r => r.category === 'Dining'); assert.ok(['warn', 'over', 'ok'].includes(din.level));
  await call('/api/budgets', 'POST', { category: 'Gas', amount: 1 }); const b2 = (await call('/api/budget')).json; assert.ok(b2.alerts.some(a => a.category === 'Gas' && a.level === 'over'));
  const gas = b2.rows.find(r => r.category === 'Gas'); await call('/api/budgets', 'POST', { category: 'Gas', amount: Math.round(gas.actual / 0.9) }); assert.equal((await call('/api/budget')).json.rows.find(r => r.category === 'Gas').level, 'warn');
  await call('/api/paste', 'POST', { accountId: (await call('/api/accounts')).json.accounts[0].id, text: 'Date,Description,Amount\n2026-07-02,Fancy Steakhouse,-180.00\n2026-07-03,Kroger,-40.00\n2026-07-04,Shell,-30.00\n2026-07-05,Amazon,-20\n2026-07-06,Taco Bell,-9\n' });
  const tr = (await call('/api/trends')).json; assert.equal(tr.latest, '2026-07'); const d = tr.rows.find(r => r.category === 'Other' || /Dining/.test(r.category));
  assert.ok(tr.rows.length > 3); assert.ok(tr.spikes.length >= 1 || d); const sp = tr.rows.find(r => r.spike); if (sp) assert.ok(sp.note.includes('Biggest'));
});
test('export -> import keeps rules, aliases and subscription decisions', async () => {
  const ex = (await call('/api/export')).json; assert.ok(ex.cat_rules.length && ex.sub_reviews.length && ex.cat_alias.length);
  const T2 = (await call('/api/signup', 'POST', { name: 'Copy', password: 'copy-long-password' }, null)).json.token; assert.equal((await call('/api/import', 'POST', { data: ex }, T2)).status, 200);
  const s = (await call('/api/subscriptions', 'GET', null, T2)).json; assert.equal(s.cancelMonthly, 45.49); assert.ok((await call('/api/categories', 'GET', null, T2)).json.rules.length);
});
test('average-based budgets stay quiet unless clearly over; your own budgets warn at 80%', async () => {
  const b = (await call('/api/budget')).json; for (const r of b.rows.filter(r => r.source === 'your average')) assert.ok(r.level === 'ok' || (r.actual > r.budget * 1.15 && r.actual - r.budget >= 25), r.category);
  assert.ok(b.alerts.every(a => b.rows.find(r => r.category === a.category).source === 'you set' || a.level === 'over'));
});
