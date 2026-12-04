'use strict';
// Phase 6 routes: verified outcomes, the 7-stage path (reassessed monthly), the monthly review with relapse signals, the
// Decision Journal with predicted vs actual, the life timeline (Financial Autobiography) and the Personal Financial
// Operating Manual. Engines: outcomes.js; everything else is read from the existing stores.
const O = require('./outcomes'), S = require('./scenarios'), LC = require('./lifecal');
const C = x => Math.round(Number(x || 0) * 100), Dd = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(Number(x)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const OWN = "coalesce(xfer,'') NOT IN ('auto','yes','mark','maybe')";
const NOT_SPEND = "category NOT IN ('Savings transfer','Refund','Card payment','Debt payment','Car loan','Income','Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement')";

function makePhase6(x) {
  const { db, json, body, todayStr, P1, P3, P4, D, xCtx } = x;
  const now = () => new Date().toISOString();
  const fact = (uid, key) => { const f = db.prepare('SELECT value FROM facts WHERE user_id=? AND key=? ORDER BY updated DESC LIMIT 1').get(uid, key); return f ? f.value : null; };
  const savingsStatements = uid => db.prepare("SELECT s.period_end date, s.closing balance FROM statements s JOIN accounts a ON a.id=s.account_id WHERE s.user_id=? AND a.type='savings' AND s.closing IS NOT NULL ORDER BY s.period_end").all(uid);
  const approvedActions = uid => db.prepare("SELECT a.* FROM plan_actions a JOIN plan_versions v ON v.id=a.version_id WHERE a.user_id=? AND v.status='approved'").all(uid);

  function outcomesView(uid) { const base = outcomesCore(uid); const ch = x.challengeOutcomes ? x.challengeOutcomes(uid) : null; const rp = x.rippleOutcomes ? x.rippleOutcomes(uid) : null; return { ...base, ...(ch ? { challenges: ch.items, challengeSummary: ch.summary } : {}), ...(rp ? { purchaseDecisions: rp } : {}) }; }
  function outcomesCore(uid) {
    const today = todayStr(); const pcs = db.prepare("SELECT p.pay_date, p.actual, v.income expected FROM paychecks p JOIN plan_versions v ON v.user_id=p.user_id AND v.pay_date=p.pay_date AND v.status='approved' WHERE p.user_id=? AND p.actual IS NOT NULL").all(uid);
    const q = db.prepare('SELECT overall FROM quiz_results WHERE user_id=? ORDER BY id').all(uid);
    return O.outcomes({ today, fieldLog: db.prepare('SELECT * FROM field_log WHERE user_id=?').all(uid), debts: db.prepare('SELECT id,name FROM debts WHERE user_id=?').all(uid), savings: { verified: savingsStatements(uid) },
      txs: db.prepare(`SELECT date, description, amount FROM transactions WHERE user_id=? AND ${OWN}`).all(uid), actions: approvedActions(uid), paychecks: pcs, goals: db.prepare('SELECT * FROM goals WHERE user_id=?').all(uid),
      lessons: db.prepare('SELECT count(*) n FROM lesson_progress WHERE user_id=?').get(uid).n, quiz: q.length ? { first: q[0].overall, last: q[q.length - 1].overall } : null, experiments: db.prepare('SELECT * FROM experiments WHERE user_id=?').all(uid), decisions: db.prepare('SELECT * FROM decisions WHERE user_id=?').all(uid) });
  }
  function pathView(uid) {
    const today = todayStr(); const c = xCtx(uid); const b = P3.baseline(uid); const free = P3.freeMonthly(b); const r = P1.run(uid, 30);
    const cal = P4.calendar(uid, 1, new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10)); const overdue = cal.entries.filter(e => e.status === 'overdue').length;
    const recent = db.prepare("SELECT count(*) n FROM plan_versions WHERE user_id=? AND status='approved' AND created>=?").get(uid, new Date(Date.parse(today) - 45 * 864e5).toISOString()).n > 0;
    const missed60 = approvedActions(uid).filter(a => a.status === 'missed' && a.due && a.due >= new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10)).length;
    const saved = c.savingsVerified != null ? c.savingsVerified : c.saved; const num = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)); const inv = fact(uid, 'investing');
    const s = { shortfall: free != null && free < 0 ? -free : 0, overdue, cashNegative: r.fc.accounts.some(a => a.start < 0), incomeKnown: b.monthlyIncome != null, billsOnFile: (c.st.bills || []).length > 0, dataAgeDays: c.dataAgeDays, approvedPlanRecent: recent, saved, starterTarget: num(fact(uid, 'starter_fund_target')), missed60,
      highAprDebt: Dd(c.debts.filter(d => (d.apr ?? 0) >= 15).reduce((x2, d) => x2 + C(d.balance || 0), 0)), essentials: c.essentials, emergencyTargetMonths: num(fact(uid, 'emergency_months_target')), retirement: c.retirement && !c.retirement.needs ? { contribPct: c.retirement.contribPct, matchCapPct: c.retirement.matchCapPct } : null,
      nonMortgageDebt: Dd(c.debts.filter(d => !/mortgage/i.test(d.name)).reduce((x2, d) => x2 + C(d.balance || 0), 0)), investing: inv == null ? null : /^(yes|y|true)$/i.test(inv), passiveIncome: num(fact(uid, 'passive_income')), monthlyExpenses: b.monthlyObligations != null ? Dd(C(b.monthlyObligations) + C(b.monthlyFlexible || 0)) : null };
    const st = O.stages(s); db.prepare('INSERT INTO stage_history(user_id,month,stage,updated) VALUES(?,?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET stage=excluded.stage, updated=excluded.updated').run(uid, today.slice(0, 7), st.stage, now());
    return { ...st, history: db.prepare('SELECT month, stage FROM stage_history WHERE user_id=? ORDER BY month').all(uid) };
  }
  function monthStats(uid, ym) {
    const end = ym + '-31'; const rows = db.prepare(`SELECT date, description, amount, category FROM transactions WHERE user_id=? AND substr(date,1,7)=? AND ${OWN}`).all(uid, ym);
    const income = Dd(rows.filter(t => t.amount > 0 && t.category === 'Income').reduce((s, t) => s + C(t.amount), 0)); const sp = rows.filter(t => t.amount < 0 && !['Savings transfer', 'Refund', 'Card payment', 'Debt payment', 'Car loan'].includes(t.category));
    const spending = Dd(-sp.reduce((s, t) => s + C(t.amount), 0)); const cats = {}; for (const t of sp) cats[t.category || 'Other'] = Dd(C(cats[t.category || 'Other'] || 0) - C(t.amount));
    const fees = re => Dd(-rows.filter(t => t.amount < 0 && re.test(t.description)).reduce((s, t) => s + C(t.amount), 0));
    const missed = approvedActions(uid).filter(a => a.status === 'missed' && a.due && a.due.slice(0, 7) === ym).length;
    const fl = db.prepare("SELECT * FROM field_log WHERE user_id=? AND entity='debt' AND field='balance' AND as_of<=? ORDER BY as_of").all(uid, end).filter(f => O.VERIFIED_SRC.test(f.source || '')); const lastBy = {}; for (const f of fl) lastBy[f.entity_id] = Number(f.value);
    const sv = savingsStatements(uid).filter(s2 => s2.date <= end);
    return { income, spending, net: Dd(C(income) - C(spending)), missed, lateFees: fees(/late (fee|charge|payment fee)/i), overdraftFees: fees(/overdraft|\bnsf\b|insufficient funds|returned item/i), verifiedDebt: Object.keys(lastBy).length ? Dd(Object.values(lastBy).reduce((s, v) => s + C(v), 0)) : null, verifiedSavings: sv.length ? sv[sv.length - 1].balance : null, categories: cats, transactions: rows.length };
  }
  function reviewView(uid, ym) {
    const [y, m] = ym.split('-').map(Number); const prevYm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; const cur = monthStats(uid, ym), prev = monthStats(uid, prevYm);
    const base = db.prepare('SELECT json FROM baselines WHERE user_id=?').get(uid); const exps = db.prepare('SELECT * FROM experiments WHERE user_id=?').all(uid).map(e => ({ ...e, metricCategory: e.metric === 'convenience' ? 'Dining' : null }));
    const path = pathView(uid); const ph = db.prepare('SELECT stage FROM stage_history WHERE user_id=? AND month=?').get(uid, prevYm);
    const r = O.review({ month: ym, cur, prev: prev.transactions ? prev : null, baseline: base ? JSON.parse(base.json) : null, experiments: exps, stage: path, prevStage: ph ? ph.stage : null });
    let strengths = []; try { strengths = (x.P2.assessment(uid).strengths || []).slice(0, 3).map(s2 => s2.text || s2.title || String(s2)); } catch {}
    const milestones = db.prepare('SELECT key, ts FROM achievements WHERE user_id=? ORDER BY ts DESC LIMIT 5').all(uid);
    return { ...r, current: cur, previous: prev.transactions ? prev : null, strengths, milestones, nextStep: path.next[0] || null, path: { stage: path.stage, name: path.name } };
  }
  // ---------- decision journal and timeline ----------
  function measureNow(uid) { const b = P3.baseline(uid); return { freeMonthly: P3.freeMonthly(b), cash: b.cash, measuredOn: todayStr() }; }
  function timeline(uid) {
    const items = [];
    for (const e of db.prepare("SELECT * FROM change_events WHERE user_id=? AND status IN ('confirmed','reverted','scheduled')").all(uid)) { const pv = JSON.parse(e.preview || '{}'); items.push({ date: e.effective_date || String(e.confirmed || e.created).slice(0, 10), kind: 'life change', title: (pv.label || e.type) + (e.status === 'reverted' ? ' (undone)' : e.status === 'scheduled' ? ' (scheduled)' : ''), predicted: pv.after ? { freeMonthly: pv.after.freeMonthly, cash: pv.after.cash, debtFree: pv.after.debtFree } : null, ref: { kind: 'change', id: e.id } }); }
    for (const s2 of db.prepare("SELECT * FROM scenarios WHERE user_id=? AND status='approved'").all(uid)) { const r = JSON.parse(s2.result || '{}'); items.push({ date: String(s2.updated || s2.created).slice(0, 10), kind: 'decision (simulated)', title: s2.name, predicted: r.monthly ? { monthlyAfter: r.monthly.after, savingNeeded: r.savingNeeded } : null, ref: { kind: 'scenario', id: s2.id } }); }
    for (const d of db.prepare('SELECT * FROM decisions WHERE user_id=?').all(uid)) items.push({ date: d.date, kind: 'journal', title: d.title, predicted: JSON.parse(d.predicted || 'null'), actual: JSON.parse(d.actual || 'null'), status: d.status, note: d.note, id: d.id });
    for (const mItem of db.prepare("SELECT * FROM memory_items WHERE user_id=? AND layer IN ('decision','commitment')").all(uid)) items.push({ date: String(mItem.created).slice(0, 10), kind: mItem.layer, title: mItem.text });
    for (const a of db.prepare('SELECT key, ts FROM achievements WHERE user_id=?').all(uid)) items.push({ date: String(a.ts).slice(0, 10), kind: 'milestone', title: a.key.replace(/_/g, ' ') });
    for (const p of db.prepare('SELECT d.name, d.defeated FROM debt_peaks d WHERE d.user_id=? AND d.defeated IS NOT NULL').all(uid)) items.push({ date: String(p.defeated).slice(0, 10), kind: 'milestone', title: `${p.name} paid off` });
    for (const m of db.prepare("SELECT * FROM vfc_milestones WHERE user_id=? AND status='achieved'").all(uid)) items.push({ date: m.date, kind: 'debt milestone', title: `${m.debt_name}: ${m.threshold === 100 ? 'paid off' : m.threshold + '% paid down'} (${m.basis})`, basis: m.basis });
    for (const d of db.prepare('SELECT * FROM rfx_decisions WHERE user_id=?').all(uid)) items.push({ date: String(d.created).slice(0, 10), kind: 'purchase decision', title: `${d.item || 'Purchase'} ${d.amount != null ? '$' + Number(d.amount).toFixed(2) : ''}: ${d.status}${d.option ? ' (' + d.option + ')' : ''}`, predicted: JSON.parse(d.summary || 'null'), actual: d.reconciled ? { amount: d.actual_amount, date: d.actual_date } : null, status: d.reconciled ? 'reconciled' : d.status });
    for (const e of db.prepare("SELECT e.date, e.action, c.title FROM vfc_events e JOIN vfc_challenges c ON c.id=e.challenge_id WHERE e.user_id=? AND e.action IN ('approved','complete','end')").all(uid)) items.push({ date: e.date, kind: 'challenge', title: `${e.title}: ${e.action === 'approved' ? 'started' : e.action === 'complete' ? 'marked complete' : 'ended'}` });
    return items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  // ---------- Personal Financial Operating Manual ----------
  function manual(uid) {
    const b = P3.baseline(uid); const free = P3.freeMonthly(b); const c = xCtx(uid); const path = pathView(uid); const mem = db.prepare("SELECT layer, text FROM memory_items WHERE user_id=? AND layer IN ('commitment','preference','decision') ORDER BY layer, id").all(uid);
    const cal = P4.calendar(uid, 366); const fc = LC.forecast(cal.entries, todayStr()); const heavy = fc.months.filter(m => m.expensive).slice(0, 3); const st = S.stressTest(b.monthlyIncome != null && b.monthlyObligations != null ? b : { ...b, monthlyIncome: 0, monthlyObligations: 0 }, { lostIncomeMonths: 1 });
    const prof = k => (c.st.profile[k] || {}).value; const nn = fact(uid, 'non_negotiables');
    const S2 = [
      { title: 'My numbers', lines: [b.monthlyIncome != null ? `Take-home ${money(b.monthlyIncome)} a month${prof('pay_schedule') ? ', paid ' + prof('pay_schedule') : ''}.` : 'Take-home: not set yet.', b.monthlyObligations != null ? `Bills and minimums ${money(b.monthlyObligations)} a month; average flexible spending ${money(b.monthlyFlexible || 0)}.` : 'Bills: not set yet.', free != null ? `Free each month: ${money(free)}.` : null, `Cash cushion I keep: ${money(b.reserve || 0)}.`].filter(Boolean) },
      { title: 'My paycheck routine', lines: ['Each payday: past-due items first, then bills by due date, essentials and minimums, then yearly costs a little at a time; only then savings, extra debt and my allowance.', 'I approve the plan, then tick off each item as I pay it.'] },
      { title: 'My debt plan', lines: c.debts.length ? [`Strategy: ${c.strategy}${c.ds && c.ds.approved ? ' (approved)' : ' (not yet approved)'}.`, c.debtFree ? `Debt-free ${c.debtFree.date} at the current pace.` : 'Debt-free date needs APRs and minimums.', 'Every minimum, every month - extra goes to the next debt in my order.'] : ['No debts on file.'] },
      { title: 'My calendar', lines: heavy.length ? heavy.map(h => `${h.label}: ${h.irregular.map(i => i.name).join(', ')} - set aside before it arrives.`) : ['No yearly or one-time costs on file - I add renewals and registrations so they are planned.'] },
      { title: 'My rules and commitments', lines: [...mem.map(mm => `${mm.layer[0].toUpperCase() + mm.layer.slice(1)}: ${mm.text}`), ...(nn ? [`Not giving up: ${nn}`] : [])].concat(mem.length || nn ? [] : ['Nothing saved yet - say "remember that ..." to the coach.']) },
      { title: 'If something goes wrong', lines: [st.text, 'Call the biller before the due date and ask for an extension or a payment plan.', 'Open Recovery for a dated plan; essentials and minimums come first.'] },
      { title: 'Where I am', lines: [`Stage ${path.stage} of 7: ${path.name} - ${path.goal}.`, path.next.length ? `Next: ${path.next.join('; ')}.` : 'Keep going.'] },
    ];
    return { generated: todayStr(), sections: S2, markdown: ['# My Personal Financial Operating Manual', `_Made ${todayStr()} from my own records. It changes when my numbers do._`, '', ...S2.flatMap(s3 => ['## ' + s3.title, ...s3.lines.map(l => '- ' + l), ''])].join('\n') };
  }

  async function handle(uid, p, m, url, req, res) {
    if (p === '/api/outcomes' && m === 'GET') return json(res, 200, outcomesView(uid));
    if (p === '/api/path' && m === 'GET') return json(res, 200, pathView(uid));
    if (p === '/api/review' && m === 'GET') { const ym = /^\d{4}-\d{2}$/.test(url.searchParams.get('month') || '') ? url.searchParams.get('month') : todayStr().slice(0, 7); return json(res, 200, reviewView(uid, ym)); }
    if (p === '/api/manual' && m === 'GET') return json(res, 200, manual(uid));
    if (p === '/api/journal' && m === 'GET') return json(res, 200, { timeline: timeline(uid), note: 'Predicted numbers are what the plan expected; actual numbers are measured later from your records. They are never mixed.' });
    if (p === '/api/journal' && m === 'POST') { const b = await body(req); const title = String(b.title || '').trim().slice(0, 120); if (!title) return json(res, 400, { error: 'What did you decide?' });
      let predicted = null; if (b.ref && ['scenario', 'change'].includes(b.ref.kind)) { const it = timeline(uid).find(i => i.ref && i.ref.kind === b.ref.kind && i.ref.id === Number(b.ref.id)); if (!it) return json(res, 404, { error: 'Not found.' }); predicted = it.predicted; } else if (b.predicted && typeof b.predicted === 'object') predicted = Object.fromEntries(Object.entries(b.predicted).filter(([k, v]) => ['freeMonthly', 'cash', 'monthlyAfter', 'savingNeeded'].includes(k) && Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)]));
      const reviewOn = /^\d{4}-\d{2}-\d{2}$/.test(b.reviewOn || '') ? b.reviewOn : new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
      const ir = db.prepare("INSERT INTO decisions(user_id,date,title,kind,source_kind,source_id,predicted,review_on,status,note,created) VALUES(?,?,?,?,?,?,?,?,'open',?,?)").run(uid, todayStr(), title, b.ref ? 'linked' : 'decision', b.ref ? b.ref.kind : null, b.ref ? Number(b.ref.id) : null, predicted ? JSON.stringify(predicted) : null, reviewOn, String(b.note || '').slice(0, 500) || null, now());
      return json(res, 200, { id: Number(ir.lastInsertRowid), reviewOn }); }
    { const jm = p.match(/^\/api\/journal\/(\d+)(\/review)?$/); if (jm) { const d = db.prepare('SELECT * FROM decisions WHERE id=? AND user_id=?').get(Number(jm[1]), uid); if (!d) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE' && !jm[2]) { db.prepare('DELETE FROM decisions WHERE id=?').run(d.id); return json(res, 200, { ok: true }); }
      if (m === 'POST' && jm[2]) { const b = await body(req); const actual = measureNow(uid); db.prepare("UPDATE decisions SET actual=?, status='reviewed', note=coalesce(?,note) WHERE id=?").run(JSON.stringify(actual), b.note ? String(b.note).slice(0, 500) : null, d.id);
        return json(res, 200, { predicted: JSON.parse(d.predicted || 'null'), actual, compare: O.predictedVsActual(JSON.parse(d.predicted || 'null'), actual) }); } } }
  }
  return { handle, outcomesView, pathView, reviewView, timeline, manual };
}
module.exports = { makePhase6 };
