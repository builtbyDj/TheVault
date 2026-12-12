'use strict';
// Which account does a statement belong to? Detect what the document says about itself, match it against the
// person's accounts, and say why. Anything less than a clear match is a question, never a silent assignment.
// Only the LAST FOUR digits of an account number are ever kept.
const BANKS = [[/\bchime\b/i, 'Chime'], [/\bchase\b/i, 'Chase'], [/\bbank of america\b/i, 'Bank of America'], [/\bwells fargo\b/i, 'Wells Fargo'], [/\bcapital one\b/i, 'Capital One'], [/\bcitibank\b|\bciti\b/i, 'Citi'], [/\bu\.?s\.? bank\b/i, 'U.S. Bank'], [/\bpnc\b/i, 'PNC'], [/\btd bank\b/i, 'TD Bank'], [/\btruist\b/i, 'Truist'], [/\bnavy federal\b/i, 'Navy Federal'], [/\bfifth third\b/i, 'Fifth Third'], [/\bally\b/i, 'Ally'], [/\bvaro\b/i, 'Varo'], [/\bsofi\b/i, 'SoFi'], [/\bhuntington\b/i, 'Huntington'], [/\bregions\b/i, 'Regions'], [/\bcash ?app\b/i, 'Cash App'], [/\bpaypal\b/i, 'PayPal'], [/\bcredit union\b/i, 'Credit union'], [/\bdiscover\b/i, 'Discover'], [/\bamerican express\b|\bamex\b/i, 'American Express']];
// one definition of what counts as cash for every engine (re-engineering Phase 1: a P2P or stored-value wallet holds cash too)
const TYPES = ['checking', 'savings', 'debit card', 'cash', 'wallet', 'credit card', 'loan'];
const CASH_TYPES = ['checking', 'savings', 'debit card', 'cash', 'wallet'];

