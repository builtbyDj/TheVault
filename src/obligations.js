'use strict';
// Recurring-obligation detector (re-engineering Phase 2, RE-15). Statements show payments that repeat - rent, a car
// payment, power, phone, insurance - long before anyone types them in as bills. The detector finds them from the rows of
// every cash account (checking, savings and wallets, so rent paid from a wallet counts once, and the transfer that funded
// the wallet never counts), by payee, amount band and cadence, and PROPOSES them. Nothing becomes a bill or a debt until
// you confirm it. Each proposal carries the rows it came from. Discretionary spending (groceries, dining, fuel, shopping)
// is never proposed, even when it happens to repeat: it is spending, not an obligation.
const AC = require('./accounts');
const r2 = n => Math.round(n * 100) / 100; const day = d => Date.parse(d + 'T00:00:00Z') / 864e5;
// subscriptions are reviewed on their own screen (keep or cancel) and counted in day-to-day spending, so they are not proposed here
const DISCRETIONARY = ['Subscriptions', 'Groceries', 'Dining', 'Gas', 'Shopping', 'Entertainment', 'Personal care', 'Travel', 'Savings transfer', 'Refund', 'Cash advance', 'Fees & interest', 'Fees', 'Income', 'Other deposit', 'Reimbursement', 'Loan proceeds', 'Investment transfer', 'Card payment'];
const payeeKey = d => String(d || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(pos|debit|purchase|ach|web|pmt|online|recurring|autopay|bill|card|ending|the|to|from|id|ref)\b/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mode = a => { const c = {}; for (const x of a) c[x] = (c[x] || 0) + 1; return Number(Object.entries(c).sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0]); };
// an amount that changes month to month is proposed only for metered services (by category), or when it lands once every month on about
// the same day and is at least $25 (how a bill behaves, whatever the payee is called); small varying purchases are ordinary spending
const METERED = ['Utilities', 'Phone/Internet', 'Insurance'];
// a description that says how often it repeats (generic words, not payee names)
const ANNUAL_RE = /\b(?:annual|annually|yearly|per year|12[- ]?month|one[- ]year|renewal|registration|renew)\b/i;
const SEMI_RE = /\b(?:semi-?annual|semiannually|6[- ]?month|six[- ]month|bi-?annual|half[- ]year(?:ly)?)\b/i;
const CADENCE = [['monthly', 25, 36, 12, 1], ['quarterly', 80, 100, 4, 3], ['semiannual', 170, 200, 2, 6], ['yearly', 350, 380, 1, 12]];
const FREQ_WORDS = { monthly: 'monthly', quarterly: 'every 3 months', semiannual: 'every 6 months', yearly: 'once a year' };
const LOAN_RE = /\bloan\b|\bauto fin|\bfinance\b|\bfinancing\b|\bmortgage\b|\blending\b|\bcredit acceptance\b/i;
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly', 'auto', 'card'].includes(w));

/**
 * txs: rows that are not own-account transfers, with {id, account_id, date, amount, description, category, debt_id}
 * accounts, bills, debts: as stored. dismissed: keys you said are not obligations.
 */
