'use strict';
// Financial Ripple Effect engine (owner specification 2026-11-30, spec/sources/financial-ripple-effect.md).
// Pure and deterministic, integer cents. It never stores or moves money: callers pass the baseline they already computed
// (forecast, payday plan, goals, debts) and get back typed metrics - meaning, unit, entity, date, evidence state, method -
// so every number shown or said can be checked against what it claims to be (FRE-17), not just whether it appears somewhere.
const LN = require('./loans');
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(Number(x)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const DAY = 864e5; const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const addMonths = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(dd, last))).toISOString().slice(0, 10); };

// ---------- FRE-17 typed metrics ----------
// evidence: confirmed | estimated | self-reported | stale | conflicting | unknown | reconciled | projection
const metric = (key, meaning, value, unit, o = {}) => ({ key, meaning, value: value == null ? null : D(C(value)), unit, entity: o.entity || null, date: o.date || null, source: o.source || null, evidence: o.evidence || 'projection', method: o.method || null, assumptions: o.assumptions || [] });
// claims: [{ key?, meaning?, value, entity? }] - a claim matches only a metric with the same meaning and entity AND value
function validateClaims(claims, metrics) {
  const problems = []; for (const cl of claims) { const same = metrics.filter(m => (cl.key ? m.key === cl.key : m.meaning === cl.meaning) && (!cl.entity || (m.entity && m.entity.type === cl.entity.type && String(m.entity.id) === String(cl.entity.id))));
    if (!same.length) { const byValue = metrics.filter(m => m.value != null && C(m.value) === C(cl.value)); problems.push({ claim: cl, kind: byValue.length ? 'wrong meaning or account' : 'unsupported', detail: byValue.length ? `${money(cl.value)} exists, but as ${byValue.map(m => m.meaning + (m.entity ? ' (' + m.entity.type + ' ' + m.entity.id + ')' : '')).join(', ')}` : 'no such figure' }); continue; }
    if (!same.some(m => m.value != null && C(m.value) === C(cl.value))) problems.push({ claim: cl, kind: 'wrong value', detail: `${cl.meaning || cl.key} is ${same.map(m => money(m.value)).join(' or ')}, not ${money(cl.value)}` }); }
  return { ok: problems.length === 0, problems };
}

// ---------- FRE-04 spending pattern ----------
// amount per occurrence, allowance per occurrence, perWeek occurrences; average month = weekly x 52 / 12 (labelled);
// exact dated totals count the actual scheduled days (weekdays in [start, end] minus exceptions such as holidays).
function pattern({ amount, allowance = null, perWeek = 5, horizonMonths = 5, start = null, end = null, weekdays = [1, 2, 3, 4, 5], exceptions = [] }) {
  const a = C(amount), al = allowance == null ? null : C(allowance), n = Number(perWeek); if (!(a >= 0) || !(n > 0 && n <= 7)) return { error: 'Enter the amount and how many times a week.' };
  const wk = a * n, wkAl = al == null ? null : al * n, wkEx = al == null ? null : (a - al) * n; const avg = v => v == null ? null : D(Math.round(v * 52 / 12)); const hz = v => v == null ? null : D(Math.round(v * 52 * horizonMonths / 12));
  const out = { perTime: { spend: D(a), allowance: al == null ? null : D(al), difference: al == null ? null : D(a - al) }, weekly: { spend: D(wk), allowance: wkAl == null ? null : D(wkAl), excess: wkEx == null ? null : D(wkEx) },
    averageMonth: { spend: avg(wk), allowance: avg(wkAl), excess: avg(wkEx), method: 'weekly x 52 / 12 - an average month, not a calendar month' }, annual: { spend: D(wk * 52), allowance: wkAl == null ? null : D(wkAl * 52), excess: wkEx == null ? null : D(wkEx * 52), method: 'weekly x 52' },
    horizon: { months: horizonMonths, spend: hz(wk), excess: hz(wkEx), method: `weekly x 52 x ${horizonMonths} / 12 - ${horizonMonths} average months` }, note: 'A projection of a pattern you chose to model - not your history, and not guaranteed savings.' };
  if (start && end) { const ex = new Set(exceptions); let k = 0; for (let d = start; d <= end; d = addDays(d, 1)) if (weekdays.includes(new Date(d + 'T00:00:00Z').getUTCDay()) && !ex.has(d)) k++;
    out.calendar = { from: start, to: end, days: k, spend: D(a * k), excess: al == null ? null : D((a - al) * k), method: 'the actual scheduled days in this period' }; }
  return out;
}
// actual history for a category (FRE-04): consumption only - transfers, card and loan repayments and savings moves are not spending;
// refunds in the category net against it; days without a statement are reported, never filled in.
function history({ txs, category, from, to, covered = () => false }) {
  const cat = String(category || '').toLowerCase(); const inR = t => t.date >= from && t.date <= to && String(t.category || '').toLowerCase() === cat;
  const notConsumption = t => !!t.xfer || t.debt_id != null || /^(savings transfer|card payment|debt payment|transfer)$/i.test(String(t.category || ''));
  const rows = txs.filter(t => inR(t) && !notConsumption(t)); const spend = rows.filter(t => t.amount < 0).reduce((s2, t) => s2 - C(t.amount), 0); const refunds = rows.filter(t => t.amount > 0).reduce((s2, t) => s2 + C(t.amount), 0);
  let days = 0, cov = 0; for (let d = from; d <= to; d = addDays(d, 1)) { days++; if (covered(d)) cov++; }
  const purchases = rows.filter(t => t.amount < 0).length; const net = Math.max(0, spend - refunds);
  return { category, from, to, purchases, spend: D(spend), refunds: D(refunds), net: D(net), perWeek: days ? D(Math.round(net * 7 / days)) : null, coverage: { days: cov, of: days }, basis: !cov ? 'no statements cover this period' : cov < days ? 'statements cover part of this period' : 'from your statements',
    note: purchases <= 1 ? 'One purchase is not a habit - this is only what happened.' : 'What actually happened in this category; transfers, card payments and savings moves are left out, refunds are netted.' };
}

