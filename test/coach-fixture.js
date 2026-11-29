'use strict';
// Synthetic person for the coach-repair acceptance tests. Made-up names and numbers only - no real statements.
const D = require('../src/db'); const { createApp } = require('../src/server');
const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const FIX = {
  income: 2400, paycheck: 1107.69, schedule: 'biweekly', nextPayday: 3,
  bills: [['Rent', 1200, 1], ['Phone', 60, 9], ['Car insurance', 140, 14]],
  debts: [['Visa', 9000, 24.99, 270, 22], ['Store card', 400, 29, 25, 26]],
  goals: [['Emergency fund', 3600, 0, 1, 365], ['Moving fund', 1200, 0, 2, null]],
  checking: 1500,
};
async function start() {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  let n = 0;
  const mk = t => async (p, m = 'GET', body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: body ? JSON.stringify(body) : undefined }); return r.json().catch(() => null); };
  async function person(opt = {}) {
    const t = (await mk()('/api/signup', 'POST', { name: 'Coach fixture ' + (++n), password: 'coach-fixture-password' })).token; const c = mk(t);
    for (const [key, value] of [['monthly_income', String(FIX.income)], ['pay_schedule', FIX.schedule], ['paycheck_amount', String(FIX.paycheck)], ['next_payday', day(FIX.nextPayday)]]) await c('/api/profile', 'POST', { key, value, provenance: 'verified' });
    for (const [name, amount, due_day] of FIX.bills) if (!(opt.noRent && name === 'Rent')) await c('/api/bills', 'POST', { name, amount, due_day });
    for (const [name, balance, apr, min_payment, due_day] of FIX.debts) await c('/api/debts', 'POST', { name, balance, apr, min_payment, due_day, interest_method: 'monthly' });
    for (const [name, target, saved, priority, inDays] of FIX.goals) await c('/api/goals', 'POST', { name, target, saved, priority, ...(inDays ? { target_date: day(inDays) } : {}) });
    const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
    FIX.goals.forEach(([name, , , priority]) => db.prepare('UPDATE goals SET priority=? WHERE user_id=? AND name=?').run(priority, uid, name)); // priority has no edit screen yet; set here
    const a = (await c('/api/accounts')).accounts[0]; await c('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: opt.checking ?? FIX.checking });
    return { c, ask: async q => c('/api/coach2', 'POST', { q }), db, uid };
  }
  return { db, srv, person, close: () => srv.close() };
}
module.exports = { FIX, start, day };
