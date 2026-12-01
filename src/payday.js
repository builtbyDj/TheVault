'use strict';
// Payday Budget Generator: deterministic, per-paycheck, no bank connection.
const { r2 } = require('./engine');
const DAY = 864e5;
const d2s = d => d.toISOString().slice(0, 10);
const s2d = s => new Date(s + 'T00:00:00Z');
const addDays = (s, n) => d2s(new Date(s2d(s).getTime() + n * DAY));
const clampDay = (y, m, day) => { const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return d2s(new Date(Date.UTC(y, m, Math.min(day, last)))); };
const PPY = { weekly: 52, biweekly: 26, 'semi-monthly': 24, monthly: 12 };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// How many times a year a bill comes due. Weekly, every-2-weeks, twice-a-month and monthly bills are planned on their real due
// dates. Quarterly, yearly and one-time bills are saved up from every paycheck (a sinking fund, kind 'sinking') and then paid
// from that fund when due - the due payment itself is listed separately and never taken from the paycheck a second time.
const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, quarterly: 4, semiannual: 2, yearly: 1, once: 0 };
const DATED = ['weekly', 'biweekly', 'semimonthly', 'monthly'], SINKING = ['quarterly', 'semiannual', 'yearly', 'once'];
const monthlyOf = b => b.amount * (PER_YEAR[b.frequency || 'monthly'] ?? 12) / 12;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function generatePaydates({ frequency, anchor, count = 8, payDays = [1, 15], irregularDates = [] }) {
  if (frequency === 'irregular') return [...irregularDates].sort().slice(0, count);
  const out = [];
  if (frequency === 'weekly' || frequency === 'biweekly') { const step = frequency === 'weekly' ? 7 : 14; for (let i = 0; i < count; i++) out.push(addDays(anchor, i * step)); return out; }
  const a = s2d(anchor); let y = a.getUTCFullYear(), m = a.getUTCMonth();
  const days = frequency === 'monthly' ? [a.getUTCDate()] : [...payDays].sort((x, y2) => x - y2);
  while (out.length < count) { for (const dd of days) { const ds = clampDay(y, m, dd); if (ds >= anchor && out.length < count) out.push(ds); } m++; if (m > 11) { m = 0; y++; } }
  return out;
}
const gapDays = (frequency, dates, i) => dates[i + 1] ? (s2d(dates[i + 1]) - s2d(dates[i])) / DAY : ({ weekly: 7, biweekly: 14, 'semi-monthly': 15, monthly: 30 }[frequency] || 14);

function occurrences(items, from, to) { // items: {name, amount, dueDay, dueDay2?, freq?, anchor?, kind}
  const out = []; const push = (it, ds) => { if (ds >= from && ds < to) out.push({ ...it, due: ds, key: `${norm(it.name)}|${ds}` }); };
  for (const it of items) {
    const f = it.freq || 'monthly';
    if (f === 'weekly' || f === 'biweekly') { if (!it.anchor) continue; const step = f === 'weekly' ? 7 : 14; let d = it.anchor; while (d > from) d = addDays(d, -step); while (d < from) d = addDays(d, step); for (; d < to; d = addDays(d, step)) push(it, d); continue; }
    const days = f === 'semimonthly' ? [it.dueDay, it.dueDay2].filter(Boolean) : [it.dueDay]; if (!days[0]) continue;
    const a = s2d(from), b = s2d(to); let y = a.getUTCFullYear(), m = a.getUTCMonth();
    while (new Date(Date.UTC(y, m, 1)) <= b) { for (const dd of days) push(it, clampDay(y, m, dd)); m++; if (m > 11) { m = 0; y++; } }
  }
  return out.sort((x, y) => x.due.localeCompare(y.due));
}
// next due date (on/after `from`) of a quarterly / yearly / one-time bill
function nextDue(b, from) {
  if (b.frequency === 'once') return b.dueDate && b.dueDate >= from ? b.dueDate : null;
  if (!b.dueMonth) return null; const step = b.frequency === 'quarterly' ? 3 : b.frequency === 'semiannual' ? 6 : 12; let y = Number(from.slice(0, 4)) - 1, mo = b.dueMonth - 1;
  for (let k = 0; k < 40; k++) { const ds = clampDay(y, mo, b.dueDay || 1); if (ds >= from) return ds; mo += step; while (mo > 11) { mo -= 12; y++; } }
  return null;
}
// Drop a bill if a debt with the same name exists (never count one obligation twice).
function dedupeObligations(bills, debts) {
  const dn = new Set(debts.map(d => norm(d.name)));
  const seen = new Set(); const out = [];
  for (const b of bills) { const k = norm(b.name); if (dn.has(k) || seen.has(k)) continue; seen.add(k); out.push(b); }
  return out;
}