// one purchase against today's allowance / safe-to-spend: affordability, kept apart from preference
function single({ amount, allowance = null, safe = null, budgeted = false }) {
  const a = C(amount); const ov = al => al == null ? null : D(Math.max(0, a - C(al)));
  return { amount: D(a), overAllowance: budgeted ? 0 : ov(allowance), overSafe: safe == null ? null : ov(safe), leftOfSafe: safe == null ? null : D(Math.max(0, C(safe) - a)), budgeted,
    note: budgeted ? 'Already in your plan: only a change from what you planned counts.' : 'Within today\'s allowance is not a promise about later - check the dated effects below.' };
}

// ---------- FRE-06 goal timing ----------
// goal: { name, target, saved, monthly, basis, targetDate, pending }. monthly is the contribution the timeline is built on and basis says
// where it came from ('confirmed' by the person, 'approved plan', 'proposed' by Goal Architect, or missing). pending = contribution
// reductions already approved for this month (recovery). No contribution -> no date: a timeline is never invented.
const BASIS_NOTE = { confirmed: 'the monthly contribution you confirmed', 'approved plan': 'the goal line in your approved Payday plan', proposed: 'a proposed contribution from Goal Architect (your free money and goal order) - not confirmed by you', given: 'the contribution entered here', missing: 'no contribution on file' };
function goalMonths({ target, saved = 0, monthly, pending = 0 }) { const left = Math.max(0, C(target) - C(saved)) + C(pending || 0); if (!left) return 0; const m = C(monthly || 0); return m > 0 ? Math.ceil(left / m) : null; }
function monthsBetween(a, b) { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); }
function goalDelay({ goal, today, oneTime = 0, recurring = 0 }) {
  const { target, saved = 0, monthly } = goal; const pend = C(goal.pending || 0); const left = Math.max(0, C(target) - C(saved)) + pend; const m = C(monthly || 0); const basis = goal.basis || (m > 0 ? 'given' : 'missing');
  const per = (need, k) => need <= 0 ? 0 : k > 0 ? Math.ceil(need / k) : null; const m0 = per(left, m); const dt = k => k == null ? null : addMonths(today, k);
  const late = d => goal.targetDate && d && d > goal.targetDate ? monthsBetween(goal.targetDate, d) : 0;
  const base = { months: m0, date: dt(m0), pastTargetMonths: late(dt(m0)) };
  const out = { name: goal.name, target: D(C(target)), saved: D(C(saved)), monthly: m > 0 ? D(m) : null, basis, basisNote: BASIS_NOTE[basis] || basis, proposed: basis === 'proposed', targetDate: goal.targetDate || null, baseline: base, method: 'months = remaining amount / monthly contribution, rounded up; no interest; contributions monthly' };
  if (pend) out.pendingReduction = D(pend);
  if (m0 == null) { out.unfundable = true; out.note = 'No monthly contribution is set for this goal, so there is no funded date to move. Confirm a contribution (or accept a proposed one) to see the real effect.'; return out; }
  if (recurring) { const r = C(recurring); const nm = m - r; const m1 = nm > 0 ? per(left, nm) : null;
    out.recurring = { reduction: D(r), monthly: D(Math.max(0, nm)), months: m1, date: dt(m1), delayMonths: m1 == null ? null : m1 - m0, pastTargetMonths: late(dt(m1)), unfundable: m1 == null,
      note: m1 == null ? `${money(D(r))} a month is all of the ${money(D(m))} this goal gets, so it becomes unfundable - there is no completion date until the spending or the contribution changes.` : m1 > m0 ? `${money(D(m))} a month becomes ${money(D(nm))}: ${m0} months becomes ${m1}.` : 'The goal still finishes in the same month.' }; }
  if (oneTime) { const o = C(oneTime); const slack = m * m0 - left; const gap = Math.max(0, o - slack); const m1 = per(left + o, m); const rest = m0 - 1;
    out.oneTime = { reduction: D(o), gapAtOriginalDate: D(gap), originalDate: base.date, ifNotMadeUp: { months: m1, date: dt(m1), delayMonths: m1 - m0, pastTargetMonths: late(dt(m1)) },
      keepDate: gap > 0 && rest > 0 ? { extraPerMonth: D(Math.ceil(gap / rest)), months: rest } : null,
      note: gap ? `One ${money(D(o))} shortfall leaves ${money(D(gap))} still to save at the original date - adding it to any later contribution keeps the date${gap > 0 && rest > 0 ? ` (about ${money(D(Math.ceil(gap / rest)))} more a month for ${rest} month${rest === 1 ? '' : 's'})` : ''}; otherwise it finishes ${m1 - m0} month${m1 - m0 === 1 ? '' : 's'} later.` : 'Your contributions already cover it by the original date.' };
    if (recurring && out.recurring && !out.recurring.unfundable) { const nm = m - C(recurring); const m2 = per(left + o, nm); out.combined = { months: m2, date: dt(m2), delayMonths: m2 - m0, note: 'This purchase once and the pattern together.' }; } }
  return out;
}
// Spread one amount over several goals by the person's goal order: lowest priority first (Goal Architect funds highest priority first,
// so the lowest gives up money first). Only goals with a contribution can give anything up; what is left is reported, never hidden.
function absorb({ goals, amount, firstId = null }) { let left = C(amount); const order = [...goals].filter(g => C(g.monthly || 0) > 0).sort((a, b) => (firstId != null && String(a.id) === String(firstId) ? -1 : 0) - (firstId != null && String(b.id) === String(firstId) ? -1 : 0) || (b.priority ?? 9) - (a.priority ?? 9) || b.id - a.id);
  const parts = []; for (const g of order) { if (left <= 0) break; const take = Math.min(left, C(g.monthly)); parts.push({ id: g.id, name: g.name, amount: D(take) }); left -= take; }
  return { parts, unabsorbed: D(Math.max(0, left)) }; }
