'use strict';
/* Which withdrawals are a bill's payments (F-85, owner-approved correction 2026-12-05). One rule, used by the money picture, the
   regular-payments detector and the older flexible-spending figure, so every screen counts the same rows as bills.

   Before: a bill claimed any withdrawal containing ANY one 4+ letter word of its name, even inside another word, so a bill called
   "Market Street Parking" took every GREENLEAF MARKET grocery purchase out of spending.

   Now a withdrawal is a bill's payment by name only when:
     1. you said so: you confirmed that payee for that bill (or confirmed the bill from that payee's regular payments), or
     2. the payee is the bill's own name (the same payee key), or
     3. EVERY distinctive word of the bill's name appears as a whole word in the description ("City Power and Water" and
        "CITY POWER AND WATER"; "Netwave Internet" and "NETWAVE INTERNET AUTOPAY"), and no other payee qualifies the same way.
   A payee that shares only some of the bill's words, or two payees that both qualify, is never guessed: it is asked
   ("Is GREENLEAF MARKET your Market Street Parking bill?") and counted as spending until you answer.
   A payee you said is NOT the bill is never matched to it again, by name or by amount.
   Amount and date alone never make a payment the bill (owner decision 2026-12-06). A payment of about the bill's amount (2%), within
   3 days of its due day, not discretionary, in a month the bill was not already paid under its own name (F-70, F-81), is only a
   possible payment of that bill: it stays in spending, is listed for you to confirm, and the figures say how much is waiting on your
   answer. Until you say yes, the bill itself is still counted in full, so the figures can understate what is left, never overstate it. */
const DISCRETIONARY = ['Subscriptions', 'Groceries', 'Dining', 'Gas', 'Shopping', 'Entertainment', 'Personal care', 'Travel', 'Savings transfer', 'Refund', 'Cash advance', 'Fees & interest', 'Fees', 'Income', 'Other deposit', 'Reimbursement', 'Loan proceeds', 'Investment transfer', 'Card payment'];
const payeeKey = d => String(d || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(pos|debit|purchase|ach|web|pmt|online|recurring|autopay|bill|card|ending|the|to|from|id|ref)\b/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
/* words that say nothing about who is paid */
const GENERIC = new Set(['bill', 'bills', 'payment', 'payments', 'monthly', 'auto', 'autopay', 'card', 'online', 'pmt', 'pay', 'the', 'and', 'for', 'from', 'ach', 'debit', 'purchase', 'recurring', 'web', 'service', 'services', 'company', 'inc', 'llc', 'corp', 'ltd', 'my', 'due']);
const nameWords = s => [...new Set(String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERIC.has(w) && !/^\d+$/.test(w)))];
const tokens = s => new Set(String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));

