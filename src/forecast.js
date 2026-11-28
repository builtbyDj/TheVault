'use strict';
// Phase 1: dated cash forecast, safe-to-spend, purchase affordability and recovery triage. Pure functions, integer cents.
// Nothing here guesses: every event carries its source and a confidence, and missing or stale balances make the answer
// conditional or blocked instead of producing a confident number.
const C = x => Math.round(Number(x || 0) * 100); // dollars -> cents
const D = c => Math.round(c) / 100;              // cents -> dollars
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Split `total` dollars into parts proportional to `weights`, conserving every cent (largest remainder).
function splitCents(total, weights) {
  const t = C(total), w = weights.map(x => Math.max(0, Number(x) || 0)), sw = w.reduce((a, b) => a + b, 0);
  if (!sw) return weights.map((_, i) => (i === 0 ? D(t) : 0));
  const raw = w.map(x => (t * x) / sw), base = raw.map(Math.floor); let left = t - base.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
  return base.map(D);
}

// Freshness and completeness of the balances a forecast starts from.
function dataGate(accounts, today, { fresh = 7, stale = 35 } = {}) {
  const cash = accounts.filter(a => a.cash !== false);
  const missing = cash.filter(a => a.balance == null).map(a => a.name);
  const ages = cash.filter(a => a.balance != null && a.balanceDate).map(a => ({ name: a.name, age: daysBetween(a.balanceDate, today) }));
  const oldest = ages.reduce((m, x) => Math.max(m, x.age), 0);
  const level = !cash.length || missing.length === cash.length ? 'blocked' : oldest > stale ? 'blocked' : missing.length || oldest > fresh ? 'conditional' : 'ok';
  const notes = [];
  if (!cash.length) notes.push('Add an account and its current balance first.');
  if (missing.length) notes.push(`No balance yet for ${missing.join(', ')}. Type today's balance or add a statement.`);
  const old = ages.filter(x => x.age > fresh); if (old.length) notes.push(`Balances are ${old.map(x => `${x.age} days old for ${x.name}`).join('; ')}. ${oldest > stale ? 'That is too old to plan spending on - add a current balance.' : 'Treat this as an estimate until you add a current balance.'}`);
  return { level, notes, oldestDays: oldest, missing };
}

// accounts: [{id, name, balance, balanceDate, cash}]; events: [{date, accountId, amount (+in/-out), kind, name, confidence, source}]
// holds: [{accountId, amount (negative), date, description}]. Events dated on/before an account's balance date are already
// inside that balance and are skipped, except confirmed income after it.
function project({ today, days = 30, accounts, events = [], holds = [], includeUncertainIncome = false }) {
  const end = addDays(today, days), cash = accounts.filter(a => a.cash !== false && a.balance != null);
  const used = [], skipped = [];
  const start = Object.fromEntries(cash.map(a => [a.id, C(a.balance)]));
  for (const h of holds) if (start[h.accountId] != null) { start[h.accountId] += C(h.amount); used.push({ ...h, date: today, kind: 'hold', name: 'Pending: ' + h.description, confidence: 'confirmed' }); }
  for (const e of events) {
    const a = cash.find(x => x.id === e.accountId); if (!a) { skipped.push({ ...e, why: 'no balance for its account' }); continue; }
    if (e.date > end) continue;
    if (a.balanceDate && e.date <= a.balanceDate && !e.afterBalance) { skipped.push({ ...e, why: 'already in the balance' }); continue; }
    if (e.amount > 0 && e.confidence === 'uncertain' && !includeUncertainIncome) { skipped.push({ ...e, why: 'uncertain income is not counted' }); continue; }
    used.push({ ...e, date: e.date < today ? today : e.date });
  }
  used.sort((x, y) => x.date.localeCompare(y.date) || (x.amount - y.amount)); // outflows first on the same day (conservative)
  const bal = { ...start }; const series = { combined: [{ date: today, balance: D(Object.values(bal).reduce((s, v) => s + v, 0)) }] };
  for (const a of cash) series[a.id] = [{ date: today, balance: D(bal[a.id]) }];
  let firstShortage = null; const minBy = Object.fromEntries(cash.map(a => [a.id, { balance: D(bal[a.id]), date: today }]));
  for (const a of cash) if (bal[a.id] < 0 && !firstShortage) firstShortage = { date: today, accountId: a.id, account: a.name, amount: D(-bal[a.id]), cause: 'the account is already overdrawn' };
  for (const e of used) {
    if (e.kind === 'hold') continue;
    bal[e.accountId] += C(e.amount);
    const total = Object.values(bal).reduce((s, v) => s + v, 0);
    series[e.accountId].push({ date: e.date, balance: D(bal[e.accountId]), event: e.name, amount: e.amount });
    series.combined.push({ date: e.date, balance: D(total), event: e.name, amount: e.amount, accountId: e.accountId });
    if (D(bal[e.accountId]) < minBy[e.accountId].balance) minBy[e.accountId] = { balance: D(bal[e.accountId]), date: e.date };
    if (bal[e.accountId] < 0 && !firstShortage) firstShortage = { date: e.date, accountId: e.accountId, account: cash.find(a => a.id === e.accountId).name, amount: D(-bal[e.accountId]), cause: `${e.name} (${money(Math.abs(e.amount))})` };
  }
  const minCombined = series.combined.reduce((m, p) => (p.balance < m.balance ? p : m), series.combined[0]);
  return { today, end, accounts: cash.map(a => ({ id: a.id, name: a.name, start: D(start[a.id]), end: D(bal[a.id]), min: minBy[a.id] })), series, events: used, skipped, firstShortage, minCombined, endCombined: D(Object.values(bal).reduce((s, v) => s + v, 0)) };
}