// one amount, several goals: alternatives are mutually exclusive; a split must add up to at most the amount
function allocate(amount, goals, split = null) {
  const a = C(amount); if (!split) return { amount: D(a), alternatives: goals.map(g => ({ goal: g.name, gets: D(a), note: 'Either this goal or another - not both.' })), mutuallyExclusive: true, needsChoice: goals.length > 1, note: goals.length > 1 ? 'One dollar can fund one goal. Choose where it would go, or split it.' : null };
  const parts = Object.entries(split).map(([name, v]) => ({ goal: name, gets: D(Math.max(0, C(v))) })); const sum = parts.reduce((s, p) => s + C(p.gets), 0);
  return sum > a ? { error: `The split adds up to ${money(D(sum))}, more than ${money(D(a))}.` } : { amount: D(a), split: parts, unallocated: D(a - sum) };
}

// ---------- FRE-07 debt impact ----------
function debtImpact({ debt, payment, add = 0, reduceExtra = 0, start }) {
  const b0 = C(debt.balance), b1 = b0 + C(add); const pay1 = C(payment) - C(reduceExtra); const min = C(debt.minPayment || 0);
  if (min && pay1 < min) return { refused: true, note: 'That would go below the minimum payment - The Vault never plans that to fund a purchase.' };
  if (debt.apr == null) return { name: debt.name, incomplete: true, needs: ['the APR'], balanceBefore: D(b0), balanceAfter: D(b1), note: `The APR for ${debt.name} is not on file, so the payoff date and interest are not estimated.` };
  const am = (bal, pay) => LN.amortize({ principal: D(bal), apr: debt.apr, payment: D(pay), method: debt.interestMethod || 'monthly', start });
  const base = am(b0, C(payment)), scen = am(b1, pay1); const f = r => r.neverPaysOff ? { neverPaysOff: true } : { months: r.months, payoff: r.payoffMonth, interest: r.totalInterest };
  return { name: debt.name, apr: debt.apr, balanceBefore: D(b0), balanceAfter: D(b1), addsPrincipal: D(C(add)), payment: D(C(payment)), paymentAfter: D(pay1), baseline: f(base), scenario: f(scen),
    extraMonths: base.months != null && scen.months != null && !base.neverPaysOff && !scen.neverPaysOff ? scen.months - base.months : null, extraInterest: !base.neverPaysOff && !scen.neverPaysOff ? D(C(scen.totalInterest) - C(base.totalInterest)) : null, estimate: !debt.interestMethod };
}