function detect({ txs, accounts, bills = [], debts = [], dismissed = [] }) {
  const cash = new Set(accounts.filter(a => AC.CASH_TYPES.includes(a.type || 'checking') && a.active !== 0).map(a => a.id));
  const rows = txs.filter(t => t.amount < 0 && cash.has(t.account_id) && !t.debt_id && !t.pair_id && !DISCRETIONARY.includes(t.category));
  const g = {}; for (const t of rows) { const k = payeeKey(t.description); if (k.length >= 3) (g[k] ||= []).push(t); }
  const proposals = [];
  for (const [key, ts] of Object.entries(g)) {
    ts.sort((a, b) => a.date.localeCompare(b.date)); const months = [...new Set(ts.map(t => t.date.slice(0, 7)))];
    // re-engineering Phase 4: ONE payment whose own description says it is annual or six-monthly is enough evidence to propose it
    // (a renewal, a registration, an annual premium) - a year of statements is not needed; it is still only proposed, never added
    if (months.length < 2) { const t = ts[ts.length - 1]; const per = SEMI_RE.test(t.description) ? ['semiannual', 2, 6] : ANNUAL_RE.test(t.description) ? ['yearly', 1, 12] : null; const amt = -t.amount;
      if (!per || amt < 20 || dismissed.includes(key)) continue; const [frequency, perYear, step] = per; const d0 = new Date(t.date + 'T00:00:00Z'); const dueMonth = ((d0.getUTCMonth() + step) % 12) + 1; const dueDay = Number(t.date.slice(8, 10));
      const onFile = bills.find(b => words(b.name).some(w => key.includes(w) || t.description.toLowerCase().includes(w)) || (Math.abs(b.amount - amt) <= amt * 0.02 && (b.due_month || 0) === dueMonth)); if (onFile) continue;
      proposals.push({ key, name: t.description, kind: 'bill', category: t.category, amount: r2(amt), monthly: r2(amt * perYear / 12), amountBand: 'fixed', low: r2(amt), high: r2(amt), frequency, dueDay, dueMonth, months: 1, paidFrom: t.account_id, rows: [{ id: t.id, date: t.date, amount: t.amount, account_id: t.account_id }],
        why: `one payment on ${t.date}; its description says it is ${frequency === 'yearly' ? 'yearly' : 'every six months'}, so the next one is due around ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dueMonth - 1]} ${dueDay}`, evidence: 'the description on the statement', note: 'Confirm only if you know it repeats; change the schedule if it does not.' });
      continue; }
    if (ts.length / months.length > 1.5) continue; // more than about once a month: not a monthly obligation
    // re-engineering Phase 3: monthly, every 3 months, every 6 months or yearly, from the gaps between payments (at least two payments)
    const gaps = ts.slice(1).map((t, i) => day(t.date) - day(ts[i].date)); const gap = median(gaps); const cad = CADENCE.find(([, lo, hi]) => gap >= lo && gap <= hi && gaps.every(g => g >= lo - 5 && g <= hi + 5)); if (!cad) continue; const [frequency, , , perYear, stepMonths] = cad;
    const amts = ts.map(t => -t.amount); const med = median(amts); const fixed = amts.every(a => Math.abs(a - med) <= Math.max(1, med * 0.02)); /* the same amount, give or take rounding: two purchases $3.75 apart are not one fixed bill (F-69) */ const doms = ts.map(t => Number(t.date.slice(8, 10))); const steadyDay = ts.length === months.length && doms.every(d => Math.abs(d - median(doms)) <= 4);
    const variable = !fixed && amts.every(a => Math.abs(a - med) <= med * 0.35) && (METERED.includes(ts[ts.length - 1].category) || (frequency === 'monthly' && med >= 25 && steadyDay));
    if (!fixed && !variable) continue;
    const loan = ['Debt payment', 'Car loan'].includes(ts[0].category) || LOAN_RE.test(ts[0].description);
    const amount = fixed ? r2(amts[amts.length - 1]) : r2(amts.reduce((s, a) => s + a, 0) / amts.length);
    const dueDay = mode(ts.map(t => Number(t.date.slice(8, 10)))); const lastD = new Date(ts[ts.length - 1].date + 'T00:00:00Z'); const dueMonth = frequency === 'monthly' ? null : ((lastD.getUTCMonth() + stepMonths) % 12) + 1;
    // already on file: a bill or debt with a matching name word, or the same amount within 2% due within 3 days
    const onFile = bills.find(b => words(b.name).some(w => key.includes(w) || ts[0].description.toLowerCase().includes(w)) || (Math.abs(b.amount - amount) <= amount * 0.02 && Math.abs((b.due_day || 0) - dueDay) <= 3)) ||
      (loan && debts.find(d => words(d.name).some(w => ts[0].description.toLowerCase().includes(w)) || (d.min_payment != null && Math.abs(d.min_payment - amount) <= amount * 0.02)));
    if (onFile) continue; if (dismissed.includes(key)) continue;
    proposals.push({ key, name: ts[ts.length - 1].description, kind: loan ? 'loan' : 'bill', category: ts[ts.length - 1].category, amount, monthly: r2(amount * perYear / 12), amountBand: fixed ? 'fixed' : 'varies', low: r2(Math.min(...amts)), high: r2(Math.max(...amts)), frequency, dueDay, dueMonth, months: months.length,
      paidFrom: ts[ts.length - 1].account_id, rows: ts.map(t => ({ id: t.id, date: t.date, amount: t.amount, account_id: t.account_id })),
      why: `${ts.length} payments ${frequency === 'monthly' ? `in ${months.length} months` : 'so far'}, about every ${Math.round(gap)} days (${FREQ_WORDS[frequency]}), ${fixed ? 'the same amount' : `between $${Math.min(...amts).toFixed(2)} and $${Math.max(...amts).toFixed(2)}`}, around day ${dueDay}`,
      note: loan ? 'Looks like a loan payment. Confirming adds it as a debt with this monthly payment; its balance stays unknown until you enter it or upload a statement.' : null });
  }
  return proposals.sort((a, b) => b.amount - a.amount);
}
// what is known about your obligations: on file, confirmed none, incomplete (statements show regular payments not on file), or unknown
function state({ billCount, noBills, proposals }) {
  if (proposals.length) return 'incomplete';
  if (billCount) return 'on file'; if (noBills) return 'you confirmed none'; return 'unknown';
}
module.exports = { detect, state, payeeKey, DISCRETIONARY };
