'use strict';
// Cross-document reconciliation (re-engineering Phase 2, RE-14). Money that leaves one of your accounts and arrives in
// another of yours is a transfer, never spending or income, whatever a category rule says. Evidence that two rows are the
// same money: opposite sides, the same amount to the cent, a few days apart, in two different accounts of yours, and a
// description that names the other account (its provider, its name or its last four) or says "transfer". Rows that name
// an account of yours that has no statements here (a savings account seen only in transfers) are grouped as a "mentioned
// account" you can add with one confirmation. Nothing here is specific to any institution: names come from your accounts.
const AC = require('./accounts'); const r2 = n => Math.round(n * 100) / 100;
const GENERIC = new Set(['account', 'bank', 'card', 'credit', 'main', 'checking', 'savings', 'wallet', 'debit', 'visa', 'mastercard', 'member', 'services', 'financial', 'the', 'and', 'ending', 'platinum', 'secured', 'union', 'federal', 'national']);
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !GENERIC.has(w) && !/^\d+$/.test(w));
// does this description name that account? (its provider or name, or its last four printed next to an account word)
function namesAccount(desc, acct) {
  if (!acct) return null; const d = String(desc || '').toLowerCase();
  const w = [...new Set([...words(acct.institution), ...words(acct.name)])].find(x => new RegExp(`\\b${x}`).test(d)); if (w) return `names your ${acct.name} ("${w}")`;
  if (acct.last4 && new RegExp(`(?:x|\\*|•|ending|acct|account|savings|checking|card)[^\\d\\n]{0,6}${acct.last4}\\b`, 'i').test(desc)) return `names your account ending ${acct.last4}`;
  const tw = { checking: 'checking', savings: 'savings', wallet: 'wallet' }[acct.type]; if (tw && new RegExp(`\\b(?:to|from|into)\\b[^\\n]{0,24}\\b${tw}\\b`, 'i').test(desc)) return `says "${tw}"`;
  return null;
}
// an account of yours named in a transfer description: { type, last4 } or null
const MENTION = [
  [/\b(?:to|from|into)\s+(?:my\s+|your\s+)?(?:[A-Za-z]+\s+){0,2}?(savings|checking|money market)\b[^\d\n]{0,12}(\d{4})?/i, m => ({ type: m[1].toLowerCase() === 'money market' ? 'savings' : m[1].toLowerCase(), last4: m[2] || null })],
  [/\b(savings|checking)\s+(?:transfer|sweep|deposit|withdrawal|xfer)\b[^\d\n]{0,12}(\d{4})?/i, m => ({ type: m[1].toLowerCase(), last4: m[2] || null })],
  [/\bround ?ups?\b|automatic sav|auto[- ]?sav(?:e|ings)|save when|savings sweep/i, () => ({ type: 'savings', last4: null })]
];
function mention(desc) { for (const [re, f] of MENTION) { const m = String(desc || '').match(re); if (m) return f(m); } return null; }
// accounts that appear only in your transfer descriptions: grouped by type and last four, with the rows that name them
function mentionedAccounts(txs, accounts) {
  const has = new Set(txs.map(t => t.account_id)); const groups = {};
  for (const t of txs) {
    if (t.pair_id || t.debt_id || t.xfer === 'no') continue; const acct = accounts.find(a => a.id === t.account_id); if (!acct || !AC.CASH_TYPES.includes(acct.type || 'checking')) continue;
    const m = mention(t.description); if (!m || m.type === (acct.type || 'checking') && !m.last4) continue;
    // already one of your accounts (same type, and the same last four when both are known): not "mentioned only"
    const known = accounts.find(a => a.id !== acct.id && a.active !== 0 && (a.type || 'checking') === m.type && (!m.last4 || !a.last4 || a.last4 === m.last4) && (has.has(a.id) || a.identity_set));
    if (known) continue;
    const key = `${m.type}:${m.last4 || ''}`; const g = groups[key] ||= { key, type: m.type, last4: m.last4, rows: [], out: 0, in: 0 };
    g.rows.push({ id: t.id, date: t.date, amount: t.amount, description: t.description, account_id: t.account_id }); if (t.amount < 0) g.out = r2(g.out - t.amount); else g.in = r2(g.in + t.amount);
  }
  return Object.values(groups).map(g => ({ ...g, suggestedName: `${g.type[0].toUpperCase() + g.type.slice(1)}${g.last4 ? ' ending ' + g.last4 : ''}`,
    note: `${g.rows.length} transfer${g.rows.length === 1 ? '' : 's'} name a ${g.type} account${g.last4 ? ' ending ' + g.last4 : ''} that has no statements here. If it is yours, add it: these rows then count as moving your own money (never spending or income). Its balance stays unknown until you enter it or upload a statement.` }));
}
module.exports = { namesAccount, mention, mentionedAccounts, words };
