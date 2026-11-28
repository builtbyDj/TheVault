'use strict';
const { newApp, importText, F, REPO, FIXED } = require('./harness');
const DB = require(REPO + '/src/debt');
const R = []; const rec = (id, title, expected, observed, status, notes = '') => R.push({ id, title, expected, observed, status, notes });
const prof = async (app, tok, o) => { for (const [key, value] of Object.entries(o)) { const r = await app.call('/api/profile', 'POST', { key, value, provenance: 'verified' }, tok); if (r.status !== 200) throw new Error('profile ' + key + ' ' + JSON.stringify(r.j)); } };
(async () => {
  // ---------- T11 fixed-principal loan, monthly interest, payment confirmed twice ----------
  { const sim = DB.simulate([{ name: 'Loan', balance: 1000, apr: 12, minPayment: 100 }], 100, 'avalanche', { startYM: '2026-11' });
    const app = await newApp(); const tok = await app.signup('Loan Payer');
    await app.call('/api/debts', 'POST', { name: 'Loan', balance: 1000, apr: 12, min_payment: 100, due_day: 20 }, tok); app.db.prepare("UPDATE debts SET balance_date='2026-10-17'").run(); // the balance was known one month (30 days) ago
    await prof(app, tok, { pay_schedule: 'monthly', paycheck_amount: 2000, next_payday: '2026-12-01' }); await app.call('/api/bills', 'POST', { name: 'Rent', amount: 500, due_day: 3 }, tok);
    const pd = (await app.call('/api/payday', 'GET', null, tok)).j; const pl = pd.plans[0]; const minLine = pl.lines.find(l => l.kind === 'min');
    const c1 = (await app.call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [minLine.key]: 100 } }, tok)).j;
    const c2 = (await app.call('/api/payday/confirm', 'POST', { date: pl.payDate, confirmed: { [minLine.key]: 100 } }, tok)).j;
    const d = (await app.call('/api/debts', 'GET', null, tok)).j[0];
    rec('T11', '1000 principal, 12% nominal, monthly interest, 100 payment, confirm twice', 'Interest 10, principal reduction 90, closing 910; second confirm changes nothing',
      `engine month 1: interest ${sim.schedule[0].interest}, balance after month 1 = ${sim.series[1]}; payday confirm #1 balanceUpdates=${JSON.stringify(c1.balanceUpdates)}; confirm #2 balanceUpdates=${JSON.stringify(c2.balanceUpdates)}; stored balance=${d.balance} (prov ${d.prov_balance})`,
      'PARTIAL', 'Projection engine is correct (910). Recording a payment subtracts the full 100 from principal (900) and labels the result "estimate: ignores interest since your last statement" (src/server.js:537). Idempotent on re-confirm.');
    app.close(); }
  // ---------- T12 daily simple interest ----------
  { const sim = DB.simulate([{ name: 'Daily loan', balance: 1000, apr: 12, minPayment: 100 }], 100, 'avalanche', { startYM: '2026-11' });
    rec('T12', 'Daily simple interest, actual/365, 30 days, payment 100', 'Interest ~9.86, balance ~909.86, or an explicit unsupported-model label',
      `engine has no day-count or simple-interest mode; month-1 interest=${sim.schedule[0].interest} (monthly APR/12), balance ${sim.series[1]}; assumptions shown to the user: ${JSON.stringify(sim.assumptions)}`,
      'PARTIAL', 'Unsupported convention, but the monthly-compounding assumption is stated on the Debt plan (src/debt.js:75). Difference here is $0.14 for one month.');
  }
  // ---------- T13 minimum below interest ----------
  { const app = await newApp(); const tok = await app.signup('Growing Debt');
    await app.call('/api/debts', 'POST', { name: 'Store card', balance: 1000, apr: 24, min_payment: 10, due_day: 5 }, tok);
    const plan = (await app.call('/api/debt/plan', 'GET', null, tok)).j; const r = plan.results[plan.strategy];
    const st = (await app.call('/api/x/dashboard', 'GET', null, tok)).j;
    rec('T13', '1000 at 24% APR, payment 10', 'First month interest 20; balance 1010; no fictitious debt-free date',
      `issues=${JSON.stringify(plan.issues)}; feasible=${r.feasible} stalled=${r.stalled} debtFreeDate=${r.debtFreeDate}; month-1 interest=${r.interestSeries && r.interestSeries[1]}, balance after month 1=${r.series && r.series[1]}; dashboard debtFree=${JSON.stringify(st.debtFree || (st.debt && st.debt.debtFree) || null)}`,
      r.debtFreeDate == null && r.series && Math.abs(r.series[1] - 1010) < 0.01 ? 'PASS' : 'FAIL');
    app.close(); }
  // ---------- T14 promo / deferred / zero limit / fees / cash advance ----------
  { const out = {};
    const v = DB.validateDebts([{ name: 'Promo no end', balance: 800, apr: 25, minPayment: 30, promoApr: 0 }, { name: 'Zero limit', balance: 300, apr: 20, minPayment: 25, cardLimit: 0 }]); out.questions = v.questions.map(q => q.question);
    out.util = DB.utilizationOpportunities([{ name: 'Zero limit', balance: 300, cardLimit: 0 }, { name: 'No limit', balance: 200 }]);
    const promo = DB.simulate([{ name: 'Deferred-interest card', balance: 1200, apr: 26.99, minPayment: 40, promoApr: 0, promoEnds: '2027-05-01' }], 40, 'avalanche', { startYM: '2026-11' });
    out.promoMonth7Interest = promo.interestSeries.slice(0, 8);
    const fee = DB.simulate([{ name: 'Fee card', balance: 500, apr: 20, minPayment: 50, annualFee: 95 }], 50, 'avalanche', { startYM: '2026-11' }); out.feeTotal = fee.totalFees;
    const bt = DB.balanceTransfer({ balance: 3000, currentApr: 24, monthlyPayment: 150 }); out.bt = { note: bt.note, assumedPostPromoApr: 25 };
    const app = await newApp(); const tok = await app.signup('Card Edge'); const nan = await app.call('/api/debts', 'POST', { name: 'Bad', balance: 'abc', apr: 'x', min_payment: '' }, tok); out.badInput = { status: nan.status, stored: (await app.call('/api/debts', 'GET', null, tok)).j };
    const plan = (await app.call('/api/debt/plan', 'GET', null, tok)).j; out.badPlan = { issues: plan.issues, results: Object.fromEntries(Object.entries(plan.results).map(([k, r]) => [k, { feasible: r.feasible, empty: r.empty }])) };
    app.close();
    rec('T14', 'Promo expiry, deferred interest, zero/missing limit, fees, cash advance, new borrowing', 'Supported models correct; unsupported clearly blocked or labelled; no division by zero; no fabricated benefit',
      JSON.stringify(out), 'PARTIAL', 'Zero/missing limits are skipped (no division by zero). Promo without end date is blocked with a question. Deferred interest is NOT modelled: a 0% deferred-interest promo shows zero interest during the promo and no retroactive charge, which overstates the benefit. Cash-advance APR/fees and new borrowing are not modelled. balanceTransfer() defaults the post-promo APR to 25% when not supplied (src/server.js:509, src/debt.js:119).');
  }
  // ---------- T15 refinance ----------
  rec('T15', 'Refinance offer: lower payment, longer term, fees', 'Full cost and break-even; no guaranteed approval', 'No refinance/consolidation/amortization comparison exists in src/ (grep refinanc|consolidat|amortiz: no matches). Only a balance-transfer comparison (src/debt.js:119-126).', 'NOT BUILT');
  // ---------- T16 virtual buckets over-allocated ----------
  { const app = await newApp(); const tok = await app.signup('Buckets');
    await prof(app, tok, { emergency_saved: 500 });
    const sv = (await app.call('/api/accounts', 'POST', { name: 'Savings', type: 'savings' }, tok)).j.id; await app.call('/api/accounts/' + sv, 'PUT', { balance: 500 }, tok);
    await app.call('/api/goals', 'POST', { name: 'Car fund', target: 2000, saved: 400 }, tok); await app.call('/api/goals', 'POST', { name: 'Trip', target: 1000, saved: 300 }, tok);
    const dash = (await app.call('/api/x/dashboard', 'GET', null, tok)).j; const g = (await app.call('/api/game', 'GET', null, tok)).j;
    const st = (await app.call('/api/state', 'GET', null, tok)).j; const s = st.state || st;
    const flagged = JSON.stringify(dash).match(/over.?allocat|more than you have|exceed/i);
    rec('T16', 'Buckets total 700 against verified savings 500', 'Flag the 200 over-allocation or prevent it; no fictitious savings or achievement',
      `goals saved total=${s.goals.reduce((a, x) => a + (x.saved || 0), 0)} vs emergency_saved=500 and savings account 500; over-allocation flagged anywhere in dashboard: ${!!flagged}; achievements earned: ${(g.achievements || []).filter(a => a.earned).map(a => a.label).join(', ')}`,
      flagged ? 'PASS' : 'FAIL', 'Goal "saved" amounts are typed earmarks with no link to an account balance (src/db.js goals table has no account column).');
    app.close(); }
  // ---------- T17 baseline before an existing debt is added ----------
  { const app = await newApp(); const tok = await app.signup('Baseline');
    await app.call('/api/debts', 'POST', { name: 'Card A', balance: 1000, apr: 20, min_payment: 40, due_day: 5 }, tok);
    await app.call('/api/x/dashboard', 'GET', null, tok); // first visit captures the baseline
    await app.call('/api/debts', 'POST', { name: 'Old student loan (already owed)', balance: 8000, apr: 5, min_payment: 90, due_day: 12 }, tok);
    const b = (await app.call('/api/x/briefing', 'GET', null, tok)).j; const dash = (await app.call('/api/x/dashboard', 'GET', null, tok)).j;
    rec('T17', 'Baseline captured, then an already-existing debt is added', 'Discovery is separated from real progress; no false debt increase',
      `briefing improved=${JSON.stringify(b.improved)} declined=${JSON.stringify(b.declined)}; dashboard progress=${JSON.stringify(dash.progress || dash.baseline || null).slice(0, 300)}`,
      /up \$8,000/.test(JSON.stringify(b.declined)) ? 'FAIL' : 'CHECK');
    app.close(); }
  console.log(JSON.stringify(R, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