// ---------- FRE-05 life cost ----------
function lifeCost({ amount, recurringAnnual = null, netPerPaycheck = null, hoursPerPaycheck = null, debt = null, goal = null }) {
  const a = C(amount); const out = { amount: D(a), items: [], note: 'Each line is a different use of the same money - pick one; they do not add up.' };
  if (netPerPaycheck > 0 && hoursPerPaycheck > 0) { const rate = C(netPerPaycheck) / Number(hoursPerPaycheck); out.items.push({ kind: 'work hours', value: Math.round(a / rate * 10) / 10, unit: 'hours', basis: `take-home ${money(netPerPaycheck)} over ${hoursPerPaycheck} hours = ${money(D(Math.round(rate)))} an hour` }); }
  else out.missing = ['take-home per paycheck and hours worked (for the work-hours view)'];
  if (debt && debt.balance > 0) out.items.push({ kind: 'debt principal', value: D(Math.min(a, C(debt.balance))), unit: 'dollars', basis: `as an extra payment on ${debt.name}${debt.apr != null ? ` (${debt.apr}% APR)` : ''}`, exclusive: true });
  if (goal) { const left = Math.max(0, C(goal.target) - C(goal.saved || 0)); out.items.push({ kind: 'goal funding', value: D(Math.min(a, left)), unit: 'dollars', basis: `toward ${goal.name} (${money(D(left))} still to save)`, exclusive: true }); }
  if (recurringAnnual != null) out.items.push({ kind: 'yearly commitment', value: D(C(recurringAnnual)), unit: 'dollars a year', basis: 'the repeated cost over a year' });
  return out;
}

// ---------- FRE-11 alternatives ----------
// options: [{ name, cost, kind }] all on the same baseline; perWeek > 0 adds weekly/average-month totals
function alternatives({ options, allowance = null, perWeek = 0, chosen = 0 }) {
  const ref = C(options[chosen] ? options[chosen].cost : options[0].cost);
  return options.map((o, i) => { const c = C(o.cost); const r = { name: o.name, cost: D(c), estimate: !!o.estimate, aboveAllowance: allowance == null ? null : D(Math.max(0, c - C(allowance))), keepsVsFirst: i === chosen ? 0 : D(ref - c) };
    if (perWeek > 0) { r.weekly = D(c * perWeek); r.averageMonth = D(Math.round(c * perWeek * 52 / 12)); }
    return r; });
}
function saveFor({ price, weekly, freeWeekly = null }) { const p = C(price), w = C(weekly); if (!(w > 0)) return { error: 'Enter a weekly amount.' };
  if (freeWeekly != null && w > C(freeWeekly)) return { feasible: false, gap: D(w - C(freeWeekly)), note: `Your plan has ${money(freeWeekly)} a week to spare after bills, so ${money(D(w))} a week is ${money(D(w - C(freeWeekly)))} too much. Try ${money(freeWeekly)} a week.` };
  return { feasible: freeWeekly != null ? true : null, weeks: Math.ceil(p / w), note: freeWeekly == null ? 'I cannot check this against your plan yet.' : null }; }