/* stored answers: { "<billId>": { yes: [payeeKey...], no: [payeeKey...] } } (profile key bill_links; older builds ignore it) */
function readLinks(v) { try { const o = typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
const linkOf = (links, b) => { const l = links[String(b.id)] || {}; return { yes: Array.isArray(l.yes) ? l.yes : [], no: Array.isArray(l.no) ? l.no : [] }; };

/**
 * bills: stored bills; rows: the withdrawals to judge {id, date, amount, description, category}; links: readLinks(...)
 * returns { byName(b, t), billOfRow(t), questions, nameKeys }
 */
function matcher({ bills = [], rows = [], links = {} }) {
  const keyOf = new Map(rows.map(t => [t, payeeKey(t.description)]));
  const plans = new Map(); const questions = [];
  for (const b of bills) {
    const L = linkOf(links, b); const own = payeeKey(b.name); const ws = nameWords(b.name);
    const full = new Map(), part = new Map();
    for (const t of rows) { if (!(t.amount < 0)) continue; const k = keyOf.get(t); if (!k || L.no.includes(k) || L.yes.includes(k) || k === own) continue;
      if (!ws.length) continue; const tw = tokens(t.description); const hit = ws.filter(w => tw.has(w)).length; if (!hit) continue;
      (hit === ws.length ? full : part).set(k, full.get(k) || part.get(k) || t.description); }
    const keys = new Set([...L.yes, own].filter(Boolean)); let ask = [...part.entries()];
    if (!L.yes.length && full.size === 1) keys.add([...full.keys()][0]); else ask = ask.concat([...full.entries()]);
    /* a bill already paid under a payee it clearly names is not asked about payees that share only a word with it */
    if (rows.some(t => t.amount < 0 && keys.has(keyOf.get(t)))) ask = ask.filter(([k]) => full.has(k) && full.size > 1);
    for (const [k, desc] of ask) if (!keys.has(k)) questions.push({ id: `billmatch:${b.id}:${k}`, billId: b.id, payee: k, kind: 'name',
      text: full.size > 1 && full.has(k) ? `Is ${desc} your "${b.name}" bill? More than one payee matches that name, so none of them is counted as the bill until you say which.` : `Is ${desc} your "${b.name}" bill? It shares a word with the bill's name, so it is counted as spending until you say.` });
    plans.set(String(b.id), { keys, no: new Set(L.no) });
  }
  const byName = (b, t) => { const p = plans.get(String(b.id)); const k = keyOf.has(t) ? keyOf.get(t) : payeeKey(t.description); return !!p && !!k && p.keys.has(k) && !p.no.has(k); };
  const refused = (b, t) => { const p = plans.get(String(b.id)); return !!p && p.no.has(keyOf.has(t) ? keyOf.get(t) : payeeKey(t.description)); };
  return { byName, refused, questions, payeeKey };
}

/* the rows a bill accounts for, by name or by amount (the picture's rule), and the amount matches to confirm */
function billRows({ bills = [], rows = [], links = {} }) {
  const M = matcher({ bills, rows, links }); const out = rows.filter(t => t.amount < 0);
  const paidByName = new Map(bills.map(b => [b, new Set((b.frequency || 'monthly') === 'monthly' ? out.filter(t => M.byName(b, t)).map(t => t.date.slice(0, 7)) : [])]));
  const ids = new Set(), byAmount = [];
  for (const t of out) {
    if (bills.some(b => M.byName(b, t))) { ids.add(t.id); continue; }
    const b = bills.find(b => b.amount > 20 && !DISCRETIONARY.includes(t.category) && !M.refused(b, t) && Math.abs(-t.amount - b.amount) <= b.amount * 0.02 && Math.abs((b.due_day || 0) - Number(t.date.slice(8, 10))) <= 3 && !paidByName.get(b).has(t.date.slice(0, 7)));
    if (b) byAmount.push({ bill: b, row: t }); /* possible only: not in ids, so it stays in spending until you say yes */
  }
  const seen = new Set(M.questions.map(q => q.id)); const questions = [...M.questions];
  for (const { bill: b, row: t } of byAmount) { const k = payeeKey(t.description); const id = `billmatch:${b.id}:${k}`; if (!k || seen.has(id)) continue; seen.add(id);
    questions.push({ id, billId: b.id, payee: k, kind: 'amount', text: `${t.description} (${(-t.amount).toFixed(2)} on ${t.date}) costs about your "${b.name}" bill and was paid near its due day, but its name does not show it is that bill. It is counted as spending until you say. Is it that bill?` }); }
  const possible = byAmount.map(({ bill: b, row: t }) => ({ billId: b.id, bill: b.name, id: t.id, date: t.date, description: t.description, amount: t.amount }));
  return { ids, questions, possible, byName: M.byName };
}
/* the possible bill payments still waiting for your answer: amount-and-date matches that were not refunded or reimbursed in full
   (a later credit of exactly the same amount within 120 days). rows: cash-account rows, money in and out. Used by the integrity
   checks to hold monthly margins until you answer, the same way unconfirmed regular payments hold them. */
const BACK_RE = /\brefund|\breturn(ed)?\b|\brevers(al|ed)\b|chargeback|merchant credit|purchase credit|reimburs|expense report/i;
function unanswered({ bills = [], rows = [], links = {} }) {
  const { possible } = billRows({ bills, rows, links }); const used = new Set();
  return possible.filter(p => { const back = rows.find(t => !used.has(t.id) && t.amount > 0 && Math.abs(t.amount + p.amount) < 0.005 && t.date >= p.date && Date.parse(t.date) - Date.parse(p.date) <= 120 * 864e5 && (['Refund', 'Reimbursement'].includes(t.category) || BACK_RE.test(t.description)));
    if (back) { used.add(back.id); return false; } return true; });
}
module.exports = { matcher, billRows, unanswered, readLinks, payeeKey, nameWords, DISCRETIONARY };