// Safe-to-spend: the most that can go out now (from one account or overall) so that every projected balance through the
// horizon stays at or above the reserve. Expected uncertain income is never counted.
function safeToSpend(fc, { reserve = 0, accountId = null, gate } = {}) {
  if (gate && gate.level === 'blocked') return { status: 'blocked', amount: null, notes: gate.notes };
  const pts = accountId == null ? fc.series.combined : fc.series[accountId] || [];
  if (!pts.length) return { status: 'blocked', amount: null, notes: ['No balance for that account.'] };
  const low = pts.reduce((m, p) => (p.balance < m.balance ? p : m), pts[0]);
  const amount = Math.max(0, D(C(low.balance) - C(reserve)));
  return { status: gate && gate.level === 'conditional' ? 'conditional' : 'ok', amount, limitedBy: low.event ? { date: low.date, event: low.event } : { date: low.date, event: 'today' }, reserve: D(C(reserve)), through: fc.end, notes: gate ? gate.notes : [] };
}

// Can I afford it? cash: compared with safe-to-spend; card: paid from cash on the card's due date (interest only if the APR is known);
// bnpl: each installment scheduled and the forecast re-run.
function afford({ fc, safe, amount, method = 'cash', reserve = 0, card = null, bnpl = null, rerun = null }) {
  const amt = D(C(amount)); if (!(amt > 0)) return { error: 'Enter the price.' };
  if (safe.status === 'blocked') return { verdict: 'unknown', reason: 'I cannot tell yet.', notes: safe.notes };
  const cond = safe.status === 'conditional';
  if (method === 'cash') {
    const over = Math.max(0, D(C(amt) - C(safe.amount)));
    return { verdict: over > 0 ? 'not yet' : 'fits', amount: amt, safeToSpend: safe.amount, over, leftAfter: Math.max(0, D(C(safe.amount) - C(amt))), conditional: cond,
      text: over > 0 ? `${money(amt)} is ${money(over)} more than you can safely spend (${money(safe.amount)}) before ${safe.limitedBy.event} on ${safe.limitedBy.date}.` : `${money(amt)} fits. ${money(D(C(safe.amount) - C(amt)))} would still be safe to spend through ${safe.through}.`, notes: safe.notes };
  }
  if (method === 'card') {
    if (!card) return { error: 'Choose which card.' };
    const avail = card.limit != null ? D(C(card.limit) - C(card.balance || 0)) : null; const notes = [...safe.notes];
    if (avail != null && amt > avail) return { verdict: 'not yet', amount: amt, text: `${money(amt)} is more than the ${money(avail)} left on ${card.name}.`, notes };
    const utilAfter = card.limit ? Math.round(((C(card.balance || 0) + C(amt)) / C(card.limit)) * 1000) / 10 : null;
    const payable = rerun ? rerun([{ date: card.dueDate || fc.end, accountId: card.payFrom, amount: -amt, kind: 'card_payment', name: `Pay off ${card.name} purchase`, confidence: 'scheduled' }]) : null;
    const covered = payable && payable.status !== 'blocked' ? !payable.lowBelowReserve : null;
    if (card.apr == null) notes.push(`If it is not paid in full I cannot estimate interest: the APR for ${card.name} is missing.`);
    const interestMonth = card.apr != null ? D(C(amt) * (card.apr / 100) / 12) : null;
    return { verdict: covered === false ? 'risky' : 'fits', amount: amt, utilizationAfter: utilAfter, payInFullCovered: covered, interestPerMonthIfCarried: interestMonth, conditional: cond,
      text: `${covered === false ? 'Paying it off in full on the due date would leave an account short' : 'You could pay it off in full on the due date'}${utilAfter != null ? `; ${card.name} would be ${utilAfter}% used` : ''}${interestMonth != null ? `; carrying it costs about ${money(interestMonth)} a month in interest` : ''}.`, notes };
  }
  if (method === 'bnpl') {
    const n = Math.max(1, Math.min(48, Number(bnpl && bnpl.installments) || 4)), every = Math.max(1, Number(bnpl && bnpl.intervalDays) || 14), fee = D(C((bnpl && bnpl.fee) || 0));
    const parts = splitCents(amt, Array(n).fill(1)); const first = (bnpl && bnpl.firstDate) || fc.today;
    const evs = parts.map((p, i) => ({ date: addDays(first, i * every), accountId: bnpl && bnpl.payFrom, amount: -(p + (i === 0 ? fee : 0)), kind: 'bnpl', name: `Installment ${i + 1} of ${n}`, confidence: 'scheduled' }));
    const after = rerun ? rerun(evs) : null; const ok = after && after.status !== 'blocked' && after.amount != null;
    return { verdict: !ok ? 'unknown' : after.lowBelowReserve ? 'not yet' : 'fits', amount: amt, installments: evs.map(e => ({ date: e.date, amount: -e.amount })), totalCost: D(C(amt) + C(fee)), conditional: cond,
      text: !ok ? 'I cannot check the installments without balances.' : after.lowBelowReserve ? `An installment would push ${after.shortAccount} below your cushion on ${after.shortDate}.` : `All ${n} installments fit around your bills. Remember they are commitments, like a bill.`, notes: safe.notes };
  }
  return { error: 'Unknown payment method.' };
}

