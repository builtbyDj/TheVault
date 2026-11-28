'use strict';
// Splits one paycheck plan across the person's accounts and says what to move where.
// Guarantees: per-account totals add up to the combined totals; a move is never suggested that would leave the
// account it comes from unable to cover its own lines; when there isn't enough money overall, it says so.
// The Vault never moves money - these are instructions the person carries out in their own banking app.
const r2 = n => Math.round(n * 100) / 100;
/**
 * plan: a payday plan {payDate, income, lines[{key, kind, name, amount, due?, debt?}]}
 * accounts: [{id, name, balance, balanceProv, balanceDate}] (cash accounts only)
 * lineAccount(line) -> account id or null ; deposit: account id the paycheck lands in
 * splits: [{to, amount}] moves the person always makes after payday ; useStart: count today's balances (first upcoming paycheck only)
 */
function perAccount(plan, { accounts, lineAccount, deposit, splits = [], useStart = true }) {
  const dep = accounts.find(a => a.id === deposit) ? deposit : (accounts[0] || {}).id;
  const rows = accounts.map(a => ({ id: a.id, name: a.name, start: useStart && a.balance != null ? r2(Math.max(0, a.balance)) : 0, startProv: useStart ? (a.balance != null ? a.balanceProv : 'missing') : 'not counted', startDate: useStart ? a.balanceDate : null, income: a.id === dep ? plan.income : 0, lines: [], obligations: 0, moveIn: 0, moveOut: 0 }));
  const by = id => rows.find(r => r.id === id); const unassigned = [];
  for (const l of plan.lines) { if (!(l.amount > 0)) continue; const id = lineAccount(l); const row = by(id) || by(dep); row.lines.push({ name: l.name, amount: l.amount, due: l.due || null, kind: l.kind, assumed: !by(id) }); if (!by(id)) unassigned.push(l.name); row.obligations = r2(row.obligations + l.amount); }
  const src = by(dep); const moves = []; let shortfall = 0;
  let spare = r2(src.start + src.income - src.obligations); // what the deposit account can give without failing its own lines
  const wants = rows.filter(r => r.id !== dep).map(r => { const need = r2(Math.max(0, r.obligations - r.start)); const sp = splits.filter(s => s.to === r.id).reduce((s, x) => s + (Number(x.amount) || 0), 0); const due = r.lines.filter(l => l.due).map(l => l.due).sort()[0] || plan.payDate; return { r, need, amount: r2(Math.max(need, sp)), due, habit: sp > need }; }).sort((a, b) => a.due.localeCompare(b.due));
  for (const w of wants) {
    if (!(w.amount > 0)) continue; const give = r2(Math.max(0, Math.min(w.amount, spare))); const lack = r2(w.need - give);
    if (give > 0) { spare = r2(spare - give); w.r.moveIn = r2(w.r.moveIn + give); src.moveOut = r2(src.moveOut + give); moves.push({ from: dep, fromName: src.name, to: w.r.id, toName: w.r.name, amount: give, by: w.due, for: w.r.lines.filter(l => l.kind === 'bill' || l.kind === 'min').map(l => l.name).slice(0, 4), partial: lack > 0.005, habit: w.habit }); }
    if (lack > 0.005) shortfall = r2(shortfall + lack);
  }
  if (spare < -0.005) shortfall = r2(shortfall - spare); // the deposit account can't cover its own lines
  for (const r of rows) r.end = r2(r.start + r.income + r.moveIn - r.moveOut - r.obligations);
  const sum = k => r2(rows.reduce((s, r) => s + r[k], 0));
  const combined = { start: sum('start'), income: sum('income'), obligations: sum('obligations'), end: sum('end') };
  const text = moves.map(m => `Move ${money(m.amount)} from ${m.fromName} to ${m.toName} by ${m.by}${m.for.length ? ` so ${m.for.join(', ')} can clear` : ''}.${m.partial ? ' (This is all that can move without leaving ' + m.fromName + ' short.)' : ''}`);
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
