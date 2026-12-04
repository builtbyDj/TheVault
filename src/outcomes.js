'use strict';
// Phase 6 outcome intelligence (P6-01), the 7-stage transformation path and monthly review (P6-03), and predicted-vs-actual
// for decisions (P6-02). Verified outcomes come only from statements, documents and confirmed plan actions; anything typed
// by the person is reported separately as self-reported, and balances discovered later are never counted as progress.
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(Number(x)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const VERIFIED_SRC = /statement|document|report|loan|lease|import|reader|card statement|auto loan|student loan|retirement/i;

// ---------- P6-01 outcomes ----------
// input: { fieldLog: [{entity, entity_id, field, value, as_of, source}], debts, savings: {verified: [{date, balance}]}, txs: [{date, description, amount}],
//          actions: [{status, due, kind}], paychecks: [{pay_date, actual, expected}], goals, lessons: n, quiz: {first, last}, experiments: [...], decisions: [...], today }
function outcomes(x) {
  const out = { verified: {}, selfReported: {}, notes: [] };
  // principal reduction: first vs latest verified balance per debt; a debt first seen later is "discovered", not progress
  const per = {}; for (const f of (x.fieldLog || []).filter(f => f.entity === 'debt' && f.field === 'balance')) { const k = f.entity_id; (per[k] = per[k] || []).push(f); }
  let ver = 0, self = 0; const detail = [];
  for (const [id, rows] of Object.entries(per)) { const d = (x.debts || []).find(z => String(z.id) === String(id)); const name = d ? d.name : 'a debt'; const sorted = rows.sort((a, b) => String(a.as_of).localeCompare(String(b.as_of)));
    const v = sorted.filter(r => VERIFIED_SRC.test(r.source || '')); const s = sorted.filter(r => !VERIFIED_SRC.test(r.source || '') && !/correction/i.test(r.source || ''));
    if (v.length >= 2) { const ch = C(v[0].value) - C(v[v.length - 1].value); ver += ch; detail.push({ debt: name, from: Number(v[0].value), to: Number(v[v.length - 1].value), between: [v[0].as_of, v[v.length - 1].as_of], verified: true }); }
    if (s.length >= 2) self += C(s[0].value) - C(s[s.length - 1].value); }
  out.verified.principalReduction = { amount: D(ver), detail, basis: 'first and latest balance from a statement or document, per debt' };
  out.selfReported.principalReduction = D(self);
  // emergency savings from savings-account statements only
  const sv = (x.savings && x.savings.verified) || []; out.verified.emergencySavings = sv.length >= 2 ? { from: sv[0].balance, to: sv[sv.length - 1].balance, change: D(C(sv[sv.length - 1].balance) - C(sv[0].balance)), between: [sv[0].date, sv[sv.length - 1].date] } : sv.length === 1 ? { latest: sv[0].balance, date: sv[0].date, change: null } : null;
  // missed bills, plan completion (approved plans only)
  const due = (x.actions || []).filter(a => a.due && a.due < x.today && ['bill', 'min', 'arrears'].includes(a.kind)); const paid = due.filter(a => a.status === 'paid').length, missed = due.filter(a => a.status === 'missed').length, partial = due.filter(a => a.status === 'partial').length;
  out.verified.missedBills = missed; out.verified.planCompletion = due.length ? { paid, partial, missed, pct: Math.round((paid / due.length) * 100) } : null;
  // overdrafts and late fees from statement lines
  const tx = x.txs || []; const od = tx.filter(t => t.amount < 0 && /overdraft|\bnsf\b|insufficient funds|returned item/i.test(t.description)); const lf = tx.filter(t => t.amount < 0 && /late (fee|charge|payment fee)/i.test(t.description));
  const byMonth = a => { const o = {}; for (const t of a) { const k = t.date.slice(0, 7); o[k] = D(C(o[k] || 0) - C(t.amount)); } return o; };
  out.verified.overdraftFees = { count: od.length, total: D(-od.reduce((s, t) => s + C(t.amount), 0)), byMonth: byMonth(od) }; out.verified.lateFees = { count: lf.length, total: D(-lf.reduce((s, t) => s + C(t.amount), 0)), byMonth: byMonth(lf) };
  // cash-flow stability: monthly net across full months of statement data
  const nets = {}; for (const t of tx) { const k = t.date.slice(0, 7); nets[k] = (nets[k] || 0) + C(t.amount); } const months = Object.keys(nets).sort().filter(m => m < x.today.slice(0, 7)).slice(-6); const vals = months.map(m => nets[m]);
  const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0; out.verified.cashFlowStability = vals.length >= 2 ? { months: months.length, negativeMonths: vals.filter(v => v < 0).length, averageNet: D(mean), swing: D(Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length)) } : null;
  // forecast error: confirmed paychecks vs what the plan expected
  const pc = (x.paychecks || []).filter(p => p.actual != null && p.expected != null); out.verified.forecastError = pc.length ? { checks: pc.length, averageMiss: D(pc.reduce((s, p) => s + Math.abs(C(p.actual) - C(p.expected)), 0) / pc.length) } : null;
  // goals: saved amounts are typed unless the goal is linked to an account with statements
  out.selfReported.goalProgress = (x.goals || []).map(g => ({ name: g.name, saved: g.saved || 0, target: g.target, pct: g.target ? Math.round(((g.saved || 0) / g.target) * 100) : null, linkedAccount: !!g.account_id }));
  out.learning = { lessonsRead: x.lessons || 0, knowledgeChange: x.quiz && x.quiz.first != null && x.quiz.last != null ? x.quiz.last - x.quiz.first : null, experiments: (x.experiments || []).map(e => ({ name: e.name, status: e.status, note: e.note })) };
  out.decisions = (x.decisions || []).filter(d => d.status === 'reviewed').length;
  out.notes.push('Verified = from statements, documents or confirmed plan items. Typed numbers are shown as self-reported. A balance found later (a newly added debt) is never counted as progress or as a setback.');
  return out;
}

