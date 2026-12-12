'use strict';
// The financial picture (re-engineering Phase 2, RE-16). One object, rebuilt from evidence every time it is asked for -
// never edited in place - that every engine reads: accounts and balances with their as-of dates, income from the pay
// schedule, obligations (bills and loan payments you confirmed, plus what statements show that is not on file yet),
// debts, flexible spending, transfers between your own accounts, the monthly margin as a range, the integrity checks and
// the open questions. Every figure says where it came from. Unknown is never zero: an unknown figure is null with a reason.
const AC = require('./accounts'); const INC = require('./income'); const OBL = require('./obligations'); const RC = require('./reconcile'); const INT = require('./integrity'); const BH = require('./behaviour'); const BMATCH = require('./billmatch'); const FIG = require('./figure');
const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, 'semi-monthly': 24, monthly: 12, quarterly: 4, semiannual: 2, yearly: 1, once: 0 };
const FINANCING = ['Debt payment', 'Car loan', 'Card payment'];
const RETURN_RE = /\brefund|\breturn(ed)?\b|\brevers(al|ed)\b|chargeback|merchant credit|purchase credit|reimburs|expense report/i;
const NOT_SPENDING = ['Savings transfer', 'Refund', 'Income', 'Other deposit', 'Reimbursement', 'Loan proceeds', 'Investment transfer', 'Cash advance', ...FINANCING];
const ESSENTIAL_CATS = ['Groceries', 'Gas', 'Medical', 'Child care', 'Utilities', 'Phone/Internet', 'Insurance', 'Transportation'];
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly', 'auto', 'card'].includes(w));

