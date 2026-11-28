'use strict';
// Clarifying questions: when the data is ambiguous the app asks instead of guessing.
// Every question carries: id, type, text, why (one line), options, evidence (what triggered it), impact (what changes
// once answered), priority (lower = asked first: the answers that make the plan most accurate come first).
// Answered questions never come back; dismissed ones return only if their evidence changes.
const { merchantKey, pairKey, P2P_RE } = require('./transfers');
const money = n => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = d => d ? d.slice(5).replace('-', '/') : '';
const hash = x => { const s = JSON.stringify(x); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const ev = t => ({ id: t.id, date: t.date, description: t.description, amount: t.amount, account_id: t.account_id });

// The question asked during an import when the account isn't certain (type 1). Used by "Add a month".
function accountQuestion(det, m, fileName) {
  return { id: 'acct-import:' + (fileName || ''), type: 'account', priority: 1, text: m.match ? `Is "${fileName}" from ${m.candidates.find(c => c.id === m.match).name}?` : `Which account is "${fileName}" from?`, why: m.reason,
    options: [...m.candidates.map(c => ({ value: String(c.id), label: c.name + (c.last4 ? ' ••' + c.last4 : '') })), { value: 'new', label: "It's a new account" }], evidence: det.evidence, impact: 'Keeps each account separate so duplicates and balances are checked per account.' };
}

function build(c) {
  const Q = []; const name = id => (c.accounts.find(a => a.id === id) || {}).name || 'an account'; const cash = c.accounts.filter(a => a.cash && a.active !== 0); const multi = cash.length >= 2;
  const add = q => Q.push({ ...q, hash: hash(q.evidence) });
  // 3. possible transfers between your accounts
  for (const p of c.askPairs || []) add({ id: `xfer:${p.out.id}:${p.in.id}`, type: 'xfer', priority: p.near ? 12 : 10, text: `${money(p.in.amount)} left ${name(p.out.account_id)} on ${short(p.out.date)}${Math.abs(p.out.amount) !== p.in.amount ? ` (${money(p.out.amount)})` : ''} and ${money(p.in.amount)} arrived in ${name(p.in.account_id)} on ${short(p.in.date)}. Is this you moving your own money?`, why: p.reason,
    options: [{ value: 'yes', label: 'Yes, my own money' }, { value: 'no', label: 'No' }, { value: 'unsure', label: 'Not sure' }], evidence: [ev(p.out), ev(p.in)], impact: 'Yes: both rows stop counting as income and spending, and I remember this for next time.' });
  // 2. two accounts that look like they move money between each other
  for (const k of c.newAccountPairs || []) add({ id: `acctpair:${k.a}-${k.b}`, type: 'acctpair', priority: 15, text: `Money moves back and forth between ${name(k.a)} and ${name(k.b)}. Are both of these your own accounts?`, why: `${k.count} matching amount${k.count === 1 ? '' : 's'} went out of one and into the other`, options: [{ value: 'yes', label: 'Yes, both are mine' }, { value: 'no', label: 'No' }], evidence: k.examples, impact: 'Yes: future same-amount moves between them are treated as transfers automatically (you can still flip any row).' });
  // one-sided transfers
  const os = {}; for (const t of c.oneSided || []) (os[merchantKey(t.description)] ||= []).push(t);
  for (const [k, ts] of Object.entries(os)) add({ id: 'onesided:' + k, type: 'onesided', priority: 20, text: `"${ts[0].description}" looks like money moving to or from another account of yours, but I only see one side. Is it your own account?`, why: `${ts.length} transaction${ts.length === 1 ? '' : 's'}, ${money(ts.reduce((s, t) => s + Math.abs(t.amount), 0))} total`,
    options: [{ value: 'mine_add', label: "Yes - I'll add that account's statement" }, { value: 'mine', label: "Yes, but I won't upload it" }, { value: 'not', label: 'No, it is real spending or income' }], evidence: ts.slice(0, 4).map(ev), impact: 'Yes: these stop counting as income or spending. Add the other account to confirm both sides.' });
  // 5. where does pay land
  if (multi && c.deposits) { const accts = [...new Set(c.deposits.map(d => d.account_id))]; if (accts.length > 1 && !c.depositAccount) add({ id: 'deposit', type: 'deposit', priority: 30, text: `Your pay arrived in ${c.deposits.map(d => `${name(d.account_id)} in ${d.month}`).slice(0, 3).join(', ')}. Which is your normal deposit account?`, why: 'Payday moves are planned from the account your paycheck lands in', options: accts.map(id => ({ value: String(id), label: name(id) })), evidence: c.deposits, impact: 'Payday plans move money out of this account to the others.' }); }
  else if (multi && !c.depositAccount) add({ id: 'deposit', type: 'deposit', priority: 30, text: 'Which account does your paycheck land in?', why: 'You have more than one account and I need to know where pay arrives', options: cash.map(a => ({ value: String(a.id), label: a.name })), evidence: [], impact: 'Payday plans move money out of this account to the others.' });
  // 4. bills with no paying account
  if (multi) for (const b of (c.bills || []).filter(b => !b.paid_from_account_id && !b.cancelled)) { const s = b.suggestion; add({ id: 'billacct:' + b.id, type: 'billacct', priority: 40, text: `Which account pays ${b.name} (${money(b.amount)})?`, why: s ? `"${b.name}" came out of ${name(s.accountId)} ${s.count} of ${s.total} time${s.total === 1 ? '' : 's'}${s.last ? ', last on ' + short(s.last) : ''} (${s.confidence} confidence)` : 'No history yet that shows which account pays it',
    options: [...(s ? [{ value: String(s.accountId), label: name(s.accountId) + ' (suggested)' }] : []), ...cash.filter(a => !s || a.id !== s.accountId).map(a => ({ value: String(a.id), label: a.name }))], evidence: s ? [s] : [], impact: 'Payday plans make sure that account has the money before the due date.' }); }
  // 9. payments to a card or loan that isn't in Debts
  const dn = {}; for (const t of c.debtUnknown || []) (dn[merchantKey(t.description)] ||= []).push(t);
  for (const [k, ts] of Object.entries(dn)) add({ id: 'debtnew:' + k, type: 'debtnew', priority: 45, text: `You paid "${ts[0].description}" ${money(ts[0].amount)}. Is this a credit card or loan? Add it so I can plan its payoff.`, why: `${ts.length} payment${ts.length === 1 ? '' : 's'} that look like a card or loan, with no matching debt`, options: [{ value: 'add', label: 'Yes, add it to my debts' }, { value: 'not_debt', label: 'No, it is something else' }], evidence: ts.slice(0, 4).map(ev), impact: 'Yes: I add a debt with its balance and APR marked missing, for you to fill in from a statement.' });
  // confirm a statement payment toward a debt (balances only change when you confirm)
  for (const p of c.debtPayments || []) add({ id: `debtpay:${p.tx.id}`, type: 'debtpay', priority: 50, text: `Count the ${money(p.tx.amount)} payment to ${p.debt.name} on ${short(p.tx.date)} toward its balance${p.debt.balance != null ? ` (${money(p.debt.balance)} → ${money(Math.max(0, p.debt.balance + p.tx.amount))})` : ''}?`, why: 'Found on your statement. Only say yes if you have not already recorded it in Payday', options: [{ value: 'yes', label: 'Yes, update the balance' }, { value: 'no', label: 'No, already counted' }], evidence: [ev(p.tx)], impact: 'Yes: the balance drops by that amount (marked estimated until the next card statement).' });
  // 8. a month missing for one account
  for (const m of c.missingMonths || []) add({ id: `missing:${m.account_id}:${m.month}`, type: 'missing', priority: 60, text: `${name(m.account_id)} has no ${m.label} statement, but your other account${m.others > 1 ? 's do' : ' does'}. Upload it, or tell me it had no activity.`, why: 'A missing month hides transfers and makes totals look smaller than they were', options: [{ value: 'upload', label: "I'll upload it" }, { value: 'none', label: 'It had no activity' }], evidence: [m], impact: 'Transfers that touch that month can only be confirmed once both sides are here.' });
  // 10. balance gap between statements
  for (const g of c.gaps || []) add({ id: `gap:${g.account_id}:${g.next}`, type: 'gap', priority: 65, text: `${name(g.account_id)} ended ${short(g.prevEnd)} at ${money(g.closing)}${g.closing < 0 ? ' (negative)' : ''}, but the next statement starts at ${money(g.opening)}${g.opening < 0 ? ' (negative)' : ''}.`, why: `A ${money(g.opening - g.closing)} difference usually means a statement is missing or a period overlaps`, options: [{ value: 'missing', label: 'A statement is missing' }, { value: 'ok', label: "That's expected" }], evidence: [g], impact: 'Helps me trust this account\'s balance history.' });
  // 6. large Cash App / Zelle / Venmo outflows (existing behavior)
  for (const p of c.p2p || []) add({ id: 'p2p:' + p.key, type: 'p2p', priority: 70, text: `About ${money(p.monthly)}/month goes out through ${p.label}. What is it mostly for?`, why: 'It is a large outflow I cannot classify from the statement alone', options: [{ value: 'Housing', label: 'Rent or housing' }, { value: 'Utilities', label: 'Bills' }, { value: 'Family support', label: 'Sending to family/friends' }, { value: 'own', label: 'My own account (savings, another app)' }, { value: 'Other', label: 'Something else' }], evidence: p.examples, impact: 'Sorts these payments so your budget and plan use the right category.' });
  // 7. the same recurring charge on two accounts
  for (const d of c.dupSubs || []) add({ id: 'dupsub:' + d.key, type: 'dupsub', priority: 80, text: `"${d.name}" is charged on both ${d.accounts.map(name).join(' and ')}. Are you paying for it twice?`, why: `${d.count} charges in ${d.month}`, options: [{ value: 'twice', label: 'Yes - let me review it' }, { value: 'fine', label: "No, they're different" }], evidence: d.examples, impact: 'Yes: I open Subscriptions so you can mark one to cancel.' });
  const st = c.stored || {};
  return Q.filter(q => { const s = st[q.id]; if (!s) return true; if (s.status === 'answered') return false; if (s.status === 'dismissed') return s.evidence_hash !== q.hash; return true; }).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}
module.exports = { build, accountQuestion, hash };
