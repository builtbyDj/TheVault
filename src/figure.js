'use strict';
/* The financial data contract (system corrective plan, Phase A, owner approval 2026-12-07).

   Every figure the Vault shows or reasons with is one record. Its value is null whenever its status is "held" or "unknown":
   a held or unknown figure never carries a number, so no screen, engine or API consumer can show it or draw a conclusion from
   it by forgetting to check a flag. A derived figure inherits the weakest status of its inputs, and the union of their holds
   and missing inputs. Missing information is never zero.

   Status, weakest first:
     held       - it could be worked out, but an open question or unconfirmed record could change it materially
     unknown    - an input is missing
     estimated  - depends on an assumption no document shows
     calculated - plain arithmetic on verified figures
     verified   - printed on a document, or entered or confirmed by the person */
const ORDER = ['held', 'unknown', 'estimated', 'calculated', 'verified'];
const ALIAS = { estimate: 'estimated' };
const norm = s => ALIAS[s] || s;
const weakest = (...ss) => ss.flat().map(norm).filter(s => ORDER.includes(s)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0] || 'unknown';
const isNum = v => typeof v === 'number' && Number.isFinite(v);

/* hold codes in the person's words (no internal code is ever shown) */
const HOLD_TEXT = {
  OBLIGATIONS_INCOMPLETE: 'regular payments found in your statements are not confirmed yet',
  OBLIGATIONS_UNKNOWN: 'your bills are not on file yet',
  BILL_PAYMENT_UNCONFIRMED: 'a payment may be one of your bills and waits for your answer',
  DEBTS_INCOMPLETE: 'cards or loans shown in your documents are not on file yet',
  DEBT_VALUE_UNKNOWN: 'a balance or minimum payment of one of your debts is not known',
  STALE_DATA: 'your newest balances are out of date',
  ACCOUNT_ROLE_CONFLICT: 'an account needs to be reviewed',
  NO_CASH_ACCOUNT: 'there is no bank account on file for your bank transactions',
  DEBT_ON_CASH_ACCOUNT: 'a debt is attached to a bank account',
  CONFLICTS: 'document values disagree with what is on file',
  MISSING_INPUTS: 'some information it needs is missing',
  INCOME_UNKNOWN: 'your take-home pay is not known'
};
const holdText = codes => { const cs = [].concat(codes || []).filter(Boolean); return cs.length ? 'Held: ' + [...new Set(cs.map(c => HOLD_TEXT[c] || 'some information needs your review'))].join('; ') + '.' : null; };

function figure({ key, value = null, status = null, meaning = null, account = null, period = null, asOf = null, source = null, basis = null, missing = [], holds = [] } = {}) {
  let st = norm(status || (isNum(value) ? 'calculated' : 'unknown')); const hs = [].concat(holds || []).filter(Boolean); const ms = [].concat(missing || []).filter(Boolean);
  if (hs.length && st !== 'unknown') st = 'held';
  if (ms.length && st !== 'held') st = 'unknown';
  if (!isNum(value) && st !== 'held') st = 'unknown';
  return { key, value: st === 'held' || st === 'unknown' ? null : value, status: st, meaning, account, period, asOf, source, basis, missing: ms, holds: hs, holdText: holdText(hs) };
}
/* a figure worked out from other figures: weakest status, union of holds and missing inputs; compute() runs only when every input has a value */
function derive({ key, inputs = [], compute, meaning = null, basis = null, account = null, period = null, asOf = null, source = 'derived' }) {
  const status = weakest(inputs.map(f => f.status)); const holds = [...new Set(inputs.flatMap(f => f.holds || []))]; const missing = [...new Set(inputs.flatMap(f => f.missing || []))];
  const ready = inputs.every(f => isNum(f.value)); const value = ready && !holds.length ? compute(...inputs.map(f => f.value)) : null;
  return figure({ key, value, status: ready ? (status === 'verified' ? 'calculated' : status) : status, meaning, basis, account, period, asOf, source, missing, holds });
}

/* the contract check used by the tests and available to any caller: paths in a JSON value where a held or unknown figure
   still carries a number. Rules: an object whose status is held or unknown has no numeric value; an object marked held (a list
   of reasons or a reason) has no numeric monthly, low, high or value. */
const HELD_NUMBER_KEYS = ['value', 'monthly', 'low', 'high'];
function violations(root, path = '$', out = []) {
  if (Array.isArray(root)) { root.forEach((x, i) => violations(x, `${path}[${i}]`, out)); return out; }
  if (!root || typeof root !== 'object') return out;
  const st = typeof root.status === 'string' ? norm(root.status.toLowerCase()) : null;
  if ((st === 'held' || st === 'unknown') && isNum(root.value)) out.push(`${path}.value (${st})`);
  const heldMark = Array.isArray(root.held) ? root.held.length > 0 : typeof root.held === 'string' && root.held.length > 0;
  if (heldMark) for (const k of HELD_NUMBER_KEYS) if (isNum(root[k])) out.push(`${path}.${k} (held)`);
  for (const [k, v] of Object.entries(root)) if (v && typeof v === 'object') violations(v, `${path}.${k}`, out);
  return out;
}
module.exports = { figure, derive, weakest, holdText, violations, ORDER, HOLD_TEXT };