function build(db, uid, asOf = new Date().toISOString().slice(0, 10)) {
  const prof = {}; for (const r of db.prepare('SELECT key, value, provenance FROM profile WHERE user_id=?').all(uid)) prof[r.key] = r;
  const accounts = db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid); const statements = db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid);
  const debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid); const bills = db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid);
  const all = db.prepare('SELECT id, account_id, date, amount, description, category, pair_id, xfer, debt_id FROM transactions WHERE user_id=? ORDER BY date').all(uid);
  const isCash = id => { const a = accounts.find(x => x.id === id); return !!a && a.active !== 0 && AC.CASH_TYPES.includes(a.type || 'checking'); };
  // own-account transfers (paired, confirmed, or waiting for your answer) are never spending or income
  const own = t => t.pair_id && ['auto', 'yes', 'mark'].includes(t.xfer) || ['yes', 'maybe', 'mark'].includes(t.xfer);
  const live = all.filter(t => !own(t)); const cashRows = live.filter(t => isCash(t.account_id));
  /* months covered come from the statement periods of your cash accounts: a calendar month counts when statements cover at least
     25 of its days, however few transactions it has. A row dated just before a period (posted late) never adds a month. Only
     with no statement periods on file (rows typed or imported from a list) does a month count by its rows (10 or more). */
  const cashPeriods = statements.filter(x => isCash(x.account_id) && x.period_start && x.period_end);
  const monthsFromPeriods = () => { const days = {}; for (const x of cashPeriods) { for (let d = Date.parse(x.period_start + 'T00:00:00Z'), e = Date.parse(x.period_end + 'T00:00:00Z'); d <= e; d += 864e5) { const iso = new Date(d).toISOString().slice(0, 10); (days[iso.slice(0, 7)] ||= new Set()).add(iso); } }
    return Object.keys(days).filter(k => days[k].size >= 25).sort(); };
  const mc = {}; for (const t of (cashRows.length ? cashRows : live)) { const k = t.date.slice(0, 7); mc[k] = (mc[k] || 0) + 1; }
  const months = cashPeriods.length ? monthsFromPeriods().filter(k => mc[k] > 0) : Object.keys(mc).filter(k => mc[k] >= 10).sort(); const nM = months.length;

  // accounts and balances, each with its date and source
  const bal = AC.balances(accounts, statements, debts);
  const acctOut = bal.filter(a => a.active !== 0 && !a.alias_of).map(a => ({ id: a.id, name: a.name, type: a.type, role: AC.roleOfAccount ? AC.roleOfAccount(a) : null, balance: a.balance ?? null, balanceDate: a.balanceDate || null, source: a.balance == null ? 'unknown' : a.source || 'statement' }));
  const cashKnown = acctOut.filter(a => AC.CASH_TYPES.includes(a.type || 'checking') && a.balance != null);

  // income: what you told me wins; otherwise the pay schedule found in your deposits; otherwise a calendar-month estimate
  const cashSt = statements.filter(x => isCash(x.account_id) && x.period_start && x.period_end); const covered = cashSt.length ? d => cashSt.some(x => x.period_start <= d && d <= x.period_end) : null;
  const sched = INC.paySchedule(cashRows, asOf, covered); const stated = prof.monthly_income && prof.monthly_income.value !== '' && prof.monthly_income.value != null ? Number(prof.monthly_income.value) : null;
  const byMonth = {}; for (const t of cashRows) if (t.amount > 0 && t.category === 'Income') byMonth[t.date.slice(0, 7)] = r2((byMonth[t.date.slice(0, 7)] || 0) + t.amount);
  const calendarAvg = Object.keys(byMonth).length ? r2(sum(Object.values(byMonth)) / Object.keys(byMonth).length) : null;
  const income = { monthly: stated ?? sched.monthly ?? calendarAvg, source: stated != null ? 'you entered it' : sched.monthly != null ? 'pay schedule from your deposits' : calendarAvg != null ? 'calendar-month average (no regular schedule found yet)' : 'unknown',
    basis: stated != null ? `You entered $${stated.toFixed(2)} a month.` : sched.basis, frequency: sched.primary ? sched.primary.frequency : null, perPaycheck: sched.primary ? sched.primary.mean : null, weekday: sched.primary ? sched.primary.weekday : null,
    nextPayday: sched.next, lastPayday: sched.primary ? sched.primary.last : null, payDays: sched.primary ? sched.primary.days : null, streams: sched.streams.map(s => ({ label: s.label, frequency: s.frequency, count: s.count, mean: s.mean, monthly: s.monthly, next: s.next, why: s.why })), detected: sched.monthly, calendarAvg, byMonth };
  income.mismatch = stated != null && sched.monthly != null && Math.abs(stated - sched.monthly) > Math.max(25, sched.monthly * 0.05) ? `You entered $${stated.toFixed(2)} a month; your deposits show about $${sched.monthly.toFixed(2)} (${sched.basis}).` : null;

  // obligations: confirmed bills and loan payments, plus regular payments the statements show that are not on file
  const dismissed = String((prof.obligations_dismissed || {}).value || '').split('|').filter(Boolean);
  const proposals = OBL.detect({ txs: cashRows, accounts, bills, debts, dismissed, links: BMATCH.readLinks((prof.bill_links || {}).value) });
  const nb = (() => { try { const r = db.prepare("SELECT value FROM facts WHERE user_id=? AND key='no_bills' ORDER BY updated DESC LIMIT 1").get(uid); return !!(r && r.value === 'confirmed'); } catch { return false; } })();
  const monthlyOf = b => b.amount * (PER_YEAR[b.frequency || 'monthly'] ?? 12) / 12;
  const billLines = bills.filter(b => b.amount != null).map(b => ({ name: b.name, monthly: r2(monthlyOf(b)), dueDay: b.due_day, frequency: b.frequency || 'monthly', source: b.prov === 'verified' ? 'confirmed from your statements' : 'you entered it' }));
  const debtLines = debts.map(d => ({ id: d.id, name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment, limit: d.card_limit, dueDay: d.due_day, asOf: d.source_date || d.balance_date || null, source: d.source_doc ? 'newest statement' : d.prov_balance === 'missing' ? 'balance unknown' : 'you entered it' }));
  // integrity first: cards and loans the documents show but that are not on file make every debt minimum unknown (never zero)
  const integrity = INT.forUser(db, uid, asOf); const debtEv = integrity.debtEvidence || { complete: true, waitingDocuments: [], unlinkedPayments: { count: 0, ids: [], payees: [] } };
  const minimums = !debtEv.complete || debts.some(d => d.min_payment == null && (d.balance == null || d.balance > 0)) ? null : r2(sum(debts.map(d => d.min_payment || 0)));
  const billsMonthly = r2(sum(billLines.map(b => b.monthly)));
  const obligations = { state: OBL.state({ billCount: bills.length, noBills: nb, proposals }), bills: billLines, billsMonthly, debtMinimums: minimums, proposals, pendingMonthly: r2(sum(proposals.map(p => p.monthly ?? p.amount))),
    monthly: minimums == null ? null : r2(billsMonthly + minimums) };

  // flexible spending: what left your cash accounts that is not a transfer between your own accounts, a payment toward a
  // debt, or an obligation (confirmed or proposed). Card purchases are reported separately: no cash leaves until the card is paid.
  /* a payment is a bill's when it names the bill's payee; failing that, when it costs about the bill's amount near its due day - but
     only in a month the bill was not already paid under its own name, so a purchase that happens to cost about the same is still
     spending (F-81) */
  /* F-85: which withdrawals are a bill's payments - by a payee you confirmed, the bill's own payee, or every distinctive word of its
     name; never by one shared word; payees that only might be the bill are asked, not guessed (src/billmatch.js) */
  const BM = BMATCH.billRows({ bills, rows: cashRows, links: BMATCH.readLinks((prof.bill_links || {}).value) });
  const oblRow = t => proposals.some(p => p.rows.some(r => r.id === t.id)) || BM.ids.has(t.id);
  obligations.billRowIds = [...BM.ids]; obligations.billQuestions = BM.questions.length;
  // a subscription you marked "cancel" stops counting going forward (the same merchant key the subscription review uses)
  const subKey = d => String(d || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 14); let cancelled = new Set(); try { cancelled = new Set(db.prepare("SELECT key FROM sub_reviews WHERE user_id=? AND decision='cancel'").all(uid).map(r => r.key)); } catch {}
  const flexRows = cashRows.filter(t => t.amount < 0 && !t.debt_id && !NOT_SPENDING.includes(t.category) && !oblRow(t) && !cancelled.has(subKey(t.description)) && months.includes(t.date.slice(0, 7)));
  /* F-77: money that comes back for a purchase - a refund, a reversed charge, an expense reimbursement - cancels it, in the month it
     comes back. A refund or reversal is matched to the earlier purchase from the same merchant and counted in that purchase's
     category; a reimbursement is matched to an earlier purchase of exactly its amount (the payer's name never names the shop).
     Money back that matches no purchase is not counted either way (it may repay a bill, a card purchase or a cost you never
     paid from these accounts), and is listed for you to confirm. Never income. */
  const backWords = s0 => words(s0).filter(w => !/^(refund|refunded|return|returned|reversal|reversed|credit|purchase|merchant|chargeback|reimbursement|expense)$/.test(w));
  const returned = cashRows.filter(t => t.amount > 0 && months.includes(t.date.slice(0, 7)) && (['Refund', 'Reimbursement'].includes(t.category) || (t.category === 'Other deposit' && RETURN_RE.test(t.description))));
  const backRows = [], unmatchedBack = [];
  for (const t of returned) { const reimb = t.category === 'Reimbursement' || /reimburs|expense report/i.test(t.description); const ws = backWords(t.description);
    const free = p => p.date <= t.date && Date.parse(t.date) - Date.parse(p.date) <= 120 * 864e5 && !backRows.some(b => b.of === p.id);
    const cands = reimb ? flexRows.filter(p => free(p) && Math.abs(-p.amount - t.amount) < 0.005) : flexRows.filter(p => free(p) && -p.amount + 0.005 >= t.amount && words(p.description).some(w => ws.includes(w)));
    const exact = cands.filter(p => Math.abs(-p.amount - t.amount) < 0.005).sort((x, y) => y.date.localeCompare(x.date)); const hit = exact[0] || cands.sort((x, y) => y.date.localeCompare(x.date))[0];
    if (hit) backRows.push({ ...t, category: hit.category || 'Other', of: hit.id }); else unmatchedBack.push(t); }
  const flexNet = [...flexRows, ...backRows];
  const flexByMonth = months.map(m => r2(Math.max(0, -sum(flexNet.filter(t => t.date.startsWith(m)).map(t => t.amount)))));
  const isCard = id => { const a = accounts.find(x => x.id === id); return !!a && a.type === 'credit card'; }; /* purchases on a card; a loan account's rows are payments, not charges (F-68) */
  const cardCharges = live.filter(t => isCard(t.account_id) && t.amount < 0 && !/interest|fee/i.test(t.description) && !['Fees & interest', 'Fees'].includes(t.category));
  // by category (re-engineering Phase 3: the one source for Payday's essentials, budgets and Financial DNA)
  const avgBy = rows => { const c = {}; for (const t of rows) c[t.category || 'Other'] = (c[t.category || 'Other'] || 0) - t.amount; return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, nM ? r2(v / nM) : 0])); };
  const flexByCategory = Object.fromEntries(Object.entries(avgBy(flexNet)).filter(([, v]) => v > 0)); const essentialSpend = Object.fromEntries(Object.entries(flexByCategory).filter(([k]) => ESSENTIAL_CATS.includes(k)));
  // purchases on every account (cards included) by category: what Budgets and spending trends show; transfers, debt payments and fees on cards left out
  const purchases = live.filter(t => t.amount < 0 && !t.debt_id && !['Savings transfer', 'Refund', 'Cash advance', ...FINANCING].includes(t.category));
  const avgAll = rows => { const c = {}; for (const t of rows) c[t.category || 'Other'] = (c[t.category || 'Other'] || 0) - t.amount; return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, r2(v / Math.max(1, nM))])); };
  const spending = { flexibleMonthly: nM ? r2(sum(flexByMonth) / nM) : null, flexByMonth: Object.fromEntries(months.map((m, i) => [m, flexByMonth[i]])), low: nM ? Math.min(...flexByMonth) : null, high: nM ? Math.max(...flexByMonth) : null,
    cardChargesMonthly: nM ? r2(-sum(cardCharges.filter(t => months.includes(t.date.slice(0, 7))).map(t => t.amount)) / nM) : null, basis: 'Money that left your cash accounts, other than transfers between your own accounts, debt payments and obligations.', byCategory: flexByCategory, essentials: essentialSpend, essentialsMonthly: r2(sum(Object.values(essentialSpend))), purchasesByCategory: avgAll(purchases) };

  // essentials: bills, minimums and essential day-to-day spending (groceries, fuel, medical, child care, and metered services not on file as bills)
  spending.moneyBack = { counted: backRows.map(t => ({ id: t.id, date: t.date, description: t.description, amount: t.amount, category: t.category, returns: t.of })), notMatched: unmatchedBack.map(t => ({ id: t.id, date: t.date, description: t.description, amount: t.amount })) };
  /* payments that may be a bill (amount and date only, not yet confirmed): they stay in spending, and both figures say how much is
     waiting on your answer, so nothing unconfirmed is treated as a bill payment (owner decision 2026-12-06) */
  const flexIds = new Set(flexRows.map(t => t.id));
  const possibleRows = (BM.possible || []).filter(p => flexIds.has(p.id)).map(p => ({ ...p, net: r2(-p.amount - sum(backRows.filter(b => b.of === p.id).map(b => b.amount))) })).filter(p => p.net > 0);
  const possibleMonthly = nM ? r2(sum(possibleRows.map(p => p.net)) / nM) : 0;
  spending.possibleBillPayments = { monthly: possibleMonthly, rows: possibleRows };
  if (possibleMonthly > 0) spending.basis += ' Includes about $' + possibleMonthly.toFixed(2) + " a month that may be your bills' payments (see Still to answer); it is counted here until you confirm, so this may be that much too high.";
  const essentialsMonthly = r2(billsMonthly + (minimums || 0) + spending.essentialsMonthly);
  // transfers between your own accounts
  const pairs = {}; for (const t of all.filter(t => t.pair_id && ['auto', 'yes'].includes(t.xfer))) (pairs[t.pair_id] ||= []).push(t);
  const ownPairs = Object.values(pairs).filter(ps => ps.every(t => isCash(t.account_id)) && ps.length === 2).length;
  const transfers = { ownPairs, waitingForYou: all.filter(t => t.xfer === 'maybe').length, mentioned: RC.mentionedAccounts(all.filter(t => t.xfer !== 'yes'), accounts).map(m => ({ key: m.key, type: m.type, last4: m.last4, rows: m.rows.length, note: m.note })) };

  // integrity, then the margin as a range; held (null with the reason) whenever a check suspends margins
  // with no statements, day-to-day spending is unknown: the margin is then an upper bound (income less obligations), labelled so
  const can = income.monthly != null && obligations.monthly != null; const base = can ? income.monthly - obligations.monthly - obligations.pendingMonthly : null; const flexKnown = nM > 0;
  const margin = { monthly: can ? r2(base - (flexKnown ? spending.flexibleMonthly : 0)) : null, low: can && flexKnown ? r2(base - spending.high) : null, high: can ? r2(base - (flexKnown ? spending.low : 0)) : null, flexibleUnknown: !flexKnown,
    held: integrity.suspend.margins || (can ? null : ['MISSING_INPUTS']), basis: flexKnown ? 'income - bills - loan and card minimums - flexible spending (range: your highest and lowest month)' : 'income - bills - loan and card minimums; day-to-day spending is not known yet (no statements), so this is the most it could be',
    missing: [income.monthly == null ? 'income' : null, obligations.monthly == null ? 'a minimum payment' : null, !nM ? 'a full month of statements' : null].filter(Boolean),
    possibleBillPayments: possibleMonthly };
  /* the data contract: a held margin carries no number (its reasons and what it needs are kept), so no screen can show it or reason from it */
  if (margin.held) { margin.monthly = null; margin.low = null; margin.high = null; margin.heldText = FIG.holdText(margin.held); }
  if (!debtEv.complete) margin.missing.push('the cards and loans shown in your documents (balances and minimum payments)');
  if (possibleMonthly > 0 && margin.monthly != null) margin.basis += '. About $' + possibleMonthly.toFixed(2) + " a month of spending may really be your bills' payments, already counted in your bills; if you confirm them, up to that much more is left";

  const questions = [];
  if (income.mismatch) questions.push({ id: 'income_mismatch', text: income.mismatch + ' Which is right?' });
  for (const p of proposals) questions.push({ id: 'obl:' + p.key, text: `${p.name}: ${p.why}. Is this a regular ${p.kind === 'loan' ? 'loan payment' : 'bill'}?`, amount: p.amount });
  for (const m of transfers.mentioned) questions.push({ id: 'mentioned:' + m.key, text: m.note });
  for (const d of debts.filter(d => d.balance == null)) questions.push({ id: 'debt_balance:' + d.id, text: `${d.name}: what is the balance now?` });
  for (const q of BM.questions) questions.push(q);
  if (!cashKnown.length && acctOut.some(a => AC.CASH_TYPES.includes(a.type || 'checking'))) questions.push({ id: 'cash_balance', text: 'What are your account balances today?' });
  // behaviour on the same evidence (Phase 3, RE-19): overdraft use, short-term borrowing, saving and taking it back out
  const behaviour = BH.analyse({ txs: all, accounts, statements, payDates: sched.primary ? sched.primary.dates : [] });
  /* debts: what is on file, and what the documents show that is not (so "no debt" can never come from missing records) */
  const debtState = { onFile: debts.length, complete: debtEv.complete, waitingDocuments: debtEv.waitingDocuments, unlinkedPayments: { count: debtEv.unlinkedPayments.count, payees: debtEv.unlinkedPayments.payees },
    state: !debtEv.complete ? 'incomplete' : debts.length ? 'on file' : nM ? 'none seen in your statements' : 'unknown' };
  if (!debtEv.complete) for (const d of debtEv.waitingDocuments) questions.push({ id: 'debt_doc:' + d.docId, text: `${d.what} is waiting to be filed. Until it is, its balance and minimum payment are unknown.` });
  /* the figures every screen reads (Phase A contract: held and unknown carry no number) */
  const H = integrity.suspend || {}; const marginHolds = margin.held && margin.held !== true ? [].concat(margin.held).filter(c => c !== 'MISSING_INPUTS') : [];
  const figures = {
    income: FIG.figure({ key: 'income.monthly', value: income.monthly, status: income.monthly == null ? 'unknown' : stated != null ? 'verified' : sched.monthly != null ? 'calculated' : 'estimated', meaning: 'take-home pay per month', source: income.source, basis: income.basis, asOf, missing: income.monthly == null ? ['income'] : [] }),
    obligations: FIG.figure({ key: 'obligations.monthly', value: obligations.monthly, status: obligations.monthly == null ? 'unknown' : 'calculated', meaning: 'bills and minimum debt payments per month', basis: 'confirmed bills + every debt\'s minimum payment', missing: [obligations.monthly == null ? (debtEv.complete ? 'a minimum payment' : 'the cards and loans in your documents') : null].filter(Boolean), holds: (H.margins || []).filter(c => ['OBLIGATIONS_INCOMPLETE', 'OBLIGATIONS_UNKNOWN', 'BILL_PAYMENT_UNCONFIRMED'].includes(c)) }),
    flexible: FIG.figure({ key: 'spending.flexibleMonthly', value: spending.flexibleMonthly, status: spending.flexibleMonthly == null ? 'unknown' : 'calculated', meaning: 'day-to-day spending per month', basis: spending.basis, period: months.length ? { start: months[0], end: months[months.length - 1] } : null, missing: spending.flexibleMonthly == null ? ['a full month of statements'] : [] }),
    margin: FIG.figure({ key: 'margin.monthly', value: margin.monthly, status: margin.monthly == null && !marginHolds.length ? 'unknown' : flexKnown ? 'calculated' : 'estimated', meaning: 'left each month after bills, minimums and day-to-day spending', basis: margin.basis, missing: margin.missing, holds: marginHolds }),
    cash: FIG.figure({ key: 'cash.known', value: cashKnown.length ? r2(sum(cashKnown.map(a => a.balance))) : null, status: cashKnown.length ? 'verified' : 'unknown', meaning: 'balances of your bank, savings and wallet accounts', asOf: cashKnown.length ? cashKnown.map(a => a.balanceDate).filter(Boolean).sort().slice(-1)[0] || null : null, missing: cashKnown.length ? [] : ['a balance'] }),
    debtMinimums: FIG.figure({ key: 'obligations.debtMinimums', value: minimums, status: minimums == null ? 'unknown' : debts.length ? 'calculated' : 'calculated', meaning: 'minimum payments on every card and loan per month', missing: minimums == null ? [debtEv.complete ? 'a minimum payment' : 'the cards and loans in your documents'] : [] })
  };
  return { asOf, monthsCovered: months, essentialsMonthly, debtState, figures, behaviour, accounts: acctOut, income, obligations, debts: debtLines, spending, transfers, margin, integrity: { level: integrity.level, issues: integrity.issues.map(i => ({ code: i.code, level: i.level, text: i.text })), suspend: integrity.suspend }, questions,
    cash: { known: cashKnown.length ? r2(sum(cashKnown.map(a => a.balance))) : null, asOf: cashKnown.length ? cashKnown.map(a => a.balanceDate).filter(Boolean).sort().slice(-1)[0] || null : null } };
}
module.exports = { build, NOT_SPENDING, FINANCING };