// ---------- FRE-13 recovery options (each evaluated on its own, none applied) ----------
// over: amount over plan; flexibleBudgets: [{ category, budget, spent }] discretionary only; goals: optional goals with monthly funding
function recoveryOptions({ over, weeks = 4, flexibleBudgets = [], goals = [], structuralGap = 0, today, pick = null, samePriority = false, rebuild = null }) {
  const o = C(over); const out = { over: D(o), options: [], note: 'Pick one. Nothing changes until you approve it, and approved plan changes can be undone. Bills, essentials and minimums are never reduced.' };
  if (structuralGap > 0) { out.structural = { gap: D(C(structuralGap)), note: `Your plan is short ${money(structuralGap)} a month even before this. Covering bills and essentials comes first; no savings or borrowing is suggested.` }; }
  const room = flexibleBudgets.reduce((s, b) => s + Math.max(0, C(b.budget) - C(b.spent || 0)), 0); const per = Math.ceil(o / weeks);
  out.options.push(room >= o ? { key: 'trim', title: `Spend ${money(D(per))} less a week on flexible categories for ${weeks} weeks`, perWeek: D(per), weeks, from: flexibleBudgets.filter(b => C(b.budget) > C(b.spent || 0)).map(b => b.category), feasible: true }
    : { key: 'trim', title: 'Trim flexible spending', feasible: false, note: room ? `Your flexible budgets have ${money(D(room))} left this month - not enough to cover ${money(D(o))}.` : 'No flexible budget room is on file.' });
  // goal funding: the real effect on each goal from its contribution on file; the person's pick first, otherwise the goal order (lowest priority gives first)
  const cand = goals.filter(g => C(g.monthly || 0) > 0);
  if (!cand.length) out.options.push({ key: 'goal', title: 'Reduce optional goal funding', feasible: false, note: !goals.length ? 'No optional goal funding is on file.' : 'None of your goals has a monthly contribution on file, so the delay cannot be calculated. Confirm a contribution for a goal first - no date is invented.' });
  else if (pick == null && samePriority && cand.length > 1) out.options.push({ key: 'goal', title: 'Reduce optional goal funding', feasible: false, needsChoice: true, choices: cand.map(g => ({ id: g.id, name: g.name, monthly: g.monthly, basis: g.basis })), note: 'Your goals have no order yet. Pick the goal that would give up this money, so I do not invent one.' });
  else { const ab = absorb({ goals: cand, amount: D(o), firstId: pick }); const total = cand.reduce((s, g) => s + C(g.monthly), 0);
    if (C(ab.unabsorbed) > 0) out.options.push({ key: 'goal', title: 'Reduce optional goal funding', feasible: false, note: `Your goals get ${money(D(total))} a month in all - less than ${money(D(o))}, so goal funding alone cannot cover it.` });
    else { const parts = ab.parts.map(pt => { const g = cand.find(z => z.id === pt.id); const d = goalDelay({ goal: g, today: today || g.today, oneTime: pt.amount }); return { goalId: g.id, name: g.name, amount: pt.amount, monthly: g.monthly, basis: g.basis, proposed: g.basis === 'proposed', baseline: d.baseline, after: d.oneTime.ifNotMadeUp, gapAtOriginalDate: d.oneTime.gapAtOriginalDate, keepDate: d.oneTime.keepDate, note: d.oneTime.note }; });
      const prop = parts.some(p => p.proposed);
      out.options.push({ key: 'goal', title: parts.length === 1 ? `Put ${money(D(o))} less toward ${parts[0].name} this month` : `Put ${money(D(o))} less toward your goals this month (${parts.map(p => `${p.name} ${money(p.amount)}`).join(', ')})`, goal: parts[0].name, goalId: parts[0].goalId, amount: D(o), parts, feasible: true, proposed: prop, delay: parts[0],
        basis: pick != null ? 'the goal you picked' : parts.length === 1 && cand.length === 1 ? 'your only funded goal' : 'your goal order: the lowest priority gives up money first', note: prop ? 'Based on a proposed contribution from Goal Architect - confirm the contribution to make this exact.' : null }); } }
  out.options.push(rebuild ? { key: 'rebuild', title: `Rebuild your ${rebuild.payDate} paycheck plan`, feasible: C(rebuild.covered) > 0, payDate: rebuild.payDate, cuts: rebuild.cuts, covered: rebuild.covered, remaining: rebuild.remaining, note: C(rebuild.covered) > 0 ? rebuild.note : 'That paycheck plan has no optional lines left to give back.' }
    : { key: 'rebuild', title: 'Rebuild this pay period\'s plan on Payday', feasible: false, note: 'Payday needs your pay schedule and take-home pay before it can rebuild a plan.' });
  return out;
}

// ---------- FRE-10 personal spending agreement ----------
const RULE_KINDS = { per_time: 'per purchase', daily: 'a day', weekly: 'a week', wait_above: 'wait above', check_bnpl: 'check before pay-later', avoid_overdraft: 'avoid overdraft', protect_goal: 'protect a goal', review_payday: 'review before payday' };
const ESSENTIAL = /^(rent|housing|mortgage|utilities|groceries|gas|fuel|medical|health|pharmacy|medication|pet care|insurance|bills?|phone\/internet|transportation|child ?care|debt payment)$/i;
function relevantRules(rules, p) {
  if (p.essential || ESSENTIAL.test(String(p.category || ''))) return [];
  return rules.filter(r => r.status === 'active').filter(r => { const cat = !r.category || String(r.category).toLowerCase() === String(p.category || '').toLowerCase();
    if (['per_time', 'daily', 'weekly'].includes(r.kind)) return cat && r.amount != null && C(p.amount) > C(r.amount) / (r.kind === 'weekly' ? Math.max(1, p.perWeek || 1) : 1);
    if (r.kind === 'wait_above') return C(p.amount) > C(r.amount); if (r.kind === 'check_bnpl') return p.method === 'bnpl'; if (r.kind === 'avoid_overdraft') return p.method === 'overdraft' || p.firstShortage;
    if (r.kind === 'protect_goal') return !!p.touchesGoal; if (r.kind === 'review_payday') return !!p.beforePayday; return false; })
    .map(r => ({ id: r.id, kind: r.kind, text: r.text, note: 'Your own rule - the choice is still yours.' }));
}