/**
 * input: { frequency, anchor, payDays, irregularDates, expected (take-home per check) | expectedByDate{}, actualByDate{},
 *   bills[{name,amount,dueDay}], debts[{name,balance,apr,minPayment,dueDay}], essentials[{name,monthly}],
 *   emergency{saved,target}, goals[{name,target,saved}], count, bigBillShare=0.4 }
 */
function generatePlans(inp) {
  // P4-01 (moved from P2-12): a second paycheck schedule (second job) is merged with the first into one dated list of paychecks
  if (inp.second && Number(inp.second.amount) > 0 && inp.second.anchor && inp.frequency !== 'irregular') {
    const cnt = inp.count || 6; const d1 = generatePaydates({ frequency: inp.frequency, anchor: inp.anchor, count: cnt + 6, payDays: inp.payDays }); if (!d1.length) return generatePlans({ ...inp, second: null });
    const end = d1[d1.length - 1]; const d2 = generatePaydates({ frequency: inp.second.frequency, anchor: inp.second.anchor, count: (cnt + 6) * 5, payDays: inp.second.payDays || [1, 15] }).filter(d => d >= d1[0] && d <= end);
    const exp = {}, src = {}; for (const d of d1) { exp[d] = r2((exp[d] || 0) + (inp.expectedByDate?.[d] ?? inp.expected ?? 0)); (src[d] = src[d] || []).push(inp.firstName || 'Main paycheck'); }
    for (const d of d2) { exp[d] = r2((exp[d] || 0) + Number(inp.second.amount)); (src[d] = src[d] || []).push(inp.second.name || 'Second job'); }
    const merged = Object.keys(exp).sort(); const out = generatePlans({ ...inp, second: null, frequency: 'irregular', irregularDates: merged, expectedByDate: exp, count: merged.length, combined: true });
    const vis = merged.filter(d => d <= d1[Math.min(cnt, d1.length) - 1]).length;
    return { ...out, plans: out.plans.slice(0, vis).map(pl => ({ ...pl, sources: src[pl.payDate] })), paydates: merged.slice(0, vis), combined: true, warnings: [...out.warnings, `Two paycheck schedules are combined: ${inp.firstName || 'main paycheck'} (${inp.frequency}) and ${inp.second.name || 'second job'} (${inp.second.frequency}). Each paycheck pays what is due before the next one, whichever job it comes from.`] };
  }
  const { frequency, anchor } = inp; const count = inp.count || 6;
  // Look ahead ~6 extra checks so bills due just after the visible window are reserved from the visible checks.
  const all = generatePaydates({ frequency, anchor, count: count + (frequency === 'irregular' ? 0 : 6), payDays: inp.payDays, irregularDates: inp.irregularDates });
  const dates = all;
  if (!dates.length) return { plans: [], warnings: ['No paydates. Enter your next payday (and dates, if income is irregular).'] };
  const expAt = d => inp.actualByDate?.[d] ?? inp.expectedByDate?.[d] ?? inp.expected ?? 0;
  const ends = dates.map((d, i) => addDays(d, gapDays(frequency, dates, i)));
  const horizonEnd = ends[ends.length - 1];
  const debts = (inp.debts || []).filter(d => d.minPayment > 0);
  const bills = dedupeObligations(inp.bills || [], inp.debts || []);
  const datedBills = bills.filter(b => DATED.includes(b.frequency || 'monthly')), sinking = bills.filter(b => SINKING.includes(b.frequency));
  const items = [...datedBills.map(b => ({ name: b.name, amount: b.amount, dueDay: b.dueDay, dueDay2: b.dueDay2, freq: b.frequency || 'monthly', anchor: b.dueDate, kind: 'bill' })), ...debts.map(d => ({ name: d.name, amount: d.minPayment, dueDay: d.dueDay, kind: 'min' }))];
  const occ = occurrences(items, dates[0], horizonEnd);
  const avgCheck = dates.reduce((s, d) => s + expAt(d), 0) / dates.length || 1;
  const reserves = dates.map(() => []); const warnings = [];
  for (const o of occ) {
    // funding paychecks: the check at/before the due date; large items also draw on earlier checks (up to 31 days back)
    const elig = dates.map((d, i) => i).filter(i => dates[i] <= o.due);
    if (!elig.length) continue;
    const big = o.amount >= (inp.bigBillShare ?? 0.4) * avgCheck;
    let fund = big ? elig.filter(i => s2d(o.due) - s2d(dates[i]) < 31 * DAY) : [elig[elig.length - 1]];
    if (!fund.length) fund = [elig[elig.length - 1]];
    const n = fund.length; let given = 0;
    fund.forEach((i, k) => { const share = k === n - 1 ? r2(o.amount - given) : r2(o.amount / n); given = r2(given + share); reserves[i].push({ key: `${o.kind}:${o.key}`, kind: o.kind, name: o.name, amount: share, due: o.due, part: n > 1 ? `${k + 1}/${n}` : null, reserve: n > 1 }); });
  }
  // dueDay missing -> spread evenly per paycheck so nothing is silently ignored
  const noDay = items.filter(i => !i.dueDay && !((i.freq === 'weekly' || i.freq === 'biweekly') && i.anchor));
  const ppy = PPY[frequency];
  const plans = dates.map((d, i) => {
    const income = r2(expAt(d)); let left = income; const lines = []; const unfunded = [];
    const take = (key, kind, name, amt, extra = {}) => { const pay = r2(Math.max(0, Math.min(left, amt))); left = r2(left - pay); lines.push({ key, kind, name, amount: pay, needed: r2(amt), ...extra }); if (pay + 0.005 < amt && ['bill', 'min', 'essential', 'sinking', 'arrears'].includes(kind)) unfunded.push({ name, short: r2(amt - pay) }); };
    const perCheck = monthly => ppy ? monthly * 12 / ppy : monthly * gapDays(frequency, dates, i) / 30.4;
    // Giving (optional): "first" comes off the top by the person's choice; "after" comes after bills, essentials and minimums.
    const gv = inp.giving && inp.giving.pct > 0 ? inp.giving : null; const gAmt = gv ? r2(income * gv.pct / 100) : 0;
    if (gv && gv.first) take('giving', 'giving', `${gv.name || 'Giving'} (${gv.pct}%)`, gAmt, { note: 'off the top, by your choice' });
    // 0 anything past due from an approved plan (missed or partly paid) comes first, on the first paycheck after the one it was planned in
    for (const a of (inp.arrears || []).filter(a => dates.findIndex(x => x > a.payDate) === i)) take(`arrears:${a.id}`, 'arrears', `Past due: ${a.name} (was due ${a.due || a.payDate})`, a.amount, { due: d, origin: a.id, debt: a.debt || null });
    // 1 housing/bills by earliest due, 2 essentials, 3 debt minimums
    for (const r of reserves[i].filter(x => x.kind === 'bill').sort((a, b) => a.due.localeCompare(b.due))) take(r.key, 'bill', r.name + (r.part ? ` (${r.part})` : ''), r.amount, { due: r.due, reserve: r.reserve });
    for (const b of noDay.filter(x => x.kind === 'bill')) take(`bill:${norm(b.name)}|spread|${d}`, 'bill', b.name, r2(perCheck(b.amount * (PER_YEAR[b.freq] || 12) / 12)), { note: 'no due day - spread across paychecks' });
    // sinking funds: a steady share from each paycheck (one-time bills: split evenly over the paychecks left before the date)
    for (const b of sinking) { const due = nextDue(b, d); if (b.frequency === 'once' && !due) continue;
      let amt; if (b.frequency === 'once') { const left2 = due <= dates[dates.length - 1] || !ppy ? Math.max(1, dates.filter(x => x <= due).length) : Math.max(1, Math.round((s2d(due) - s2d(dates[0])) / DAY / (365 / ppy)) + 1); amt = r2(b.amount / left2); } else amt = r2(perCheck(monthlyOf(b)));
      const when = due ? ` (${b.frequency === 'once' ? 'one-time' : b.frequency}, due ${MONTHS[Number(due.slice(5, 7)) - 1]} ${Number(due.slice(8, 10))}${b.frequency === 'once' ? ', ' + due.slice(0, 4) : ''})` : ` (${b.frequency} - add the due month)`;
      take(`sink:${norm(b.name)}|${d}`, 'sinking', 'Set aside for ' + b.name + when, amt, { note: `${b.frequency === 'once' ? 'one-time' : b.frequency} bill of $${Number(b.amount).toFixed(2)} - saved a little from every paycheck`, reserve: true, due, bill: b.name }); }
    for (const e of inp.essentials || []) take(`ess:${norm(e.name)}`, 'essential', e.name, r2(perCheck(e.monthly)));
    for (const r of reserves[i].filter(x => x.kind === 'min').sort((a, b) => a.due.localeCompare(b.due))) take(r.key, 'min', r.name + ' minimum' + (r.part ? ` (${r.part})` : ''), r.amount, { due: r.due, reserve: r.reserve, debt: r.name });
    for (const m of noDay.filter(x => x.kind === 'min')) take(`min:${norm(m.name)}|spread|${d}`, 'min', m.name + ' minimum', r2(perCheck(m.amount)), { note: 'no due day - spread across paychecks', debt: m.name });
    const mustHaveTotal = r2(income - left);
    let status = 'ok';
    if (unfunded.length) status = 'shortfall';
    else if (left <= 0.005) status = 'tight';
    // discretionary only when essentials & minimums are fully funded
    let goalShortfall = null;
    if (status !== 'shortfall') {
      if (gv && !gv.first) take('giving', 'giving', `${gv.name || 'Giving'} (${gv.pct}%)`, gAmt, { note: 'after bills and minimums' });
      // Money freed by subscriptions you cancelled gets a job instead of disappearing into spending.
      if (inp.subSavings && inp.subSavings.monthly > 0) take('sub_savings', 'sub_savings', `Cancelled subscriptions → ${inp.subSavings.targetName || 'savings'}`, r2(perCheck(inp.subSavings.monthly)), { target: inp.subSavings.target });
      const bufTarget = r2(Math.min(left, income * 0.05)); take('buffer', 'buffer', 'Cash buffer (stay above $0)', bufTarget);
      let R = left; const efNeed = Math.max(0, (inp.emergency?.target ?? 0) - (inp.emergency?.saved ?? 0));
      const hi = debts.find(x => x.name === inp.priorityDebt && x.balance > 0) || debts.filter(x => x.apr != null && x.balance > 0).sort((a, b) => b.apr - a.apr)[0];
      // re-engineering Phase 2 (RE-22): EVERY goal with a monthly contribution the person confirmed is funded, in goal order (priority,
      // then the order they were added), each up to what is left; a contribution that does not fit is reported as a shortfall, never
      // silently dropped. Only when no contribution is confirmed does the first open goal get a share.
      const open = (inp.goals || []).filter(g => (g.saved || 0) < g.target).map((g, k) => ({ ...g, _k: k })).sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || a._k - b._k);
      const confirmed = open.filter(g => g.monthly > 0); const goal = confirmed[0] || open[0]; let fixedGoal = 0; const goalShort = [];
      for (const g of confirmed) { const want = Math.min(r2(g.target - (g.saved || 0)), r2(perCheck(g.monthly))); const before = left;
        take('goal:' + norm(g.name), 'goal', g.name, want, { note: 'the ' + '$' + Number(g.monthly).toFixed(2) + ' a month you confirmed', goalId: g.id ?? null });
        const got = r2(before - left); fixedGoal = r2(fixedGoal + got); if (got + 0.005 < want) goalShort.push({ name: g.name, short: r2(want - got) }); }
      let w = { emergency: efNeed > 0 ? 0.35 : 0, debt: hi ? 0.25 : 0, goal: goal && !confirmed.length ? 0.15 : 0, personal: 0.25 };
      const tw = w.emergency + w.debt + w.goal + w.personal; for (const k in w) w[k] /= tw;
      const pool = confirmed.length ? left : R; goalShortfall = goalShort.length ? goalShort : null;
      if (w.emergency) take('emergency', 'emergency', 'Emergency fund', Math.min(efNeed, r2(pool * w.emergency)));
      if (w.debt) take('extra_debt', 'extra_debt', `Extra toward ${hi.name}` + (inp.strategyLabel ? ` (${inp.strategyLabel})` : ' (highest APR)'), Math.min(hi.balance, r2(pool * w.debt)), { debt: hi.name });
      if (w.goal) take('goal', 'goal', goal.name, Math.min(goal.target - (goal.saved || 0), r2(pool * w.goal)));
      take('personal', 'personal', 'Personal spending allowance', r2(pool * w.personal));
    }
    const allocated = r2(lines.reduce((s, l) => s + l.amount, 0));
    // quarterly / yearly / one-time bills due in this window are paid from what was set aside - shown, not taken again
    const fromFunds = sinking.map(b => ({ name: b.name, amount: b.amount, due: nextDue(b, d) })).filter(x => x.due && x.due < ends[i]);
    return { fromFunds, payDate: d, windowEnd: ends[i], income, lines, allocated, unallocated: r2(income - allocated), mustHaveTotal, status, unfunded, goalShortfall, actual: inp.actualByDate?.[d] != null };
  });
  const vis = plans.slice(0, count), short = vis.filter(p => p.status === 'shortfall');
  const allWarn = [...warnings];
  if (short.length) allWarn.push(`${short.length} of your next ${vis.length} paychecks cannot cover essentials and minimums (worst gap ${r2(Math.max(...short.map(p => p.unfunded.reduce((s, u) => s + u.short, 0))))}). No surplus is assumed. First affected: ${short[0].payDate}.`);
  { const gs = vis.filter(p => p.goalShortfall); if (gs.length) allWarn.push(`Your confirmed goal contributions do not all fit in ${gs.length} of your next ${vis.length} paychecks (first: ${gs[0].payDate}, short ${gs[0].goalShortfall.map(g => `${g.name} $${g.short.toFixed(2)}`).join(', ')}). Goals are funded in your order; the rest waits - nothing is borrowed for them.`); }
  if (frequency === 'irregular' && !inp.combined) allWarn.push('Irregular income: plans only cover paychecks you entered. Add each expected paycheck date and amount.');
  return { plans: plans.slice(0, count), warnings: allWarn, paydates: dates.slice(0, count) };
}

