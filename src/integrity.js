'use strict';
// Financial integrity checks (re-engineering Phase 0, owner authorization 2026-12-01). One place decides whether the
// records can be trusted enough for each kind of advice. When they cannot, the advice is withheld with the reason and the
// fix, never shown with a wrong number. Generic: no institution, person or amount is special-cased.
//
// Kinds of advice that can be suspended:
//   safeToSpend   - "you can spend $X now" (needs current, trustworthy cash balances)
//   freeToSpend   - Payday's personal allowance and other optional allocations (needs every known obligation funded)
//   margins       - monthly surplus figures (Coach, Goal Architect, MRI cash flow, Future)
//   projections   - long-range projections and debt-free dates
//   recommendations - Before I Buy consequences and challenge recommendations
// Unknown is never zero: a missing balance, minimum or bill list is reported as missing, not counted as nothing.
const AC = require('./accounts'); const OBL = require('./obligations'); const BMATCH = require('./billmatch');
const STALE_DAYS = 21;
// how long each kind of information stays usable (re-engineering Phase 0.1). Cash balances age fastest; contractual terms last until
// a newer statement, a promotion's end date or a change; a card balance is the statement's figure, with activity since unknown.
const FRESHNESS = { cashBalance: { estimateAfterDays: 7, holdAfterDays: STALE_DAYS, note: 'a typed or statement balance; safe to spend needs a current one' }, cardBalance: { noteAfterDays: 45, note: 'the statement balance; payments and charges since are unknown' },
  terms: { note: 'APR, limit, minimum and loan terms stay valid until a newer statement, a promotion end date or a change you enter' }, income: { note: 'the pay schedule stays valid until a paycheck is missed or changes' }, bills: { note: 'stay valid until you change or cancel them' } };
const dayNo = d => Math.round(Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5);
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Number(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CASH_LEDGER_FORMATS = ['chime', 'wallet'];

// input: plain records, so the rules can be tested without a database
/* cards and loans the documents show that are not on file (system corrective plan, Phase A): a card or loan statement still
   waiting to be filed, or payments to a lender that match no debt on file. While any exists, debt minimums are unknown - never
   zero - so obligations, margins and anything built on them are held. Generic: lenders are recognised only by the payment's
   category and by matching its words against the debts on file, never by a name list. */
const GENERIC_PAYEE = /^(payment|payments|online|debit|direct|credit|card|cards|auto|autopay|loan|loans|bank|transfer|visa|mastercard|ach|pmt|epay|bill|billpay|mobile|recurring|withdrawal|purchase|financial|services|servicing|account|thank|from|with|ending)$/;
const payeeWords = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^\d+$/.test(w) && !GENERIC_PAYEE.test(w));
function debtEvidence({ debts = [], waitingDocs = [], cashRows = [] }) {
  const known = debts.flatMap(d => payeeWords(d.name));
  const unlinked = cashRows.filter(t => t.amount < 0 && !t.debt_id && ['Debt payment', 'Car loan', 'Card payment'].includes(t.category)).filter(t => { const w = payeeWords(t.description); return !w.length ? !debts.length : !w.some(x => known.includes(x)); });
  const payees = {}; for (const t of unlinked) { const k = payeeWords(t.description).slice(0, 3).join(' ') || 'a lender'; (payees[k] ||= { label: t.description, count: 0, total: 0 }); payees[k].count++; payees[k].total = Math.round((payees[k].total - t.amount) * 100) / 100; }
  return { complete: !waitingDocs.length && !unlinked.length, waitingDocuments: waitingDocs, unlinkedPayments: { count: unlinked.length, ids: unlinked.map(t => t.id), payees: Object.values(payees) } };
}

