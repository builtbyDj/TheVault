'use strict';
const INT = require('./integrity');
// Phase 3 routes: the decision simulator (one shared scenario model for every decision type and life event), saved scenarios
// that are isolated from actual data and flagged stale when the baseline changes, the Goal Architect, the shared concepts,
// the Personal Financial Inbox and the transformation roadmap. Engines: scenarios.js, inbox.js, loans.js, debt.js.
const S = require('./scenarios'), INB = require('./inbox'), LN = require('./loans'), I = require('./intel');
const C = x => Math.round(Number(x || 0) * 100), Dd = c => Math.round(c) / 100;
const PPY = { weekly: 52, biweekly: 26, 'semi-monthly': 24, semimonthly: 24, monthly: 12 };

function makePhase3(x) {
  const { db, json, body, compute, todayStr, P1, D } = x;
  const now = () => new Date().toISOString();
  const prof = (st, k) => (st.profile[k] || {}).value;

  // ---------- the baseline every scenario is laid over: today's verified numbers, with their snapshot ID ----------
  function baseline(uid) {
    const st = compute(db, uid); const r = P1.run(uid, 30); const fl = st.flow; const today = todayStr();
    const cash = r.fc.accounts.reduce((s, a) => s + C(a.start), 0);
    const txs = db.prepare("SELECT substr(date,1,7) m, sum(amount) s FROM transactions WHERE user_id=? AND (xfer IS NULL OR xfer NOT IN ('auto','yes','mark','maybe')) GROUP BY m ORDER BY m").all(uid).slice(-6);
    const nets = txs.length >= 3 ? txs.slice(0, -1).map(t => t.s) : []; const mean = nets.length ? nets.reduce((a, b) => a + b, 0) / nets.length : 0;
    const swing = nets.length >= 2 ? Math.round(Math.sqrt(nets.reduce((a, b) => a + (b - mean) ** 2, 0) / nets.length) * 100) / 100 : null;
    const saved = st.savingsVerified ?? (prof(st, 'emergency_saved') != null ? Number(prof(st, 'emergency_saved')) : 0);
    const efTarget = st.emergency && st.emergency.target ? st.emergency.target : null;
    return { today, snapshotId: P1.snapshotId(uid), cash: Dd(cash), saved, monthlyIncome: fl ? fl.income : (st.income.monthly || null), monthlyObligations: fl ? fl.fixed : null, monthlyFlexible: fl ? fl.flexible : 0,
      ...(() => { const ig = INT.forUser(db, uid, today); const by = ig.suspend.margins || []; return { marginsHeld: !!ig.suspend.margins, heldNeeds: ig.issues.filter(i => by.includes(i.code)).map(i => (i.fix && i.fix.label) || i.text) }; })(), reserve: r.inp.reserve, emergencyTarget: efTarget, monthlySwing: swing, paychecksPerYear: PPY[prof(st, 'pay_schedule')] || 12, cashGate: r.gate.level,
      debts: st.debts.filter(d => (d.balance || 0) > 0).map(d => ({ id: d.id, name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment, interestMethod: d.interest_method || null })),
      sources: { income: 'Plan tab take-home pay', obligations: 'your bills and debt minimums', flexible: 'average flexible spending from your statements', cash: 'latest confirmed account balances', reserve: 'the cash cushion you chose (0 if not set)' } };
  }
  // re-engineering Phase 0: free money is unknown (not a number) while the integrity check holds margins back
  const freeMonthly = b => (b.marginsHeld || b.monthlyIncome == null || b.monthlyObligations == null ? null : Dd(C(b.monthlyIncome) - C(b.monthlyObligations) - C(b.monthlyFlexible || 0)));

  // ---------- saved scenarios: isolated, versioned against the baseline, stale when it changes ----------
  const rowOut = (row, b) => { const inputs = JSON.parse(row.inputs || '{}'); const saved = JSON.parse(row.result || 'null'); const stale = row.snapshot !== b.snapshotId;
    const fresh = stale ? S.evaluate(row.type, inputs, b) : saved;
    return { id: row.id, type: row.type, name: row.name, status: row.status, goalId: row.goal_id, created: row.created, updated: row.updated, inputs, stale, savedResult: saved, result: fresh,
      changed: stale && saved && fresh ? { feasibility: [saved.feasibility, fresh.feasibility], monthlyAfter: [saved.monthly && saved.monthly.after, fresh.monthly && fresh.monthly.after], earliest: [saved.earliestStart, fresh.earliestStart] } : null,
      staleText: stale ? 'Your numbers changed since this was saved - the result below is recalculated. Review it before approving.' : null }; };
  const scen = uid => { const b = baseline(uid); return db.prepare('SELECT * FROM scenarios WHERE user_id=? ORDER BY id DESC').all(uid).map(r => rowOut(r, b)); };

  // ---------- Goal Architect over the person's goals (debts are paid through the debt engine, never as a savings bucket) ----------
  function goalsFor(uid, b, months, straight) {
    const rows = db.prepare('SELECT * FROM goals WHERE user_id=? ORDER BY priority, id').all(uid);
    const mo = g => g.target_date ? Math.max(1, Math.round((Date.parse(g.target_date) - Date.parse(b.today)) / (30.4375 * 864e5))) : months;
    return rows.map(g => { if (g.debt_id) { const d = b.debts.find(z => z.id === g.debt_id); if (!d) return null; const m = mo(g);
      if (straight) return { name: g.name, target: d.balance, saved: 0, months: m, priority: g.priority, kind: 'debt', id: g.id };
      if (d.apr == null) return { name: g.name, target: d.balance, saved: 0, months: m, priority: g.priority, kind: 'debt', id: g.id, debtNote: `${d.name} has no APR on file, so this is straight-line and an estimate.` };
      const pay = LN.paymentFor(d.balance, d.apr, m); const extra = Dd(Math.max(0, C(pay) - C(d.minPayment || 0)));
      return { name: g.name, target: d.balance, saved: 0, months: m, priority: g.priority, kind: 'debt', id: g.id, payment: extra, debtNote: `Paying off ${d.name} in ${m} months at ${d.apr}% takes ${LN.paymentFor(d.balance, d.apr, m).toFixed(2)} a month in total; ${Number(d.minPayment || 0).toFixed(2)} is already in your bills as the minimum, so ${extra.toFixed(2)} more.` }; }
      return { name: g.name, target: g.target, saved: g.saved || 0, months: mo(g), priority: g.priority, kind: 'savings', id: g.id, accountId: g.account_id }; }).filter(Boolean);
  }
  function architectView(uid, months = 12, straight = false, custom = null) {
    const b = baseline(uid); const sur = freeMonthly(b); if (sur == null) return b.marginsHeld && b.heldNeeds.length ? { needs: b.heldNeeds, held: true, text: 'Goal plans wait until this is answered.' } : { needs: ['Your take-home income and bills (Plan tab)'], text: 'I need your income and bills before I can plan goals.' };
    const goals = custom ? custom.map((g, i) => ({ name: String(g.name || 'Goal ' + (i + 1)).slice(0, 60), target: Number(g.target), saved: Number(g.saved || 0), months: Number(g.months || months), priority: Number(g.priority || i + 1), kind: g.kind || 'savings' })).filter(g => g.target > 0) : goalsFor(uid, b, months, straight);
    const plan = S.architect({ goals, surplusMonthly: Math.max(0, sur), paychecksPerYear: b.paychecksPerYear, straightLine: straight || !!custom, today: b.today });
    return { ...plan, snapshotId: b.snapshotId, horizonMonths: months, freeMoneyFrom: 'take-home minus bills, minimums and average flexible spending', negativeFree: sur < 0 ? sur : null,
      warnings: [...(sur < 0 ? [`Your plan is already ${Math.abs(sur).toFixed(2)} a month short - no goal can be funded until that gap closes. Essentials and minimums are never cut to fund a goal.`] : []), ...plan.goals.filter(g => g.debtNote).map(g => g.debtNote)] };
  }

  // ---------- transformation roadmap: 6 months, 1 year, 2 years ----------
  function roadmap(uid) {
    const b = baseline(uid); const sur = freeMonthly(b); if (sur == null) return { needs: b.marginsHeld && b.heldNeeds.length ? b.heldNeeds : ['Your take-home income and bills (Plan tab)'] };
    const plans = [6, 12, 24].map(h => { const a = architectView(uid, h); const debts = b.debts.filter(d => d.minPayment > 0);
      const sim = debts.length ? require('./debt').simulate(debts, Dd(debts.reduce((s, d) => s + C(d.minPayment), 0) + Math.max(0, C(sur))), 'avalanche', { startYM: b.today.slice(0, 7) }) : null;
      return { horizon: h === 6 ? '6 months' : h === 12 ? '1 year' : '2 years', months: h, possibleNow: a.goals ? a.goals.filter(g => g.onTrack).map(g => g.name) : [], delayed: a.goals ? a.goals.filter(g => !g.onTrack).map(g => ({ name: g.name, status: g.status, gapMonthly: g.gapMonthly })) : [],
        gapMonthly: a.gapMonthly || 0, debtFree: sim && sim.debtFreeDate ? sim.debtFreeDate : null, cashAt: Dd(C(b.cash) + C(sur) * h),
        mustChange: (a.gapMonthly || 0) > 0 ? `To fund every goal by then: ${a.gapMonthly.toFixed(2)} a month more take-home, that much less in costs, or later dates for lower-priority goals.` : sur < 0 ? `Close the ${(-sur).toFixed(2)} a month gap first.` : 'Nothing has to change for the goals you have - keep the plan.' }; });
    return { snapshotId: b.snapshotId, freeMonthly: sur, plans, note: 'Built from your current numbers, goals and debts (interest included through the debt engine). It changes when your numbers do.' };
  }

  async function handle(uid, p, m, url, req, res) {
    if (p === '/api/sim/types' && m === 'GET') return json(res, 200, Object.fromEntries(Object.entries(S.TYPES).map(([k, v]) => [k, { label: v.label, fields: v.fields, optional: v.optional }])));
    if (p === '/api/sim/baseline' && m === 'GET') { const b = baseline(uid); return json(res, 200, { ...b, freeMonthly: freeMonthly(b) }); }
    if (p === '/api/sim/preview' && m === 'POST') { const b = await body(req); if (!S.TYPES[b.type]) return json(res, 400, { error: 'Unknown decision type.' }); return json(res, 200, S.evaluate(b.type, b.inputs || {}, baseline(uid))); }
    if (p === '/api/scenarios' && m === 'GET') return json(res, 200, { scenarios: scen(uid), note: 'Saved scenarios never change your real balances, bills or transactions.' });
    if (p === '/api/scenarios' && m === 'POST') { const b = await body(req); if (!S.TYPES[b.type]) return json(res, 400, { error: 'Unknown decision type.' }); const bl = baseline(uid); const r = S.evaluate(b.type, b.inputs || {}, bl);
      const ir = db.prepare('INSERT INTO scenarios(user_id,type,name,inputs,snapshot,result,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, b.type, String(b.name || S.TYPES[b.type].label).slice(0, 80), JSON.stringify(b.inputs || {}), bl.snapshotId, JSON.stringify(r), 'draft', now(), now());
      D.audit(db, uid, 'scenario_saved', b.type); return json(res, 200, { id: Number(ir.lastInsertRowid), result: r, scenarios: scen(uid) }); }
    { const sm = p.match(/^\/api\/scenarios\/(\d+)(\/approve|\/refresh)?$/); if (sm) { const row = db.prepare('SELECT * FROM scenarios WHERE id=? AND user_id=?').get(Number(sm[1]), uid); if (!row) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE' && !sm[2]) { db.prepare('DELETE FROM scenarios WHERE id=?').run(row.id); return json(res, 200, { scenarios: scen(uid) }); }
      if (m === 'PUT' && !sm[2]) { const b = await body(req); const bl = baseline(uid); const inputs = { ...JSON.parse(row.inputs), ...(b.inputs || {}) }; const r = S.evaluate(row.type, inputs, bl);
        db.prepare('UPDATE scenarios SET inputs=?, result=?, snapshot=?, name=coalesce(?,name), updated=? WHERE id=?').run(JSON.stringify(inputs), JSON.stringify(r), bl.snapshotId, b.name || null, now(), row.id); return json(res, 200, { result: r, scenarios: scen(uid) }); }
      if (m === 'POST' && sm[2] === '/refresh') { const bl = baseline(uid); const r = S.evaluate(row.type, JSON.parse(row.inputs), bl); db.prepare('UPDATE scenarios SET result=?, snapshot=?, updated=? WHERE id=?').run(JSON.stringify(r), bl.snapshotId, now(), row.id); return json(res, 200, { result: r, scenarios: scen(uid) }); }
      if (m === 'POST' && sm[2] === '/approve') { const bl = baseline(uid); if (row.status === 'approved') return json(res, 200, { already: true, goalId: row.goal_id, scenarios: scen(uid) });
        if (row.snapshot !== bl.snapshotId) { const fresh = S.evaluate(row.type, JSON.parse(row.inputs), bl); return json(res, 409, { stale: true, result: fresh, error: 'Your numbers changed since this scenario was saved. Review the recalculated result, then approve again.' }); }
        const r = JSON.parse(row.result || '{}'); if (r.feasibility === 'insufficient data') return json(res, 400, { error: 'Fill in the missing numbers first.', missing: r.missing });
        let goalId = null; db.exec('BEGIN'); try {
          if (r.savingNeeded > 0) { const td = r.earliestStart ? r.earliestStart + '-01' : null; goalId = Number(db.prepare('INSERT INTO goals(user_id,name,target,saved,kind,target_date,priority,scenario_id) VALUES(?,?,?,?,?,?,?,?)').run(uid, ('Save for: ' + (row.name || r.label)).slice(0, 80), r.savingNeeded, 0, 'scenario', td, 5, row.id).lastInsertRowid); }
          db.prepare("UPDATE scenarios SET status='approved', goal_id=?, updated=? WHERE id=?").run(goalId, now(), row.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
        D.audit(db, uid, 'scenario_approved', row.type);
        return json(res, 200, { goalId, text: goalId ? `Added a savings goal of ${r.savingNeeded.toFixed(2)}${r.earliestStart ? ' by ' + r.earliestStart : ''}. Nothing was spent or moved - it becomes real only when you make the change.` : 'Marked as your plan. No money was moved and nothing was recorded as spent.', scenarios: scen(uid) }); } } }
    if (p === '/api/architect' && m === 'GET') { const months = Math.max(1, Math.min(600, Number(url.searchParams.get('months') || 12))); return json(res, 200, architectView(uid, months, url.searchParams.get('straight') === '1')); }
    if (p === '/api/architect' && m === 'POST') { const b = await body(req); if (!Array.isArray(b.goals) || !b.goals.length) return json(res, 400, { error: 'List at least one goal with an amount.' }); return json(res, 200, architectView(uid, Math.max(1, Number(b.months || 12)), true, b.goals.slice(0, 30))); }
    if (p === '/api/architect/apply' && m === 'POST') { const b = await body(req); const gs = Array.isArray(b.goals) ? b.goals.slice(0, 30) : []; if (!gs.length) return json(res, 400, { error: 'Nothing to add.' }); const added = [], skipped = [];
      const tdy = todayStr(); const ym = mo => S.addMonths(tdy.slice(0, 7), Number(mo || 12)) + '-01';
      db.exec('BEGIN'); try { for (const [i, g] of gs.entries()) { const t = Number(g.target); if (!(t > 0) || !String(g.name || '').trim()) continue;
        if (g.kind === 'debt') { skipped.push(`${g.name}: debts are paid through your debt plan, not a savings bucket`); continue; }
        if (db.prepare('SELECT 1 FROM goals WHERE user_id=? AND lower(name)=lower(?)').get(uid, String(g.name).trim())) { skipped.push(`${g.name}: already a goal`); continue; }
        db.prepare('INSERT INTO goals(user_id,name,target,saved,kind,target_date,priority) VALUES(?,?,?,?,?,?,?)').run(uid, String(g.name).trim().slice(0, 80), t, 0, 'savings', ym(g.months), Number(g.priority || i + 1)); added.push(g.name); } db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
      return json(res, 200, { added, skipped }); }
    if (p === '/api/roadmap' && m === 'GET') return json(res, 200, roadmap(uid));
    // ---------- concepts ----------
    if (p.startsWith('/api/concepts/') && m === 'POST') { const b = await body(req); const k = p.slice(14); const bl = baseline(uid); const sur = freeMonthly(bl); const num = v => (v == null || v === '' ? null : Number(v));
      const goals = goalsFor(uid, bl, 12, false);
      if (k === 'lifestyle') { if (bl.monthlyObligations == null) return json(res, 400, { error: 'Add your bills first (Plan tab).' }); const r = S.lifestyleCost({ obligations: bl.monthlyObligations, essentials: num(b.essentials) ?? bl.monthlyFlexible, desiredExtras: num(b.desiredExtras) || 0, goalsMonthly: num(b.goalsMonthly) || 0, savingsPct: num(b.savingsPct) || 0 });
        return json(res, 200, { ...r, current: bl.monthlyIncome, gap: bl.monthlyIncome != null ? Dd(Math.max(0, C(r.netMonthlyNeeded) - C(bl.monthlyIncome))) : null, text: `That life needs about ${r.netMonthlyNeeded.toFixed(2)} a month take-home.${bl.monthlyIncome != null ? (r.netMonthlyNeeded > bl.monthlyIncome ? ` You take home ${bl.monthlyIncome.toFixed(2)} - ${(r.netMonthlyNeeded - bl.monthlyIncome).toFixed(2)} short.` : ' You already take home enough.') : ''}`, basis: 'Your bills and minimums, your average flexible spending (or what you entered), the extras and goals you named, and the savings share you chose.' }); }
      if (k === 'salary') { const need = num(b.netMonthlyNeeded); if (!(need > 0)) return json(res, 400, { error: 'Enter the take-home you need per month (Cost of my lifestyle works it out).' }); return json(res, 200, S.salaryTarget({ netMonthlyNeeded: need, effectiveTaxPct: num(b.effectiveTaxPct) })); }
      if (k === 'opportunity' || k === 'domino') { const price = num(b.price); if (!(price > 0)) return json(res, 400, { error: 'Enter the price.' }); if (sur == null) return json(res, 400, { error: 'Add your income and bills first.' }); if (!goals.length) return json(res, 400, { error: 'Add a goal first - this shows what the purchase does to it.' });
        return json(res, 200, k === 'opportunity' ? S.opportunityCost({ price, goals, surplusMonthly: Math.max(0, sur), goalIndex: Number(b.goalIndex || 0), today: bl.today }) : S.domino({ price, goals, surplusMonthly: Math.max(0, sur), today: bl.today })); }
      if (k === 'stress') { if (bl.monthlyIncome == null || bl.monthlyObligations == null) return json(res, 400, { error: 'Add your income and bills first.' }); return json(res, 200, S.stressTest(bl, { lostIncomeMonths: num(b.lostIncomeMonths) || 0, replacementIncome: num(b.replacementIncome) || 0, repair: num(b.repair) || 0, costRisePct: num(b.costRisePct) || 0 })); }
      if (k === 'waiting') { const mo = num(b.monthly); if (!(mo > 0)) return json(res, 400, { error: 'Enter the monthly amount.' });
        if (b.debtId) { const d = bl.debts.find(z => z.id === Number(b.debtId)); if (!d || d.apr == null || !d.minPayment) return json(res, 400, { error: 'That debt needs its balance, APR and minimum.' }); return json(res, 200, { debt: d.name, ...S.costOfWaiting({ kind: 'debt', monthly: mo, balance: d.balance, apr: d.apr, minPayment: d.minPayment, method: d.interestMethod || 'monthly', delays: [3, 6, 12] }), estimate: !d.interestMethod }); }
        return json(res, 200, S.costOfWaiting({ kind: 'savings', monthly: mo, months: num(b.months) || 12, delays: [3, 6] })); }
      if (k === 'negotiate') { const r = I.negotiationCoach(String(b.topic || ''), b); return json(res, r.error ? 400 : 200, r); }
      return json(res, 404, { error: 'Unknown tool.' }); }
    // ---------- Personal Financial Inbox ----------
    if (p === '/api/inbox' && m === 'GET') return json(res, 200, { items: db.prepare('SELECT id,kind,label,title,keep_original,fields,route,status,scenario_id,created,updated, CASE WHEN keep_original=1 THEN original ELSE NULL END original FROM inbox_items WHERE user_id=? ORDER BY id DESC').all(uid).map(r => ({ ...r, fields: JSON.parse(r.fields || '{}') })),
      privacy: 'Items stay on this device, inside your encrypted profile. Turn off "keep original" to store only the numbers you approved.' });
    if (p === '/api/inbox' && m === 'POST') { const b = await body(req); const text = String(b.text || '').slice(0, 50000); if (!text.trim()) return json(res, 400, { error: 'Paste the text, or describe it.' });
      const a = INB.analyze({ text, name: b.name, kind: b.kind }); const ir = db.prepare('INSERT INTO inbox_items(user_id,kind,label,title,original,keep_original,fields,route,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(uid, a.kind, a.label, String(b.title || a.label).slice(0, 80), b.keepOriginal === false ? null : text, b.keepOriginal === false ? 0 : 1, JSON.stringify(a.fields), a.route, 'new', now(), now());
      return json(res, 200, { id: Number(ir.lastInsertRowid), ...a }); }
    { const im = p.match(/^\/api\/inbox\/(\d+)$/); if (im) { const row = db.prepare('SELECT * FROM inbox_items WHERE id=? AND user_id=?').get(Number(im[1]), uid); if (!row) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM inbox_items WHERE id=?').run(row.id); return json(res, 200, { ok: true }); }
      if (m === 'PUT') { const b = await body(req); if (b.status && !['new', 'reviewed', 'done', 'dismissed'].includes(b.status)) return json(res, 400, { error: 'Unknown status.' });
        db.prepare('UPDATE inbox_items SET status=coalesce(?,status), keep_original=coalesce(?,keep_original), original=CASE WHEN ?=0 THEN NULL ELSE original END, scenario_id=coalesce(?,scenario_id), updated=? WHERE id=?').run(b.status || null, b.keepOriginal == null ? null : (b.keepOriginal ? 1 : 0), b.keepOriginal === false ? 0 : 1, b.scenarioId || null, now(), row.id);
        return json(res, 200, { ok: true }); } } }
  }
  return { handle, baseline, architectView, roadmap, scen, goalsFor, freeMonthly };
}
module.exports = { makePhase3 };
