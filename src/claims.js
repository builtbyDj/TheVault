'use strict';
// Coach claims checked by meaning (re-engineering Phase 4, RE-23). Every money figure in an answer is bound to what the
// sentence says it is - a kind (take-home, left each month, spending, bills, minimum, balance), an account, a month, and a
// period (a month or a paycheck) - and must be THAT figure in the financial picture. Binding is structural, not by distance:
// a label applies to a figure when it comes before it with no other amount and no sentence break in between, or directly
// after it (within four words, with no punctuation in between: "$1,303.64 left each month"). A figure that matches the
// picture's figure for another kind, another account, another month or another period is reported, never shown.
const KINDS = [
  ['margin', /\b(?:left (?:over|each month|every month|a month|after)|left|surplus|spare|free (?:each|a|every) month|you keep|keep about|keep)\b/i],
  ['income', /\b(?:take[- ]?home|income|earn(?:s|ings|ed)?|paycheck|pay of|net pay)\b/i],
  ['minimums', /\bminimum(?:s| payments?| due)?\b/i],
  ['bills', /\b(?:bills|obligations|fixed costs|rent and bills)\b/i],
  ['spending', /\b(?:spend(?:ing|t)?|day-to-day|purchases)\b/i],
  ['balance', /\b(?:balance|owe(?:d)?|in (?:your )?(?:checking|wallet|savings|account))\b/i]];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const HARD = /[.;!?]| but | while | however /;

function metrics(pc, today = new Date().toISOString().slice(0, 10)) {
  if (!pc) return null; const M = { margin: [], income: [], minimums: [], bills: [], spending: [], balance: [] };
  const push = (k, v, extra = {}) => { if (v != null && Number.isFinite(Number(v))) M[k].push({ v: Number(v), ...extra }); };
  const inc = pc.income || {}; push('income', inc.monthly, { period: 'month' }); push('income', inc.perPaycheck, { period: 'paycheck' }); for (const s of inc.streams || []) { push('income', s.monthly, { period: 'month' }); push('income', s.mean, { period: 'paycheck' }); }
  const m = pc.margin || {}; if (!m.held) { push('margin', m.monthly, { period: 'month' }); push('margin', m.low, { period: 'month' }); push('margin', m.high, { period: 'month' }); }
  const o = pc.obligations || {}; push('bills', o.billsMonthly, { period: 'month' }); push('bills', o.monthly, { period: 'month' }); for (const b of o.bills || []) push('bills', b.monthly, { period: 'month', account: b.name }); push('minimums', o.debtMinimums, { period: 'month' });
  for (const d of pc.debts || []) { push('minimums', d.minPayment, { period: 'month', account: d.name }); push('balance', d.balance, { account: d.name }); }
  const sp = pc.spending || {}; push('spending', sp.flexibleMonthly, { period: 'month' }); push('spending', sp.low, { period: 'month' }); push('spending', sp.high, { period: 'month' });
  for (const [k, v] of Object.entries(sp.byCategory || {})) push('spending', v, { period: 'month', category: k }); for (const [k, v] of Object.entries(sp.purchasesByCategory || {})) push('spending', v, { period: 'month', category: k });
  for (const [mo, v] of Object.entries(sp.flexByMonth || {})) push('spending', v, { month: mo });
  for (const a of pc.accounts || []) push('balance', a.balance, { account: a.name, date: a.balanceDate }); if (pc.cash) push('balance', pc.cash.known, {});
  const names = [...new Set([...(pc.accounts || []).map(a => a.name), ...(pc.debts || []).map(d => d.name), ...(o.bills || []).map(b => b.name)].filter(n => n && n.length >= 3))];
  const accountNames = new Set([...(pc.accounts || []).map(a => a.name), ...(pc.debts || []).map(d => d.name)]);
  return { M, marginHeld: !!m.held, names, accountNames, today };
}