// Recovery triage when money runs short: essentials and contractual minimums first, then the rest; overdraft exit per account.
const PRIORITY = [[/rent|mortgage|housing|landlord|lease/i, 1, 'housing'], [/electric|water|gas bill|utilit|energy|power|sewer|trash/i, 2, 'utilities'], [/grocer|food/i, 2, 'food'],
  [/insur/i, 3, 'insurance'], [/child ?care|daycare/i, 2, 'child care'], [/car|auto|gas$|fuel|transit|bus|train/i, 3, 'getting to work'], [/phone|internet|wifi/i, 4, 'phone/internet']];
const CONSEQ = { housing: 'Late rent can bring late fees and, if it continues, eviction proceedings. Call the landlord before the due date.', utilities: 'Utilities usually add a late fee first; most have hardship or payment-plan programs. Ask before a disconnection notice.',
  food: 'Food comes first. Local food banks and 211 can help this week.', insurance: 'A lapse can leave you uninsured and may raise future premiums. Ask about a payment date change.', 'child care': 'Ask the provider about a short payment arrangement.',
  'getting to work': 'Protect the way you get to work - it protects your income.', 'phone/internet': 'Providers often allow a payment arrangement; ask before the due date.',
  minimum: 'A missed minimum payment brings a late fee and, after 30 days, can be reported to credit bureaus. Call the lender before the due date to ask for a hardship plan or a new due date.', other: 'Ask for a later due date or a payment plan.' };
function triage({ obligations, available }) { // obligations: [{name, amount, due, kind}] ; available: cash dollars that can go to them
  const tagged = obligations.map(o => { const p = o.kind === 'min' ? [null, 2, 'minimum'] : PRIORITY.find(([re]) => re.test(o.name)) || [null, 5, 'other']; return { ...o, rank: p[1], group: p[2] }; })
    .sort((a, b) => a.rank - b.rank || String(a.due).localeCompare(String(b.due)));
  let left = C(available); const covered = [], uncovered = [];
  for (const o of tagged) { const need = C(o.amount); if (left >= need) { covered.push({ ...o, pay: D(need) }); left -= need; } else { const part = Math.max(0, left); left -= part; uncovered.push({ ...o, pay: D(part), short: D(need - part), consequence: CONSEQ[o.group] }); } }
  return { covered, uncovered, shortTotal: D(uncovered.reduce((s, o) => s + C(o.short), 0)), leftAfter: D(Math.max(0, left)) };
}
function overdraftExit(fc, accountId) {
  const pts = fc.series[accountId] || []; const a = fc.accounts.find(x => x.id === accountId); if (!a || !pts.length) return null;
  if (pts[0].balance >= 0 && a.min.balance >= 0) return { account: a.name, overdrawn: false };
  const firstNeg = pts.find(p => p.balance < 0); const backAbove = pts.slice(pts.indexOf(firstNeg)).find(p => p.balance >= 0);
  return { account: a.name, overdrawn: true, deepest: a.min, from: firstNeg.date, clearsOn: backAbove ? backAbove.date : null,
    text: backAbove ? `${a.name} goes negative on ${firstNeg.date} (lowest ${money(a.min.balance)} on ${a.min.date}) and is back above $0 on ${backAbove.date} if nothing else changes. Moving ${money(-a.min.balance)} in before ${a.min.date} avoids it.` : `${a.name} stays below $0 through ${fc.end} if nothing changes. Recovery steps below put the money in the order that protects you most.` };
}

module.exports = { C, D, addDays, daysBetween, money, splitCents, dataGate, project, safeToSpend, afford, triage, overdraftExit, CONSEQ };
