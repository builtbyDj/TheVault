'use strict';
// Behaviour analyses on the financial picture (re-engineering Phase 3, RE-19, ARC-6, AT-10). How money actually moves,
// reported as patterns with the rows they came from - never as judgments, never from one data point:
//   overdraft  - days your balance was below zero (worked out from each statement's opening balance and its rows),
//                how often, how deep, how long it lasted and what brought it back (usually the next paycheck); fees
//   borrowing  - short-term borrowing: advances or draws that come in and are paid back within weeks, usually from
//                the next paycheck; how often, what it costs and whether it repeats month after month
//   savings    - money moved to savings and how much of it comes back out within two weeks (a round trip), against
//                what actually stays saved
// Each analysis says what it needs; with too little evidence it says so instead of guessing. Names of providers are data,
// never the rule: a draw is also recognised by its shape (money in, then a larger payment back to the same payee soon after).
const r2 = n => Math.round(n * 100) / 100; const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
const money = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const OVERDRAFT_FEE = /overdraft|\bnsf\b|insufficient funds|\bod fee|returned item/i;
const FACILITY_IN = /\b(?:borrow(?:ed|ing)?|advance|instacash|cash ?advance|spot ?me|overdraft (?:coverage|advance)|loan (?:proceeds|disbursement|deposit))\b/i;
const REPAY_OUT = /\b(?:repay(?:ment)?|pay ?back|advance (?:repay|payback|recovery)|borrow(?:ed)? (?:repay|payment)|loan payment|spot ?me (?:repay|tip))\b/i;
const PROVIDERS = /\b(?:dave|earnin|brigit|moneylion|cleo|klover|floatme|empower|albert|possible finance|advance america|check ?n ?go|ace cash|speedy cash)\b/i;
const key = d => String(d || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(repay(ment)?|payback|advance|borrow(ed)?|loan|payment|deposit|from|to|the)\b/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
const own = t => t.pair_id && ['auto', 'yes', 'mark'].includes(t.xfer) || ['yes', 'maybe', 'mark'].includes(t.xfer);

function overdraft({ txs, accounts, statements, cashIds, payDates }) {
  const days = [], episodes = []; let covered = 0;
  for (const s of statements.filter(s => cashIds.has(s.account_id) && s.opening != null && s.period_start && s.period_end)) {
    covered++; const rows = txs.filter(t => t.account_id === s.account_id && t.date >= s.period_start && t.date <= s.period_end).sort((a, b) => a.date.localeCompare(b.date));
    const byDay = {}; for (const t of rows) byDay[t.date] = r2((byDay[t.date] || 0) + t.amount);
    let bal = s.opening, open = s.opening < 0 ? { account: s.account_id, from: s.period_start, deepest: s.opening, rows: [] } : null;
    for (let d = dayNo(s.period_start); d <= dayNo(s.period_end); d++) { const ds = new Date(d * 864e5).toISOString().slice(0, 10); bal = r2(bal + (byDay[ds] || 0));
      if (bal < 0) { days.push({ account: s.account_id, date: ds, balance: bal }); if (!open) open = { account: s.account_id, from: ds, deepest: bal, rows: [] }; open.deepest = Math.min(open.deepest, bal); }
      else if (open) { const back = rows.filter(t => t.date === ds && t.amount > 0).sort((a, b) => b.amount - a.amount)[0]; episodes.push({ ...open, to: ds, days: d - dayNo(open.from), endedBy: back ? (back.category === 'Income' || payDates.includes(ds) ? 'a paycheck' : back.description) : 'a deposit' }); open = null; } }
    if (open) episodes.push({ ...open, to: null, last: s.period_end, days: dayNo(s.period_end) - dayNo(open.from) + 1, endedBy: 'still below zero at the statement end' }); }
  // one overdraft that runs across two statements is one episode, not two
  episodes.sort((a, b) => a.account - b.account || a.from.localeCompare(b.from)); for (let i = episodes.length - 1; i > 0; i--) { const p = episodes[i - 1], c = episodes[i]; if (p.account === c.account && p.last && dayNo(c.from) - dayNo(p.last) === 1) { p.to = c.to; p.last = c.last || null; p.days += c.days; p.deepest = Math.min(p.deepest, c.deepest); p.endedBy = c.endedBy; episodes.splice(i, 1); } }
  const fees = txs.filter(t => cashIds.has(t.account_id) && t.amount < 0 && OVERDRAFT_FEE.test(t.description));
  const months = [...new Set(days.map(d => d.date.slice(0, 7)))]; const monthEnd = statements.filter(s => cashIds.has(s.account_id) && s.closing != null && s.closing < 0);
  if (!covered) return { key: 'overdraft', label: 'Overdraft use', status: 'not_enough_history', need: 'a bank statement with its opening balance', text: 'Not enough history yet (needs a bank statement with its opening balance).' };
  const used = days.length > 0 || monthEnd.length > 0;
  return { key: 'overdraft', label: 'Overdraft use', status: used ? 'seen' : 'not seen', pattern: !used ? null : episodes.length >= 2 && months.length >= 2 ? 'repeating' : 'occasional',
    value: { daysBelowZero: days.length, episodes: episodes.length, monthsWithOverdraft: months.length, deepest: days.length ? Math.min(...days.map(d => d.balance)) : null, monthEndNegative: monthEnd.map(s => ({ account: s.account_id, date: s.period_end, balance: s.closing })), fees: r2(-fees.reduce((x, t) => x + t.amount, 0)), feeCount: fees.length, endedByPaycheck: episodes.filter(e => e.endedBy === 'a paycheck').length, statementsChecked: covered },
    episodes: episodes.map(e => ({ account: e.account, from: e.from, to: e.to, days: e.days, deepest: e.deepest, endedBy: e.endedBy })), evidence: [...fees.map(t => t.id)],
    text: !used ? `Your balance stayed at or above zero in the ${covered} statement${covered === 1 ? '' : 's'} checked.` : `Overdraft used: below zero on ${days.length} day${days.length === 1 ? '' : 's'} in ${months.length} month${months.length === 1 ? '' : 's'} (${episodes.length} time${episodes.length === 1 ? '' : 's'}, deepest ${money(Math.min(...days.map(d => d.balance), ...monthEnd.map(s => s.closing)))})${episodes.filter(e => e.endedBy === 'a paycheck').length ? `; ${episodes.filter(e => e.endedBy === 'a paycheck').length} ended when a paycheck arrived` : ''}${monthEnd.length ? `; ${monthEnd.length} statement${monthEnd.length === 1 ? '' : 's'} ended below zero` : ''}${fees.length ? `; ${money(-fees.reduce((x, t) => x + t.amount, 0))} in overdraft fees` : ''}.`,
    note: 'A pattern from your statements, not a judgment. The bank covers the gap and takes it back from the next deposit, so it competes with bills on that paycheck.' };
}

function borrowing({ txs, cashIds, payDates }) {
  const rows = txs.filter(t => cashIds.has(t.account_id) && !own(t)); const draws = rows.filter(t => t.amount > 0 && t.category !== 'Income' && (FACILITY_IN.test(t.description) || PROVIDERS.test(t.description)));
  const used = new Set(); const cycles = [];
  for (const d of draws.sort((a, b) => a.date.localeCompare(b.date))) {
    const k = key(d.description); const rep = rows.filter(t => t.amount < 0 && !used.has(t.id) && t.date >= d.date && dayNo(t.date) - dayNo(d.date) <= 35 && -t.amount >= d.amount - 0.005 && -t.amount <= d.amount * 1.5 + 5 && (REPAY_OUT.test(t.description) || PROVIDERS.test(t.description) && PROVIDERS.test(d.description) || (k && key(t.description) === k)) && (t.account_id === d.account_id || PROVIDERS.test(t.description))).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (rep) used.add(rep.id); cycles.push({ drawId: d.id, date: d.date, amount: d.amount, repaidId: rep ? rep.id : null, repaidOn: rep ? rep.date : null, repaid: rep ? -rep.amount : null, cost: rep ? r2(-rep.amount - d.amount) : null, days: rep ? dayNo(rep.date) - dayNo(d.date) : null, onPayday: rep ? payDates.some(p => Math.abs(dayNo(p) - dayNo(rep.date)) <= 1) : false }); }
  const months = [...new Set(cycles.map(c => c.date.slice(0, 7)))]; const cost = r2(cycles.reduce((s, c) => s + (c.cost || 0), 0));
  if (!rows.length) return { key: 'borrowing', label: 'Short-term borrowing', status: 'not_enough_history', need: 'a month of bank or wallet statements', text: 'Not enough history yet.' };
  if (!cycles.length) return { key: 'borrowing', label: 'Short-term borrowing', status: 'not seen', pattern: null, value: { draws: 0 }, cycles: [], evidence: [], text: 'No short-term borrowing (advances or draws paid back from a paycheck) in your statements.' };
  const repeating = months.length >= 2 && cycles.filter(c => c.repaidId).length >= 2;
  return { key: 'borrowing', label: 'Short-term borrowing', status: 'seen', pattern: repeating ? 'repeating' : 'occasional', value: { draws: cycles.length, monthsWithDraws: months.length, borrowed: r2(cycles.reduce((s, c) => s + c.amount, 0)), repaid: r2(cycles.reduce((s, c) => s + (c.repaid || 0), 0)), cost, repaidOnPayday: cycles.filter(c => c.onPayday).length, unpaid: cycles.filter(c => !c.repaidId).length, averageDays: cycles.filter(c => c.days != null).length ? Math.round(cycles.filter(c => c.days != null).reduce((s, c) => s + c.days, 0) / cycles.filter(c => c.days != null).length) : null },
    cycles, evidence: cycles.flatMap(c => [c.drawId, c.repaidId].filter(Boolean)),
    text: `Short-term borrowing: ${cycles.length} draw${cycles.length === 1 ? '' : 's'} in ${months.length} month${months.length === 1 ? '' : 's'}, ${money(cycles.reduce((s, c) => s + c.amount, 0))} borrowed${cost > 0 ? `, ${money(cost)} paid on top` : ''}${cycles.filter(c => c.onPayday).length ? `; ${cycles.filter(c => c.onPayday).length} paid back on a payday` : ''}${repeating ? '. It repeats month after month: each paycheck starts by paying back the last advance.' : '.'}`,
    note: 'Paying an advance back from the next paycheck leaves that paycheck short, which is often why the next advance is needed. A pattern, not a judgment.' };
}

function savings({ txs, accounts }) {
  const savIds = new Set(accounts.filter(a => a.type === 'savings').map(a => a.id)); const SAV = /\bsavings?\b|round ?ups?|automatic sav|auto[- ]?sav|save when/i;
  // money into savings: rows on a savings account coming in, or own transfers out of a cash account that name savings; money back: the reverse
  const into = txs.filter(t => (savIds.has(t.account_id) && t.amount > 0 && own(t)) || (!savIds.has(t.account_id) && t.amount < 0 && own(t) && SAV.test(t.description))).map(t => ({ id: t.id, date: t.date, amount: Math.abs(t.amount) }));
  const back = txs.filter(t => (savIds.has(t.account_id) && t.amount < 0 && own(t)) || (!savIds.has(t.account_id) && t.amount > 0 && own(t) && SAV.test(t.description))).map(t => ({ id: t.id, date: t.date, amount: Math.abs(t.amount) }));
  // the two sides of one paired transfer are the same money: count each pair once
  const dedupe = a => { const seen = new Set(); return a.filter(x => { const k = x.date + '|' + x.amount; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const I = dedupe(into), Bk = dedupe(back); const tin = r2(I.reduce((s, x) => s + x.amount, 0)), tout = r2(Bk.reduce((s, x) => s + x.amount, 0));
  if (!I.length && !Bk.length) return { key: 'savings', label: 'Saving and taking it back out', status: 'not seen', value: { in: 0, out: 0 }, text: 'No money moved to or from savings in your statements.' };
  const quick = Bk.filter(b => I.some(i => i.date <= b.date && dayNo(b.date) - dayNo(i.date) <= 14)); const quickAmt = r2(quick.reduce((s, x) => s + x.amount, 0));
  const share = tin ? Math.round(tout / tin * 100) : null; const months = [...new Set(I.map(x => x.date.slice(0, 7)))];
  return { key: 'savings', label: 'Saving and taking it back out', status: 'seen', pattern: share != null && share >= 50 ? 'round trips' : 'savings growing', value: { in: tin, out: tout, net: r2(tin - tout), returnedShare: share, quickReturns: quick.length, quickAmount: quickAmt, monthsWithDeposits: months.length },
    evidence: [...I.map(x => x.id), ...Bk.map(x => x.id)],
    text: `${money(tin)} went to savings and ${money(tout)} came back out${share != null ? ` (${share}%)` : ''}${quick.length ? `, ${quick.length} time${quick.length === 1 ? '' : 's'} within two weeks of going in` : ''}. What stayed saved: ${money(tin - tout)}.`,
    note: share != null && share >= 50 ? 'Most of what goes into savings comes back out soon after - the savings work as a holding place for bills rather than growing. A pattern, not a judgment.' : 'Most of what goes into savings stays there.' };
}

function analyse({ txs, accounts, statements, payDates = [] }) {
  const cashIds = new Set(accounts.filter(a => ['checking', 'cash', 'wallet', 'savings'].includes(a.type || 'checking') && a.active !== 0).map(a => a.id));
  return [overdraft({ txs, accounts, statements, cashIds: new Set([...cashIds].filter(id => (accounts.find(a => a.id === id) || {}).type !== 'savings')), payDates }), borrowing({ txs, cashIds, payDates }), savings({ txs, accounts })];
}
module.exports = { analyse, overdraft, borrowing, savings, PROVIDERS, FACILITY_IN, REPAY_OUT };