// positions of every label, account name and month reference in a sentence
function marks(s, mt) {
  const low = s.toLowerCase(); const out = [];
  for (const [k, re] of KINDS) for (const m of low.matchAll(new RegExp(re.source, 'gi'))) out.push({ type: 'kind', k, at: m.index, end: m.index + m[0].length });
  for (const n of mt.names) { let i = -1; const nl = n.toLowerCase(); while ((i = low.indexOf(nl, i + 1)) >= 0) out.push({ type: 'account', k: n, at: i, end: i + nl.length }); }
  const ym = mt.today.slice(0, 7); const shift = (k) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1)); return d.toISOString().slice(0, 7); };
  for (const m of low.matchAll(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b(?:\s+(\d{4}))?/g)) { const mi = MONTHS.indexOf(m[1]) + 1; const yr = m[2] || (mi <= Number(ym.slice(5, 7)) ? ym.slice(0, 4) : String(Number(ym.slice(0, 4)) - 1)); out.push({ type: 'month', k: `${yr}-${String(mi).padStart(2, '0')}`, at: m.index, end: m.index + m[0].length }); }
  for (const m of low.matchAll(/\b(\d{4}-\d{2})(?!-\d)/g)) out.push({ type: 'month', k: m[1], at: m.index, end: m.index + m[0].length });
  for (const m of low.matchAll(/\blast month\b/g)) out.push({ type: 'month', k: shift(-1), at: m.index, end: m.index + m[0].length });
  for (const m of low.matchAll(/\bper paycheck\b|\beach paycheck\b|\ba paycheck\b|\bevery paycheck\b|\bper check\b/g)) out.push({ type: 'period', k: 'paycheck', at: m.index, end: m.index + m[0].length });
  for (const m of low.matchAll(/\ba month\b|\bper month\b|\bmonthly\b|\beach month\b|\bevery month\b/g)) out.push({ type: 'period', k: 'month', at: m.index, end: m.index + m[0].length });
  return out;
}
// the mark of one type that a figure at [at, end) belongs to: before it with nothing in between that ends the claim, or
// right after it (four words, no punctuation)
function bind(s, amts, a, ms, type) {
  const before = ms.filter(m => m.type === type && m.end <= a.at).filter(m => { const gap = s.slice(m.end, a.at); return !HARD.test(gap) && !amts.some(b => b !== a && b.at >= m.end && b.at < a.at) && !(type === 'kind' && ms.some(x => x.type === 'account' && x.at >= m.end && x.end <= a.at)); }).sort((x, y) => y.end - x.end)[0]; // a name between a label and a figure owns the figure ("before your paycheck: Rent $1,100")
  const after = ms.filter(m => m.type === type && m.at >= a.at + a.raw.length).filter(m => { const gap = s.slice(a.at + a.raw.length, m.at); return !/[.;:,()!?]/.test(gap) && gap.trim().split(/\s+/).filter(Boolean).length <= 4 && !amts.some(b => b !== a && b.at > a.at && b.at < m.at); }).sort((x, y) => x.at - y.at)[0];
  if (before && after) return (a.at - before.end) <= (after.at - (a.at + a.raw.length)) ? before : after; return before || after || null;
}
const eq = (x, v) => Math.abs(x - v) <= 0.011;
// problems in one sentence; amts: [{v, raw, at}]
function check(s, amts, mt) {
  if (!mt) return []; const ms = marks(s, mt); const out = [];
  for (const a of amts) {
    const kind = bind(s, amts, a, ms, 'kind'), acct = bind(s, amts, a, ms, 'account'), mon = bind(s, amts, a, ms, 'month'), per = bind(s, amts, a, ms, 'period'); const k = kind && kind.k; const xs = k ? mt.M[k] : null;
    if (k === 'margin' && mt.marginHeld) { out.push({ kind: 'held figure', detail: `${a.raw.trim()} is given as what is left each month, but that figure is held until your records are complete` }); continue; }
    if (k && xs && !xs.some(x => eq(x.v, a.v))) { const other = Object.entries(mt.M).find(([k2, ys]) => k2 !== k && ys.some(x => eq(x.v, a.v))); if (other) { out.push({ kind: 'wrong meaning', detail: `${a.raw.trim()} is your ${other[0]} figure, not your ${k}` }); continue; } }
    // the account named next to the figure: it must be that account's figure
    if (acct && k && ['balance', 'minimums', 'bills'].includes(k)) { const own = xs.filter(x => x.account === acct.k); const otherAcct = xs.find(x => x.account && x.account !== acct.k && eq(x.v, a.v));
      if (own.length && !own.some(x => eq(x.v, a.v)) && otherAcct) out.push({ kind: 'wrong account', detail: `${a.raw.trim()} is ${otherAcct.account}'s ${k === 'minimums' ? 'minimum' : k === 'bills' ? 'bill' : 'balance'}, not ${acct.k}'s` }); }
    // an account named with no kind word ("Main account: $58.55"): the figure must be one of that account's own figures
    if (acct && !k && mt.accountNames && mt.accountNames.has(acct.k)) { /* accounts and debts only: a bill name next to an amount can be a payment toward it ("Rent $250.00 now") */ const all = Object.values(mt.M).flat(); const own = all.filter(x => x.account === acct.k); const otherAcct = all.find(x => x.account && x.account !== acct.k && eq(x.v, a.v));
      if (own.length && !own.some(x => eq(x.v, a.v)) && otherAcct) out.push({ kind: 'wrong account', detail: `${a.raw.trim()} is ${otherAcct.account}'s figure, not ${acct.k}'s` }); }
    // the month named next to the figure: it must be that month's figure
    if (mon && (k === 'spending' || !k)) { const byM = mt.M.spending.filter(x => x.month); const own = byM.find(x => x.month === mon.k); const otherM = byM.find(x => x.month !== mon.k && eq(x.v, a.v));
      if (own && !eq(own.v, a.v) && otherM) out.push({ kind: 'wrong period', detail: `${a.raw.trim()} is the spending for ${otherM.month}, not ${mon.k}` }); }
    // a month figure called per paycheck, or a paycheck figure called monthly
    const unit = per ? per.k : a.unit === 'paycheck' ? 'paycheck' : a.unit === 'month' ? 'month' : null;
    if (unit && k === 'income') { const ownP = mt.M.income.filter(x => x.period === unit); const otherP = mt.M.income.find(x => x.period && x.period !== unit && eq(x.v, a.v)); if (ownP.length && !ownP.some(x => eq(x.v, a.v)) && otherP) out.push({ kind: 'wrong period', detail: `${a.raw.trim()} is your take-home per ${otherP.period}, not per ${unit}` }); }
  }
  return out;
}
module.exports = { metrics, check, marks, bind, KINDS };