// Manual adjustments: never exceeds available income; reports impact on goals.
function applyOverrides(plan, overrides, ctx = {}) {
  const lines = plan.lines.map(l => ({ ...l, amount: overrides[l.key] != null ? r2(Number(overrides[l.key])) : l.amount }));
  if (lines.some(l => l.amount < 0 || Number.isNaN(l.amount))) return { ok: false, error: 'Amounts must be zero or more.' };
  const allocated = r2(lines.reduce((s, l) => s + l.amount, 0));
  if (allocated > plan.income + 0.005) return { ok: false, error: `That allocates ${r2(allocated - plan.income)} more than this paycheck.`, over: r2(allocated - plan.income) };
  const cut = lines.filter(l => ['bill', 'min', 'essential', 'sinking', 'arrears'].includes(l.kind) && l.amount + 0.005 < l.needed).map(l => ({ name: l.name, short: r2(l.needed - l.amount) }));
  const ef = lines.find(l => l.key === 'emergency');
  const impact = { cutsRequiredItems: cut, emergencyThisCheck: ef ? ef.amount : 0, checksToEmergencyGoal: ctx.emergencyGap && ef && ef.amount > 0 ? Math.ceil(ctx.emergencyGap / ef.amount) : null };
  return { ok: true, plan: { ...plan, lines, allocated, unallocated: r2(plan.income - allocated), unfunded: cut }, impact };
}