function detectAccount(text, fileName = '', read = {}) {
  // Only the statement header counts (before the first transaction line), so a payee like "savings ending 9999" is never mistaken for this account.
  const all = String(text || ''); const firstTx = all.search(/^\s*(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2}|[A-Z][a-z]{2}\s+\d{1,2})\s+\S/m);
  const head = all.slice(0, Math.min(2500, firstTx > 0 ? firstTx : 2500)); const fn = String(fileName || ''); const evidence = [];
  const idn = read.identity || null; let institution = (idn && idn.institution) || read.bank || null;
  if (!institution) { const m = BANKS.find(([re]) => re.test(head)) || BANKS.find(([re]) => re.test(fn.replace(/[_-]/g, ' '))); if (m) institution = m[1]; }
  if (institution) evidence.push(institution);
  let last4 = null, m;
  // the account number the document's own account-number field gives (src/layout.js) comes first; a year is never an account number (A4)
  const year = v => /^(?:19|20)\d\d$/.test(v);
  if (idn && idn.last4) last4 = idn.last4;
  else if ((m = head.match(/account\s*(?:number|no\.?|#)[:\s]*\n?\s*(\d{6,17})\b/i))) last4 = m[1].slice(-4);
  else if ((m = head.match(/(?:account|acct|card|checking|savings)[^\n\d]{0,30}?(?:ending(?:\s+in)?|x{2,}|\*{2,}|•+|\.{3})\s?(\d{4})\b/i) || head.match(/\bending\s+in\s+(\d{4})\b/i))) last4 = m[1];
  else if ((m = fn.match(/(?:x|ending|_|-|\.{2,})(\d{4})(?=\D|$)/i)) && !(year(m[1]) && !/x|ending/i.test(m[0]))) last4 = m[1];
  if (last4 && year(last4) && !(idn && idn.last4 === last4) && !/[x*•]|\.{3}|ending\s+in/i.test(m ? m[0] : '')) last4 = null; /* "ending 2026-10-31" is a date, not an account */
  if (last4) evidence.push('ending ' + last4);
  let type = /minimum payment|credit limit|card ending|credit card/i.test(head) ? 'credit card' : /savings/i.test(head.slice(0, 600)) && !/checking/i.test(head.slice(0, 600)) ? 'savings' : /checking/i.test(head) ? 'checking' : null;
  // the document's role from its own structure: a card or loan statement is a liability, a bank or wallet statement an asset
  if (!last4 && idn && idn.last4) { last4 = idn.last4; evidence.push('ending ' + last4); }
  if (idn && idn.kind === 'wallet_statement') type = 'wallet'; if (idn && idn.kind === 'loan_statement') type = 'loan'; if (idn && idn.kind === 'card_statement') type = 'credit card';
  const role = idn && ['asset', 'liability'].includes(idn.role) ? idn.role : read.format === 'card' || type === 'credit card' ? 'liability' : ['chime', 'wallet'].includes(read.format) || ['checking', 'savings', 'wallet'].includes(type) ? 'asset' : 'unknown';
  if (role === 'liability' && !type) type = 'credit card';
  return { institution, last4, type, role, kind: (read.identity || {}).kind || null, typeOpen: !!(idn && idn.layout === 'asset-generic'), format: read.format || null, opening: read.beginning ?? null, ending: read.ending ?? null, evidence };
}
const LIAB_TYPES = ['credit card', 'loan'];
const roleOfAccount = a => LIAB_TYPES.includes(a.type) ? 'liability' : 'asset';
// an account with no evidence at all (no rows, statements, typed balance, identity or debt link)
// an account whose name, type or identity the person set themselves (identity_set) is never claimed or retyped by a document
const fresh = a => !a.txCount && !a.stmtCount && !a.last4 && !a.institution && a.current_balance == null && a.opening_balance == null && !a.debt_id && !a.identity_set;
// the account created automatically at sign-up, still untouched: it has no identity yet, so the first document may claim it
const placeholder = a => fresh(a) && a.name === 'Main account';
// accounts: [{id, name, institution, last4, type, active, txCount}]
function matchAccount(det, accounts) {
  const act = accounts.filter(a => a.active !== 0); const same = (x, y) => x && y && String(x).toLowerCase() === String(y).toLowerCase(); const role = det.role || 'unknown';
  const word = role === 'liability' ? 'card or loan' : det.type === 'wallet' ? 'wallet' : det.type === 'savings' ? 'savings' : 'bank';
  const suggest = { type: role === 'liability' ? (det.type === 'loan' ? 'loan' : 'credit card') : det.type || 'checking', institution: det.institution || null, last4: det.last4 || null };
  const out = (match, confidence, reason, extra = {}) => ({ match, confidence, reason, role, suggest, needsChoice: confidence !== 'high', candidates: act.filter(a => role === 'unknown' || roleOfAccount(a) === role || (fresh(a) && role !== 'liability')).map(a => ({ id: a.id, name: a.name, institution: a.institution, last4: a.last4, type: a.type })), ...extra });
  // an account of the other role is never a match: a card statement never joins a bank account, and a bank statement never joins a card
  // owner decision F-63 (2026-12-04): a card or loan statement never takes over the starting or any checking account, even an
  // empty one; it is proposed as its own separate account. Only an asset statement may claim the untouched starting account.
  const fits = a => role === 'unknown' || roleOfAccount(a) === role || (placeholder(a) && role !== 'liability');
  if (det.last4) { const hits = act.filter(a => a.last4 === det.last4 && (!det.institution || !a.institution || same(a.institution, det.institution)));
    if (hits.length === 1 && fits(hits[0])) return out(hits[0].id, 'high', `matched on ${[hits[0].institution, 'ending ' + det.last4].filter(Boolean).join(' + ')}`);
    if (hits.length === 1) return out(null, 'none', `this is a ${word} statement ending ${det.last4}, but ${hits[0].name} is a ${hits[0].type} account - it needs its own account`); }
  /* F-74: only a document identified as money you hold (or an account export such as a CSV) claims the untouched starting account; one nobody could identify waits for your choice */
  /* a statement read as money you hold whose type is open (a bank or a wallet: the person chooses) never claims an account by itself; it is offered for confirmation */
  if (act.length === 1 && fresh(act[0]) && !det.typeOpen && (role === 'asset' || (role === 'unknown' && det.kind && det.kind !== 'unknown'))) return out(act[0].id, 'high', 'your first account (I filled in its details from the statement)', { claim: true });
  /* F-76: card statements filed first got their own accounts and left the starting account untouched; the first bank statement still claims it,
     instead of leaving an empty "Main account" beside a new checking account. Only a statement identified as money you hold does this. */
  { const assets = act.filter(a => roleOfAccount(a) === 'asset'); if (role === 'asset' && !det.typeOpen && assets.length === 1 && placeholder(assets[0]) && act.length > 1 && act.every(a => a === assets[0] || roleOfAccount(a) === 'liability')) return out(assets[0].id, 'high', 'your first account (I filled in its details from the statement)', { claim: true }); }
  const conflicts = a => (det.last4 && a.last4 && a.last4 !== det.last4) || (det.institution && a.institution && !same(a.institution, det.institution));
  const chain = a => (a.stmts || []).some(s => (det.opening != null && Math.abs(det.opening) >= 0.01 && s.closing != null && Math.abs(det.opening - s.closing) < 0.005) || (det.ending != null && Math.abs(det.ending) >= 0.01 && s.opening != null && Math.abs(det.ending - s.opening) < 0.005));
  if (det.institution) { const hits = act.filter(a => same(a.institution, det.institution) && !conflicts(a) && fits(a));
    // the next statement of the same account: same bank, same kind of statement, AND its balance continues one already on file to the cent
    // (a shared bank or layout alone is not enough - two cards from one issuer look alike; a zero balance continues anything)
    if (hits.length === 1 && det.format && String(hits[0].formats || '').split(',').includes(det.format) && chain(hits[0])) return out(hits[0].id, 'high', `same bank (${det.institution}) and its balance continues your statement already on file`);
    if (hits.length === 1) return out(hits[0].id, 'medium', `same bank (${det.institution}) - please confirm`); }
  // no bank name printed: one account of the right role whose statement this one continues to the cent is still the same account
  { const ch = act.filter(a => fits(a) && !conflicts(a) && !fresh(a) && det.format && String(a.formats || '').split(',').includes(det.format) && chain(a)); if (ch.length === 1) return out(ch[0].id, 'high', `its balance continues your ${ch[0].name} statement already on file`); }
  const fitting = act.filter(a => fits(a) && !conflicts(a));
  if (act.length === 1 && fitting.length === 1) return out(act[0].id, 'medium', 'your only account - please confirm, or choose "new account"');
  if (role !== 'unknown' && act.length && !fitting.length) return out(null, 'none', `this looks like a ${word} statement, and none of your accounts is that kind - it needs a new account`);
  return out(null, 'none', det.evidence.length ? `this statement says ${det.evidence.join(', ')} - which account is it?` : 'nothing in this file says which account it is');
}
// Latest known balance per account: statement closing (verified) > typed by the person (verified) > none (missing).
function balances(accounts, statements, debts) {
  return accounts.map(a => {
    if (['credit card', 'loan'].includes(a.type) && a.debt_id) { const d = debts.find(x => x.id === a.debt_id); return { ...a, balance: d && d.balance != null ? -d.balance : null, balanceProv: d && d.balance != null ? d.prov_balance || 'estimated' : 'missing', balanceDate: null, source: 'linked debt' }; }
    const st = statements.filter(s => s.account_id === a.id && s.closing != null && s.period_end).sort((x, y) => y.period_end.localeCompare(x.period_end))[0];
    const typed = a.current_balance != null && a.balance_date ? { balance: a.current_balance, balanceProv: a.balance_prov || 'verified', balanceDate: a.balance_date, balanceAt: a.balance_at || null, source: 'you entered it' } : null;
    const fromSt = st ? { balance: st.closing, balanceProv: 'verified', balanceDate: st.period_end, source: 'statement' } : null;
    const best = [fromSt, typed].filter(Boolean).sort((x, y) => (y.balanceDate || '').localeCompare(x.balanceDate || ''))[0];
    return { ...a, ...(best || { balance: null, balanceProv: 'missing', balanceDate: null, source: null }) };
  });
}
module.exports = { detectAccount, matchAccount, balances, TYPES, CASH_TYPES, LIAB_TYPES, BANKS, roleOfAccount, fresh, placeholder };