// ---------- P6-03 the 7-stage path ----------
// s: { shortfall, overdue, cashNegative, incomeKnown, billsOnFile, dataAgeDays, approvedPlanRecent, savedVerifiedOrTyped, starterTarget, missed60, highAprDebt,
//      essentials, emergencyTargetMonths, retirement: {matchCapPct, contribPct} | null, nonMortgageDebt, investing, passiveIncome, monthlyExpenses }
function stages(s) {
  const yes = (ok, label, value) => ({ label, met: ok === null ? null : !!ok, value });
  const starter = s.starterTarget || 1000; const tm = s.emergencyTargetMonths || 3;
  const L = [
    { n: 1, name: 'Survival', goal: 'Every bill and minimum covered; nothing past due', checks: [yes(!(s.shortfall > 0), 'No monthly shortfall', s.shortfall > 0 ? money(s.shortfall) + ' short a month' : 'covered'), yes(!s.overdue, 'Nothing past due (on the evidence)', s.overdue ? s.overdue + ' item(s)' : 'none'), yes(!s.cashNegative, 'No account below $0', s.cashNegative ? 'overdrawn' : 'ok')] },
    { n: 2, name: 'Control', goal: 'You know your numbers and follow a plan', checks: [yes(s.incomeKnown, 'Income on file'), yes(s.billsOnFile, 'Bills on file'), yes(s.dataAgeDays == null ? null : s.dataAgeDays <= 45, 'Statements from the last 45 days', s.dataAgeDays == null ? 'none yet' : s.dataAgeDays + ' days old'), yes(s.approvedPlanRecent, 'A paycheck plan approved in the last 45 days')] },
    { n: 3, name: 'Stability', goal: 'A starter cushion and no missed bills', checks: [yes((s.saved || 0) >= starter, `Starter fund of ${money(starter)}${s.starterTarget ? ' (your target)' : ' (a common first step)'}`, money(s.saved || 0)), yes(!(s.missed60 > 0), 'No missed bills in 60 days', (s.missed60 || 0) + ' missed')] },
    { n: 4, name: 'Recovery', goal: 'High-interest debt paid off', checks: [yes(!s.highAprDebt, 'No debt at 15% APR or more', s.highAprDebt ? money(s.highAprDebt) : 'none')] },
    { n: 5, name: 'Growth', goal: `Emergency fund of ${tm} months; employer match captured`, checks: [yes(s.essentials ? (s.saved || 0) >= s.essentials * tm : null, `${tm} months of essentials saved${s.emergencyTargetMonths ? ' (your target)' : ''}`, s.essentials ? `${Math.round(((s.saved || 0) / s.essentials) * 10) / 10} months` : 'needs essentials'), yes(s.retirement ? s.retirement.contribPct >= (s.retirement.matchCapPct || 0) : null, 'Contributing at least the employer match', s.retirement ? s.retirement.contribPct + '%' : 'not entered')] },
    { n: 6, name: 'Wealth', goal: 'No consumer debt; 6 months saved; investing', checks: [yes(!(s.nonMortgageDebt > 0), 'No debt except a mortgage', s.nonMortgageDebt > 0 ? money(s.nonMortgageDebt) : 'none'), yes(s.essentials ? (s.saved || 0) >= s.essentials * 6 : null, '6 months of essentials saved'), yes(s.investing == null ? null : s.investing, 'Investing regularly (your answer)')] },
    { n: 7, name: 'Independence', goal: 'Investment or passive income covers your costs', checks: [yes(s.passiveIncome == null || !s.monthlyExpenses ? null : s.passiveIncome >= s.monthlyExpenses, 'Passive income covers monthly costs (your numbers)', s.passiveIncome == null ? 'not entered' : money(s.passiveIncome))] },
  ];
  const cur = L.find(st => st.checks.some(c => c.met !== true)) || L[L.length - 1]; const unknown = cur.checks.filter(c => c.met === null).map(c => c.label);
  return { stage: cur.n, name: cur.name, goal: cur.goal, path: L.map(st => ({ n: st.n, name: st.name, goal: st.goal, done: st.n < cur.n, current: st.n === cur.n, checks: st.checks })), next: cur.checks.filter(c => c.met === false).map(c => c.label), unknown,
    note: 'Stages are checked again every month from your records. The thresholds that are not your own targets are common guidelines, shown as such.' };
}