// Planned vs actual. confirmed: {lineKey: amountActuallyPaid/Spent}
function comparePlanActual(plan, confirmed) {
  const rows = plan.lines.filter(l => confirmed[l.key] != null).map(l => ({ key: l.key, name: l.name, planned: l.amount, actual: r2(confirmed[l.key]), variance: r2(confirmed[l.key] - l.amount) }));
  const overspent = rows.filter(r => r.variance > 0.005 && ['essential', 'personal'].includes(plan.lines.find(l => l.key === r.key).kind));
  return { rows, totalPlanned: r2(rows.reduce((s, r) => s + r.planned, 0)), totalActual: r2(rows.reduce((s, r) => s + r.actual, 0)), overspent, unconfirmed: plan.lines.filter(l => confirmed[l.key] == null && l.amount > 0).map(l => l.name) };
}
// Learning: blend last plan with what really happened (EMA). Raises essentials when reality is higher.
function learnEstimate(currentMonthly, plannedPerCheck, actualPerCheck, ppy, alpha = 0.5) {
  const actualMonthly = actualPerCheck * ppy / 12, plannedMonthly = plannedPerCheck * ppy / 12;
  return r2(currentMonthly + alpha * (actualMonthly - plannedMonthly));
}
// Plain-language "do this now" list for Payday Mode.
function actionList(plan) {
  const acts = []; const L = plan.lines.filter(l => l.amount > 0);
  for (const l of L.filter(x => x.kind === 'sinking')) acts.push(`Set aside $${l.amount.toFixed(2)} for ${l.bill}${l.due ? ' (due ' + l.due + ')' : ''}.`);
  for (const f of plan.fromFunds || []) acts.push(`Pay ${f.name} $${Number(f.amount).toFixed(2)} by ${f.due} from the money you set aside for it.`);
  for (const l of L.filter(x => ['bill', 'min', 'arrears'].includes(x.kind))) acts.push(l.reserve ? `Set aside $${l.amount.toFixed(2)} toward ${l.name} (due ${l.due}).` : `Pay ${l.name}: $${l.amount.toFixed(2)}${l.due ? ' by ' + l.due : ''}.`);
  for (const l of L.filter(x => ['essential'].includes(x.kind))) acts.push(`Budget $${l.amount.toFixed(2)} for ${l.name} until ${plan.windowEnd}.`);
  const g = L.find(x => x.kind === 'giving'); if (g) acts[g.note === 'off the top, by your choice' ? 'unshift' : 'push'](`Set aside $${g.amount.toFixed(2)} for ${g.name}.`);
  for (const l of L.filter(x => ['emergency', 'extra_debt', 'goal', 'sub_savings'].includes(x.kind))) acts.push(`Move $${l.amount.toFixed(2)}: ${l.name}.`);
  if (plan.unfunded.length && plan.lines.some(l => l.kind === 'giving' && l.note === 'off the top, by your choice' && l.amount > 0)) acts.push('Your giving comes first by your choice, and this paycheck is short. You can switch giving to "after bills" in Pay setup for tight checks.');
  const p = L.find(x => x.kind === 'personal'); if (p) acts.push(`You can spend up to $${p.amount.toFixed(2)} on whatever you want before ${plan.windowEnd}.`);
  for (const u of plan.unfunded) {
    const ess = plan.lines.some(l => l.name === u.name && l.kind === 'essential');
    acts.push(ess ? `NOT COVERED: ${u.name} is short $${u.short.toFixed(2)}. Stretch what you have until the next check (pantry meals, combine trips); local food and gas help is listed at 211.org. Avoid payday loans for this.` : `NOT COVERED: ${u.name} is short $${u.short.toFixed(2)}. Contact the biller before the due date or find income; do not borrow to cover it blindly.`);
  }
  return acts;
}
module.exports = { nextDue, monthlyOf, PER_YEAR, DATED, SINKING, generatePaydates, generatePlans, applyOverrides, comparePlanActual, learnEstimate, actionList, dedupeObligations, occurrences, addDays };
