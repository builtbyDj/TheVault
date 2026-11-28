'use strict';
// Splits one paycheck plan across the person's accounts and says what to move where.
// Guarantees: per-account totals add up to the combined totals; a move is never suggested that would leave the
// account it comes from unable to cover its own lines; when there isn't enough money overall, it says so.
// The Vault never moves money - these are instructions the person carries out in their own banking app.
const r2 = n => Math.round(n * 100) / 100;
/**
 * plan: a payday plan {payDate, income, lines[{key, kind, name, amount, needed?, due?, debt?}]}
 * accounts: [{id, name, balance, balanceProv, balanceDate}] (cash accounts only)
 * lineAccount(line) -> account id or null ; deposit: account id the paycheck lands in
 * splits: [{to, amount}] moves the person always makes after payday ; useStart: count today's balances (first upcoming paycheck only)
 * Bills, essentials and minimums count at the FULL amount due, so money already sitting in an account can cover what the
 * paycheck alone can't. An overdrawn balance stays negative (it has to be refilled first). A balance dated on or after
 * payday already contains that paycheck, so the paycheck is not added again.
 */
const MUST = ['bill', 'min', 'essential', 'sinking', 'arrears'];
function perAccount(plan, { accounts, lineAccount, deposit, splits = [], useStart = true }) {
  const dep = accounts.find(a => a.id === deposit) ? deposit : (accounts[0] || {}).id;
  const rows = accounts.map(a => {
    // Does this balance already contain this paycheck? Later date: yes. Statement through payday: yes (it covers the whole day).
    // A balance you typed ON payday: only you know - until you say, the paycheck is NOT added (never overstate cash).
    const counted = useStart && a.balance != null; const isDep = a.id === dep; const sameDay = counted && isDep && a.balanceDate === plan.payDate;
    const typed = a.source !== 'statement'; const inBalance = !!(counted && isDep && a.balanceDate && (a.balanceDate > plan.payDate || (sameDay && (!typed || a.balance_includes_pay === 'yes'))));
    const unsure = sameDay && typed && a.balance_includes_pay !== 'yes' && a.balance_includes_pay !== 'no';
    return { id: a.id, name: a.name, start: counted ? r2(a.balance) : 0, startProv: useStart ? (a.balance != null ? a.balanceProv : 'missing') : 'not counted', startDate: useStart ? a.balanceDate : null, overdrawn: counted && a.balance < 0,
      income: isDep && !inBalance && !unsure ? plan.income : 0, incomeInBalance: inBalance, paycheckUnconfirmed: unsure, lines: [], obligations: 0, moveIn: 0, moveOut: 0 };
  });
  const by = id => rows.find(r => r.id === id); const unassigned = [];
  for (const l of plan.lines) { const amt = MUST.includes(l.kind) ? r2(Math.max(l.amount || 0, l.needed ?? 0)) : l.amount; if (!(amt > 0)) continue; const id = lineAccount(l); const row = by(id) || by(dep); row.lines.push({ name: l.name, amount: amt, fromPaycheck: l.amount, due: l.due || null, kind: l.kind, assumed: !by(id) }); if (!by(id)) unassigned.push(l.name); row.obligations = r2(row.obligations + amt); }
  for (const r of rows) r.spare = r2(r.start + r.income - r.obligations);
  const moves = []; let shortfall = 0; const due = r => r.lines.filter(l => l.due).map(l => l.due).sort()[0] || plan.payDate;
  const move = (from, to, amount, partial, habit) => { from.spare = r2(from.spare - amount); to.spare = r2(to.spare + amount); from.moveOut = r2(from.moveOut + amount); to.moveIn = r2(to.moveIn + amount); moves.push({ from: from.id, fromName: from.name, to: to.id, toName: to.name, amount, by: due(to), for: to.lines.filter(l => l.kind === 'bill' || l.kind === 'min').map(l => l.name).slice(0, 4), partial, habit }); };
  // 1) cover every account that can't pay its own lines: from the paycheck account first, then any account with money to spare
  for (const w of rows.filter(r => r.spare < -0.005).sort((x, y) => due(x).localeCompare(due(y)))) {
    const donors = [by(dep), ...rows.filter(r => r.id !== dep).sort((x, y) => y.spare - x.spare)].filter(d => d && d.id !== w.id);
    for (const d of donors) { if (w.spare >= -0.005) break; if (d.spare <= 0.005) continue; const give = r2(Math.min(d.spare, -w.spare)); move(d, w, give, false, false); }
    if (w.spare < -0.005) { shortfall = r2(shortfall - w.spare); const last = moves.filter(m => m.to === w.id).pop(); if (last) last.partial = true; }
  }
  // 2) the amounts you always move after payday, only from what the paycheck account can spare
  const src = by(dep);
  for (const r of rows.filter(x => x.id !== dep)) { const sp = splits.filter(s => s.to === r.id).reduce((s, x) => s + (Number(x.amount) || 0), 0); const already = r.moveIn; const extra = r2(Math.min(Math.max(0, sp - already), Math.max(0, src.spare))); if (extra > 0.005) move(src, r, extra, false, true); }
  for (const r of rows) { r.end = r2(r.start + r.income + r.moveIn - r.moveOut - r.obligations); delete r.spare; }
  const sum = k => r2(rows.reduce((s, r) => s + r[k], 0));
  const combined = { start: sum('start'), income: sum('income'), obligations: sum('obligations'), end: sum('end') };
  const text = [];
  for (const r of rows.filter(x => x.overdrawn)) text.push(`${r.name} is overdrawn by ${money(-r.start)}. Refill it first - overdraft fees cost more than anything else here.`);
  for (const r of rows.filter(x => x.incomeInBalance)) text.push(`Your ${r.name} balance from ${r.startDate} already includes this paycheck, so I did not add it again.`);
  for (const r of rows.filter(x => x.paycheckUnconfirmed)) text.push(`I don't know yet whether the ${r.name} balance you entered today already includes today's ${money(plan.income)} paycheck, so I have not counted the paycheck. Answer the question on the Questions screen and this updates.`);
  for (const m of moves) text.push(`Move ${money(m.amount)} from ${m.fromName} to ${m.toName} by ${m.by}${m.for.length ? ` so ${m.for.join(', ')} can clear` : ''}.${m.partial ? ' (This is all that can move without leaving another account short.)' : ''}`);
  if (shortfall > 0.005) text.push(`Across all your accounts you are ${money(shortfall)} short for this paycheck. I won't plan a move that leaves another account unable to pay its own bills.`);
  return { accounts: rows, moves, shortfall, combined, unassigned, deposit: dep, text };
}
const money = n => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// "City Utilities always comes out of Account B" - suggestion only, with evidence and confidence.
function suggestAccount(name, amount, txs) {
  const words = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly', 'card', 'bank'].includes(w));
  const hits = txs.filter(t => t.amount < 0 && t.account_id != null && !t.pair_id && (words.some(w => t.description.toLowerCase().includes(w)) || (amount > 20 && Math.abs(-t.amount - amount) <= amount * 0.02 && words.length === 0)));
  if (!hits.length) return null; const c = {}; for (const t of hits) c[t.account_id] = (c[t.account_id] || 0) + 1;
  const [best, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; const share = n / hits.length;
  return { accountId: Number(best), count: n, total: hits.length, confidence: n >= 2 && share >= 0.7 ? 'high' : 'low', last: hits.filter(t => t.account_id === Number(best)).map(t => t.date).sort().pop() };
}
module.exports = { perAccount, suggestAccount };
