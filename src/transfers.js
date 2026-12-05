'use strict';
// Money moving between the person's own accounts is not income and not spending.
// Rules: exact same amount, opposite direction, different accounts, within 3 days.
//   - auto-paired only with a clear transfer signal (wording, a remembered "yes", or two accounts the person confirmed are both theirs)
//   - everything else that looks similar becomes a question; nothing uncertain is ever auto-confirmed
//   - payments from a debit account to a card or loan are DEBT PAYMENTS (linked to the debt), never transfers
//   - Cash App / Zelle / Venmo are only treated as transfers when the person says so (or they pay themselves by name)
const r2 = n => Math.round(n * 100) / 100; const RC = require('./reconcile');
const day = d => Date.parse(d + 'T00:00:00Z') / 864e5;
const XFER_RE = /\btransfer\b|\bxfer\b|\bfrom checking\b|\bto checking\b|\bfrom savings\b|\bto savings\b|\bonline (banking )?transfer\b|\bmobile transfer\b|\binternal\b|\bmove money\b|\bround ?up\b|\bown account\b|automatic sav|auto[- ]?save|save when|savings (?:transfer|sweep|deposit|withdrawal)/i;
const P2P_RE = /zelle|cash ?app|venmo|apple cash|paypal/i;
const merchantKey = d => String(d || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(transfer|to|from|the|on|ach|web|pmt|payment|online|mobile|id|ref|conf)\b/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
const pairKey = (a, b) => `acct:${Math.min(a, b)}-${Math.max(a, b)}`;

function ownNameHit(desc, ownNames) { const d = String(desc || '').toLowerCase(); return (ownNames || []).some(n => n.length >= 3 && d.includes(n.toLowerCase())); }
function signal(t, ownNames) { if (XFER_RE.test(t.description)) return 'wording'; if (P2P_RE.test(t.description) && ownNameHit(t.description, ownNames)) return 'your own name'; return null; }
// Find the debt a payment goes to: the debt's name (first long word) or its linked account's institution appears in the description.
const GENERIC_DEBT_WORDS = ['card', 'cards', 'loan', 'loans', 'credit', 'bank', 'payment', 'auto', 'finance', 'financial', 'services', 'service', 'lending', 'servicing', 'federal', 'national', 'savings', 'mortgage', 'union', 'home', 'student', 'ending', 'account', 'online', 'mobile'];
function debtFor(t, debts) {
  const d = t.description.toLowerCase(); const words = new Set(d.split(/[^a-z0-9]+/));
  /* a debt matches on a whole, distinctive word of its name (F-73): "auto" in "Summit Auto Finance" must not match "AUTOPAY", and words any lender uses match nothing */
  return debts.find(x => String(x.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !GENERIC_DEBT_WORDS.includes(w)).some(w => words.has(w))) ||
    debts.find(x => String(x.name || '').toLowerCase().replace(/\s*\(.*\)/, '').trim().length >= 4 && d.includes(String(x.name).toLowerCase().replace(/\s*\(.*\)/, '').trim()));
}

/**
 * txs: [{id, account_id, date, amount, description, category, pair_id, xfer, debt_id}]
 * accounts: [{id, type, active}]; rules: {pattern: 'yes'|'no'}; debts: [{id, name}]
 */
function detect({ txs, accounts, rules = {}, ownNames = [], debts = [] }) {
  const cash = new Set(accounts.filter(a => require('./accounts').CASH_TYPES.includes(a.type || 'checking')).map(a => a.id));
  const free = t => !t.pair_id && t.xfer !== 'no' && !t.debt_id && cash.has(t.account_id);
  const outs = txs.filter(t => t.amount < 0 && free(t)), ins = txs.filter(t => t.amount > 0 && free(t));
  const used = new Set(); const autoPairs = [], askPairs = [];
  const cands = [];
  for (const o of outs) for (const i of ins) {
    if (i.account_id === o.account_id) continue; const gap = Math.abs(day(i.date) - day(o.date)); const diff = Math.abs(i.amount + o.amount);
    const exact = diff < 0.005; const acctOf = id => accounts.find(a => a.id === id); const named = RC.namesAccount(o.description, acctOf(i.account_id)) || RC.namesAccount(i.description, acctOf(o.account_id)); const sig = signal(o, ownNames) || signal(i, ownNames) || named;
    const rule = rules['m:' + merchantKey(o.description)] || rules['m:' + merchantKey(i.description)] || rules[pairKey(o.account_id, i.account_id)];
    if (rule === 'no') continue;
    if (exact && gap <= 3) cands.push({ o, i, gap, sig, rule, kind: (rule === 'yes' || sig) && gap <= 1 || named && gap <= 3 ? 'auto' : 'ask', reason: rule === 'yes' ? 'you told me these are your own transfers' : sig ? `same amount, ${gap} day${gap === 1 ? '' : 's'} apart, ${sig}` : `same amount, ${gap === 0 ? 'same day' : gap + ' day' + (gap === 1 ? '' : 's') + ' apart'}, but nothing in the wording says "transfer"` });
    else if ((exact && gap <= 7) || (!exact && diff <= Math.max(1, Math.abs(o.amount) * 0.02) && gap <= 3)) cands.push({ o, i, gap, sig, rule, kind: 'near', reason: exact ? `same amount but ${gap} days apart` : `${gap === 0 ? 'same day' : gap + ' day(s) apart'} but the amounts differ by $${r2(diff).toFixed(2)}` });
  }
  const rank = { auto: 0, ask: 1, near: 2 }; cands.sort((a, b) => rank[a.kind] - rank[b.kind] || a.gap - b.gap);
  for (const c of cands) { if (used.has(c.o.id) || used.has(c.i.id)) continue; used.add(c.o.id); used.add(c.i.id); (c.kind === 'auto' ? autoPairs : askPairs).push({ out: c.o, in: c.i, reason: c.reason, near: c.kind === 'near' }); }
  // one side only: clearly a transfer, but the other account isn't here (or isn't uploaded for that period)
  const oneSided = txs.filter(t => !used.has(t.id) && !t.pair_id && t.xfer !== 'no' && !t.debt_id && cash.has(t.account_id) && (XFER_RE.test(t.description) || (P2P_RE.test(t.description) && ownNameHit(t.description, ownNames))) && rules['m:' + merchantKey(t.description)] !== 'no');
  // payments to cards / loans
  const debtPayments = [], debtUnknown = [];
  for (const t of txs) {
    if (t.amount >= 0 || t.debt_id || t.pair_id || !cash.has(t.account_id)) continue;
    if (!['Debt payment', 'Car loan'].includes(t.category) && !/\bpmt\b|payment|autopay/i.test(t.description)) continue;
    const d = debtFor(t, debts); if (d) debtPayments.push({ tx: t, debt: d }); else if (['Debt payment', 'Car loan'].includes(t.category)) debtUnknown.push(t);
  }
  return { autoPairs, askPairs, oneSided, debtPayments, debtUnknown };
}
// Monthly totals moved between each pair of accounts (confirmed / auto transfers only).
function movedSummary(txs, accounts) {
  const name = id => (accounts.find(a => a.id === id) || {}).name || 'Account ' + id; const pairs = {}; const out = {};
  for (const t of txs) if (t.pair_id && ['auto', 'yes'].includes(t.xfer)) (pairs[t.pair_id] ||= []).push(t);
  for (const ps of Object.values(pairs)) { const o = ps.find(t => t.amount < 0), i = ps.find(t => t.amount > 0); if (!o || !i) continue; const k = `${o.date.slice(0, 7)}|${o.account_id}|${i.account_id}`; const x = out[k] ||= { month: o.date.slice(0, 7), from: o.account_id, to: i.account_id, fromName: name(o.account_id), toName: name(i.account_id), total: 0, count: 0 }; x.total = r2(x.total + i.amount); x.count++; }
  return Object.values(out).sort((a, b) => b.month.localeCompare(a.month) || a.fromName.localeCompare(b.fromName));
}
module.exports = { detect, movedSummary, merchantKey, pairKey, XFER_RE, P2P_RE, debtFor };
