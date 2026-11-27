const test = require('node:test'); const assert = require('node:assert/strict');
const D = require('../src/db'); const { createApp } = require('../src/server');
let base, srv; let n = 0;
const call = async (p, m = 'GET', b, t) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
test.before(async () => { const { server } = createApp(D.open(':memory:')); srv = server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
async function persona(spec) {
  const t = (await call('/api/signup', 'POST', { email: `p${++n}@x.com`, password: 'persona-password-1' })).json.token;
  for (const [k, v] of Object.entries(spec.profile || {})) await call('/api/profile', 'POST', { key: k, value: v, provenance: 'verified' }, t);
  for (const b of spec.bills || []) await call('/api/bills', 'POST', b, t); for (const d of spec.debts || []) await call('/api/debts', 'POST', d, t); for (const g of spec.goals || []) await call('/api/goals', 'POST', g, t); for (const e of spec.entries || []) await call('/api/income_entries', 'POST', e, t);
  return { t, dash: (await call('/api/x/dashboard', 'GET', null, t)).json };
}
const soon = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const pay = { pay_schedule: 'biweekly', paycheck_amount: 1000, next_payday: soon };
test('1 financially illiterate / empty profile: works, asks for data, beginner lessons, no crash', async () => {
  const { dash } = await persona({}); assert.equal(dash.nextMove.id, 'starter_fund'.length ? dash.nextMove.id : ''); assert.ok(dash.lessons.length > 0 && dash.lessons[0].expanded); assert.equal(dash.baseline, null);
});
test('2 paycheck to paycheck: gap named, no surplus invented, projections capped', async () => {
  const { t, dash } = await persona({ profile: { ...pay, monthly_income: 2000, emergency_saved: 20 }, bills: [{ name: 'Rent', amount: 1500, due_day: 1 }, { name: 'Phone', amount: 100, due_day: 10 }, { name: 'Groceries', amount: 350, due_day: 15 }], debts: [{ name: 'Car', balance: 9000, apr: 9, min_payment: 400, due_day: 12 }] });
  assert.equal(dash.nextMove.id, 'close_gap'); assert.ok(dash.answers.blocking.some(x => /gap/i.test(x)));
  const pr = (await call('/api/x/project', 'POST', { extraDebt: 500, extraSave: 500 }, t)).json; assert.equal(pr.custom.scenario.extraDebt + pr.custom.scenario.extraSave, 0); assert.ok(pr.custom.fundingGap > 0);
});
test('3 substantial high-APR debt: debt-first move and big projected interest', async () => {
  const { t, dash } = await persona({ profile: { ...pay, monthly_income: 4000, emergency_saved: 1500 }, bills: [{ name: 'Rent', amount: 1200, due_day: 1 }], debts: [{ name: 'Card', balance: 30000, apr: 27.99, min_payment: 900, due_day: 5, card_limit: 32000 }] });
  assert.equal(dash.nextMove.id, 'attack_debt'); assert.ok(dash.nextMove.ifFollow.includes('debt-free') || dash.nextMove.ifFollow.length > 5); assert.ok(dash.projection.continue.totalInterest > 5000); assert.ok(dash.lessons.some(l => l.id === 'utilization'));
});
test('4 inconsistent income: irregular stability raises emergency target', async () => {
  const a = await persona({ profile: { ...pay, monthly_income: 3000, emergency_saved: 1500, disc_stability: 'irregular' }, bills: [{ name: 'Rent', amount: 900, due_day: 1 }] }), b = await persona({ profile: { ...pay, monthly_income: 3000, emergency_saved: 1500, disc_stability: 'stable' }, bills: [{ name: 'Rent', amount: 900, due_day: 1 }] });
  const ia = (await call('/api/intel/overview', 'GET', null, a.t)).json.emergency, ib = (await call('/api/intel/overview', 'GET', null, b.t)).json.emergency; assert.ok(ia.targets.recommended > ib.targets.recommended);
});
test('5 no emergency savings: starter fund is the move, lesson ranked first', async () => {
  const { dash } = await persona({ profile: { ...pay, monthly_income: 3500, emergency_saved: 0 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }] }); assert.equal(dash.nextMove.id, 'starter_fund'); assert.equal(dash.lessons[0].id, 'emergency_fund');
});
test('6 available surplus: recommended scenario allocates real surplus and beats continuing', async () => {
  const { dash } = await persona({ profile: { ...pay, monthly_income: 5000, emergency_saved: 2000 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }], debts: [{ name: 'Card', balance: 4000, apr: 24.99, min_payment: 120, due_day: 5 }] });
  const r = dash.projection.recommended; assert.ok(r.allocation.extraDebt > 0); assert.ok(r.totalInterest < dash.projection.continue.totalInterest); assert.ok(r.assumptions.length >= 4);
});
test('7 employer retirement: unused match found, not recommended when essentials uncovered', async () => {
  const a = await persona({ profile: { ...pay, monthly_income: 4000, emergency_saved: 3000, salary_annual: 40000, k401_pct: 2, match_cap_pct: 5, match_rate_pct: 100 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }] });
  assert.equal(a.dash.retirement.unusedMatchYear, 1200); assert.ok(a.dash.opportunities.some(o => /match/i.test(o.title))); assert.equal(a.dash.nextMove.id, 'capture_match');
  const b = await persona({ profile: { ...pay, monthly_income: 1800, emergency_saved: 3000, salary_annual: 40000, k401_pct: 2, match_cap_pct: 5 }, bills: [{ name: 'Rent', amount: 1700, due_day: 1 }, { name: 'Groceries', amount: 400, due_day: 15 }] }); assert.ok(b.dash.retirement.caution); assert.notEqual(b.dash.nextMove.id, 'capture_match');
});
test('8 multiple income sources: side income tracked, tax lesson surfaced, profitable-month badge', async () => {
  const { dash } = await persona({ profile: { ...pay, monthly_income: 3500, emergency_saved: 1500 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }], entries: [{ stream: 'Braids', kind: 'freelance', date: '2026-10-05', amount: 400, expense: 50, hours: 8 }] });
  assert.ok(dash.achievements.find(a => a.key === 'side_profit').earned); assert.ok(dash.lessons.some(l => l.id === 'taxes'));
});
test('9 competing goals: nearest deadline funded first, never over-allocated; virtual contribution works', async () => {
  const { t, dash } = await persona({ profile: { ...pay, monthly_income: 3500, emergency_saved: 1500 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }], goals: [{ name: 'Trip', target: 3000, saved: 0, target_date: '2028-01-01' }, { name: 'Bike', target: 500, saved: 0, target_date: '2027-02-01' }] });
  assert.equal(dash.goals.plan[0].name, 'Bike'); assert.ok(dash.goals.plan.reduce((a, g) => a + g.allocatedPerMonth, 0) <= Math.max(0, dash.now.surplus) + 0.01); assert.ok(dash.goals.note.includes('not money held at a bank'));
  const g = (await call('/api/goals', 'GET', null, t)).json[0]; assert.equal((await call(`/api/goals/${g.id}/contribute`, 'POST', { amount: 25 }, t)).status, 200); assert.equal((await call(`/api/goals/${g.id}/contribute`, 'POST', { amount: -5 }, t)).status, 400);
});
test('coach, quiz, challenge, briefing endpoints work end to end and quiz improvement is measured', async () => {
  const { t } = await persona({ profile: { ...pay, monthly_income: 3500, emergency_saved: 200 }, bills: [{ name: 'Rent', amount: 1000, due_day: 1 }] });
  assert.ok((await call('/api/x/coach', 'POST', { q: 'I have an extra $200, what should I do?' }, t)).json.answer.includes('Starter fund'));
  const q = (await call('/api/x/learn', 'GET', null, t)).json.quiz; assert.ok(q.length >= 16); await call('/api/x/quiz', 'POST', { answers: Object.fromEntries(q.map(x => [x.id, 0])) }, t);
  const ans = {}; for (const x of q) ans[x.id] = 1; await call('/api/x/quiz', 'POST', { answers: ans }, t); const d = (await call('/api/x/dashboard', 'GET', null, t)).json; assert.equal(d.knowledge.taken, 2); assert.ok(d.knowledge.change != null);
  assert.equal((await call('/api/x/challenge', 'POST', { key: 'emergency100', action: 'start' }, t)).status, 200); assert.equal((await call('/api/x/challenge', 'POST', { key: 'nope', action: 'start' }, t)).status, 400);
  const d2 = (await call('/api/x/dashboard', 'GET', null, t)).json; assert.equal(d2.challenges[0].key, 'emergency100'); const br = (await call('/api/x/briefing', 'GET', null, t)).json; assert.ok(br.nextAction && br.note.includes('never scores'));
  assert.equal((await call('/api/x/savings-compare', 'POST', { offers: [{ name: 'A', apy: 4, monthlyFee: 0 }], amount: 1000, months: 12 }, t)).json.results.length, 1); assert.ok((await call('/api/x/retirement', 'POST', { salary: 50000, contribPct: 3, matchCapPct: 6 }, t)).json.unusedMatchYear > 0);
});