function check({ today, accounts = [], statements = [], txAgg = {}, debts = [], billCount = 0, noBills = false, openConflicts = 0, balances = [], debtAges = [], proposals = [], possibleBills = [], debtEv = null }) {
  const issues = []; const add = (code, level, text, fix, suspends) => issues.push({ code, level, text, fix, suspends });
  const act = accounts.filter(a => a.active !== 0 && !a.alias_of); const cash = act.filter(a => AC.CASH_TYPES.includes(a.type || 'checking')); const liab = act.filter(a => AC.LIAB_TYPES.includes(a.type));
  const ALL = ['safeToSpend', 'freeToSpend', 'margins', 'projections', 'recommendations'];
  // 1. a card or loan account holding bank-account evidence: the signature of an import that changed an account's type
  for (const a of liab) { const g = txAgg[a.id] || {}; const bankStmt = statements.some(s => s.account_id === a.id && CASH_LEDGER_FORMATS.includes(s.format)); const pay = (g.incomeDeposits || 0) >= 2;
    if (bankStmt || pay) add('ACCOUNT_ROLE_CONFLICT', 'critical', `${a.name} is recorded as a ${a.type}, but it holds bank-account evidence (${[bankStmt ? 'a bank statement' : null, pay ? `${g.incomeDeposits} paycheck-like deposits` : null].filter(Boolean).join(' and ')}). An earlier import may have changed it. Its figures are not used for advice until it is reviewed.`, { go: 'repair', label: 'Review and repair accounts' }, ALL); }
  // 2. cash activity on file but no cash account to hold it
  const cashRows = Object.entries(txAgg).filter(([id]) => !liab.some(a => String(a.id) === String(id))).reduce((s, [, g]) => s + (g.count || 0), 0); const incomeAnywhere = Object.values(txAgg).reduce((s, g) => s + (g.incomeDeposits || 0), 0);
  if (!cash.length && (cashRows > 0 || incomeAnywhere > 0)) add('NO_CASH_ACCOUNT', 'critical', `There are ${cashRows || incomeAnywhere} bank-type transactions on file but no checking, savings or cash account. Cash flow, coverage and Financial DNA cannot be worked out until that is fixed.`, { go: 'repair', label: 'Review and repair accounts' }, ALL);
  // 3. a debt tied to a cash account, or named after one
  for (const d of debts) { const lk = act.find(a => a.debt_id === d.id && AC.CASH_TYPES.includes(a.type || 'checking')); const nm = cash.find(a => String(a.name).trim().toLowerCase() === String(d.name).trim().toLowerCase());
    if (lk || nm) add('DEBT_ON_CASH_ACCOUNT', 'critical', `The debt "${d.name}" is ${lk ? 'linked to' : 'named after'} the cash account ${(lk || nm).name}. A bank account has no minimum payment of its own; this may belong to another card or loan.`, { go: 'repair', label: 'Review and repair accounts' }, ALL); }
  // 4. how current the cash picture is
  const cb = balances.filter(b => AC.CASH_TYPES.includes(b.type || 'checking') && b.active !== 0 && !b.alias_of);
  const dates = []; for (const a of cash) { const g = txAgg[a.id] || {}; if (g.latest) dates.push(g.latest); for (const s of statements.filter(s => s.account_id === a.id && s.period_end)) dates.push(s.period_end); const b = cb.find(x => x.id === a.id); if (b && b.balanceDate) dates.push(b.balanceDate); }
  const newest = dates.length ? dates.sort().slice(-1)[0] : null; const age = newest ? dayNo(today) - dayNo(newest) : null;
  const known = cb.filter(b => b.balance != null); const lastKnown = known.length ? known.reduce((s, b) => s + Number(b.balance), 0) : null;
  if (newest && age > STALE_DAYS) add('STALE_DATA', 'warning', `Your newest cash data is from ${newest} (${age} days old). Balances, paychecks and payments since then are unknown, so "safe to spend now" is not shown. Enter today's balances to bring it up to date.`, { go: 'accts', label: "Enter today's balances" }, lastKnown == null || lastKnown < 0 ? ['safeToSpend', 'freeToSpend', 'recommendations'] : ['safeToSpend', 'recommendations']);
  // 5. a real overdraft is an obligation, not an error: it is recognized and covered first
  const over = known.filter(b => Number(b.balance) < 0);
  for (const b of over) add('OVERDRAWN', 'info', `${b.name} was ${money(-b.balance)} below zero${b.balanceDate ? ` on ${b.balanceDate}` : ''}. That is money owed to the bank (an overdraft), and it is covered before anything optional.`, { go: 'accts', label: 'Check the balance' }, []);
  // 6. obligations not known: never "free to spend"
  // three different states: bills on file; none on file and not confirmed (unknown - held); you confirmed you have none (no hold)
  // incomplete (re-engineering Phase 2): your statements show regular payments that are not on file - the plan would leave them out
  if (proposals.length) add('OBLIGATIONS_INCOMPLETE', 'warning', `Your statements show ${proposals.length} regular payment${proposals.length === 1 ? '' : 's'} that ${proposals.length === 1 ? 'is' : 'are'} not in your plan (${proposals.slice(0, 4).map(p => `${p.name} about ${money(p.amount)} a month`).join('; ')}${proposals.length > 4 ? '; ...' : ''}). Until you confirm or dismiss ${proposals.length === 1 ? 'it' : 'them'}, monthly margins and free-to-spend are not shown.`, { go: 'obligations', label: 'Review regular payments' }, ['freeToSpend', 'margins', 'recommendations']);
  else if (!billCount && !noBills) add('OBLIGATIONS_UNKNOWN', 'warning', 'No bills are on file, so what you owe each month is unknown. Until your bills are added (or you confirm you have none), Payday does not offer money as free to spend and monthly margins are not shown.', { go: 'plan', label: 'Add your bills', alt: { action: 'no_bills', label: 'I have no recurring bills' } }, ['freeToSpend', 'margins', 'recommendations']);
  /* owner decision 2026-12-06: a payment that matches a bill only by amount and date is never silently the bill; until you answer,
     margins and the advice built on them are held, because the answer can move the monthly figure by the payment's full amount */
  if (possibleBills.length) add('BILL_PAYMENT_UNCONFIRMED', 'warning', `${possibleBills.length === 1 ? 'A payment matches' : possibleBills.length + ' payments match'} a bill only by amount and date (${possibleBills.slice(0, 3).map(p => `${p.description} ${money(-p.amount)} on ${p.date}, for "${p.bill}"`).join('; ')}${possibleBills.length > 3 ? '; ...' : ''}). Counting ${possibleBills.length === 1 ? 'it' : 'them'} as spending or as the bill could each give a wrong monthly figure, so monthly margins are not shown until you answer under Still to answer.`, { go: 'picture', label: 'Answer the bill questions' }, ['margins', 'recommendations']);
  for (const d of debtAges) { const a2 = dayNo(today) - dayNo(d.balance_date); if (a2 > FRESHNESS.cardBalance.noteAfterDays) add('DEBT_BALANCE_OLD', 'info', `${d.name}: the balance on file is from ${d.balance_date} (${a2} days ago). Payments and charges since then are unknown, so payoff figures use that older balance.`, { go: 'debtX', label: `Update ${d.name}` }, []); }
  // 7. debts with missing values: unknown, not zero
  for (const d of debts) { const bal = d.balance == null, mn = d.min_payment == null && (d.balance == null || Number(d.balance) > 0);
    if (bal || mn) add('DEBT_VALUE_UNKNOWN', 'warning', `${d.name}: ${[bal ? 'balance' : null, mn ? 'minimum payment' : null].filter(Boolean).join(' and ')} not known. It is counted as unknown, not as $0${bal ? ' - payoff dates and projections that include it are not shown' : ''}.`, { go: 'debtX', label: `Add ${d.name}'s details` }, [...(mn ? ['freeToSpend'] : []), ...(bal ? ['projections'] : [])]); }
  if (debtEv && !debtEv.complete) { const w = debtEv.waitingDocuments, u = debtEv.unlinkedPayments; const parts = [w.length ? `${w.length} card or loan statement${w.length === 1 ? ' is' : 's are'} waiting to be filed` : null, u.count ? `${u.count} payment${u.count === 1 ? '' : 's'} to ${u.payees.length === 1 ? 'a lender' : u.payees.length + ' lenders'} (${u.payees.slice(0, 3).map(p => p.label).join('; ')}) match no debt on file` : null].filter(Boolean);
    add('DEBTS_INCOMPLETE', 'warning', `Your documents show cards or loans that are not on file: ${parts.join(', and ')}. Their balances and minimum payments are unknown - not $0 - so monthly obligations, margins, payoff dates and debt scores are not shown until they are added.`, w.length ? { go: 'docs', label: 'File the waiting statements' } : { go: 'debtX', label: 'Add these debts' }, ['freeToSpend', 'margins', 'projections', 'recommendations']); }
  if (openConflicts) add('CONFLICTS', 'warning', `${openConflicts} document value${openConflicts === 1 ? '' : 's'} disagree with what is on file. Results that use them are limited until resolved.`, { go: 'conflicts', label: 'Resolve conflicts' }, ['recommendations']);
  const suspend = {}; for (const k of ALL) { const by = issues.filter(i => i.suspends.includes(k)); suspend[k] = by.length ? by.map(i => i.code) : null; }
  const level = issues.some(i => i.level === 'critical') ? 'critical' : issues.some(i => i.level === 'warning') ? 'limited' : 'ok';
  return { level, issues, suspend, debtEvidence: debtEv, freshness: FRESHNESS, billsState: OBL.state({ billCount, noBills, proposals }), proposals: proposals.length, newestCashDate: newest, ageDays: age, staleAfterDays: STALE_DAYS, lastKnownCash: lastKnown == null ? null : Math.round(lastKnown * 100) / 100, overdrawn: over.map(b => ({ id: b.id, name: b.name, amount: Math.round(-b.balance * 100) / 100, date: b.balanceDate || null })), asOf: today,
    note: level === 'ok' ? 'Your records pass the integrity checks.' : 'Some advice is held back until these are resolved. Nothing was deleted or changed.' };
}

