const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv, T;
const call = async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(T ? { authorization: 'Bearer ' + T } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { const { server } = createApp(D.open(':memory:')); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; T = (await call('/api/signup', 'POST', { email: 'p@x.com', password: 'a-long-password-1' })).json.token; });
test.after(() => srv.close());
test('payday flow end to end', async () => {
  assert.ok((await call('/api/payday')).json.missing.length > 0);
  const soon = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  for (const [k, v] of [['pay_schedule', 'biweekly'], ['paycheck_amount', 1800], ['next_payday', soon], ['emergency_saved', 0]]) await call('/api/profile', 'POST', { key: k, value: v, provenance: 'verified' });
  await call('/api/bills', 'POST', { name: 'Rent', amount: 1100, due_day: 1 }); await call('/api/bills', 'POST', { name: 'Phone', amount: 60, due_day: 20 });
  await call('/api/debts', 'POST', { name: 'Card', balance: 800, apr: 29.9, min_payment: 35, due_day: 10 });
  const g = (await call('/api/payday')).json; assert.equal(g.plans.length, 6); assert.ok(g.plans.every(p => p.allocated <= p.income + 0.01));
  const s = await call('/api/payday/start', 'POST', { actual: 1500 }); assert.equal(s.status, 200); assert.equal(s.json.plan.income, 1500); assert.ok(s.json.plan.actions.length > 2);
  assert.ok(s.json.plan.allocated <= 1500.005);
  const over = await call('/api/payday/adjust', 'POST', { date: s.json.date, overrides: { personal: 5000 } }); assert.equal(over.status, 400);
  const ok = await call('/api/payday/adjust', 'POST', { date: s.json.date, overrides: { personal: 10 } }); assert.equal(ok.status, 200);
  const c = await call('/api/payday/confirm', 'POST', { date: s.json.date, confirmed: { 'ess:groceries': 400 } }); assert.equal(c.status, 200);
  assert.ok(Array.isArray(c.json.comparison.rows));
});
test('debt engine API + approval links into payday plan', async () => {
  await call('/api/debts', 'POST', { name: 'Big', balance: 3000, apr: 24.99, min_payment: 90, due_day: 9 });
  const plan = (await call('/api/debt/plan?extra=50')).json; assert.equal(plan.neverInitiatesPayments, true); assert.ok(plan.results.avalanche.debtFreeDate); assert.ok(plan.scenarios.length >= 5); assert.ok(plan.explanation);
  assert.equal((await call('/api/debt/approve', 'POST', { strategy: 'nonsense', extra: 1 })).status, 400);
  assert.equal((await call('/api/debt/approve', 'POST', { strategy: 'snowball', extra: 50 })).status, 200);
  const g = (await call('/api/payday')).json; const withExtra = g.plans.find(p => p.debtImpact); if (withExtra) assert.ok(withExtra.actions[0].includes('debt-free date'));
  assert.equal((await call('/api/debt/plan')).json.approved.strategy, 'snowball');
});
test('confirming payday payments lowers debt balances once (no double apply); onboarding + ics + report', async () => {
  const dts = (await call('/api/debts')).json; const card = dts.find(d => d.name === 'Card'); const before = card.balance;
  const g = (await call('/api/payday')).json; const pl = g.plans.find(p => p.lines.some(l => l.debt === 'Card' && l.amount > 0)); const line = pl.lines.find(l => l.debt === 'Card' && l.amount > 0);
  const c1 = await call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [line.key]: 35 } }); assert.equal(c1.json.balanceUpdates[0].to, Math.round((before - 35) * 100) / 100);
  const c2 = await call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [line.key]: 35 } }); assert.equal(c2.json.balanceUpdates.length, 0);
  assert.equal((await call('/api/debts')).json.find(d => d.name === 'Card').balance, Math.round((before - 35) * 100) / 100);
  const st = (await call('/api/state')).json; assert.ok(st.onboarding.length === 6 && st.onboarding.some(o => o.done));
  const ics = await fetch(base + '/api/calendar.ics', { headers: { authorization: 'Bearer ' + T } }); const txt = await ics.text(); assert.ok(txt.startsWith('BEGIN:VCALENDAR') && txt.includes('SUMMARY:Payday'));
  assert.ok((await call('/api/report/monthly')).json.markdown.includes('Vault monthly report'));
});
test('extraction apply creates/updates a debt only after confirmation, validates input', async () => {
  assert.equal((await call('/api/extract/apply', 'POST', { type: 'card_statement', fields: { apr: 29.99 } })).status, 400);
  const r = await call('/api/extract/apply', 'POST', { type: 'card_statement', name: 'Capital One', fields: { balance: 340, apr: 28.4, min_payment: 35, payment_due_date: '2026-11-18', closing_date: '2026-10-24', card_limit: 500 } }); assert.equal(r.status, 200);
  const d = (await call('/api/debts')).json.find(x => x.name === 'Capital One'); assert.equal(d.due_day, 18); assert.equal(d.closing_day, 24); assert.equal(d.prov_apr, 'verified');
  assert.equal((await call('/api/extract/apply', 'POST', { type: 'paystub', fields: { net_pay: 1203.17, pay_frequency_guess: 'biweekly', pay_date: '2026-10-30' } })).status, 200);
  // Changed in Phase 1 (P1-11): earlier in this file $1,800 was typed today; a paystub dated 2026-10-30 is older, so it no
  // longer overwrites it silently - it becomes a question, and choosing the paystub applies it.
  assert.equal((await call('/api/state')).json.profile.paycheck_amount.value, '1800');
  const c = (await call('/api/conflicts')).json.find(x => x.field === 'paycheck_amount'); assert.ok(c); assert.match(c.text, /paystub confirmed by user dated 2026-10-30 says the take-home pay is 1203.17/);
  assert.equal((await call('/api/conflicts/' + c.id, 'POST', { use: 'document' })).status, 200);
  assert.equal((await call('/api/state')).json.profile.paycheck_amount.value, '1203.17');
});