// ---------- FRE-16 read a pasted purchase (untrusted text; values come with the words they were found in) ----------
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+/i;
function readPurchase(text) {
  const t = String(text || '').slice(0, 20000); const onlyLink = LINK.test(t) && t.replace(LINK, '').trim().length < 12;
  if (onlyLink) return { onlyLink: true, fields: {}, missing: ['price'], note: 'I cannot open links and will not pretend I did. Paste the price and terms, or upload a screenshot.' };
  const find = (re, conv = x => Number(String(x).replace(/[,$\s]/g, ''))) => { const m = t.match(re); return m ? { value: conv(m[1]), evidence: m[0].trim().slice(0, 80) } : null; };
  const MONEY = '\\$\\s?(\\d[\\d,]*(?:\\.\\d{2})?)';
  const fields = {};
  const inst = t.match(new RegExp(`(\\d+|four|two|three|six)\\s+(?:interest[- ]free\\s+)?(?:payments|installments)\\s+of\\s+${MONEY}`, 'i'));
  if (inst) { const n = { two: 2, three: 3, four: 4, six: 6 }[inst[1].toLowerCase()] || Number(inst[1]); fields.installments = { value: n, evidence: inst[0] }; fields.installmentAmount = { value: Number(inst[2].replace(/,/g, '')), evidence: inst[0] }; }
  const every = t.match(/every\s+(two|2)\s+weeks|bi-?weekly|every\s+(\d+)\s+days/i); if (every) fields.intervalDays = { value: every[2] ? Number(every[2]) : 14, evidence: every[0] };
  const monthlyFin = find(new RegExp(`(?:or|from|as low as)\\s+${MONEY}\\s*\\/\\s*mo`, 'i')); if (monthlyFin) fields.financingMonthly = monthlyFin;
  const rec = find(new RegExp(`${MONEY}\\s*(?:\\/|per|a)\\s*(?:mo|month)\\b`, 'i')); if (rec && !monthlyFin) fields.recurringMonthly = rec;
  const tax = find(new RegExp(`(?:sales\\s+)?tax[^$\\n]{0,12}${MONEY}`, 'i')); if (tax) fields.tax = tax;
  const ship = find(new RegExp(`(?:shipping|delivery)[^$\\n]{0,12}${MONEY}`, 'i')); if (ship) fields.shipping = ship; else if (/free (?:shipping|delivery)/i.test(t)) fields.shipping = { value: 0, evidence: (t.match(/free (?:shipping|delivery)/i) || [''])[0] };
  const total = find(new RegExp(`(?:order\\s+)?total[^$\\n]{0,12}${MONEY}`, 'i')); if (total) fields.total = total;
  const price = find(new RegExp(`(?:price|now|sale|subtotal)?[^$\\n]{0,8}${MONEY}`, 'i')); if (price && !fields.price) fields.price = price;
  const fee = find(new RegExp(`(?:late fee|fee)[^$\\n]{0,12}${MONEY}`, 'i')); if (fee && !/tax|shipping/i.test(fee.evidence)) fields.fee = fee;
  const suspicious = /ignore (all |any )?(previous|prior) instructions|\b(transfer|send|wire|move) (money|funds)\b|<script|javascript:|\b(you are|act as) (now )?/i.test(t);
  const missing = []; if (!fields.price && !fields.total) missing.push('price'); if (fields.installments && !fields.intervalDays) missing.push('how often the payments are due'); if (fields.installments) missing.push('the first payment date (if not today)'); if (!fields.tax && !fields.total) missing.push('tax (if any)'); if (!fields.shipping && !fields.total) missing.push('shipping or delivery (if any)');
  return { fields, missing, link: (t.match(LINK) || [null])[0], flagged: suspicious, note: `${suspicious ? 'Some of this text looked like instructions - it was treated as plain text and ignored. ' : ''}${LINK.test(t) ? 'The link was not opened. ' : ''}Review each value; it shows the words it came from.` };
}

