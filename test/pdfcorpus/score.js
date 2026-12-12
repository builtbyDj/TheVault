'use strict';
// Scores what the readers make of each document's text against the values used to draw it (shared by run.js and the test suite).
const ST = require('../../src/statement'); const X = require('../../src/extract');
const r2 = n => Math.round(n * 100) / 100; const flat = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v.value : v]));
// multiset comparison of (date, amount)
function matchTx(exp, got) { const key = t => `${t.date}|${r2(t.amount).toFixed(2)}`; const pool = new Map(); for (const t of got) pool.set(key(t), (pool.get(key(t)) || 0) + 1);
  let hit = 0; const missing = []; for (const t of exp) { const k = key(t); if (pool.get(k)) { pool.set(k, pool.get(k) - 1); hit++; } else missing.push(k); } const extra = []; for (const [k, n] of pool) for (let i = 0; i < n; i++) extra.push(k); return { hit, missing, extra }; }
async function score(docs) {
  const rows = [];
  for (const d of docs) { const e = d.expected; const r = { doc: d.name, expectKind: e.kind, textChars: (d.text || '').trim().length };
    if (!r.textChars) { r.verdict = e.kind === 'no-text' ? 'pass (no text; must be reported as unreadable)' : 'FAIL: no text'; rows.push(r); continue; }
    const st = ST.readStatement(d.text, { name: d.name, layout: d.layout }); const id = st.identity || {};
    r.kind = id.kind; r.institution = id.institution; r.last4 = id.last4;
    const checks = [];
    const ok = (label, good, got, want) => checks.push({ label, good: !!good, got, want });
    if (e.kind === 'not-filed') { ok('not read as an account statement', !['bank_statement', 'card_statement', 'wallet_statement'].includes(id.kind) || !st.transactions.length, id.kind, 'no account rows'); }
    else if (e.kind === 'multi-account') { ok('accounts not merged', !(st.transactions.length && st.reconciles === true) && (!st.transactions.length || (id.accounts || []).length > 1), `${st.transactions.length} rows, reconciles ${st.reconciles}, accounts ${JSON.stringify(id.accounts || null)}`, 'no single merged account'); ok('both accounts seen', (id.accounts || []).length === e.accounts, (id.accounts || []).length, e.accounts); }
    else if (e.kind === 'unknown') { ok('kind', id.kind === 'unknown' || !st.transactions.length, id.kind, 'unknown / nothing read'); ok('no rows', !st.transactions.length, st.transactions.length, 0); }
    else if (e.kind === 'loan') { const IN = require('../../src/intake'); const RDR = require('../../src/readers'); const dt = IN.classifyDoc(d.text, d.name); ok('kind', dt.type === 'auto_loan', dt.type, 'auto_loan'); const rd = RDR.read(dt.type, d.text) || {}; const f = flat(rd.fields);
      ok('loan: balance', Number(f.balance) === e.loan.balance, f.balance, e.loan.balance); ok('loan: APR', Number(f.apr) === e.loan.apr, f.apr, e.loan.apr); ok('loan: payment', Number(f.payment) === e.loan.payment, f.payment, e.loan.payment); ok('loan: payments remaining', Number(f.remaining_months) === e.loan.remaining, f.remaining_months, e.loan.remaining); }
    else if (e.kind === 'paystub') { ok('kind', id.kind === 'paystub', id.kind, 'paystub'); const ex = await X.extractDocument(d.text, {}); const f = flat(ex.fields); ok('net pay', Number(f.net_pay) === e.paystub.net, f.net_pay, e.paystub.net); ok('gross pay', Number(f.gross_pay) === e.paystub.gross, f.gross_pay, e.paystub.gross); ok('pay date', f.pay_date === e.paystub.payDate, f.pay_date, e.paystub.payDate); }
    else { ok('kind', (e.kinds || [e.kind]).includes(id.kind), id.kind, e.kinds ? e.kinds.join(' or ') : e.kind); if (e.period) ok('period', !!st.period && st.period.start === e.period.start && st.period.end === e.period.end, st.period, e.period); ok('institution', String(id.institution || '').toLowerCase() === String(e.institution || '').toLowerCase(), id.institution, e.institution); ok('last four', (id.last4 || null) === (e.last4 || null), id.last4, e.last4);
      ok('opening balance', st.beginning != null && r2(st.beginning) === r2(e.beginning), st.beginning, e.beginning); ok('closing balance', st.ending != null && r2(st.ending) === r2(e.ending), st.ending, e.ending);
      const m = matchTx(e.txs, st.transactions || []); ok('transactions', m.hit === e.txs.length && !m.extra.length, `${m.hit}/${e.txs.length} matched, ${m.extra.length} extra`, `${e.txs.length}/${e.txs.length}`); r.missing = m.missing.slice(0, 6); r.extra = m.extra.slice(0, 6);
      ok('reconciles', st.reconciles === true, st.reconciles, true);
      if (e.card) { const ex = await X.extractDocument(d.text, {}); const f = flat(ex.fields); ok('card: new balance', Number(f.balance) === e.card.newBalance, f.balance, e.card.newBalance); ok('card: minimum', Number(f.min_payment) === e.card.minPayment, f.min_payment, e.card.minPayment); ok('card: APR', Number(f.apr) === e.card.apr, f.apr, e.card.apr); ok('card: limit', Number(f.card_limit) === e.card.limit, f.card_limit, e.card.limit); ok('card: due date', f.payment_due_date === e.card.dueDate, f.payment_due_date, e.card.dueDate); } }
    r.checks = checks; r.passed = checks.filter(c => c.good).length; r.total = checks.length; r.verdict = r.passed === r.total ? 'pass' : `FAIL ${r.total - r.passed} of ${r.total}`; rows.push(r); }
  return rows;
}
module.exports = { score, matchTx };