// ---------- P6-03 monthly review ----------
// m: { month, prev: {...}, cur: {...} } each { income, spending, net, missed, lateFees, overdraftFees, verifiedDebt, verifiedSavings, categories: {cat: amount} }, baseline, experiments
function review({ month, cur, prev, baseline, experiments = [], stage, prevStage }) {
  const better = [], worse = [], relapse = [];
  const cmp = (label, a, b, lowerIsBetter) => { if (a == null || b == null) return; const d = D(C(b) - C(a)); if (Math.abs(d) < 0.005) return; ((lowerIsBetter ? d < 0 : d > 0) ? better : worse).push(`${label}: ${money(a)} to ${money(b)}`); };
  if (prev) { cmp('Spending', prev.spending, cur.spending, true); cmp('Net for the month', prev.net, cur.net, false); cmp('Late fees', prev.lateFees, cur.lateFees, true); cmp('Overdraft fees', prev.overdraftFees, cur.overdraftFees, true); cmp('Debt (verified)', prev.verifiedDebt, cur.verifiedDebt, true); cmp('Savings (verified)', prev.verifiedSavings, cur.verifiedSavings, false);
    if ((cur.missed || 0) > 0 && (prev.missed || 0) === 0) relapse.push(`${cur.missed} bill(s) missed this month after a month with none - catch up first, then look at what changed.`); }
  for (const e of experiments.filter(e => e.status === 'kept' && e.baseline != null && e.metricCategory)) { const now = (cur.categories || {})[e.metricCategory]; if (now != null && now >= e.baseline) relapse.push(`${e.metricCategory} is back to ${money(now)} after your "${e.name}" change brought it down - it may be time to restart it.`); }
  if (prev && prev.categories) for (const [k, v] of Object.entries(cur.categories || {})) { const p = prev.categories[k]; if (p != null && p > 0 && v > p * 1.25 && v - p >= 50) worse.push(`${k} up from ${money(p)} to ${money(v)}`); }
  const vsBase = baseline ? [baseline.totalDebt != null && cur.verifiedDebt != null ? `Debt since you started: ${money(baseline.totalDebt)} to ${money(cur.verifiedDebt)}` : null, baseline.savings != null && cur.verifiedSavings != null ? `Savings since you started: ${money(baseline.savings)} to ${money(cur.verifiedSavings)}` : null].filter(Boolean) : [];
  return { month, better, worse, relapse, sinceStart: vsBase, stage: stage ? { now: stage.stage, name: stage.name, before: prevStage || null, moved: prevStage != null && stage.stage !== prevStage ? (stage.stage > prevStage ? 'up' : 'down') : null } : null,
    text: !prev ? 'Your first monthly review - next month shows what changed.' : better.length >= worse.length ? `More went right than wrong in ${month}.` : `${month} was harder - the list below shows where, without judgment.` };
}

// ---------- P6-02 predicted vs actual ----------
function predictedVsActual(pred, actual) { if (!pred) return null; const rows = []; for (const k of ['freeMonthly', 'cash', 'monthlyAfter', 'savingNeeded', 'debtFree']) if (pred[k] != null) rows.push({ what: k, predicted: pred[k], actual: actual ? actual[k] ?? null : null, measured: actual ? actual.measuredOn : null }); return rows; }

module.exports = { outcomes, stages, review, predictedVsActual, VERIFIED_SRC };
