'use strict';
// Phase 4 routes: versioned life-change events (propose, preview, confirm, schedule, revert - idempotent and atomic), the
// Financial Life Calendar over bills, debts, dates and paydays, the annual expense forecaster and in-app reminders.
const CH = require('./changes'), LC = require('./lifecal'), S = require('./scenarios'), DEBT = require('./debt'), BMATCH = require('./billmatch');
const C = x => Math.round(Number(x || 0) * 100), Dd = c => Math.round(c) / 100;
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const BILLCOLS = ['name', 'amount', 'due_day', 'frequency', 'due_month', 'due_day2', 'due_date', 'prov', 'paid_from_account_id'];
const DEBTCOLS = ['name', 'balance', 'apr', 'min_payment', 'due_day', 'interest_method', 'balance_date', 'prov_balance', 'prov_apr'];
const GOALCOLS = ['name', 'target', 'saved', 'kind', 'target_date', 'priority'];

function makePhase4(x) {
  const { db, json, body, compute, todayStr, P3, D, paydayBuild } = x;
  const now = () => new Date().toISOString();
  const profMap = uid => Object.fromEntries(db.prepare('SELECT key,value FROM profile WHERE user_id=?').all(uid).map(r => [r.key, r.value]));
  const ctxOf = uid => { const pf = profMap(uid); return { profile: pf, bills: db.prepare('SELECT * FROM bills WHERE user_id=?').all(uid), debts: db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid), ppy: CH.PPY[pf.pay_schedule] || 12 }; };

  // ---------- impact preview: free money, cash, debt-free date and every goal, before vs after ----------
  function preview(uid, type, input) {
    const ctx = ctxOf(uid); const pl = CH.plan(type, input, ctx); if (pl.missing || pl.error) return pl;
    const b = P3.baseline(uid); const free = P3.freeMonthly(b); const after = free == null ? null : Dd(C(free) + C(pl.monthlyIncome) - C(pl.monthlyCost));
    let debtsAfter = b.debts.map(d => ({ ...d })); for (const o of pl.ops) { if (o.op === 'debt.update' && o.set.balance === 0) debtsAfter = debtsAfter.filter(d => d.id !== o.id); if (o.op === 'debt.add') debtsAfter.push({ name: o.row.name, balance: o.row.balance, apr: o.row.apr, minPayment: o.row.min_payment, interestMethod: o.row.interest_method }); }
    const dfree = (ds, f) => { const dd = ds.filter(d => d.minPayment > 0 && d.balance > 0); if (!dd.length) return null; const r = DEBT.simulate(dd, Dd(dd.reduce((s, d) => s + C(d.minPayment), 0) + Math.max(0, C(f || 0))), 'avalanche', { startYM: b.today.slice(0, 7) }); return r.feasible === false ? 'not reachable on current numbers' : r.debtFreeDate || null; };
    const goals = P3.goalsFor(uid, b, 12, false); const ga = S.architect({ goals, surplusMonthly: Math.max(0, free || 0), today: b.today }), gb = S.architect({ goals, surplusMonthly: Math.max(0, after || 0), today: b.today });
    const affected = ga.goals.map((g, i) => ({ name: g.name, before: g.status, after: gb.goals[i].status })).filter(g => g.before !== g.after);
    const raise = type === 'raise' ? CH.raiseFacts(input, ctx) : null;
    return { ...pl, snapshotId: b.snapshotId, before: { freeMonthly: free, cash: b.cash, debtFree: dfree(b.debts, free) }, after: { freeMonthly: after, cash: Dd(C(b.cash) - C(pl.oneTime)), debtFree: dfree(debtsAfter, after) }, affectedGoals: affected, raise,
      text: free == null ? 'Add your income and bills to see the full effect.' : `Free money each month: ${free.toFixed(2)} now, ${after.toFixed(2)} after this change.${pl.oneTime ? ` One-time cost ${pl.oneTime.toFixed(2)}.` : ''}` };
  }

  // ---------- applying and reverting operations, atomically ----------
  function runOps(uid, ops) {
    const undo = [];
    for (const o of ops) {
      if (o.op === 'profile') { const cur = db.prepare('SELECT * FROM profile WHERE user_id=? AND key=?').get(uid, o.key); undo.push({ op: 'profile', key: o.key, prev: cur ? { value: cur.value, provenance: cur.provenance, source: cur.source } : null });
        db.prepare("INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,'verified','life change',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value, provenance='verified', source='life change', updated=excluded.updated").run(uid, o.key, o.value, now()); }
      else if (o.op === 'bill.update' || o.op === 'debt.update') { const t = o.op === 'bill.update' ? 'bills' : 'debts'; const cur = db.prepare(`SELECT * FROM ${t} WHERE id=? AND user_id=?`).get(o.id, uid); if (!cur) throw new Error('That item no longer exists.');
        const keys = Object.keys(o.set); undo.push({ op: o.op, id: o.id, prev: Object.fromEntries(keys.map(k => [k, cur[k]])) }); db.prepare(`UPDATE ${t} SET ${keys.map(k => k + '=?').join(',')} WHERE id=?`).run(...keys.map(k => o.set[k]), o.id); }
      else if (o.op === 'bill.add' || o.op === 'debt.add' || o.op === 'goal.add') { const t = { 'bill.add': 'bills', 'debt.add': 'debts', 'goal.add': 'goals' }[o.op]; const cols = { bills: BILLCOLS, debts: DEBTCOLS, goals: GOALCOLS }[t].filter(c => o.row[c] !== undefined);
        const id = Number(db.prepare(`INSERT INTO ${t}(user_id,${cols.join(',')}) VALUES(?,${cols.map(() => '?').join(',')})`).run(uid, ...cols.map(c => o.row[c])).lastInsertRowid); undo.push({ op: o.op, table: t, id }); }
    }
    return undo;
  }
  function undoOps(uid, undo) {
    for (const u of [...undo].reverse()) {
      if (u.op === 'profile') { if (u.prev) db.prepare('UPDATE profile SET value=?, provenance=?, source=?, updated=? WHERE user_id=? AND key=?').run(u.prev.value, u.prev.provenance, u.prev.source, now(), uid, u.key); else db.prepare('DELETE FROM profile WHERE user_id=? AND key=?').run(uid, u.key); }
      else if (u.op === 'bill.update' || u.op === 'debt.update') { const t = u.op === 'bill.update' ? 'bills' : 'debts'; const keys = Object.keys(u.prev); db.prepare(`UPDATE ${t} SET ${keys.map(k => k + '=?').join(',')} WHERE id=? AND user_id=?`).run(...keys.map(k => u.prev[k]), u.id, uid); }
      else db.prepare(`DELETE FROM ${u.table} WHERE id=? AND user_id=?`).run(u.id, uid);
    }
  }
  function apply(uid, ev) {
    const input = JSON.parse(ev.input); const pl = CH.plan(ev.type, input, ctxOf(uid)); if (pl.missing || pl.error) throw new Error(pl.error || 'Missing: ' + pl.missing.join(', '));
    db.exec('BEGIN'); try { const undo = runOps(uid, pl.ops); db.prepare("UPDATE change_events SET status='confirmed', applied=?, confirmed=? WHERE id=?").run(JSON.stringify(undo), now(), ev.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    D.audit(db, uid, 'change_applied', ev.type);
  }
  function applyDue(uid) { for (const ev of db.prepare("SELECT * FROM change_events WHERE user_id=? AND status='scheduled' AND effective_date<=?").all(uid, todayStr())) { try { apply(uid, ev); } catch (e) { db.prepare("UPDATE change_events SET status='needs review', note=? WHERE id=?").run(String(e.message).slice(0, 200), ev.id); } } }
  const list = uid => db.prepare('SELECT * FROM change_events WHERE user_id=? ORDER BY id DESC').all(uid).map(e => ({ id: e.id, type: e.type, label: (CH.TYPES[e.type] || {}).label || e.type, status: e.status, effectiveDate: e.effective_date, input: JSON.parse(e.input), evidence: e.evidence, preview: JSON.parse(e.preview || 'null'), created: e.created, confirmed: e.confirmed, reverted: e.reverted, note: e.note }));

  // ---------- calendar ----------
  function calendar(uid, daysAhead = 90, fromDate) {
    const today = todayStr(); const from = fromDate || today; const to = new Date(Date.parse(from) + daysAhead * 864e5).toISOString().slice(0, 10); const st = compute(db, uid);
    const acts = db.prepare("SELECT a.* FROM plan_actions a JOIN plan_versions v ON v.id=a.version_id WHERE a.user_id=? AND v.status='approved'").all(uid);
    const baseName = a => { const m = String(a.name || '').match(/^Set aside for (.+?) \(/); return (m ? m[1] : String(a.name || '').replace(/ minimum.*$/, '').replace(/ \(\d+\/\d+\)$/, '')); };
    const paid = acts.filter(a => a.status === 'paid' && a.kind !== 'sinking').map(a => ({ name: baseName(a), date: a.due || a.pay_date }));
    const txs = db.prepare("SELECT id, date, description, amount, category FROM transactions WHERE user_id=? AND amount<0 AND date>=?").all(uid, PD_add(from, -40));
    /* a bill shows as paid only for a payment the bill-matching rule counts as that bill (a payee you confirmed, the bill's own payee,
       or every distinctive word of its name), never for six shared letters or an amount alone (owner decision 2026-12-06) */
    { const lr = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='bill_links' ORDER BY rowid DESC LIMIT 1").get(uid); const BMx = BMATCH.matcher({ bills: st.bills, rows: txs, links: BMATCH.readLinks(lr && lr.value) });
      for (const b of st.bills) for (const t of txs) if (BMx.byName(b, t) && Math.abs(-t.amount - b.amount) <= Math.max(1, b.amount * 0.02)) paid.push({ name: b.name, date: t.date }); }
    const planned = {}; for (const a of acts) if (['bill', 'min', 'arrears'].includes(a.kind) && a.due && !['paid', 'skipped', 'superseded'].includes(a.status)) planned[norm(baseName(a)) + '|' + a.due] = true;
    const cov = db.prepare('SELECT max(date) d FROM transactions WHERE user_id=?').get(uid); const coveredThrough = cov && cov.d ? cov.d : null;
    const reserved = {}; for (const a of acts) { const n = norm(baseName(a)); if (a.kind === 'sinking') { if (a.status === 'paid') reserved[n] = (reserved[n] || 0) + a.amount; } else if (['bill', 'min'].includes(a.kind) && a.due) reserved[n + '|' + a.due] = (reserved[n + '|' + a.due] || 0) + a.amount; }
    let paydays = []; try { const g = paydayBuild(uid, 12); paydays = (g.plans || []).map(pl => ({ date: pl.payDate, amount: pl.income, source: pl.sources ? pl.sources.join(' + ') : null, actual: pl.actual })); } catch {}
    const lease = db.prepare("SELECT value FROM facts WHERE user_id=? AND key='lease_end' ORDER BY updated DESC LIMIT 1").get(uid); const leaseEnd = lease && /^\d{4}-\d{2}-\d{2}$/.test(lease.value) ? lease.value : null;
    const accounts = db.prepare('SELECT id,name,current_balance balance,balance_date balanceDate,type FROM accounts WHERE user_id=?').all(uid);
    const deadlines = db.prepare('SELECT * FROM deadlines WHERE user_id=?').all(uid);
    return { entries: LC.build({ from, to, today, bills: st.bills, debts: st.debts, deadlines, paydays, paid, reserved, accounts, leaseEnd, planned, coveredThrough }), accounts, from, to, today };
  }
  const PD_add = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
  const prefsOf = uid => { const r = db.prepare("SELECT data FROM reminder_state WHERE user_id=? AND key='_prefs'").get(uid); try { return r ? JSON.parse(r.data) : {}; } catch { return {}; } };
  function remindersView(uid) { const c = calendar(uid, 120, PD_add(todayStr(), -30)); const state = Object.fromEntries(db.prepare("SELECT * FROM reminder_state WHERE user_id=? AND key<>'_prefs'").all(uid).map(r => [r.key, { snoozedUntil: r.snoozed_until, dismissed: !!r.dismissed }]));
    return LC.reminders({ entries: c.entries, today: c.today, prefs: prefsOf(uid), state, balances: c.accounts.filter(a => [...require('./accounts').CASH_TYPES, null].includes(a.type)) }); }

  async function handle(uid, p, m, url, req, res) {
    if (p === '/api/changes/types' && m === 'GET') return json(res, 200, Object.fromEntries(Object.entries(CH.TYPES).map(([k, v]) => [k, { label: v.label, fields: v.fields, optional: v.optional }])));
    if (p === '/api/changes' && m === 'GET') { applyDue(uid); return json(res, 200, { events: list(uid), note: 'Each change is applied only when you confirm it, and can be undone. Past transactions are never changed.' }); }
    if (p === '/api/changes/preview' && m === 'POST') { const b = await body(req); if (!CH.TYPES[b.type]) return json(res, 400, { error: 'Unknown change.' }); return json(res, 200, preview(uid, b.type, b.input || {})); }
    if (p === '/api/changes' && m === 'POST') { const b = await body(req); if (!CH.TYPES[b.type]) return json(res, 400, { error: 'Unknown change.' }); const key = String(b.idemKey || '').slice(0, 80) || null;
      if (key) { const ex = db.prepare('SELECT id FROM change_events WHERE user_id=? AND idem_key=?').get(uid, key); if (ex) return json(res, 200, { id: ex.id, duplicate: true, events: list(uid) }); }
      const pv = preview(uid, b.type, b.input || {}); if (pv.error) return json(res, 400, pv);
      const ir = db.prepare("INSERT INTO change_events(user_id,type,status,effective_date,input,evidence,idem_key,preview,created) VALUES(?,?,?,?,?,?,?,?,?)").run(uid, b.type, 'proposed', (b.input || {}).effectiveDate || null, JSON.stringify(b.input || {}), String(b.evidence || '').slice(0, 300) || null, key, JSON.stringify(pv), now());
      return json(res, 200, { id: Number(ir.lastInsertRowid), preview: pv, events: list(uid) }); }
    { const cm = p.match(/^\/api\/changes\/(\d+)(\/confirm|\/revert)?$/); if (cm) { const ev = db.prepare('SELECT * FROM change_events WHERE id=? AND user_id=?').get(Number(cm[1]), uid); if (!ev) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE' && !cm[2]) { if (ev.status !== 'proposed') return json(res, 400, { error: 'Only a proposed change can be deleted - undo a confirmed one instead.' }); db.prepare('DELETE FROM change_events WHERE id=?').run(ev.id); return json(res, 200, { events: list(uid) }); }
      if (m === 'POST' && cm[2] === '/confirm') { if (['confirmed', 'scheduled'].includes(ev.status)) return json(res, 200, { already: true, status: ev.status, events: list(uid) });
        if (ev.status === 'reverted') return json(res, 400, { error: 'This change was undone. Propose it again if it happened.' });
        const pv = preview(uid, ev.type, JSON.parse(ev.input)); if (pv.missing) return json(res, 400, { error: 'Missing: ' + pv.missing.join(', ') }); if (pv.error) return json(res, 400, pv);
        if (ev.effective_date && ev.effective_date > todayStr()) { db.prepare("UPDATE change_events SET status='scheduled', preview=?, confirmed=? WHERE id=?").run(JSON.stringify(pv), now(), ev.id); return json(res, 200, { status: 'scheduled', text: `Confirmed. It takes effect on ${ev.effective_date} - until then your plan stays as it is.`, events: list(uid) }); }
        try { apply(uid, { ...ev, input: ev.input }); } catch (e) { return json(res, 400, { error: e.message }); }
        return json(res, 200, { status: 'confirmed', text: 'Applied. Your plans, forecast and goals now use the new numbers. Review your next paycheck plan before approving it.', events: list(uid) }); }
      if (m === 'POST' && cm[2] === '/revert') { if (ev.status === 'scheduled') { db.prepare("UPDATE change_events SET status='reverted', reverted=? WHERE id=?").run(now(), ev.id); return json(res, 200, { status: 'reverted', events: list(uid) }); }
        if (ev.status !== 'confirmed') return json(res, 400, { error: 'Only a confirmed change can be undone.' }); if (!ev.applied) return json(res, 400, { error: ev.note || 'Undo is not available for this change - edit the values on Plan instead.' });
        db.exec('BEGIN'); try { undoOps(uid, JSON.parse(ev.applied || '[]')); db.prepare("UPDATE change_events SET status='reverted', reverted=? WHERE id=?").run(now(), ev.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); return json(res, 400, { error: e.message }); }
        D.audit(db, uid, 'change_reverted', ev.type); return json(res, 200, { status: 'reverted', text: 'Undone - the values it replaced are back.', events: list(uid) }); } } }
    if (p === '/api/life-calendar' && m === 'GET') { const dys = Math.max(7, Math.min(400, Number(url.searchParams.get('days') || 90))); const c = calendar(uid, dys); const year = calendar(uid, 366);
      return json(res, 200, { ...c, forecast: LC.forecast(year.entries, c.today), note: 'One schedule from your bills, debts, dates and paydays. Amounts are shown only when they are on file; dates are yours.' }); }
    if (p === '/api/life-calendar' && m === 'POST') { const b = await body(req); const name = String(b.name || '').trim().slice(0, 60); const date = String(b.date || ''); if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'Name it and choose the date.' });
      const rec = ['once', 'monthly', 'quarterly', 'yearly'].includes(b.recurrence) ? b.recurrence : 'once'; const amt = b.amount == null || b.amount === '' ? null : Number(b.amount); if (amt != null && !(amt > 0)) return json(res, 400, { error: 'The amount must be more than 0, or leave it blank.' });
      if (amt != null) { const row = { name, amount: amt, frequency: rec, due_day: Number(date.slice(8, 10)), due_month: rec === 'yearly' || rec === 'quarterly' ? Number(date.slice(5, 7)) : null, due_date: rec === 'once' ? date : null, prov: b.estimate ? 'estimated' : 'verified' };
        const cols = BILLCOLS.filter(c => row[c] !== undefined); db.prepare(`INSERT INTO bills(user_id,${cols.join(',')}) VALUES(?,${cols.map(() => '?').join(',')})`).run(uid, ...cols.map(c => row[c])); return json(res, 200, { saved: 'payment', text: rec === 'once' ? 'Added as a one-time payment - it is set aside from the paychecks before it.' : `Added as a ${rec} payment - set aside from every paycheck, paid once when due.` }); }
      if (rec !== 'once') return json(res, 400, { error: 'A repeating date needs its amount so it can be planned. For an appointment with no cost, choose one time.' });
      db.prepare('INSERT INTO deadlines(user_id,name,date,kind) VALUES(?,?,?,?)').run(uid, name, date, String(b.kind || 'appointment').slice(0, 20)); return json(res, 200, { saved: 'appointment', text: 'Added as a date - no money is set aside for it.' }); }
    if (p === '/api/reminders' && m === 'GET') return json(res, 200, remindersView(uid));
    if (p === '/api/reminders/prefs' && m === 'PUT') { const b = await body(req); const cur = { ...LC.DEFAULT_PREFS, ...prefsOf(uid) }; const nx = { ...cur };
      if (b.topics) nx.topics = { ...cur.topics, ...Object.fromEntries(Object.entries(b.topics).filter(([k]) => k in LC.DEFAULT_PREFS.topics).map(([k, v]) => [k, !!v])) };
      for (const k of ['leadDays', 'annualLeadDays', 'leaseLeadDays']) if (b[k] != null) { const v = Math.round(Number(b[k])); if (!(v >= 0 && v <= 365)) return json(res, 400, { error: 'Days must be 0-365.' }); nx[k] = v; }
      for (const k of ['quietStart', 'quietEnd']) if (b[k] !== undefined) { if (b[k] === null || b[k] === '') nx[k] = null; else { const v = Number(b[k]); if (!(Number.isInteger(v) && v >= 0 && v <= 23)) return json(res, 400, { error: 'Quiet hours are 0-23.' }); nx[k] = v; } }
      if (b.showAmounts != null) nx.showAmounts = !!b.showAmounts; if (b.timezone !== undefined) nx.timezone = b.timezone ? String(b.timezone).slice(0, 40) : null;
      if (b.channels) { if (b.channels.sms || b.channels.email || b.channels.push) return json(res, 400, { error: 'Text, email and push reminders are not available in this edition - they need a server, a verified contact and your consent. In-app reminders and calendar export work.' }); }
      db.prepare("INSERT INTO reminder_state(user_id,key,data) VALUES(?,'_prefs',?) ON CONFLICT(user_id,key) DO UPDATE SET data=excluded.data").run(uid, JSON.stringify(nx)); return json(res, 200, remindersView(uid)); }
    { const rm = p.match(/^\/api\/reminders\/([^/]+)\/(snooze|dismiss|restore)$/); if (rm && m === 'POST') { const key = decodeURIComponent(rm[1]).slice(0, 160); if (key === '_prefs') return json(res, 400, { error: 'Not a reminder.' }); const b = await body(req);
      if (rm[2] === 'restore') db.prepare('DELETE FROM reminder_state WHERE user_id=? AND key=?').run(uid, key);
      else { const until = rm[2] === 'snooze' ? PD_add(todayStr(), Math.max(1, Math.min(30, Number(b.days || 1)))) : null; db.prepare('INSERT INTO reminder_state(user_id,key,snoozed_until,dismissed) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET snoozed_until=excluded.snoozed_until, dismissed=excluded.dismissed').run(uid, key, until, rm[2] === 'dismiss' ? 1 : 0); }
      return json(res, 200, remindersView(uid)); } }
  }
  return { handle, applyDue, calendar, remindersView, preview, prefsOf };
}
module.exports = { makePhase4 };