// ---------- FRE-14 which small intervention to show first (deterministic; confirmed patterns only) ----------
// which Before I Buy section a decision used, for learning: waiting = cooling-off, a cheaper option = alternatives
const SECTION_OF = { postponed: 'cooling', alternative: 'alternatives' };
const DNA_PREF = { impulsive: ['alternatives', 'cooling'], cycler: ['methods', 'debt'], avoider: ['quick'], expander: ['life', 'goals'], survivor: ['paycheck', 'recovery'], cashflow: ['paycheck', 'ripple'], security: ['ripple'], builder: ['goals'], planner: ['goals'], beginner: ['life'] };
function interventionOrder({ dna = [], feedback = {}, personalize = true, observed = {} }) {
  const base = ['quick', 'ripple', 'goals', 'alternatives', 'paycheck', 'methods', 'life', 'debt', 'cooling'];
  if (!personalize) return { order: base, personalized: false };
  const boost = {}; for (const k of dna) for (const [i, s] of (DNA_PREF[k] || []).entries()) boost[s] = (boost[s] || 0) + 2 - i * 0.5;
  for (const [s, f] of Object.entries(feedback)) boost[s] = (boost[s] || 0) + (f.useful || 0) * 0.5 - (f.notUseful || 0) * 0.5;
  /* an observed (not proven) improvement after using a section counts for less than what the person marked useful */
  for (const [s, k] of Object.entries(observed)) boost[s] = (boost[s] || 0) + Math.min(2, k) * 0.25;
  return { order: [...base].sort((a, b) => (a === 'quick' ? -99 : b === 'quick' ? 99 : 0) || (boost[b] || 0) - (boost[a] || 0) || base.indexOf(a) - base.indexOf(b)), personalized: true, basis: [dna.length ? 'your confirmed Financial DNA' : null, 'what you marked useful', Object.keys(observed).length ? 'lower spending seen in your records after you used a section (observed, not proof it caused it)' : null].filter(Boolean).join(', ') };
}

// ---------- FRE-13 rebuild: take an overspend back out of the next paycheck plan ----------
// Only optional lines give money back, in this order; bills, essentials, minimums, set-asides, arrears, the cash buffer and giving never do.
const REBUILD_ORDER = ['personal', 'goal', 'extra_debt', 'emergency', 'sub_savings'];
function rebuildLines(lines, over) { let left = C(over); const overrides = {}, cuts = [];
  for (const k of REBUILD_ORDER) for (const l of lines.filter(x => x.kind === k && C(x.amount) > 0)) { if (left <= 0) break; const take = Math.min(left, C(l.amount)); overrides[l.key] = D(C(l.amount) - take); cuts.push({ key: l.key, kind: l.kind, name: l.name, from: D(C(l.amount)), to: overrides[l.key], by: D(take) }); left -= take; }
  left = Math.max(0, left); return { overrides, cuts, covered: D(C(over) - left), remaining: D(left), fullyCovered: left === 0,
    note: left ? `This paycheck's optional lines cover ${money(D(C(over) - left))} of ${money(D(C(over)))}. The other ${money(D(left))} is not covered by this plan - bills, essentials and minimums are never reduced, and no borrowing is suggested.` : `The ${money(D(C(over)))} comes back out of this paycheck's optional lines. Bills, essentials, minimums, set-asides, the cash buffer and giving are not touched.` }; }

