'use strict';
// Which account does a statement belong to? Detect what the document says about itself, match it against the
// person's accounts, and say why. Anything less than a clear match is a question, never a silent assignment.
// Only the LAST FOUR digits of an account number are ever kept.
const BANKS = [[/\bchime\b/i, 'Chime'], [/\bchase\b/i, 'Chase'], [/\bbank of america\b/i, 'Bank of America'], [/\bwells fargo\b/i, 'Wells Fargo'], [/\bcapital one\b/i, 'Capital One'], [/\bcitibank\b|\bciti\b/i, 'Citi'], [/\bu\.?s\.? bank\b/i, 'U.S. Bank'], [/\bpnc\b/i, 'PNC'], [/\btd bank\b/i, 'TD Bank'], [/\btruist\b/i, 'Truist'], [/\bnavy federal\b/i, 'Navy Federal'], [/\bfifth third\b/i, 'Fifth Third'], [/\bally\b/i, 'Ally'], [/\bvaro\b/i, 'Varo'], [/\bsofi\b/i, 'SoFi'], [/\bhuntington\b/i, 'Huntington'], [/\bregions\b/i, 'Regions'], [/\bcash ?app\b/i, 'Cash App'], [/\bpaypal\b/i, 'PayPal'], [/\bcredit union\b/i, 'Credit union'], [/\bdiscover\b/i, 'Discover'], [/\bamerican express\b|\bamex\b/i, 'American Express']];
const TYPES = ['checking', 'savings', 'debit card', 'cash', 'credit card', 'loan'];
const CASH_TYPES = ['checking', 'savings', 'debit card', 'cash'];

function detectAccount(text, fileName = '', read = {}) {
  // Only the statement header counts (before the first transaction line), so a payee like "savings ending 9999" is never mistaken for this account.
  const all = String(text || ''); const firstTx = all.search(/^\s*(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2}|[A-Z][a-z]{2}\s+\d{1,2})\s+\S/m);
  const head = all.slice(0, Math.min(2500, firstTx > 0 ? firstTx : 2500)); const fn = String(fileName || ''); const evidence = [];
  let institution = read.format === 'chime' ? 'Chime' : read.bank || null;
  if (!institution) { const m = BANKS.find(([re]) => re.test(head)) || BANKS.find(([re]) => re.test(fn.replace(/[_-]/g, ' '))); if (m) institution = m[1]; }
  if (institution) evidence.push(institution);
  let last4 = null, m;
  if ((m = head.match(/account\s*(?:number|no\.?|#)[:\s]*\n?\s*(\d{6,17})\b/i))) last4 = m[1].slice(-4);
  else if ((m = head.match(/(?:account|acct|card|checking|savings)[^\n\d]{0,30}?(?:ending(?:\s+in)?|x{2,}|\*{2,}|•+|\.{3})\s?(\d{4})\b/i) || head.match(/\bending\s+in\s+(\d{4})\b/i))) last4 = m[1];
  else if ((m = fn.match(/(?:x|ending|_|-|\.{2,})(\d{4})(?=\D|$)/i))) last4 = m[1];
  if (last4) evidence.push('ending ' + last4);
  let type = /minimum payment|credit limit|card ending|credit card/i.test(head) ? 'credit card' : /savings/i.test(head.slice(0, 600)) && !/checking/i.test(head.slice(0, 600)) ? 'savings' : /checking/i.test(head) ? 'checking' : null;
  return { institution, last4, type, evidence };
}
// accounts: [{id, name, institution, last4, type, active, txCount}]
function matchAccount(det, accounts) {
  const act = accounts.filter(a => a.active !== 0); const same = (x, y) => x && y && String(x).toLowerCase() === String(y).toLowerCase();
  const out = (match, confidence, reason) => ({ match, confidence, reason, needsChoice: confidence !== 'high', candidates: act.map(a => ({ id: a.id, name: a.name, institution: a.institution, last4: a.last4, type: a.type })) });
  if (det.last4) { const hits = act.filter(a => a.last4 === det.last4 && (!det.institution || !a.institution || same(a.institution, det.institution))); if (hits.length === 1) return out(hits[0].id, 'high', `matched on ${[hits[0].institution, 'ending ' + det.last4].filter(Boolean).join(' + ')}`); }
  if (act.length === 1 && !act[0].txCount && !act[0].last4 && !act[0].institution) return out(act[0].id, 'high', 'your first account (I filled in its details from the statement)');
  const conflicts = a => (det.last4 && a.last4 && a.last4 !== det.last4) || (det.institution && a.institution && !same(a.institution, det.institution));
  if (det.institution) { const hits = act.filter(a => same(a.institution, det.institution) && !conflicts(a)); if (hits.length === 1) return out(hits[0].id, 'medium', `same bank (${det.institution}) - please confirm`); }
  if (act.length === 1 && !conflicts(act[0])) return out(act[0].id, 'medium', 'your only account - please confirm, or choose "new account"');
  return out(null, 'none', det.evidence.length ? `this statement says ${det.evidence.join(', ')} - which account is it?` : 'nothing in this file says which account it is');
}
// Latest known balance per account: statement closing (verified) > typed by the person (verified) > none (missing).
function balances(accounts, statements, debts) {
  return accounts.map(a => {
    if (['credit card', 'loan'].includes(a.type) && a.debt_id) { const d = debts.find(x => x.id === a.debt_id); return { ...a, balance: d ? -(d.balance || 0) : null, balanceProv: d ? d.prov_balance || 'estimated' : 'missing', balanceDate: null, source: 'linked debt' }; }
    const st = statements.filter(s => s.account_id === a.id && s.closing != null && s.period_end).sort((x, y) => y.period_end.localeCompare(x.period_end))[0];
    const typed = a.current_balance != null && a.balance_date ? { balance: a.current_balance, balanceProv: a.balance_prov || 'verified', balanceDate: a.balance_date, balanceAt: a.balance_at || null, source: 'you entered it' } : null;
    const fromSt = st ? { balance: st.closing, balanceProv: 'verified', balanceDate: st.period_end, source: 'statement' } : null;
    const best = [fromSt, typed].filter(Boolean).sort((x, y) => (y.balanceDate || '').localeCompare(x.balanceDate || ''))[0];
    return { ...a, ...(best || { balance: null, balanceProv: 'missing', balanceDate: null, source: null }) };
  });
}
module.exports = { detectAccount, matchAccount, balances, TYPES, CASH_TYPES, BANKS };
