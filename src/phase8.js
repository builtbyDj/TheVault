'use strict';
// Financial Ripple Effect routes (owner specification 2026-11-30). One immutable baseline (the existing forecast, payday plan,
// goals and debts) and a hypothetical overlay for the purchase; nothing here writes the ledger, goals, debts, reminders or plan
// during a preview. Stored only on explicit request: decisions (Decision Memory), the person's own rules (Spending Agreement),
// approved plan changes (reversible) and what the person marked useful. Evidence gating (FRE-18) decides what may be shown.
const R = require('./ripple'), S = require('./scenarios'), DEBT = require('./debt'), INB = require('./inbox'), F = require('./forecast');
const { C, D, money, addDays } = R;

function makePhase8(x) {
  const { db, json, body, todayStr, D: DB, compute, xCtx, paydayBuild, budgetView, P1, P3 } = x;
  const now = () => new Date().toISOString();
  const fact = (uid, k) => (db.prepare('SELECT value FROM facts WHERE user_id=? AND key=? ORDER BY updated DESC LIMIT 1').get(uid, k) || {}).value;

  // ---------- FRE-18 evidence gate ----------
  function gate(uid) {
    const st = compute(db, uid); const accts = db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid); const reasons = [], quarantined = [];
    // a liability is quarantined when the records contradict it: it is tied to (or named like) a cash account with a positive balance and has no terms of its own
    const r0 = P1.run(uid, 30); const cashPos = r0.fc.accounts.filter(a => a.start > 0);
    for (const d of st.debts.filter(d => (d.balance || 0) > 0)) {
      const linked = accts.find(a => a.debt_id === d.id && ['checking', 'savings', 'cash'].includes(a.type)); const sameName = cashPos.find(a => String(a.name).toLowerCase().split(/\s+/)[0] === String(d.name).toLowerCase().split(/\s+/)[0] && d.apr == null && !d.card_limit);
      const conflict = db.prepare("SELECT 1 FROM conflicts WHERE user_id=? AND entity='debt' AND entity_id=? AND status='open'").get(uid, d.id);
      if (linked || sameName || conflict) quarantined.push({ id: d.id, name: d.name, balance: d.balance, why: linked ? `it is linked to ${linked.name}, a ${linked.type} account` : sameName ? `${sameName.name} is a cash account with a positive balance and this debt has no APR or limit of its own` : 'a document disagrees with it - see Conflicts' }); }
    const g = r0.gate; if (g.level === 'blocked') reasons.push(...g.notes); else if (g.level === 'conditional') reasons.push(...g.notes);
    const conflicts = db.prepare("SELECT count(*) n FROM conflicts WHERE user_id=? AND status='open'").get(uid).n; if (conflicts) reasons.push(`${conflicts} document value(s) disagree with what is on file - resolve them under Conflicts.`);
    if (quarantined.length) reasons.push(`Held back for review: ${quarantined.map(q => `${q.name} (${q.why})`).join('; ')}. It is not deleted, and it is left out of these results until you review it.`);
    const incomeKnown = !!(st.profile.pay_schedule && st.profile.paycheck_amount); if (!incomeKnown) reasons.push('Your pay schedule and take-home pay are not set, so next-paycheck effects are not shown.');
    const level = g.level === 'blocked' ? 'blocked' : g.level === 'conditional' || conflicts || quarantined.length ? 'limited' : 'ok';
    return { level, reasons, quarantined, incomeKnown, balanceGate: g.level, minimum: level === 'blocked' ? ['a current balance for each account you spend from (type it or add a statement)'] : [] };
  }

  // ---------- the baseline and overlay ----------
  const at = (series, d) => { let v = null; for (const p of series || []) { if (p.date <= d) v = p.balance; else break; } return v; };
  function overlay(uid, p, g, days = 90) {
    const ex = g.quarantined.map(q => q.id); const base = P1.run(uid, days, [], { excludeDebts: ex }); const today = base.inp.today; const date = p.date && p.date >= today ? p.date : today;
    const acct = Number(p.accountId) || base.inp.spend; const cost = C(p.total); const evs = [];
    if (['cash', 'debit', 'overdraft'].includes(p.method)) evs.push({ date, accountId: acct, amount: -D(cost), kind: 'purchase', name: `${p.item || 'Purchase'} (preview)`, confidence: 'scheduled', afterBalance: true });
    if (p.method === 'overdraft' && p.overdraft && p.overdraft.fee > 0) evs.push({ date, accountId: acct, amount: -D(C(p.overdraft.fee)), kind: 'fee', name: 'Overdraft fee (your terms)', confidence: 'scheduled', afterBalance: true });
    if (p.method === 'savings') { const sav = base.fc.accounts.find(a => a.id === Number(p.fromAccountId)); if (sav) evs.push({ date, accountId: sav.id, amount: -D(cost), kind: 'withdrawal', name: 'Savings withdrawal (preview)', confidence: 'scheduled', afterBalance: true }); }
    if (p.method === 'bnpl' && p.bnplPlan) for (const i of p.bnplPlan) evs.push({ date: i.date < today ? today : i.date, accountId: acct, amount: -i.amount, kind: 'bnpl', name: `${p.item || 'Purchase'} installment (preview)`, confidence: 'scheduled', afterBalance: true });
    if (p.method === 'card' && p.card && p.card.dueDate && p.payCardInFull) evs.push({ date: p.card.dueDate, accountId: Number(p.card.payFrom) || acct, amount: -D(cost), kind: 'card_payment', name: `Pay ${p.card.name} for this purchase (preview)`, confidence: 'scheduled', afterBalance: true });
    if (p.recurringDates) for (const d of p.recurringDates) if (d > date) evs.push({ date: d, accountId: acct, amount: -D(C(p.amount)), kind: 'purchase', name: `${p.item || 'Purchase'} again (pattern preview)`, confidence: 'scheduled', afterBalance: true });
    const scen = P1.run(uid, days, evs, { excludeDebts: ex });
    // checkpoints: today, before and on the next payday, the next bill dates, 7 / 30 / 90 days
    const pays = base.fc.events.filter(e => e.kind === 'income').map(e => e.date); const nextPay = pays.find(d2 => d2 > today) || null; const bills = base.fc.events.filter(e => ['bill', 'min', 'arrears'].includes(e.kind) && e.date >= today).slice(0, 3);
    const pts = [['Today', today], ...(nextPay ? [['Day before next payday', addDays(nextPay, -1)], ['Next payday', nextPay]] : []), ...bills.map(b => [`${b.name} due`, b.date]), ['In 7 days', addDays(today, 7)], ['In 30 days', addDays(today, 30)], ['In 90 days', addDays(today, 90)]]
      .filter(([, d2]) => d2 >= today).sort((a, b) => a[1].localeCompare(b[1]));
    const checkpoints = pts.map(([label, d2]) => { const b0 = at(base.fc.series.combined, d2), s0 = at(scen.fc.series.combined, d2); return { label, date: d2, baseline: b0, withPurchase: s0, change: b0 == null || s0 == null ? null : D(C(s0) - C(b0)) }; });
    // obligations that become uncovered: a bill or minimum after which the paying account is below zero with the purchase but not without
    const affected = []; for (const a of scen.fc.accounts) { const sb = base.fc.series[a.id] || [], ss = scen.fc.series[a.id] || [];
      for (const pt of ss.filter(z => z.event && z.amount < 0 && !/preview/.test(z.event))) { const bb = sb.find(z => z.date === pt.date && z.event === pt.event); if (pt.balance < 0 && (!bb || bb.balance >= 0)) affected.push({ name: pt.event, date: pt.date, account: a.name, shortBy: D(-C(pt.balance)) }); } }
    const fs = scen.fc.firstShortage, fb = base.fc.firstShortage;
    return { base, scen, today, date, acct, checkpoints, nextPay, affected: affected.slice(0, 5), firstShortage: { baseline: fb, withPurchase: fs, newShortage: !!(fs && (!fb || fs.date < fb.date || C(fs.amount) > C(fb.amount))) },
      lowest: { baseline: base.fc.minCombined, withPurchase: scen.fc.minCombined }, safe: { baseline: base.safe, withPurchase: scen.safe } };
  }

  // ---------- the person's own rules (FRE-10) ----------
  const rules = uid => db.prepare('SELECT * FROM rfx_rules WHERE user_id=? ORDER BY id').all(uid);
  function allowanceFor(uid, p) { const rs = rules(uid).filter(r => r.status === 'active' && ['per_time', 'daily'].includes(r.kind) && (!r.category || String(r.category).toLowerCase() === String(p.category || '').toLowerCase()));
    if (p.allowance != null && p.allowance !== '') return { amount: Number(p.allowance), source: 'what you entered' }; if (rs.length) return { amount: rs[0].amount, source: `your rule: ${rs[0].text}` };
    return null; }

  // ---------- one preview ----------
  function preview(uid, inp) {
    const g = gate(uid); const c = xCtx(uid); const st = c.st; const today = todayStr(); const amount = Number(inp.amount);
    if (!(amount > 0) || amount > 1e7) return { error: 'Enter the price.' }; const extras = inp.extras || {}; const total = D(C(amount) + C(extras.tax) + C(extras.shipping) + C(extras.fees));
    const method = ['cash', 'debit', 'card', 'bnpl', 'overdraft', 'loan', 'savings'].includes(inp.method) ? inp.method : null; const needs = []; const assumptions = [];
    if (!method) needs.push('how you would pay (debit, card, pay-later, savings...)');
    const p = { ...inp, amount, total, method: method || 'debit', item: String(inp.item || '').slice(0, 80), category: String(inp.category || '').slice(0, 40) };
    const essential = R.ESSENTIAL.test(p.category); const metrics = [R.metric('cost', 'purchase cost', total, 'dollars', { evidence: 'self-reported', source: 'what you entered', method: 'price + tax + shipping + fees' })];
    // payment-method specifics; never a silent default schedule or terms
    let bnplNote = null; if (p.method === 'bnpl') { const b = inp.bnpl || {}; const n = Number(b.installments), iv = Number(b.intervalDays);
      if (!(n > 0) || !(iv > 0)) { needs.push('the pay-later terms: number of payments and how often (from the checkout page)'); bnplNote = 'I need the plan\'s real terms - I will not assume four payments.'; }
      else { const parts = b.installmentAmount ? Array(n).fill(C(b.installmentAmount)) : (() => { const each = Math.floor(C(total) / n); const r = C(total) - each * n; return Array.from({ length: n }, (_, i) => each + (i < r ? 1 : 0)); })(); const first = /^\d{4}-\d{2}-\d{2}$/.test(b.firstDate || '') ? b.firstDate : today;
        p.bnplPlan = parts.map((a, i) => ({ date: addDays(first, i * iv), amount: D(a + (i === 0 ? C(b.fee) : 0)) })); if (!b.firstDate) assumptions.push('First payment taken today (change it if the checkout says otherwise).'); } }
    if (p.method === 'card') { const d = st.debts.find(z => z.id === Number(inp.debtId)); if (!d) needs.push('which card'); else { const next = (require('./payday').occurrences([{ name: d.name, amount: 0, dueDay: d.due_day || 1, freq: 'monthly' }], addDays(today, 1), addDays(today, 62)) || [])[0]; p.card = { id: d.id, name: d.name, limit: d.card_limit, balance: d.balance, apr: d.apr, dueDate: next ? next.due : null, payFrom: d.paid_from_account_id, minPayment: d.min_payment, interestMethod: d.interest_method }; p.payCardInFull = inp.payCardInFull !== false; } }
    if (p.method === 'overdraft') { const o = inp.overdraft || {}; if (o.limit == null && o.fee == null) needs.push('your overdraft or SpotMe terms (limit and any fee or tip) - I will not assume you have it'); p.overdraft = o; }
    if (p.method === 'loan') { const l = inp.loan || {}; if (!(Number(l.apr) >= 0) || !(Number(l.months) > 0)) needs.push('the loan APR and number of months'); }
    if (p.method === 'savings' && !inp.fromAccountId) needs.push('which savings account');
    // recurring pattern (FRE-04): modeled because the person chose it, never inferred from one purchase
    const al = allowanceFor(uid, p); let pat = null; if (inp.recurring && Number(inp.recurring.perWeek) > 0) { const r = inp.recurring; pat = R.pattern({ amount: p.amount, allowance: al ? al.amount : null, perWeek: Number(r.perWeek), horizonMonths: Number(r.horizonMonths) || 5, start: r.start ? r.start : r.end ? today : null, end: r.end || null, weekdays: r.weekdays || [1, 2, 3, 4, 5], exceptions: r.exceptions || [] });
      const wd = r.weekdays || [1, 2, 3, 4, 5]; const dates = []; for (let k = 1; k <= 89; k++) { const d2 = addDays(p.date && p.date > today ? p.date : today, k); if (wd.includes(new Date(d2 + 'T00:00:00Z').getUTCDay()) && !(r.exceptions || []).includes(d2) && (!r.end || d2 <= r.end)) dates.push(d2); } p.recurringDates = Number(r.perWeek) === wd.length ? dates : null; if (!p.recurringDates) assumptions.push('The dated forecast counts only this purchase; the pattern totals are averages.'); }
    // the ripple (FRE-03, FRE-08) - only when the evidence allows it
    const out = { amount: D(C(amount)), total, item: p.item, category: p.category, method: p.method, essential, gate: g, needs, assumptions, metrics };
    out.single = R.single({ amount: total, allowance: al ? al.amount : null, safe: null, budgeted: !!inp.budgeted }); out.allowance = al;
    if (pat) out.pattern = pat;
    if (p.category && !essential) { const txs = db.prepare('SELECT date,amount,category,description,xfer,debt_id FROM transactions WHERE user_id=?').all(uid).map(t => ({ ...t, xfer: ['auto', 'yes', 'mark', 'maybe'].includes(t.xfer) ? t.xfer : null })); const sts = db.prepare('SELECT account_id,period_start,period_end FROM statements WHERE user_id=? AND period_start IS NOT NULL').all(uid); const accts = db.prepare("SELECT id FROM accounts WHERE user_id=? AND active IS NOT 0 AND type IN ('checking','savings','credit card')").all(uid);
      const covered = d => accts.length > 0 && accts.every(a => sts.some(s2 => s2.account_id === a.id && s2.period_start <= d && s2.period_end >= d)); const h = R.history({ txs, category: p.category, from: addDays(today, -89), to: today, covered }); if (h.purchases) out.history = h; }
    if (g.level !== 'blocked' && !needs.filter(n => !/terms|which/.test(n)).length) {
      const o = overlay(uid, p, g); const safeOk = o.safe.baseline.status !== 'blocked';
      if (safeOk) { out.single = R.single({ amount: total, allowance: al ? al.amount : null, safe: o.safe.baseline.amount, budgeted: !!inp.budgeted }); metrics.push(R.metric('safe_to_spend', 'safe to spend now', o.safe.baseline.amount, 'dollars', { evidence: g.level === 'ok' ? 'confirmed' : 'stale', source: 'forecast', date: o.today, method: 'balances + paychecks - bills, minimums and cushion' })); }
      out.ripple = { checkpoints: o.checkpoints, affected: o.affected, firstShortage: o.firstShortage, lowest: o.lowest, nextPayday: o.nextPay, noMaterialChange: !o.firstShortage.newShortage && !o.affected.length, account: (o.base.fc.accounts.find(a => a.id === o.acct) || {}).name || null,
        note: `${g.level === 'limited' ? 'Limited: ' + g.reasons[0] + ' ' : ''}Forecast values are estimates from your records; the overdraft, a missed bill or a new loan is never assumed.` };
      for (const cp of o.checkpoints) metrics.push(R.metric('balance_at', `combined balance ${cp.label.toLowerCase()} with the purchase`, cp.withPurchase, 'dollars', { date: cp.date, evidence: 'projection', source: 'forecast overlay' }));
      for (const a of o.base.fc.accounts) metrics.push(R.metric('account_balance', 'account balance today', a.start, 'dollars', { entity: { type: 'account', id: a.id }, date: o.today, evidence: g.level === 'ok' ? 'confirmed' : 'stale', source: 'your accounts' }));
      // next paycheck (FRE-08)
      if (g.incomeKnown) { const pl = (paydayBuild(uid, 4).plans || []).find(x => x.payDate >= today); if (pl) { const committed = D(C(pl.mustHaveTotal) + (pl.unfunded || []).reduce((s2, u) => s2 + C(u.short), 0)); const od = o.base.fc.accounts.filter(a => a.start < 0).reduce((s2, a) => s2 - C(a.start), 0);
        const inst = (p.bnplPlan || []).filter(i => i.date >= pl.payDate && i.date <= (pl.windowEnd || addDays(pl.payDate, 14))).reduce((s2, i) => s2 + C(i.amount), 0); const card = p.method === 'card' && p.card && p.card.dueDate && p.payCardInFull && p.card.dueDate >= pl.payDate && p.card.dueDate <= (pl.windowEnd || addDays(pl.payDate, 14)) ? C(total) : 0;
        out.paycheck = { date: pl.payDate, amount: pl.income, basis: pl.actual ? 'confirmed' : 'estimated from your pay schedule', committed, overdraftRecovery: D(od), newFromThis: D(inst + card), leftAfter: D(C(pl.income) - C(committed) - od - inst - card), cashJustAfter: (o.checkpoints.find(cp => cp.label === 'Next payday') || {}) };
        metrics.push(R.metric('paycheck_left', 'left from the next paycheck after commitments', out.paycheck.leftAfter, 'dollars', { date: pl.payDate, evidence: 'projection', source: 'payday plan' })); } }
    } else if (g.level === 'blocked') out.withheld = { reason: g.reasons, minimum: g.minimum, note: 'Without a current balance I will not show safe to spend, dated effects or goal dates - only the costs you entered.' };
    // goals (FRE-06): selected allocation only; no invented priorities
    const b = P3.baseline(uid); const free = P3.freeMonthly(b); const gl = P3.goalsFor(uid, b, 12, false).filter(z => z.kind !== 'debt'); const arch = free != null && gl.length ? S.architect({ goals: gl, surplusMonthly: Math.max(0, free), today: b.today }) : null;
    const goalRows = (arch ? arch.goals : []).map(z => ({ id: (gl.find(q => q.name === z.name) || {}).id, name: z.name, target: z.target, saved: z.saved, monthly: z.funded }));
    const same = gl.length > 1 && new Set(gl.map(z => z.priority)).size === 1;
    const excessOnce = out.single.overAllowance != null ? out.single.overAllowance : inp.budgeted ? 0 : total; const monthlyEx = pat && pat.averageMonth.excess != null ? pat.averageMonth.excess : pat ? pat.averageMonth.spend : 0;
    const sel = inp.goalId ? goalRows.find(z => String(z.id) === String(inp.goalId)) : null;
    if (g.level === 'blocked') out.goals = { withheld: true, note: 'Goal dates need current balances.' };
    else if (sel) { const gd = R.goalDelay({ goal: sel, today, oneTime: excessOnce, recurring: monthlyEx && monthlyEx > 0 ? Math.min(monthlyEx, sel.monthly || 0) : 0 }); if (monthlyEx > C(sel.monthly || 0) / 100) gd.shortfallBeyondContribution = D(C(monthlyEx) - C(sel.monthly || 0)); out.goals = { selected: gd, note: 'Only the goal you picked is shown as the source. Other goals are not assumed to give anything up.' }; }
    else if (goalRows.length) out.goals = { needsChoice: true, options: goalRows.map(z => ({ id: z.id, name: z.name, monthly: z.monthly, funded: z.monthly > 0 })), samePriority: same, note: same ? 'Your goals have no order yet. Pick the goal this money would otherwise go to, so I do not invent one.' : 'Pick the goal this money would otherwise go to.', allocation: R.allocate(excessOnce || total, goalRows) };
    // debt (FRE-07)
    const ds = c.ds; const live = ds.debts.filter(d => d.balance > 0 && !g.quarantined.some(q => q.name === d.name));
    if (p.method === 'card' && p.card) { const d = ds.debts.find(z => z.name === p.card.name); const pr = DEBT.priorityOrder(ds.debts, ds.strategy, { budget: ds.budget })[0]; const pay = C(d.minPayment || 0) + (pr === d.name ? C(ds.extra || 0) : 0);
      out.debt = { ...R.debtImpact({ debt: d, payment: D(pay || C(d.minPayment || 0)), add: p.payCardInFull ? 0 : total, start: DEBT.ymAdd(today.slice(0, 7), 1) }), utilizationAfter: d.cardLimit ? Math.round((C(d.balance) + C(total)) / C(d.cardLimit) * 1000) / 10 : null, utilizationNote: 'Utilization is not a credit score prediction.', paidInFull: p.payCardInFull };
      if (out.debt.utilizationAfter != null) metrics.push(R.metric('utilization', `${d.name} utilization after`, out.debt.utilizationAfter, 'percent', { entity: { type: 'debt', id: p.card.id }, evidence: 'projection' })); }
    const hi = live.filter(d => d.apr != null).sort((a, b2) => b2.apr - a.apr)[0];
    // life cost (FRE-05)
    const net = Number((st.profile.paycheck_amount || {}).value) || null; const hrs = Number(inp.hoursPerPaycheck) > 0 ? Number(inp.hoursPerPaycheck) : (Number(fact(uid, 'hours_per_paycheck')) || null);
    out.life = R.lifeCost({ amount: total, recurringAnnual: pat ? pat.annual.spend : null, netPerPaycheck: net, hoursPerPaycheck: hrs, debt: hi || null, goal: sel || null });
    // payment methods side by side (FRE-09) when asked
    if (inp.compareMethods) out.methods = methodsView(uid, p, g, total, c);
    // alternatives (FRE-11)
    if (Array.isArray(inp.alternatives) && inp.alternatives.length) { const opts = [{ name: p.item || 'This purchase', cost: total }, ...inp.alternatives.filter(a => Number(a.cost) >= 0).slice(0, 5).map(a => ({ name: String(a.name || 'Alternative').slice(0, 40), cost: Number(a.cost), estimate: a.estimate !== false }))];
      out.alternatives = { options: R.alternatives({ options: opts, allowance: al ? al.amount : null, perWeek: pat ? Number(inp.recurring.perWeek) : 0 }), note: 'Your own estimates - I do not look up prices. Money kept by choosing a cheaper option is only real once it is in your account and given a job.' };
      if (inp.saveFor && Number(inp.saveFor.weekly) > 0) { const fw = free != null ? D(Math.max(0, Math.floor(C(free) * 12 / 52))) : null; out.alternatives.saveFor = R.saveFor({ price: total, weekly: Number(inp.saveFor.weekly), freeWeekly: fw }); } }
    // the person's rules (FRE-10) and cooling-off (FRE-15)
    out.rules = R.relevantRules(rules(uid).map(r => ({ ...r })), { amount: total, category: p.category, method: p.method, essential, perWeek: pat ? Number(inp.recurring.perWeek) : 1, firstShortage: out.ripple && out.ripple.firstShortage.newShortage, touchesGoal: !!sel, beforePayday: out.ripple && out.ripple.nextPayday && out.ripple.nextPayday <= addDays(today, 2) });
    // which panels to show first (FRE-14)
    const pers = fact(uid, 'rfx_personalize') !== 'off'; const fb = {}; for (const f of db.prepare('SELECT section, useful FROM rfx_feedback WHERE user_id=?').all(uid)) { fb[f.section] ||= { useful: 0, notUseful: 0 }; fb[f.section][f.useful ? 'useful' : 'notUseful']++; }
    out.order = R.interventionOrder({ dna: db.prepare("SELECT key FROM facts WHERE user_id=? AND area='dna' AND value='confirmed'").all(uid).map(f2 => f2.key.replace('profile:', '')), feedback: fb, personalize: pers });
    out.snapshotId = P1.snapshotId(uid); out.asOf = now(); out.confidence = g.level === 'ok' && !needs.length ? 'good' : g.level === 'blocked' ? 'not enough data' : 'limited';
    out.note = 'A preview changes nothing: no transaction, reminder, goal or plan is created.'; if (bnplNote) out.bnplNote = bnplNote; if (p.bnplPlan) out.bnpl = { installments: collisions(uid, p.bnplPlan) };
    return out;
  }
  function collisions(uid, plan) { const cal = x.P4 ? x.P4.calendar(uid, 120).entries.filter(e => e.kind === 'payment' && e.date) : []; return plan.map(i => ({ ...i, near: cal.filter(e => Math.abs((Date.parse(e.date) - Date.parse(i.date)) / 864e5) <= 3).map(e => `${e.name} due ${e.date}`) })); }
  function methodsView(uid, p, g, total, c) { const st = c.st; const today = todayStr(); const out = [];
    const cashP = preview0(uid, { ...p, method: 'debit', recurringDates: null }, g); out.push({ method: 'Debit or cash', ...cashP });
    for (const d of st.debts.filter(z => z.balance != null && !g.quarantined.some(q => q.id === z.id) && (z.card_limit != null || /card|visa|master|amex|discover|capital one|chase|credit/i.test(z.name)))) { const avail = d.card_limit != null ? D(C(d.card_limit) - C(d.balance)) : null; out.push({ method: `Card: ${d.name}`, addsDebt: total, utilizationAfter: d.card_limit ? Math.round((C(d.balance) + C(total)) / C(d.card_limit) * 1000) / 10 : null, fitsLimit: avail == null ? null : C(total) <= C(avail), limitNote: avail == null ? 'Limit not on file.' : null, interestPerMonthIfCarried: d.apr != null ? D(Math.round(C(total) * d.apr / 1200)) : null, note: d.apr == null ? 'APR not on file - interest not estimated.' : 'Interest only if not paid in full by the due date.' }); }
    out.push(p.bnplPlan ? { method: 'Pay later', installments: p.bnplPlan, note: 'From the terms you entered.' } : { method: 'Pay later', needs: ['the plan\'s number of payments, how often, and any fee'] });
    out.push(p.overdraft && (p.overdraft.limit != null || p.overdraft.fee != null) ? { method: 'Overdraft or SpotMe', fee: p.overdraft.fee || 0, note: 'Repaid from your next deposit; it is borrowing, not cash.' } : { method: 'Overdraft or SpotMe', needs: ['your overdraft or SpotMe limit and fee or tip, if you have it'] });
    const l = p.loan || {}; out.push(Number(l.months) > 0 && Number(l.apr) >= 0 ? (() => { const pay = require('./loans').paymentFor(total, Number(l.apr), Number(l.months)); return { method: 'Personal loan', monthly: pay, totalCost: D(C(pay) * Number(l.months)), interest: D(C(pay) * Number(l.months) - C(total)) }; })() : { method: 'Personal loan', needs: ['the loan APR and months'] });
    const sav = (c.savingsVerified != null ? c.savingsVerified : c.saved) || 0; out.push({ method: 'From savings', savingsAfter: D(Math.max(0, C(sav) - C(total))), note: C(total) > C(sav) ? 'More than your savings on file.' : 'Your emergency cushion would be this much smaller.' });
    return { options: out, note: 'Side by side on the same numbers. Borrowing is never suggested to make a want affordable.' }; }
  function preview0(uid, p, g) { if (g.level === 'blocked') return { withheld: true }; const o = overlay(uid, { ...p, method: 'debit' }, g); return { lowestWith: o.lowest.withPurchase.balance, firstShortage: o.firstShortage.withPurchase, newShortage: o.firstShortage.newShortage }; }

  // ---------- decision memory (FRE-12) ----------
  const decOut = r => ({ ...r, input: JSON.parse(r.input || '{}'), summary: JSON.parse(r.summary || '{}'), rules_shown: JSON.parse(r.rules_shown || '[]'), self_report: r.self_report ? JSON.parse(r.self_report) : null });
  function summaryOf(pv) { return { total: pv.total, safe: pv.single && pv.single.overSafe != null ? { overSafe: pv.single.overSafe } : null, firstShortage: pv.ripple ? pv.ripple.firstShortage.withPurchase : null, newShortage: pv.ripple ? pv.ripple.firstShortage.newShortage : null, paycheckLeft: pv.paycheck ? pv.paycheck.leftAfter : null, goal: pv.goals && pv.goals.selected ? { name: pv.goals.selected.name, baseline: pv.goals.selected.baseline, oneTime: pv.goals.selected.oneTime || null, recurring: pv.goals.selected.recurring || null } : null, confidence: pv.confidence, gate: pv.gate.level, assumptions: pv.assumptions }; }

  // ---------- recovery (FRE-13) ----------
  function recoveryView(uid, { over, weeks = 4 }) { const bv = budgetView(uid); const flex = bv.rows.filter(r => !R.ESSENTIAL.test(r.category) && r.source === 'you set').map(r => ({ category: r.category, budget: r.budget, spent: r.actual }));
    const b = P3.baseline(uid); const free = P3.freeMonthly(b); const gl = P3.goalsFor(uid, b, 12, false).filter(z => z.kind !== 'debt'); const arch = free != null && gl.length ? S.architect({ goals: gl, surplusMonthly: Math.max(0, free), today: b.today }) : null;
    const goals = (arch ? arch.goals : []).map(z => ({ id: (gl.find(q => q.name === z.name) || {}).id, name: z.name, target: z.target, saved: z.saved, monthly: z.funded, today: b.today })).filter(z => z.monthly > 0);
    const r = R.recoveryOptions({ over, weeks, flexibleBudgets: flex, goals, structuralGap: free != null && free < 0 ? -free : 0 }); return { ...r, budgets: flex }; }

  async function handle(uid, p, m, url, req, res) {
    if (!p.startsWith('/api/ripple')) return undefined;
    if (p === '/api/ripple/gate' && m === 'GET') return json(res, 200, gate(uid));
    if (p === '/api/ripple/preview' && m === 'POST') { const b = await body(req); const r = preview(uid, b); return json(res, r.error ? 400 : 200, r); }
    if (p === '/api/ripple/pattern' && m === 'POST') { const b = await body(req); const r = R.pattern(b); return json(res, r.error ? 400 : 200, r); }
    if (p === '/api/ripple/read' && m === 'POST') { const b = await body(req); const t = String(b.text || ''); if (!t.trim()) return json(res, 400, { error: 'Paste the price or listing text.' }); const inbox = INB.analyze({ text: t, name: b.name }); return json(res, 200, { ...R.readPurchase(t), kind: inbox.kind }); }
    if (p === '/api/ripple/rules' && m === 'GET') return json(res, 200, { rules: rules(uid), history: db.prepare('SELECT rule_id, version, data, date, reason FROM rfx_rule_history WHERE user_id=? ORDER BY id').all(uid).map(h => ({ ...h, data: JSON.parse(h.data) })), kinds: R.RULE_KINDS, note: 'Your own commitments. They remind; they never block anything, and essentials are never held back.' });
    if (p === '/api/ripple/rules' && m === 'POST') { const b = await body(req); if (!R.RULE_KINDS[b.kind]) return json(res, 400, { error: 'Choose the kind of rule.' }); const amt = b.amount != null && b.amount !== '' ? Number(b.amount) : null; if (['per_time', 'daily', 'weekly', 'wait_above'].includes(b.kind) && !(amt >= 0)) return json(res, 400, { error: 'Enter the amount.' });
      const text = String(b.text || '').trim().slice(0, 120) || defaultText(b.kind, amt, b.category); const r = db.prepare("INSERT INTO rfx_rules(user_id,kind,category,amount,goal_id,hours,text,status,version,effective,created,updated) VALUES(?,?,?,?,?,?,?,'active',1,?,?,?)").run(uid, b.kind, b.category ? String(b.category).slice(0, 40) : null, amt, b.goalId ? Number(b.goalId) : null, b.hours ? Number(b.hours) : null, text, todayStr(), now(), now());
      db.prepare('INSERT INTO rfx_rule_history(user_id,rule_id,version,data,date,reason) VALUES(?,?,?,?,?,?)').run(uid, Number(r.lastInsertRowid), 1, JSON.stringify({ kind: b.kind, category: b.category || null, amount: amt, text, status: 'active' }), todayStr(), 'created'); return json(res, 200, { rules: rules(uid) }); }
    { const rm = p.match(/^\/api\/ripple\/rules\/(\d+)$/); if (rm) { const r0 = db.prepare('SELECT * FROM rfx_rules WHERE id=? AND user_id=?').get(Number(rm[1]), uid); if (!r0) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM rfx_rules WHERE id=?').run(r0.id); db.prepare('INSERT INTO rfx_rule_history(user_id,rule_id,version,data,date,reason) VALUES(?,?,?,?,?,?)').run(uid, r0.id, r0.version + 1, JSON.stringify({ deleted: true }), todayStr(), 'deleted'); return json(res, 200, { rules: rules(uid) }); }
      if (m === 'PUT') { const b = await body(req); const nx = { amount: b.amount != null && b.amount !== '' ? Number(b.amount) : r0.amount, category: b.category !== undefined ? b.category || null : r0.category, text: b.text ? String(b.text).slice(0, 120) : r0.text, status: ['active', 'paused'].includes(b.status) ? b.status : r0.status };
        if (nx.amount != null && !(nx.amount >= 0)) return json(res, 400, { error: 'Enter the amount.' }); db.prepare('UPDATE rfx_rules SET amount=?, category=?, text=?, status=?, version=version+1, effective=?, updated=? WHERE id=?').run(nx.amount, nx.category, nx.text, nx.status, todayStr(), now(), r0.id);
        db.prepare('INSERT INTO rfx_rule_history(user_id,rule_id,version,data,date,reason) VALUES(?,?,?,?,?,?)').run(uid, r0.id, r0.version + 1, JSON.stringify(nx), todayStr(), String(b.reason || (b.status === 'paused' ? 'paused' : b.status === 'active' ? 'resumed' : 'edited')).slice(0, 120)); return json(res, 200, { rules: rules(uid) }); } } }
    if (p === '/api/ripple/decisions' && m === 'GET') return json(res, 200, { decisions: db.prepare('SELECT * FROM rfx_decisions WHERE user_id=? ORDER BY id DESC').all(uid).map(decOut), note: 'Predictions, what you told me and verified transactions are kept apart. A preview or a declined purchase never counts as money saved.' });
    if (p === '/api/ripple/decisions' && m === 'POST') { const b = await body(req); const status = ['previewed', 'postponed', 'alternative', 'declined', 'purchased'].includes(b.status) ? b.status : null; if (!status) return json(res, 400, { error: 'Choose what you decided.' });
      const pv = preview(uid, b.input || {}); if (pv.error) return json(res, 400, pv); let wl = null;
      if (status === 'postponed') { const rs = rules(uid).find(r => r.status === 'active' && r.kind === 'wait_above' && C(pv.total) > C(r.amount)); const hours = Number(b.waitHours) || (rs && rs.hours) || 24; const days = Math.max(1, Math.ceil(hours / 24));
        const w = db.prepare("INSERT INTO wishlist(user_id,name,amount,method,created,decide_after,status,note) VALUES(?,?,?,?,?,?,'waiting',?)").run(uid, (pv.item || 'Purchase').slice(0, 60), pv.total, pv.method, todayStr(), addDays(todayStr(), days), 'From Before I Buy'); wl = Number(w.lastInsertRowid); }
      const r = db.prepare('INSERT INTO rfx_decisions(user_id,created,updated,item,amount,category,method,status,option,snapshot_id,input,summary,rules_shown,wishlist_id,overrode) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, now(), now(), pv.item || null, pv.total, pv.category || null, pv.method, status, b.option ? String(b.option).slice(0, 80) : null, pv.snapshotId, JSON.stringify(b.input || {}), JSON.stringify(summaryOf(pv)), JSON.stringify(pv.rules || []), wl, status === 'purchased' && (pv.rules || []).length ? 1 : 0);
      DB.audit(db, uid, 'ripple_decision', status); return json(res, 200, { id: Number(r.lastInsertRowid), status, wishlistId: wl, decideAfter: wl ? db.prepare('SELECT decide_after FROM wishlist WHERE id=?').get(wl).decide_after : null, note: status === 'purchased' ? 'Recorded as your decision. The purchase itself is counted once, when it appears in a statement or you add it.' : status === 'postponed' ? 'Saved to your cooling-off list. When it is time, I will run a fresh preview - waiting is not approval.' : 'Recorded. No money is counted as saved.' }); }
    { const dm = p.match(/^\/api\/ripple\/decisions\/(\d+)(?:\/(\w+))?$/); if (dm) { const d0 = db.prepare('SELECT * FROM rfx_decisions WHERE id=? AND user_id=?').get(Number(dm[1]), uid); if (!d0) return json(res, 404, { error: 'Not found.' }); const sub = dm[2];
      if (!sub && m === 'DELETE') { db.prepare('DELETE FROM rfx_decisions WHERE id=?').run(d0.id); return json(res, 200, { ok: true, note: 'Deleted. No transaction was touched.' }); }
      if (!sub && m === 'PUT') { const b = await body(req); const st = ['previewed', 'postponed', 'alternative', 'declined', 'purchased'].includes(b.status) ? b.status : d0.status; const sr = b.selfReport ? JSON.stringify({ feeling: ['worth it', 'regret', 'not sure'].includes(b.selfReport.feeling) ? b.selfReport.feeling : null, note: String(b.selfReport.note || '').slice(0, 200), date: todayStr(), basis: 'self-reported' }) : d0.self_report;
        db.prepare('UPDATE rfx_decisions SET status=?, self_report=?, updated=? WHERE id=?').run(st, sr, now(), d0.id); return json(res, 200, decOut(db.prepare('SELECT * FROM rfx_decisions WHERE id=?').get(d0.id))); }
      if (sub === 'refresh' && m === 'POST') { const pv = preview(uid, JSON.parse(d0.input || '{}')); const was = JSON.parse(d0.summary || '{}'); return json(res, 200, { fresh: pv, before: was, changed: JSON.stringify(summaryOf(pv)) !== JSON.stringify(was), note: 'A fresh preview from today\'s numbers. The earlier one is kept for comparison.' }); }
      if (sub === 'match' && m === 'POST') { const b = await body(req); if (d0.matched_tx_id) return json(res, 200, { matched: d0.matched_tx_id, already: true });
        const used = new Set(db.prepare('SELECT matched_tx_id FROM rfx_decisions WHERE user_id=? AND matched_tx_id IS NOT NULL').all(uid).map(r => r.matched_tx_id)); const day0 = String(d0.created).slice(0, 10);
        const cands = db.prepare("SELECT id,date,description,amount,account_id,source FROM transactions WHERE user_id=? AND amount<0 AND date BETWEEN ? AND ? AND coalesce(xfer,'') NOT IN ('auto','yes','mark','maybe') AND debt_id IS NULL").all(uid, addDays(day0, -2), addDays(day0, 10)).filter(t => !used.has(t.id) && Math.abs(-C(t.amount) - C(d0.amount)) <= Math.max(100, C(d0.amount) * 0.05));
        const pick = b.txId ? cands.find(t => t.id === Number(b.txId)) : cands.length === 1 ? cands[0] : null;
        if (!pick) return json(res, 200, { matched: null, candidates: cands, note: cands.length ? 'More than one transaction could be this purchase - choose the right one.' : 'No matching transaction yet. Add the statement or the purchase by hand when it happens.' });
        db.prepare("UPDATE rfx_decisions SET matched_tx_id=?, actual_amount=?, actual_date=?, status=CASE WHEN status='purchased' OR status='previewed' THEN 'purchased' ELSE status END, reconciled=1, updated=? WHERE id=?").run(pick.id, D(-C(pick.amount)), pick.date, now(), d0.id);
        return json(res, 200, { matched: pick.id, actual: { amount: D(-C(pick.amount)), date: pick.date, source: pick.source === 'manual' ? 'added by you' : 'statement' }, predicted: { amount: d0.amount }, note: 'Matched once. Your transactions are unchanged - this only links the decision to what really happened.' }); } } }
    if (p === '/api/ripple/recovery' && m === 'POST') { const b = await body(req); const over = b.actual != null && b.planned != null ? D(C(b.actual) - C(b.planned)) : Number(b.over); if (!(over > 0)) return json(res, 400, { error: 'Enter what you planned and what you actually spent.' }); return json(res, 200, { ...recoveryView(uid, { over, weeks: Number(b.weeks) || 4 }), planned: b.planned ?? null, actual: b.actual ?? null }); }
    if (p === '/api/ripple/recovery/apply' && m === 'POST') { const b = await body(req); const v = recoveryView(uid, { over: Number(b.over), weeks: Number(b.weeks) || 4 }); const opt = v.options.find(o => o.key === b.option);
      if (!opt || !opt.feasible || opt.key === 'rebuild') return json(res, 400, { error: opt && opt.key === 'rebuild' ? 'Rebuild the plan on Payday - it shows the result before you approve it.' : 'That option is not possible with your numbers.' });
      let before, after; if (opt.key === 'trim') { const per = C(opt.perWeek) * opt.weeks; const room = v.budgets.map(x => ({ ...x, room: Math.max(0, C(x.budget) - C(x.spent || 0)) })).filter(x => x.room > 0); const totalRoom = room.reduce((s2, x) => s2 + x.room, 0); let left = per;
        before = {}; after = {}; for (const [i, x] of room.entries()) { const cut = i === room.length - 1 ? left : Math.min(left, Math.round(per * x.room / totalRoom)); left -= cut; const cur = db.prepare('SELECT amount FROM budgets WHERE user_id=? AND category=?').get(uid, x.category); if (!cur) continue; before[x.category] = cur.amount; after[x.category] = D(Math.max(0, C(cur.amount) - cut)); db.prepare('UPDATE budgets SET amount=? WHERE user_id=? AND category=?').run(after[x.category], uid, x.category); } }
      else { const gid = Number(b.goalId) || (v.options.find(o => o.key === 'goal') || {}).goalId; const g = db.prepare('SELECT * FROM goals WHERE user_id=? AND name=?').get(uid, opt.goal); if (!g) return json(res, 400, { error: 'Goal not found.' }); void gid;
        before = { goalId: g.id, target_date: g.target_date }; const nd = g.target_date ? R.addMonths(g.target_date, 1) : null; after = { goalId: g.id, target_date: nd, note: `${money(opt.amount)} less toward ${g.name} this month` }; if (nd) db.prepare('UPDATE goals SET target_date=? WHERE id=?').run(nd, g.id); }
      const r = db.prepare("INSERT INTO rfx_plan_changes(user_id,decision_id,kind,before,after,status,created) VALUES(?,?,?,?,?,'applied',?)").run(uid, b.decisionId ? Number(b.decisionId) : null, opt.key, JSON.stringify(before), JSON.stringify(after), now());
      DB.audit(db, uid, 'ripple_recovery', opt.key); return json(res, 200, { id: Number(r.lastInsertRowid), applied: opt, before, after, note: 'Applied to your plan. Undo it any time - your transactions are not touched.' }); }
    { const um = p.match(/^\/api\/ripple\/plan-changes\/(\d+)\/undo$/); if (um && m === 'POST') { const ch = db.prepare('SELECT * FROM rfx_plan_changes WHERE id=? AND user_id=?').get(Number(um[1]), uid); if (!ch) return json(res, 404, { error: 'Not found.' }); if (ch.status === 'undone') return json(res, 200, { ok: true, already: true });
      const bf = JSON.parse(ch.before); if (ch.kind === 'trim') for (const [cat, amt] of Object.entries(bf)) db.prepare('UPDATE budgets SET amount=? WHERE user_id=? AND category=?').run(amt, uid, cat); else if (bf.goalId) db.prepare('UPDATE goals SET target_date=? WHERE id=? AND user_id=?').run(bf.target_date, bf.goalId, uid);
      db.prepare("UPDATE rfx_plan_changes SET status='undone', undone=? WHERE id=?").run(now(), ch.id); return json(res, 200, { ok: true, restored: bf }); } }
    if (p === '/api/ripple/plan-changes' && m === 'GET') return json(res, 200, { changes: db.prepare('SELECT * FROM rfx_plan_changes WHERE user_id=? ORDER BY id DESC').all(uid).map(r => ({ ...r, before: JSON.parse(r.before), after: JSON.parse(r.after) })) });
    if (p === '/api/ripple/feedback' && m === 'POST') { const b = await body(req); const sec = String(b.section || '').slice(0, 20); if (!sec) return json(res, 400, { error: 'Which part?' }); db.prepare('INSERT INTO rfx_feedback(user_id,decision_id,section,useful,created) VALUES(?,?,?,?,?)').run(uid, b.decisionId ? Number(b.decisionId) : null, sec, b.useful ? 1 : 0, now()); return json(res, 200, { ok: true }); }
    if (p === '/api/ripple/personalization' && m === 'GET') return json(res, 200, { personalize: fact(uid, 'rfx_personalize') !== 'off', feedback: db.prepare('SELECT section, sum(useful) useful, count(*) - sum(useful) notUseful FROM rfx_feedback WHERE user_id=? GROUP BY section').all(uid) });
    if (p === '/api/ripple/personalization' && m === 'POST') { const b = await body(req); x.P2.setFact(uid, { area: 'ripple', key: 'rfx_personalize', value: b.personalize === false ? 'off' : 'on', kind: 'preference', source: 'you' }); if (b.reset) db.prepare('DELETE FROM rfx_feedback WHERE user_id=?').run(uid); return json(res, 200, { ok: true }); }
    return json(res, 404, { error: 'Not found.' });
  }
  function defaultText(kind, amt, cat) { const m2 = amt != null ? money(amt) : ''; return { per_time: `${cat || 'Purchases'} up to ${m2} each`, daily: `${cat || 'Spending'} up to ${m2} a day`, weekly: `${cat || 'Spending'} up to ${m2} a week`, wait_above: `Wait a day before buying anything over ${m2}`, check_bnpl: 'Check affordability before using pay-later', avoid_overdraft: 'Avoid new overdrafts for wants', protect_goal: 'Protect my goal contribution', review_payday: 'Review my plan before payday' }[kind]; }

  // ---------- FRE-14 / FRE-12 into Financial Outcome Intelligence ----------
  function outcomes(uid) { const ds = db.prepare('SELECT * FROM rfx_decisions WHERE user_id=?').all(uid); const n = s2 => ds.filter(d => d.status === s2).length;
    const rec = ds.filter(d => d.reconciled && d.actual_amount != null).map(d => ({ item: d.item, predicted: d.amount, actual: d.actual_amount, date: d.actual_date, basis: 'verified when matched to a statement row, otherwise added by you' }));
    return { decisions: ds.length, byStatus: { previewed: n('previewed'), postponed: n('postponed'), alternative: n('alternative'), declined: n('declined'), purchased: n('purchased') }, reconciled: rec, overrodeOwnRule: ds.filter(d => d.overrode).length,
      planChanges: db.prepare("SELECT count(*) n FROM rfx_plan_changes WHERE user_id=? AND status='applied'").get(uid).n, usefulSections: db.prepare('SELECT section, sum(useful) useful, count(*) total FROM rfx_feedback WHERE user_id=? GROUP BY section').all(uid),
      note: 'Decisions measure what you chose, not money saved. Money only counts when it shows up in your accounts, and a lower spend in a month is not proof a preview caused it.' }; }
  return { handle, preview, gate, outcomes, recoveryView };
}
module.exports = { makePhase8 };