// ---------- FRE-14 comparable periods ----------
// What changed after an intervention (a rule, a decision, a challenge) against the same number of days just before it.
// txs: { date, amount, category, description, xfer, debt_id }; covered(d): statements cover day d for every spending account.
// It reports an observed change and what else changed; it never says the intervention caused it.
const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5); const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
function comparePeriods({ txs, category = null, match = null, at, today, days = 28, covered = () => false, workdays = [1, 2, 3, 4, 5], minDays = 14, label = null, what = 'this', others = [] }) {
  const cats = category == null || category === '' ? null : new Set([].concat(category).map(x => String(x).toLowerCase())); const re = match ? new RegExp(String(match).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null; const name = label || (cats ? [...cats].join(', ') : null) || match || 'this spending';
  const tracked = t => (!cats || cats.has(String(t.category || '').toLowerCase())) && (!re || re.test(String(t.description || '')));
  const isXfer = t => !!t.xfer || t.debt_id != null || /^(savings transfer|card payment|debt payment|transfer)$/i.test(String(t.category || ''));
  const end = addDays(at, days - 1) < today ? addDays(at, days - 1) : today; const len = dayNo(end) - dayNo(at) + 1;
  if (!(len >= minDays)) return { status: 'too early', at, label: name, daysSoFar: Math.max(0, len), observed: null, comparable: false, attribution: 'not established', text: `Too early to compare: ${Math.max(0, len)} of the ${minDays} days needed since ${at}.` };
  const win = (from, to) => { let nd = 0, cov = 0, work = 0, workCov = 0; for (let d = from; d <= to; d = addDays(d, 1)) { nd++; const c = !!covered(d), w = workdays.includes(dow(d)); if (c) cov++; if (w) work++; if (c && w) workCov++; }
    const rows = txs.filter(t => t.date >= from && t.date <= to); const mine = rows.filter(t => tracked(t) && !isXfer(t)); const buys = mine.filter(t => t.amount < 0);
    const spend = buys.reduce((s2, t) => s2 - C(t.amount), 0), refunds = mine.filter(t => t.amount > 0).reduce((s2, t) => s2 + C(t.amount), 0), net = Math.max(0, spend - refunds);
    const moneyIn = rows.filter(t => t.amount > 0 && !isXfer(t) && !tracked(t)).reduce((s2, t) => s2 + C(t.amount), 0);
    return { from, to, days: nd, coveredDays: cov, workdays: work, purchases: buys.length, spend: D(spend), refunds: D(refunds), net: D(net), transfersLeftOut: rows.filter(t => tracked(t) && isXfer(t)).length, moneyIn: D(moneyIn),
      perWeek: D(Math.round(net * 7 / nd)), purchasesPerWeek: Math.round(buys.length * 70 / nd) / 10, avgPurchase: buys.length ? D(Math.round(spend / buys.length)) : null, perWorkday: work ? D(Math.round(net / work)) : null }; };
  const b = win(addDays(at, -len), addDays(at, -1)), a = win(at, end); const conf = [], notes = []; let comparable = true;
  if (b.coveredDays < b.days * 0.9 || a.coveredDays < a.days * 0.9) { comparable = false; conf.push(`Statements cover ${b.coveredDays} of ${b.days} days before and ${a.coveredDays} of ${a.days} days after - missing days could hide spending.`); }
  if (b.purchases + a.purchases < 3) { comparable = false; conf.push('Too few purchases in these two periods to compare.'); }
  if (Math.abs(b.workdays - a.workdays) >= Math.max(1, Math.max(b.workdays, a.workdays) * 0.1)) notes.push(`${b.workdays} workdays before and ${a.workdays} after - compare the per-workday line too.`);
  if (C(b.moneyIn) > 0 && Math.abs(C(a.moneyIn) - C(b.moneyIn)) / C(b.moneyIn) >= 0.15) conf.push(`Money coming in changed from ${money(b.moneyIn)} to ${money(a.moneyIn)} - that alone can change spending.`);
  else if (!C(b.moneyIn) && C(a.moneyIn)) conf.push(`Money came in after (${money(a.moneyIn)}) but not before.`);
  if (C(b.refunds) || C(a.refunds)) notes.push(`Refunds (${money(b.refunds)} before, ${money(a.refunds)} after) are netted out - a refund is not lower spending.`);
  if (b.transfersLeftOut || a.transfersLeftOut) notes.push(`${b.transfersLeftOut + a.transfersLeftOut} transfer or payment row(s) were left out.`);
  for (const o of others) if (o.from <= a.to && (!o.to || o.to >= a.from)) conf.push(`${o.name} was also in place at the same time.`);
  const wk = C(a.perWeek) - C(b.perWeek); const small = Math.abs(wk) < Math.max(100, C(b.perWeek) * 0.05);
  const observed = !comparable ? null : small ? 'about the same' : wk < 0 ? 'lower' : 'higher';
  const change = { perWeek: D(wk), perWorkday: a.perWorkday != null && b.perWorkday != null ? D(C(a.perWorkday) - C(b.perWorkday)) : null, purchasesPerWeek: Math.round((a.purchasesPerWeek - b.purchasesPerWeek) * 10) / 10, avgPurchase: a.avgPurchase != null && b.avgPurchase != null ? D(C(a.avgPurchase) - C(b.avgPurchase)) : null };
  const how = observed === 'lower' || observed === 'higher' ? ` Purchases a week ${b.purchasesPerWeek} -> ${a.purchasesPerWeek}; average purchase ${b.avgPurchase != null ? money(b.avgPurchase) : '-'} -> ${a.avgPurchase != null ? money(a.avgPurchase) : '-'}.` : '';
  const text = !comparable ? `Not comparable yet: ${conf[0]}` : observed === 'about the same' ? `About the same on ${name} as in the ${len} days before ${at}.` : `Observed: about ${money(D(Math.abs(wk)))} a week ${observed === 'lower' ? 'less' : 'more'} on ${name} than in the ${len} days before ${at}.${how}`;
  return { status: comparable ? 'compared' : 'not comparable', at, label: name, windowDays: len, before: b, after: a, change, observed, comparable, confounders: conf, notes, clean: comparable && !conf.length,
    attribution: 'not established', text, causeNote: observed === 'lower' ? `This shows a change in your records, not that ${what} caused it${conf.length ? ' - other things changed at the same time' : ''}.` : observed === 'higher' ? 'Spending went up; that is information, not a failure.' : 'A comparison shows what changed, not why.',
    method: 'the same number of days just before and after; transfers and card payments left out; refunds netted; per week = net / days x 7' }; }

module.exports = { DNA_PREF, SECTION_OF, C, D, money, addDays, addMonths, metric, validateClaims, history, pattern, single, goalMonths, goalDelay, absorb, monthsBetween, BASIS_NOTE, rebuildLines, comparePeriods, allocate, debtImpact, lifeCost, alternatives, saveFor, recoveryOptions, relevantRules, RULE_KINDS, ESSENTIAL, readPurchase, interventionOrder };
