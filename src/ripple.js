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
function goalMonths({ target, saved = 0, monthly }) { const left = Math.max(0, C(target) - C(saved)); if (!left) return 0; const m = C(monthly); return m > 0 ? Math.ceil(left / m) : null; }
function goalDelay({ goal, today, oneTime = 0, recurring = 0 }) {
  const { target, saved = 0, monthly } = goal; const left = Math.max(0, C(target) - C(saved)); const m0 = goalMonths(goal);
  const base = { months: m0, date: m0 == null ? null : addMonths(today, m0) }; const out = { name: goal.name, target: D(C(target)), saved: D(C(saved)), monthly: monthly == null ? null : D(C(monthly)), baseline: base };
  if (m0 == null) { out.note = 'No monthly contribution is set, so there is no funded date to move.'; return out; }
  if (recurring) { const nm = C(monthly) - C(recurring); const m1 = nm > 0 ? Math.ceil(left / nm) : null; out.recurring = { reduction: D(C(recurring)), monthly: D(Math.max(0, nm)), months: m1, date: m1 == null ? null : addMonths(today, m1), delayMonths: m1 == null ? null : m1 - m0, note: m1 == null ? 'The pattern would use the whole contribution - there is no funded date until something changes.' : null }; }
  if (oneTime) { const o = C(oneTime); const reached = C(monthly) * m0 - o; const gap = Math.max(0, left - reached); const m1 = Math.ceil((left + Math.min(o, C(monthly) * m0)) / C(monthly));
    out.oneTime = { reduction: D(o), gapAtOriginalDate: D(gap), originalDate: base.date, ifNotMadeUp: { months: gap ? m1 : m0, date: addMonths(today, gap ? m1 : m0) }, note: gap ? `One ${money(D(o))} shortfall leaves ${money(D(gap))} still to save at the original date - adding it to any later contribution keeps the date.` : 'Your contributions already cover it by the original date.' }; }
  return out;
}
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
function recoveryOptions({ over, weeks = 4, flexibleBudgets = [], goals = [], structuralGap = 0 }) {
  const o = C(over); const out = { over: D(o), options: [], note: 'Pick one. Nothing changes until you approve it, and approved plan changes can be undone. Bills, essentials and minimums are never reduced.' };
  if (structuralGap > 0) { out.structural = { gap: D(C(structuralGap)), note: `Your plan is short ${money(structuralGap)} a month even before this. Covering bills and essentials comes first; no savings or borrowing is suggested.` }; }
  const room = flexibleBudgets.reduce((s, b) => s + Math.max(0, C(b.budget) - C(b.spent || 0)), 0); const per = Math.ceil(o / weeks);
  out.options.push(room >= o ? { key: 'trim', title: `Spend ${money(D(per))} less a week on flexible categories for ${weeks} weeks`, perWeek: D(per), weeks, from: flexibleBudgets.filter(b => C(b.budget) > C(b.spent || 0)).map(b => b.category), feasible: true }
    : { key: 'trim', title: 'Trim flexible spending', feasible: false, note: room ? `Your flexible budgets have ${money(D(room))} left this month - not enough to cover ${money(D(o))}.` : 'No flexible budget room is on file.' });
  const g = goals.find(x => C(x.monthly || 0) >= o); out.options.push(g ? { key: 'goal', title: `Put ${money(D(o))} less toward ${g.name} this month`, goal: g.name, amount: D(o), feasible: true, delay: goalDelay({ goal: g, today: g.today, oneTime: D(o) }).oneTime } : { key: 'goal', title: 'Reduce optional goal funding', feasible: false, note: goals.length ? 'No single goal gets that much a month.' : 'No optional goal funding is on file.' });
  out.options.push({ key: 'rebuild', title: 'Rebuild this pay period\'s plan on Payday', feasible: true, note: 'Rebuilds from today\'s numbers; you review it before anything is approved.' });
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
const DNA_PREF = { impulsive: ['alternatives', 'cooling'], cycler: ['methods', 'debt'], avoider: ['quick'], expander: ['life', 'goals'], survivor: ['paycheck', 'recovery'], cashflow: ['paycheck', 'ripple'], security: ['ripple'], builder: ['goals'], planner: ['goals'], beginner: ['life'] };
function interventionOrder({ dna = [], feedback = {}, personalize = true }) {
  const base = ['quick', 'ripple', 'goals', 'alternatives', 'paycheck', 'methods', 'life', 'debt', 'cooling'];
  if (!personalize) return { order: base, personalized: false };
  const boost = {}; for (const k of dna) for (const [i, s] of (DNA_PREF[k] || []).entries()) boost[s] = (boost[s] || 0) + 2 - i * 0.5;
  for (const [s, f] of Object.entries(feedback)) boost[s] = (boost[s] || 0) + (f.useful || 0) * 0.5 - (f.notUseful || 0) * 0.5;
  return { order: [...base].sort((a, b) => (a === 'quick' ? -99 : b === 'quick' ? 99 : 0) || (boost[b] || 0) - (boost[a] || 0) || base.indexOf(a) - base.indexOf(b)), personalized: true, basis: dna.length ? 'your confirmed Financial DNA and what you marked useful' : 'what you marked useful' };
}

module.exports = { C, D, money, addDays, addMonths, metric, validateClaims, history, pattern, single, goalMonths, goalDelay, allocate, debtImpact, lifeCost, alternatives, saveFor, recoveryOptions, relevantRules, RULE_KINDS, ESSENTIAL, readPurchase, interventionOrder };