// gather the inputs for one person
function forUser(db, uid, today) {
  const accounts = db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid); const statements = db.prepare('SELECT account_id, period_start, period_end, closing, format FROM statements WHERE user_id=?').all(uid);
  const txAgg = {}; for (const r of db.prepare("SELECT account_id, count(*) n, max(date) latest, sum(CASE WHEN category='Income' AND amount>0 THEN 1 ELSE 0 END) inc FROM transactions WHERE user_id=? GROUP BY account_id").all(uid)) txAgg[r.account_id] = { count: r.n, latest: r.latest, incomeDeposits: r.inc };
  const debts = db.prepare('SELECT id, name, balance, min_payment, prov_balance FROM debts WHERE user_id=?').all(uid);
  const billCount = db.prepare('SELECT count(*) n FROM bills WHERE user_id=?').get(uid).n;
  const nb = db.prepare("SELECT value FROM facts WHERE user_id=? AND key='no_bills' ORDER BY updated DESC LIMIT 1").get(uid); const noBills = !!(nb && nb.value === 'confirmed');
  const debtAges = db.prepare('SELECT name, balance_date FROM debts WHERE user_id=? AND balance IS NOT NULL AND balance > 0 AND balance_date IS NOT NULL').all(uid);
  let openConflicts = 0; try { openConflicts = db.prepare("SELECT count(*) n FROM conflicts WHERE user_id=? AND status='open'").get(uid).n; } catch {}
  const balances = AC.balances(accounts, db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid));
  // regular payments in your statements that are not on file (own-account transfers and debt-linked rows left out)
  let proposals = []; try { const txs = db.prepare("SELECT id, account_id, date, amount, description, category, pair_id, xfer, debt_id FROM transactions WHERE user_id=? AND coalesce(xfer,'') NOT IN ('auto','yes','maybe','mark') AND amount < 0").all(uid);
    const dis = (db.prepare("SELECT value FROM profile WHERE user_id=? AND key='obligations_dismissed'").get(uid) || {}).value || ''; proposals = OBL.detect({ txs, accounts, bills: db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid), debts: db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid), dismissed: String(dis).split('|').filter(Boolean) }); } catch (e) { proposals = []; }
  /* payments that match a bill only by amount and date, still unanswered: on the cash-account rows the money picture uses */
  let possibleBills = []; try { const cashIds = new Set(accounts.filter(a => a.active !== 0 && AC.CASH_TYPES.includes(a.type || 'checking')).map(a => a.id));
    const own = t => t.pair_id && ['auto', 'yes', 'mark'].includes(t.xfer) || ['yes', 'maybe', 'mark'].includes(t.xfer);
    const rows = db.prepare('SELECT id, account_id, date, amount, description, category, pair_id, xfer, debt_id FROM transactions WHERE user_id=? ORDER BY date').all(uid).filter(t => cashIds.has(t.account_id) && !own(t) && !t.debt_id);
    const lr = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='bill_links' ORDER BY rowid DESC LIMIT 1").get(uid);
    possibleBills = BMATCH.unanswered({ bills: db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid), rows, links: BMATCH.readLinks(lr && lr.value) }); } catch {}
  let debtEv = null; try { const fullDebts = db.prepare('SELECT id, name FROM debts WHERE user_id=?').all(uid);
    const r = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='doc_outcomes'").get(uid); let outcomes = {}; try { outcomes = r ? JSON.parse(r.value) || {} : {}; } catch {}
    const existing = new Set(db.prepare('SELECT id FROM documents WHERE user_id=?').all(uid).map(x => x.id)); const used = new Set([...db.prepare('SELECT DISTINCT doc_id FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').all(uid), ...db.prepare('SELECT DISTINCT doc_id FROM statements WHERE user_id=? AND doc_id IS NOT NULL').all(uid), ...db.prepare('SELECT DISTINCT source_doc AS doc_id FROM debts WHERE user_id=? AND source_doc IS NOT NULL').all(uid)].map(x => x.doc_id));
    const waitingDocs = Object.entries(outcomes).filter(([id, o]) => o && ['card_statement', 'loan_statement'].includes(o.kind) && existing.has(Number(id)) && !used.has(Number(id)) && !['filed', 'set aside', 'reviewed'].includes(o.status)).map(([id, o]) => ({ docId: Number(id), what: o.what || o.kind }));
    const cashIds = new Set(accounts.filter(a => a.active !== 0 && AC.CASH_TYPES.includes(a.type || 'checking')).map(a => a.id));
    const cashRows = db.prepare("SELECT id, account_id, amount, description, category, debt_id FROM transactions WHERE user_id=? AND amount < 0 AND coalesce(xfer,'') NOT IN ('auto','yes','maybe','mark')").all(uid).filter(t => cashIds.has(t.account_id));
    debtEv = debtEvidence({ debts: fullDebts, waitingDocs, cashRows }); } catch (e) { debtEv = null; }
  return check({ today, accounts, statements, txAgg, debts, billCount, noBills, openConflicts, balances, debtAges, proposals, possibleBills, debtEv });
}
module.exports = { check, forUser, debtEvidence, STALE_DAYS, FRESHNESS };
