'use strict';
const { newApp, importText, F, REPO, FIXED } = require('./harness');
const PD = require(REPO + '/src/payday');
const R = []; const rec = (id, title, expected, observed, status, notes = '') => R.push({ id, title, expected, observed, status, notes });
const prof = async (app, tok, o) => { for (const [key, value] of Object.entries(o)) { const r = await app.call('/api/profile', 'POST', { key, value, provenance: 'verified' }, tok); if (r.status !== 200) throw new Error('profile ' + key + ' ' + JSON.stringify(r.j)); } };
(async () => {
  // ---------- T06 snapshot already includes today's paycheck ----------
  { const app = await newApp(); const tok = await app.signup('Snapshot Person');
    const acc = (await app.call('/api/accounts', 'GET', null, tok)).j.accounts[0];
    await app.call('/api/accounts/' + acc.id, 'PUT', { name: 'Checking', balance: 1600 }, tok);
    await prof(app, tok, { pay_schedule: 'biweekly', paycheck_amount: 1500, next_payday: FIXED });
    await app.call('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 25 }, tok);
    const pd = (await app.call('/api/payday', 'GET', null, tok)).j; const first = pd.plans.find(p => p.payDate >= FIXED);
    const row = first && first.byAccount && first.byAccount.accounts[0];
    rec('T06', 'Balance typed today (1600) already includes today\'s 1500 paycheck', 'Plan starts from 1600, not 3100; as-of ordering respected',
      `first plan payDate=${first && first.payDate} income=${first && first.income}; per-account start=${row && row.start} (balance date ${row && row.startDate}) + income ${row && row.income} => available ${row && (row.start + row.income)}; combined=${JSON.stringify(first && first.byAccount && first.byAccount.combined)}`,
      row && row.start + row.income > 1600.005 ? 'FAIL' : 'PASS', 'No field records whether the typed or statement balance already contains the paycheck; src/accountplan.js:15 adds plan.income to the start balance whenever payDate >= today (src/server.js:156).');
    app.close(); }

  // ---------- T07 per-account, no new income ----------
  { const app = await newApp(); const tok = await app.signup('Two Pots');
    const a0 = (await app.call('/api/accounts', 'GET', null, tok)).j.accounts[0];
    await app.call('/api/accounts/' + a0.id, 'PUT', { name: 'Account A', balance: 800 }, tok);
    const bId = (await app.call('/api/accounts', 'POST', { name: 'Account B', type: 'checking' }, tok)).j.id; await app.call('/api/accounts/' + bId, 'PUT', { balance: 0 }, tok);
    const r1 = (await app.call('/api/bills', 'POST', { name: 'Rent', amount: 700, due_day: 25 }, tok)).j; const r2 = (await app.call('/api/bills', 'POST', { name: 'City Power', amount: 200, due_day: 26 }, tok)).j;
    const bills = (await app.call('/api/bills', 'GET', null, tok)).j; const idOf = n => bills.find(b => b.name === n).id;
    await app.call('/api/bills/' + idOf('Rent'), 'PUT', { paid_from_account_id: a0.id }, tok); await app.call('/api/bills/' + idOf('City Power'), 'PUT', { paid_from_account_id: bId }, tok);
    await prof(app, tok, { pay_schedule: 'monthly', paycheck_amount: 0, next_payday: '2026-12-15', deposit_account_id: a0.id });
    const pd = (await app.call('/api/payday', 'GET', null, tok)).j; const first = pd.plans[0]; const ba = first && first.byAccount;
    rec('T07', 'A 800 / obligations 700; B 0 / obligations 200; no new income', 'Max transferable 100 before buffer; at least 100 combined shortfall; never promises B is covered',
      `missing=${JSON.stringify(pd.missing)}; first plan ${first && first.payDate} income=${first && first.income} status=${first && first.status} unfunded=${JSON.stringify(first && first.unfunded)}; per-account obligations=${ba && JSON.stringify(ba.accounts.map(x => [x.name, x.start, x.obligations]))}; moves=${ba && JSON.stringify(ba.moves.map(m => [m.fromName, m.toName, m.amount]))}; per-account shortfall=${ba && ba.shortfall}; text=${ba && JSON.stringify(ba.text)}`,
      'TBD');
    R[R.length - 1].raw = { warnings: pd.warnings };
    app.close(); }

  // ---------- T08 deficit month ----------
  { const app = await newApp(); const tok = await app.signup('Deficit');
    await prof(app, tok, { pay_schedule: 'monthly', paycheck_amount: 2000, next_payday: '2026-12-01', emergency_saved: 0 });
    for (const [n, a, d] of [['Rent', 1500, 3], ['Car loan', 600, 10], ['Utilities', 400, 15]]) await app.call('/api/bills', 'POST', { name: n, amount: a, due_day: d }, tok);
    await app.call('/api/goals', 'POST', { name: 'Vacation', target: 1000, saved: 0 }, tok);
    const pd = (await app.call('/api/payday', 'GET', null, tok)).j; const p = pd.plans.find(x => x.payDate === '2026-12-01');
    const optional = p.lines.filter(l => ['emergency', 'extra_debt', 'goal', 'personal', 'buffer', 'giving', 'sub_savings'].includes(l.kind) && l.amount > 0);
    const short = p.unfunded.reduce((s, u) => s + u.short, 0);
    rec('T08', 'Monthly income 2000, obligations 2500', 'Deficit 500; no optional savings/extra debt funded; actionable shortage plan',
      `status=${p.status}; unfunded=${JSON.stringify(p.unfunded)} (total ${short}); optional lines funded=${optional.length}; warnings=${JSON.stringify(pd.warnings)}; actions=${JSON.stringify(p.actions.filter(a => /NOT COVERED/.test(a)))}`,
      p.status === 'shortfall' && Math.abs(short - 500) < 0.01 && !optional.length ? 'PASS' : 'FAIL');
    app.close(); }

  // ---------- T09 safe-to-spend ----------
  { const app = await newApp(); const tok = await app.signup('Safe Spend');
    const a0 = (await app.call('/api/accounts', 'GET', null, tok)).j.accounts[0]; await app.call('/api/accounts/' + a0.id, 'PUT', { balance: 1250 }, tok);
    await prof(app, tok, { pay_schedule: 'biweekly', paycheck_amount: 0, next_payday: '2026-11-27' });
    await app.call('/api/bills', 'POST', { name: 'Phone and power', amount: 650, due_day: 20 }, tok);
    const g = (await app.call('/api/game', 'GET', null, tok)).j; const pd = (await app.call('/api/payday', 'GET', null, tok)).j;
    rec('T09', 'Cash 1250, bills 650, rent reserve 250, essentials 175, buffer 100', 'Safe-to-spend 75; a 120 purchase exceeds it by 45; stale balance warns',
      `No safe-to-spend or "can I afford it" endpoint exists (searched src/ for safe-to-spend/afford). Nearest feature: Money weather perDay=${g.weather && g.weather.perDay}, headline "${g.weather && g.weather.headline}"; payday first plan personal allowance=${pd.plans[0] && (pd.plans[0].lines.find(l => l.kind === 'personal') || {}).amount}`,
      'NOT BUILT', 'The payday plan allocates the paycheck, not the cash on hand; no reserve ledger exists to subtract a rent reserve or a buffer from today\'s balance.');
    app.close(); }

  // ---------- T10 schedules and date edges (engine-level) ----------
  { const bw = PD.generatePaydates({ frequency: 'biweekly', anchor: '2026-01-02', count: 27 });
    const yr = bw.filter(d => d.startsWith('2026')).length; const threeMonths = Object.entries(bw.reduce((o, d) => (o[d.slice(0, 7)] = (o[d.slice(0, 7)] || 0) + 1, o), {})).filter(([, n]) => n === 3).map(([k]) => k);
    const sm = PD.generatePaydates({ frequency: 'semi-monthly', anchor: '2028-02-01', count: 4, payDays: [15, 31] });
    const occ = PD.occurrences([{ name: 'Rent', amount: 1000, dueDay: 1 }, { name: 'Gym', amount: 30, dueDay: 31 }, { name: 'Leap', amount: 5, dueDay: 29 }], '2028-01-15', '2028-04-02');
    const keys = occ.map(o => o.key); const uniq = new Set(keys).size === keys.length;
    const plans = PD.generatePlans({ frequency: 'biweekly', anchor: '2026-01-02', expected: 1000, count: 6, bills: [{ name: 'Rent', amount: 1200, dueDay: 1 }] });
    const rentFunding = {}; for (const p of plans.plans) for (const l of p.lines.filter(l => l.kind === 'bill')) (rentFunding[l.name.replace(/ \(\d\/\d\)/, '') + ' due ' + l.due] ||= []).push(`${p.payDate}:${l.amount}`);
    const variable = PD.generatePlans({ frequency: 'irregular', irregularDates: ['2026-12-04', '2026-12-18'], expectedByDate: { '2026-12-04': 900 }, expected: 0, count: 2, bills: [{ name: 'Rent', amount: 1000, dueDay: 1 }] });
    const sameDay = PD.generatePlans({ frequency: 'monthly', anchor: '2026-12-01', expected: 2000, count: 2, bills: [{ name: 'Rent', amount: 1000, dueDay: 1 }] });
    rec('T10', 'Biweekly, rent on the 1st, 3-paycheck months, Feb 29, same-day pay/bill, variable pay', 'Correct windows, reservation carryover, unique occurrences; unreceived money never treated as guaranteed',
      `biweekly 2026 paychecks=${yr} (expect 26); 3-paycheck months=${threeMonths.join(',')}; semi-monthly days 15/31 in Feb 2028 -> ${sm.join(',')}; occurrences Jan 15-Apr 2 2028: ${occ.map(o => o.name + '@' + o.due).join(', ')}; keys unique=${uniq}; rent funding across checks (first plans): ${JSON.stringify(Object.fromEntries(Object.entries(rentFunding).slice(0, 3)))}; irregular: check 2 (no amount entered) income=${variable.plans[1] && variable.plans[1].income}, status=${variable.plans[1] && variable.plans[1].status}; same-day pay+rent: ${sameDay.plans[0].lines.filter(l => l.kind === 'bill').map(l => l.name + ' ' + l.amount + ' due ' + l.due).join(';')}`,
      yr === 26 && uniq ? 'PASS' : 'FAIL', 'Engine-level check of src/payday.js; expected amounts are user-entered (the plan uses the typed take-home for future checks and labels them expected, not received).');
  }
  console.log(JSON.stringify(R, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
