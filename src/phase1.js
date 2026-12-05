'use strict';
// Phase 1 routes and helpers: versioned snapshot ID, dated cash forecast, safe-to-spend, affordability, recovery triage,
// cooling-off list, manual entries (matched to later imports), pending holds, and verified vs self-reported progress.
// Every number comes from src/forecast.js and the existing engines; this file only gathers the inputs.
const crypto = require('node:crypto');
const F = require('./forecast'); const IN = require('./intake'); const INT = require('./integrity');

function makePhase1(x) {
  const { db, json, body, compute, paydayBuild, accountsOf, isCash, ownAccount, todayStr, arrearsOf, xCtx, TR, AC, PD, E, D } = x;
  const P = (uid, k) => (db.prepare('SELECT value FROM profile WHERE user_id=? AND key=?').get(uid, k) || {}).value;

  // P1-01: a stable ID for the exact data a result was computed from
  function snapshotId(uid) {
    const q = (sql, ...a) => db.prepare(sql).all(uid, ...a);
    const parts = [q('SELECT count(*) n, coalesce(max(id),0) m, round(coalesce(sum(amount),0),2) s FROM transactions WHERE user_id=?'), q('SELECT * FROM bills WHERE user_id=? ORDER BY id'), q('SELECT * FROM debts WHERE user_id=? ORDER BY id'),
      q('SELECT * FROM accounts WHERE user_id=? ORDER BY id'), q("SELECT key,value FROM profile WHERE user_id=? AND key NOT LIKE 'disc_%' ORDER BY key"), q('SELECT id,closing,period_end FROM statements WHERE user_id=? ORDER BY id'),
      q('SELECT id,amount FROM holds WHERE user_id=? ORDER BY id'), q('SELECT id,status,paid_amount FROM plan_actions WHERE user_id=? ORDER BY id'), q('SELECT id,target,saved FROM goals WHERE user_id=? ORDER BY id')];
    return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12);
  }

  function cashAccounts(uid, st) {
    const acc = AC.balances(accountsOf(uid), db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), st.debts).filter(a => isCash(a) && a.active !== 0 && !a.alias_of);
    return acc.map(a => ({ ...a, cash: true }));
  }

  // Everything that will move money in or out of each account, with its source and confidence.
  function buildInputs(uid, days, opts = {}) {
    const st = compute(db, uid); const today = todayStr(); const end = F.addDays(today, days); const accts = cashAccounts(uid, st);
    const dep = Number(P(uid, 'deposit_account_id')) || (accts[0] && accts[0].id); const spend = Number(P(uid, 'spending_account_id')) || dep;
    const has = id => accts.some(a => a.id === id); const acctFor = id => (id && has(id) ? id : spend);
    const from = accts.reduce((m, a) => (a.balanceDate && a.balanceDate < m ? a.balanceDate : m), today);
    const events = []; const push = e => { if (e.date >= from && e.date <= end && Math.abs(e.amount) >= 0.005) events.push(e); };
    // income: the paychecks the payday engine knows about
    /* the schedule on file, or the one Payday reads from your deposits (F-72): both engines count the same paychecks */
    const pi = st.picture && st.picture.income; const sched = P(uid, 'pay_schedule') || (pi && pi.frequency && pi.perPaycheck && pi.nextPayday ? pi.frequency : null);
    if (sched && dep) {
      const pd = paydayBuild(uid, Math.min(30, Math.ceil(days / 7) + 4)); let splits = []; try { splits = JSON.parse(P(uid, 'pay_splits') || '[]'); } catch {}
      const depAcct = accts.find(a => a.id === dep);
      for (const pl of pd.plans || []) {
        if (!(pl.income > 0)) continue; const confirmed = pl.actual === true || !!pl.confirmed;
        const confidence = confirmed ? 'confirmed' : sched === 'irregular' ? 'uncertain' : 'scheduled';
        const afterBalance = depAcct && depAcct.balanceDate === pl.payDate && depAcct.balance_includes_pay === 'no';
        let rest = F.C(pl.income);
        for (const s of splits) { const to = Number(s.to), amt = F.C(s.amount); if (has(to) && amt > 0 && amt <= rest) { push({ date: pl.payDate, accountId: to, amount: F.D(amt), kind: 'income', name: 'Paycheck (split)', confidence, source: 'pay schedule', afterBalance }); rest -= amt; } }
        push({ date: pl.payDate, accountId: dep, amount: F.D(rest), kind: 'income', name: 'Paycheck', confidence, source: confirmed ? 'paycheck you confirmed' : 'pay schedule', afterBalance });
      }
    }
    // a second job's paychecks (P2-12): counted when its schedule, amount and next date are entered
    { const f2 = P(uid, 'pay2_schedule'), a2 = Number(P(uid, 'pay2_amount')), n2 = P(uid, 'pay2_next'), acct2 = Number(P(uid, 'pay2_account_id')) || dep; const step = { weekly: 7, biweekly: 14 }[f2];
      if (a2 > 0 && n2 && (step || f2 === 'monthly')) { let d2 = n2; for (let k = 0; d2 <= end && k < 60; k++) { push({ date: d2, accountId: acct2, amount: a2, kind: 'income', name: 'Second job paycheck', confidence: 'scheduled', source: 'second pay schedule' }); d2 = step ? F.addDays(d2, step) : (() => { const t = new Date(d2 + 'T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + 1); return t.toISOString().slice(0, 10); })(); } } }
    // bills, on their real schedules
    for (const b of st.bills.filter(b => !b.cancelled && b.amount > 0)) {
      const f = b.frequency || 'monthly'; const base = { accountId: acctFor(b.paid_from_account_id), amount: -b.amount, kind: 'bill', name: b.name, confidence: 'scheduled', source: 'your bills' };
      if (['monthly', 'semimonthly', 'weekly', 'biweekly'].includes(f)) for (const o of PD.occurrences([{ name: b.name, amount: b.amount, dueDay: b.due_day, dueDay2: b.due_day2, freq: f, anchor: b.due_date }], from, F.addDays(end, 1))) push({ ...base, date: o.due });
      else { let d = PD.nextDue({ frequency: f, dueMonth: b.due_month, dueDay: b.due_day, dueDate: b.due_date }, from); for (let k = 0; d && d <= end && k < 12; k++) { push({ ...base, date: d }); if (f === 'once') break; d = PD.nextDue({ frequency: f, dueMonth: b.due_month, dueDay: b.due_day, dueDate: b.due_date }, F.addDays(d, 1)); } }
    }
    // contractual debt minimums
    for (const d of st.debts.filter(d => d.min_payment > 0 && d.due_day && (d.balance || 0) > 0 && !(opts.excludeDebts || []).includes(d.id)))
      for (const o of PD.occurrences([{ name: d.name, amount: d.min_payment, dueDay: d.due_day, freq: 'monthly' }], from, F.addDays(end, 1))) push({ date: o.due, accountId: acctFor(d.paid_from_account_id), amount: -d.min_payment, kind: 'min', name: d.name + ' minimum', confidence: 'scheduled', source: 'your debts' });
    // anything already past due
    for (const a of arrearsOf(uid)) push({ date: today, accountId: spend, amount: -a.amount, kind: 'arrears', name: 'Past due: ' + a.name, confidence: 'scheduled', source: 'approved plan' });
    // cash you recorded by hand after an account's balance date
    for (const t of db.prepare("SELECT * FROM transactions WHERE user_id=? AND source='manual'").all(uid)) { const a = accts.find(z => z.id === t.account_id); if (a && (!a.balanceDate || t.date > a.balanceDate)) push({ date: t.date, accountId: a.id, amount: t.amount, kind: 'manual', name: t.description, confidence: 'confirmed', source: 'entered by you' }); }
    const holds = db.prepare('SELECT * FROM holds WHERE user_id=?').all(uid).filter(h => has(h.account_id)).map(h => ({ accountId: h.account_id, amount: h.amount, date: h.date, description: h.description }));
    const reserve = Number(P(uid, 'cash_cushion') || 0);
    return { st, today, accts, events, holds, reserve, dep, spend, days };
  }

  function run(uid, days = 30, extra = [], opts = {}) {
    const inp = buildInputs(uid, days, opts); const gate0 = F.dataGate(inp.accts, inp.today);
    // integrity (re-engineering Phase 0): records that contradict themselves, or are too old, never produce a "safe to spend"
    const integ = INT.forUser(db, uid, inp.today); const held = integ.issues.filter(i => i.suspends.includes('safeToSpend'));
    const gate = held.length ? { ...gate0, level: 'blocked', notes: [...held.map(i => i.text), ...gate0.notes], integrity: integ.level } : { ...gate0, integrity: integ.level };
    const fc = F.project({ today: inp.today, days, accounts: inp.accts, events: [...inp.events, ...extra], holds: inp.holds });
    const safe = F.safeToSpend(fc, { reserve: inp.reserve, gate });
    const perAccount = fc.accounts.map(a => ({ id: a.id, name: a.name, ...F.safeToSpend(fc, { reserve: 0, accountId: a.id, gate }) }));
    return { inp, gate, fc, safe, perAccount };
  }
  const rerunner = (uid, days) => extra => { const r = run(uid, days, extra); const low = r.fc.accounts.find(a => a.min.balance < (extra.some(e => e.accountId === a.id) ? 0 : -Infinity)); const comb = r.fc.minCombined.balance < r.inp.reserve;
    return { status: r.safe.status, amount: r.safe.amount, lowBelowReserve: comb || !!low, shortAccount: low ? low.name : 'your accounts', shortDate: low ? low.min.date : r.fc.minCombined.date }; };

  function forecastView(uid, days) {
    const r = run(uid, days); const { fc, gate, safe } = r;
    return { snapshotId: snapshotId(uid), today: fc.today, through: fc.end, gate, safeToSpend: safe, perAccount: r.perAccount, reserve: r.inp.reserve,
      accounts: fc.accounts, firstShortage: fc.firstShortage, lowest: fc.minCombined, endBalance: fc.endCombined,
      events: fc.events.map(e => ({ date: e.date, account: (r.inp.accts.find(a => a.id === e.accountId) || {}).name, name: e.name, amount: e.amount, kind: e.kind, confidence: e.confidence, source: e.source })),
      notCounted: fc.skipped.filter(e => e.why !== 'already in the balance').map(e => ({ date: e.date, name: e.name, amount: e.amount, why: e.why })),
      series: fc.series.combined,
      note: 'Projected from your latest balances, bills, minimums and scheduled paychecks. Money you expect but cannot count on is not included. This is a forecast, not a promise.' };
  }

  function recovery(uid) {
    const r = run(uid, 30); const { fc, inp } = r;
    const negative = fc.accounts.filter(a => a.start < 0 || a.min.balance < 0);
    const nextPay = inp.events.find(e => e.kind === 'income' && e.date > inp.today && e.confidence !== 'uncertain');
    const until = nextPay ? (F.addDays(nextPay.date, 0) > F.addDays(inp.today, 14) ? nextPay.date : F.addDays(inp.today, 14)) : F.addDays(inp.today, 14);
    const due = fc.events.filter(e => e.amount < 0 && ['bill', 'min', 'arrears'].includes(e.kind) && e.date <= until).map(e => ({ name: e.name, amount: -e.amount, due: e.date, kind: e.kind }));
    const available = F.D(Math.max(0, fc.accounts.reduce((s, a) => s + F.C(a.start), 0)));
    const t = F.triage({ obligations: due, available });
    const active = !!fc.firstShortage || negative.length > 0 || t.uncovered.length > 0;
    const steps = [];
    if (t.uncovered.length) steps.push(`Before ${until}, ${F.money(t.shortTotal)} of what is due cannot be covered from the ${F.money(available)} in your accounts. Pay in the order shown - housing, utilities, food and getting to work first, then minimum payments.`);
    if (t.uncovered.some(o => o.kind === 'min')) steps.push('Call each lender before the due date: ask for a hardship plan, a lower payment for a few months or a new due date. A letter template is under Debt > Letters.');
    if (t.uncovered.some(o => o.kind === 'bill')) steps.push('Call each biller before the due date and ask for a payment arrangement or extension. Most utilities have assistance programs.');
    if (active) steps.push('Pause anything optional until this is covered: extra debt payments, savings goals and new purchases. Minimum payments and essentials stay.');
    if (active) steps.push('Dial 211 (or visit 211.org) for local help with rent, utilities and food.');
    return { snapshotId: snapshotId(uid), active, through: until, available, gate: r.gate, firstShortage: fc.firstShortage, triage: t, overdraft: negative.map(a => F.overdraftExit(fc, a.id)), steps,
      note: active ? 'You are not alone in this, and it can be fixed one step at a time. These steps protect your home, your income and your credit first.' : 'Nothing is short in the next 30 days on the numbers I have.' };
  }

  // P1-14: pending rows from a CSV are holds for that account; a later posted row with the same amount clears its hold
  function storeHolds(uid, acct, rows) {
    if (!acct) return 0; db.prepare("DELETE FROM holds WHERE user_id=? AND account_id=? AND source='csv'").run(uid, acct); let n = 0;
    for (const h of rows || []) { if (!(Number.isFinite(h.amount) && h.amount !== 0)) continue; db.prepare('INSERT INTO holds(user_id,account_id,date,description,amount,source,created) VALUES(?,?,?,?,?,?,?)').run(uid, acct, h.date, String(h.description).slice(0, 120), h.amount, 'csv', new Date().toISOString()); n++; }
    return n;
  }
  function clearPostedHolds(uid, acct) {
    let n = 0; for (const h of db.prepare('SELECT * FROM holds WHERE user_id=? AND account_id=?').all(uid, acct)) {
      const t = db.prepare("SELECT id FROM transactions WHERE user_id=? AND account_id=? AND abs(amount - ?) < 0.005 AND date BETWEEN ? AND ? AND coalesce(source,'') <> 'manual'").get(uid, acct, h.amount, F.addDays(h.date, -2), F.addDays(h.date, 10));
      if (t) { db.prepare('DELETE FROM holds WHERE id=?').run(h.id); n++; } }
    return n;
  }
  // P1-06: an imported row replaces the matching manual entry (same account and amount, within 4 days): counted once
  function matchManual(uid, acct, row) {
    const m = db.prepare("SELECT * FROM transactions WHERE user_id=? AND account_id=? AND source='manual' AND abs(amount - ?) < 0.005 AND date BETWEEN ? AND ? ORDER BY abs(julianday(date) - julianday(?)) LIMIT 1").get(uid, acct, row.amount, F.addDays(row.date, -4), F.addDays(row.date, 4), row.date);
    if (!m) return null; db.prepare('DELETE FROM transactions WHERE id=?').run(m.id); D.audit(db, uid, 'manual_matched', `${m.id} -> ${row.description}`); return m.id;
  }

  // P1-11: apply one value with the date it was true. If newer information is already on file and it differs, nothing is
  // overwritten: a conflict is recorded and the person chooses. entity 'debt' (column of debts) or 'profile' (profile key).
  const FIELD_LABEL = { balance: 'balance', apr: 'APR', min_payment: 'minimum payment', card_limit: 'credit limit', due_day: 'due day', annual_fee: 'annual fee', promo_apr: 'promo APR', promo_ends: 'promo end', closing_day: 'closing day', paycheck_amount: 'take-home pay', pay_schedule: 'pay schedule' };
  function logField(uid, entity, id, field, value, asOf, source) { db.prepare('INSERT INTO field_log(user_id,entity,entity_id,field,value,as_of,source,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, entity, id, field, value == null ? null : String(value), asOf, source, new Date().toISOString()); }
  function applyField(uid, entity, id, field, value, asOf, source, label) {
    if (value == null || value === '') return 'skipped';
    const last = db.prepare('SELECT * FROM field_log WHERE user_id=? AND entity=? AND entity_id=? AND field=? ORDER BY as_of DESC, id DESC LIMIT 1').get(uid, entity, id, field);
    const cur = entity === 'debt' ? (db.prepare(`SELECT ${field} AS v FROM debts WHERE id=? AND user_id=?`).get(id, uid) || {}).v : P(uid, field);
    const same = cur != null && String(cur) === String(value);
    if (!same && last && asOf && last.as_of && asOf < last.as_of && cur != null) {
      if (!db.prepare("SELECT 1 FROM conflicts WHERE user_id=? AND entity=? AND entity_id=? AND field=? AND doc_value=? AND status='open'").get(uid, entity, id, field, String(value)))
        db.prepare('INSERT INTO conflicts(user_id,entity,entity_id,label,field,current_value,current_as_of,current_source,doc_value,doc_as_of,doc_source,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, entity, id, label || null, field, String(cur), last.as_of, last.source, String(value), asOf, source, new Date().toISOString());
      return 'conflict';
    }
    if (!same) { if (entity === 'debt') db.prepare(`UPDATE debts SET ${field}=? WHERE id=? AND user_id=?`).run(value, id, uid); else db.prepare("INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,'verified',?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value, provenance='verified', source=excluded.source, updated=excluded.updated").run(uid, field, String(value), source, new Date().toISOString()); }
    logField(uid, entity, id, field, value, asOf, source); return same ? 'same' : 'applied';
  }
  const conflictText = c => `${c.label ? c.label + ': ' : ''}${c.doc_source || 'a document'} dated ${c.doc_as_of} says the ${FIELD_LABEL[c.field] || c.field} is ${c.doc_value}, but ${c.current_source || 'you'} said ${c.current_value} on ${c.current_as_of}. Which is right?`;

  // P1-09: one prioritized list of what needs attention, each item with its evidence and where to act
  function actions(uid) {
    const r = run(uid, 30); const { fc, inp } = r; const out = []; const tdy = inp.today; const soon = F.addDays(tdy, 14);
    if (r.gate.level !== 'ok') out.push({ rank: 1, kind: 'data', title: r.gate.level === 'blocked' ? 'Add a current balance' : 'Update your balances', detail: r.gate.notes.join(' '), go: 'accts' });
    if (fc.firstShortage) out.push({ rank: 0, kind: 'shortage', title: `${fc.firstShortage.account} runs short on ${fc.firstShortage.date}`, detail: `${F.money(fc.firstShortage.amount)} short because of ${fc.firstShortage.cause}. See the recovery steps.`, due: fc.firstShortage.date, go: 'recovery' });
    for (const e of fc.events.filter(e => e.amount < 0 && ['bill', 'min', 'arrears'].includes(e.kind) && e.date <= soon)) {
      const after = (fc.series[e.accountId] || []).find(p => p.date === e.date && p.event === e.name); const covered = after ? after.balance >= 0 : null;
      out.push({ rank: e.kind === 'arrears' ? 0 : covered === false ? 1 : 2, kind: e.kind, title: `${e.name} ${F.money(-e.amount)} due ${e.date}`, detail: covered === false ? 'Not covered by the balance projected for that day.' : covered ? 'Covered by your projected balance.' : '', due: e.date, go: 'payday' }); }
    const q = db.prepare("SELECT count(*) n FROM conflicts WHERE user_id=? AND status='open'").get(uid).n; if (q) out.push({ rank: 2, kind: 'conflict', title: `${q} document${q === 1 ? ' disagrees' : 's disagree'} with what you entered`, detail: 'Choose which number is right.', go: 'intake' });
    for (const d of db.prepare('SELECT * FROM deadlines WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date').all(uid, tdy, F.addDays(tdy, 30))) out.push({ rank: 3, kind: 'deadline', title: `${d.name} on ${d.date}`, detail: d.kind || '', due: d.date, go: 'insights' });
    for (const w of db.prepare("SELECT * FROM wishlist WHERE user_id=? AND status='waiting' AND decide_after<=?").all(uid, tdy)) out.push({ rank: 4, kind: 'wishlist', title: `Decide on ${w.name} (${F.money(w.amount)})`, detail: 'Your waiting period is over - check it against your plan.', go: 'afford' });
    for (const h of db.prepare('SELECT * FROM holds WHERE user_id=?').all(uid)) out.push({ rank: 4, kind: 'hold', title: `Pending: ${h.description} ${F.money(Math.abs(h.amount))}`, detail: 'Counted against your cash until it posts.', go: 'cash' });
    return out.sort((a, b) => a.rank - b.rank || String(a.due || '9').localeCompare(String(b.due || '9')));
  }
  // P1-18: where each paycheck goes (by group), and the budget / set-aside sheets as CSV
  const GROUP = { bill: 'Bills', sinking: 'Set-asides for yearly and one-time bills', arrears: 'Past due', min: 'Debt minimums', extra_debt: 'Extra toward debt', essential: 'Essentials (groceries, gas...)', emergency: 'Emergency fund', goal: 'Goals', giving: 'Giving', sub_savings: 'Subscription savings', buffer: 'Cash buffer', personal: 'Personal spending' };
  function moneyFlow(uid) {
    const pd = paydayBuild(uid, 6); const pl = (pd.plans || []).find(p => p.payDate >= todayStr()) || (pd.plans || [])[0]; if (!pl) return { plan: null, missing: pd.missing || [] };
    const g = {}; for (const l of pl.lines.filter(l => l.amount > 0)) { const k = GROUP[l.kind] || 'Other'; g[k] = F.D(F.C(g[k] || 0) + F.C(l.amount)); }
    const groups = Object.entries(g).map(([name, amount]) => ({ name, amount, pct: pl.income ? Math.round((amount / pl.income) * 1000) / 10 : 0 })).sort((a, b) => b.amount - a.amount);
    if (pl.unallocated > 0.005) groups.push({ name: 'Not assigned yet', amount: pl.unallocated, pct: Math.round((pl.unallocated / pl.income) * 1000) / 10 });
    return { payDate: pl.payDate, income: pl.income, groups, total: F.D(groups.reduce((s, x) => s + F.C(x.amount), 0)), status: pl.status };
  }
  function budgetCsv(uid) {
    const pd = paydayBuild(uid, 6); const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Paycheck date', 'Group', 'Line', 'Amount', 'Due date']];
    for (const pl of pd.plans || []) { for (const l of pl.lines.filter(l => l.amount > 0)) rows.push([pl.payDate, GROUP[l.kind] || l.kind, l.name, l.amount.toFixed(2), l.due || '']); rows.push([pl.payDate, 'Total', 'Take-home', pl.income.toFixed(2), '']); }
    const sink = {}; for (const pl of pd.plans || []) for (const l of pl.lines.filter(l => l.kind === 'sinking')) (sink[l.bill || l.name] = sink[l.bill || l.name] || []).push([pl.payDate, l.amount, l.due]);
    rows.push([], ['Set-aside sheet', 'Paycheck date', 'Amount', 'For bill due']); for (const [name, xs] of Object.entries(sink)) { let tot = 0; for (const [d, a, due] of xs) { tot += F.C(a); rows.push([name, d, a.toFixed(2), due || '']); } rows.push([name, 'Total set aside in these paychecks', F.D(tot).toFixed(2), '']); }
    return rows.map(r => r.map(esc).join(',')).join('\n') + '\n';
  }

  async function handle(uid, p, m, url, req, res) {
    if (p === '/api/actions' && m === 'GET') return json(res, 200, { snapshotId: snapshotId(uid), actions: actions(uid) });
    if (p === '/api/moneyflow' && m === 'GET') return json(res, 200, moneyFlow(uid));
    if (p === '/api/export/budget' && m === 'GET') return json(res, 200, { filename: `vault-budget-${todayStr()}.csv`, csv: budgetCsv(uid) });
    if (p === '/api/conflicts' && m === 'GET') return json(res, 200, db.prepare("SELECT * FROM conflicts WHERE user_id=? AND status='open' ORDER BY id").all(uid).map(c => ({ id: c.id, text: conflictText(c), field: c.field, current: c.current_value, document: c.doc_value })));
    { const cm = p.match(/^\/api\/conflicts\/(\d+)$/); if (cm && m === 'POST') { const c = db.prepare("SELECT * FROM conflicts WHERE id=? AND user_id=? AND status='open'").get(Number(cm[1]), uid); if (!c) return json(res, 404, { error: 'Not found.' }); const b = await body(req);
      if (!['document', 'keep'].includes(b.use)) return json(res, 400, { error: 'Choose the document or keep what you have.' });
      if (b.use === 'document') { if (c.entity === 'debt') db.prepare(`UPDATE debts SET ${c.field}=? WHERE id=? AND user_id=?`).run(isNaN(Number(c.doc_value)) ? c.doc_value : Number(c.doc_value), c.entity_id, uid); else db.prepare("UPDATE profile SET value=?, provenance='verified', updated=? WHERE user_id=? AND key=?").run(c.doc_value, new Date().toISOString(), uid, c.field); logField(uid, c.entity, c.entity_id, c.field, c.doc_value, new Date().toISOString().slice(0, 10), 'you chose the document'); }
      db.prepare("UPDATE conflicts SET status=?, resolved=? WHERE id=?").run(b.use === 'document' ? 'used_document' : 'kept', new Date().toISOString(), c.id); return json(res, 200, { ok: true }); } }
    // P1-10 / P1-12 / P1-13: document type, data confidence and the spending analyses
    if (p === '/api/intake/classify' && m === 'POST') { const b = await body(req); const c = IN.classifyDoc(String(b.text || '').slice(0, 200000), b.name); const route = IN.routeFor(c.type);
      return json(res, 200, { ...c, route, readerPhase: IN.READER_PHASE[c.type] || null, next: route === 'import' ? 'Review its transactions in Add a month.' : route === 'extract' ? 'Review the numbers it found, then confirm.' : route === 'store' ? `Recognized as a ${c.label.toLowerCase()}. Reading this kind of document is part of Phase 2; until then type its key numbers (Plan tab). The file itself can be kept encrypted.` : 'I could not tell what this is. Nothing was guessed - type the numbers or try a clearer copy.' }); }
    if (p === '/api/intake/status' && m === 'GET') { const st = compute(db, uid); return json(res, 200, IN.coverage({ today: todayStr(), accounts: accountsOf(uid), statements: db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), txs: db.prepare('SELECT account_id,date FROM transactions WHERE user_id=?').all(uid), debts: st.debts, profile: st.profile })); }
    if (p === '/api/intake/analyses' && m === 'GET') { const st = compute(db, uid); const ess = Object.entries(st.categoryMonthlyAvg).filter(([k]) => ['Groceries', 'Gas', 'Utilities', 'Housing', 'Phone/Internet', 'Insurance'].includes(k)).reduce((s, [, v]) => s + v, 0) + st.bills.reduce((s, b) => s + (b.frequency === 'monthly' || !b.frequency ? b.amount : 0), 0);
      return json(res, 200, IN.analyses({ today: todayStr(), txs: db.prepare('SELECT * FROM transactions WHERE user_id=?').all(uid), accounts: accountsOf(uid), statements: db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), bills: st.bills, debts: st.debts, incomeMonthly: st.income.monthly || 0, cashOnHand: st.cashOnHand, essentialsMonthly: st.picture ? Math.round((st.picture.obligations.billsMonthly + st.picture.spending.essentialsMonthly) * 100) / 100 : Math.round(ess * 100) / 100, monthsCovered: st.picture ? st.picture.monthsCovered : null })); } // re-engineering Phase 3: the picture's essentials and months, the same figures Financial DNA uses
    if (p === '/api/forecast' && m === 'GET') { const days = Math.max(7, Math.min(120, Number(url.searchParams.get('days')) || 30)); return json(res, 200, forecastView(uid, days)); }
    if (p === '/api/afford' && m === 'POST') {
      const b = await body(req); const amount = Number(b.amount); if (!(amount > 0) || amount > 1e7) return json(res, 400, { error: 'Enter the price.' });
      const method = ['cash', 'card', 'bnpl'].includes(b.method) ? b.method : 'cash'; const days = method === 'bnpl' ? 120 : 45; const r = run(uid, days);
      const safe = b.accountId ? (r.perAccount.find(a => a.id === Number(b.accountId)) || r.safe) : r.safe;
      let card = null; if (method === 'card') { const d = r.inp.st.debts.find(x => x.id === Number(b.debtId)); if (!d) return json(res, 400, { error: 'Choose which card.' }); const next = PD.occurrences([{ name: d.name, amount: 0, dueDay: d.due_day || 1, freq: 'monthly' }], F.addDays(r.inp.today, 1), F.addDays(r.inp.today, 62))[0];
        card = { name: d.name, limit: d.card_limit, balance: d.balance, apr: d.apr, dueDate: next ? next.due : null, payFrom: d.paid_from_account_id || r.inp.spend }; }
      const bnpl = method === 'bnpl' ? { installments: Number(b.installments) || 4, intervalDays: Number(b.intervalDays) || 14, fee: Number(b.fee) || 0, firstDate: /^\d{4}-\d{2}-\d{2}$/.test(b.firstDate || '') ? b.firstDate : r.inp.today, payFrom: Number(b.accountId) || r.inp.spend } : null;
      const out = F.afford({ fc: r.fc, safe, amount, method, reserve: r.inp.reserve, card, bnpl, rerun: rerunner(uid, days) });
      return json(res, out.error ? 400 : 200, { ...out, snapshotId: snapshotId(uid) });
    }
    if (p === '/api/recovery' && m === 'GET') return json(res, 200, recovery(uid));
    if (p === '/api/recovery/restart-budget' && m === 'POST') { // P1-07 budget recovery: start again from what the last 30 days actually looked like
      const since = F.addDays(todayStr(), -30); const rows = db.prepare("SELECT category, -sum(amount) AS s FROM transactions WHERE user_id=? AND amount<0 AND date>=? AND coalesce(xfer,'') NOT IN ('auto','yes','mark','maybe') AND debt_id IS NULL AND category NOT IN ('Savings transfer','Refund','Card payment','Debt payment','Car loan','Cash advance') GROUP BY category").all(uid, since);
      db.prepare('DELETE FROM budgets WHERE user_id=?').run(uid); for (const r of rows) if (r.s > 0) db.prepare('INSERT INTO budgets(user_id,category,amount) VALUES(?,?,?)').run(uid, r.category, Math.ceil(r.s / 5) * 5);
      D.audit(db, uid, 'budget_restart', String(rows.length)); return json(res, 200, { ok: true, categories: rows.length, note: rows.length ? 'Your budget now starts from what the last 30 days really cost. No catching up on old months - just this month, from here.' : 'No spending in the last 30 days to start from yet.' });
    }
    // P1-08 cooling-off list
    if (p === '/api/wishlist' && m === 'GET') {
      const rows = db.prepare('SELECT * FROM wishlist WHERE user_id=? ORDER BY id DESC').all(uid); const r = rows.some(w => w.status === 'waiting') ? run(uid, 45) : null; const tdy = todayStr();
      return json(res, 200, rows.map(w => ({ ...w, ready: w.status === 'waiting' && w.decide_after <= tdy, check: w.status === 'waiting' && r ? F.afford({ fc: r.fc, safe: r.safe, amount: w.amount, method: 'cash', reserve: r.inp.reserve }) : null })));
    }
    if (p === '/api/wishlist' && m === 'POST') { const b = await body(req); const name = String(b.name || '').trim().slice(0, 60), amount = Number(b.amount), wait = Math.max(1, Math.min(90, Number(b.waitDays) || 7));
      if (!name || !(amount > 0)) return json(res, 400, { error: 'Name the item and its price.' });
      const r = db.prepare("INSERT INTO wishlist(user_id,name,amount,method,created,decide_after,status) VALUES(?,?,?,?,?,?,'waiting')").run(uid, name, amount, String(b.method || 'cash'), todayStr(), F.addDays(todayStr(), wait)); return json(res, 200, { id: Number(r.lastInsertRowid), decideAfter: F.addDays(todayStr(), wait) }); }
    { const wm = p.match(/^\/api\/wishlist\/(\d+)$/); if (wm) { const w = db.prepare('SELECT * FROM wishlist WHERE id=? AND user_id=?').get(Number(wm[1]), uid); if (!w) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM wishlist WHERE id=?').run(w.id); return json(res, 200, { ok: true }); }
      if (m === 'PUT') { const b = await body(req); if (!['bought', 'skipped', 'waiting'].includes(b.status)) return json(res, 400, { error: 'Choose bought, skipped or keep waiting.' }); db.prepare('UPDATE wishlist SET status=?, decided=? WHERE id=?').run(b.status, b.status === 'waiting' ? null : todayStr(), w.id); return json(res, 200, { ok: true, saved: b.status === 'skipped' ? w.amount : 0 }); } } }
    // P1-06 manual entries
    if (p === '/api/transactions/manual' && m === 'POST') { const b = await body(req); const a = ownAccount(uid, b.accountId); const amt = Number(b.amount); const desc = String(b.description || '').trim().slice(0, 120);
      if (!a || !isCash(a)) return json(res, 400, { error: 'Choose the account (or Cash).' }); if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return json(res, 400, { error: 'Enter the date.' }); if (!Number.isFinite(amt) || amt === 0) return json(res, 400, { error: 'Enter the amount (negative for money out).' }); if (!desc) return json(res, 400, { error: 'Say what it was.' });
      const r = db.prepare("INSERT INTO transactions(user_id,doc_id,date,description,type,amount,category,seq,account_id,source) VALUES(?,?,?,?,?,?,?,?,?,'manual')").run(uid, null, b.date, desc, amt >= 0 ? 'Deposit' : 'Purchase', amt, String(b.category || (amt >= 0 ? 'Other deposit' : 'Other')).slice(0, 40), Date.now() % 1e9, a.id);
      D.audit(db, uid, 'manual_tx', desc); return json(res, 200, { id: Number(r.lastInsertRowid), note: 'Saved. When this shows up on a statement, the statement row replaces it - it is never counted twice.' }); }
    { const tm = p.match(/^\/api\/transactions\/(\d+)$/); if (tm && m === 'DELETE') { const t = db.prepare("SELECT * FROM transactions WHERE id=? AND user_id=? AND source='manual'").get(Number(tm[1]), uid); if (!t) return json(res, 404, { error: 'Only entries you added by hand can be deleted here.' }); db.prepare('DELETE FROM transactions WHERE id=?').run(t.id); return json(res, 200, { ok: true }); } }
    if (p === '/api/holds' && m === 'GET') return json(res, 200, db.prepare('SELECT h.*, a.name AS account FROM holds h LEFT JOIN accounts a ON a.id=h.account_id WHERE h.user_id=? ORDER BY h.date').all(uid));
    { const hm = p.match(/^\/api\/holds\/(\d+)$/); if (hm && m === 'DELETE') { const r0 = db.prepare('DELETE FROM holds WHERE id=? AND user_id=?').run(Number(hm[1]), uid); return json(res, Number(r0.changes) ? 200 : 404, Number(r0.changes) ? { ok: true } : { error: 'Not found.' }); } }
    // P1-17 verified vs self-reported progress
    if (p === '/api/progress/split' && m === 'GET') {
      const c = xCtx(uid); const ach = TR.achievements(c).filter(a => a.earned);
      const debts = db.prepare('SELECT name,balance,prov_balance,interest_incomplete FROM debts WHERE user_id=?').all(uid);
      return json(res, 200, { verified: ach.filter(a => a.basis === 'verified').map(a => a.label), selfReported: ach.filter(a => a.basis !== 'verified').map(a => a.label),
        debts: debts.map(d => ({ name: d.name, balance: d.balance, basis: d.prov_balance === 'verified' ? 'verified' : 'self-reported or estimated', incomplete: !!d.interest_incomplete })),
        note: 'Verified progress comes from statements; self-reported progress comes from numbers you typed. Only verified progress counts toward your outcome measures.' });
    }
    return undefined;
  }
  const affordCash = (uid, amount) => { const r = run(uid, 45); return { ...F.afford({ fc: r.fc, safe: r.safe, amount, method: 'cash', reserve: r.inp.reserve, rerun: rerunner(uid, 45) }), snapshotId: snapshotId(uid) }; };
  const affordWith = (uid, amount, method, bnpl) => { const days = method === 'bnpl' ? 70 : 45; const r = run(uid, days); return { ...F.afford({ fc: r.fc, safe: r.safe, amount, method, reserve: r.inp.reserve, bnpl, rerun: rerunner(uid, days) }), snapshotId: snapshotId(uid) }; };
  return { handle, applyField, logField, snapshotId, storeHolds, clearPostedHolds, matchManual, forecastView, recovery, run, affordCash, affordWith };
}
module.exports = { makePhase1 };
