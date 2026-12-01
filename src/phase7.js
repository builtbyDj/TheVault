'use strict';
// Visual Financial Challenge Engine routes (owner addendum 2026-11-30). Builds one read-only context from the records the
// app already keeps (goals, debts, accounts, statements, transactions, paychecks, payday plans, lessons, quiz, credit,
// subscriptions) and hands it to src/vfc.js. Stored here: the challenge definitions, their history and the person's own
// day/deposit entries - never balances. Nothing here moves money or changes a plan without an explicit request.
const V = require('./vfc'); const INT = require('./integrity');
const C = x => Math.round(Number(x || 0) * 100), Dd = c => Math.round(c) / 100;

function makePhase7(x) {
  const { db, json, body, todayStr, D, compute, xCtx, paydayBuild, P1, P2 } = x;
  const now = () => new Date().toISOString();

  // ---------- context from existing records ----------
  function coverageFn(uid) {
    const accts = db.prepare("SELECT id,type FROM accounts WHERE user_id=? AND active IS NOT 0 AND type IN ('checking','savings','credit card','cash','wallet')").all(uid).filter(a => a.type !== 'cash');
    const st = db.prepare('SELECT account_id,period_start,period_end FROM statements WHERE user_id=? AND period_start IS NOT NULL AND period_end IS NOT NULL').all(uid);
    if (!accts.length) return () => false; return d => accts.every(a => st.some(s => s.account_id === a.id && s.period_start <= d && s.period_end >= d));
  }
  function ctxFor(uid, ch) {
    const st = compute(db, uid); const today = todayStr(); const c = xCtx(uid); const P = st.profile; const v = k => P[k] && P[k].value;
    const g = paydayBuild(uid, 26); const plans = g.plans || []; const next = plans.find(p => p.payDate >= today);
    const free = next ? Dd(Math.max(0, C(next.income) - C(next.mustHaveTotal) - (next.unfunded || []).reduce((s, u) => s + C(u.short), 0))) : null;
    const confirmedPlans = plans.filter(p => p.confirmed); const onTime = confirmedPlans.filter(p => p.lines.filter(l => l.kind === 'min' && l.amount > 0).every(l => (p.confirmed[l.key] ?? 0) + 0.005 >= l.amount)).length;
    const debts = db.prepare('SELECT id,name,balance,apr,prov_balance,card_limit,balance_date FROM debts WHERE user_id=?').all(uid).map(d => ({ id: d.id, name: d.name, balance: d.balance || 0, apr: d.apr, prov: d.prov_balance === 'verified' ? 'verified' : 'self-reported', limit: d.card_limit, balanceDate: d.balance_date }));
    const evid = masteryEvidence(uid);
    return { today, st, c, goals: db.prepare('SELECT id,name,target,saved,account_id,target_date FROM goals WHERE user_id=?').all(uid), debts,
      savings: { confirmed: st.savingsVerified, selfReported: v('emergency_saved') != null && v('emergency_saved') !== '' ? Number(v('emergency_saved')) : null },
      txs: db.prepare('SELECT id,date,amount,category,description,account_id,xfer,debt_id FROM transactions WHERE user_id=?').all(uid).map(t => ({ ...t, xfer: ['auto', 'yes', 'mark', 'maybe'].includes(t.xfer) ? t.xfer : null })),
      covered: coverageFn(uid), accounts: db.prepare('SELECT id,name,type FROM accounts WHERE user_id=?').all(uid),
      entries: ch ? db.prepare('SELECT * FROM vfc_entries WHERE user_id=? AND challenge_id=? ORDER BY date').all(uid, ch.id) : [],
      paydays: plans.map(p => p.payDate), schedule: v('pay_schedule') || null, payAnchor: v('next_payday') || null, freePerPaycheck: free, flowShortfall: c.flowShortfall,
      subs: subsList(uid, st), scores: db.prepare('SELECT score,date,source FROM credit_scores WHERE user_id=? ORDER BY date').all(uid), util: c.util ? c.util.overall : null, onTimeMinimums: onTime,
      mastery: V.mastery(evid, today), lessons: db.prepare('SELECT lesson FROM lesson_progress WHERE user_id=?').all(uid), wishlist: db.prepare('SELECT decided FROM wishlist WHERE user_id=? AND decided IS NOT NULL').all(uid),
      profile: { k401_pct: v('k401_pct') }, essentialsMonthly: c.essentials || null, plans };
  }
  function subsList(uid, st) { const rev = Object.fromEntries(db.prepare('SELECT * FROM sub_reviews WHERE user_id=?').all(uid).map(r => [r.key, r])); const items = (st.subscriptions && (st.subscriptions.items || st.subscriptions.list)) || [];
    return items.map(s => { const key = s.key || s.name; const r = rev[key] || {}; return { key, name: s.name || key, amount: s.amount || s.monthly || null, decision: r.decision || null, updated: r.updated || null }; }); }

  // ---------- mastery evidence: lessons read and checked, the knowledge quiz by topic, scenario answers ----------
  const LESSON_TOPIC = l => /budget|cash_flow|basics|paycheck/.test(l) ? 'budgeting' : /score|utiliz|statement|credit|card/.test(l) ? 'credit' : /apr|compound|debt|avalanche|snowball|loan|bnpl|payday_loan/.test(l) ? 'debt' : /emergency/.test(l) ? 'emergency' : /sinking/.test(l) ? 'sinking' : /index|etf|invest|risk/.test(l) ? 'index' : /retire|401|ira|match/.test(l) ? 'retirement' : /tax|w4|withhold|income|side/.test(l) ? 'taxes' : /insur/.test(l) ? 'insurance' : null;
  const QUIZ_TOPIC = { Budgeting: 'budgeting', Planning: 'budgeting', Credit: 'credit', Debt: 'debt', Interest: 'debt', Savings: 'emergency', Investing: 'index', Retirement: 'retirement' };
  function masteryEvidence(uid) {
    const ev = [];
    for (const l of db.prepare('SELECT * FROM lesson_progress WHERE user_id=?').all(uid)) { const t = LESSON_TOPIC(l.lesson); if (!t) continue; const d = String(l.read_at || '').slice(0, 10) || todayStr(); ev.push({ topic: t, kind: 'lesson', correct: null, date: d, item: l.lesson }); if (l.reviews > 0) ev.push({ topic: t, kind: 'check', correct: (l.correct || 0) > 0, date: d, item: l.lesson }); }
    for (const q of db.prepare('SELECT ts,scores FROM quiz_results WHERE user_id=?').all(uid)) { let s = {}; try { s = JSON.parse(q.scores || '{}'); } catch {} for (const [k, val] of Object.entries(s)) { const t = QUIZ_TOPIC[k]; if (t && val != null) ev.push({ topic: t, kind: 'quiz', correct: Number(val) >= 70, date: String(q.ts).slice(0, 10), item: 'knowledge check ' + k + ' ' + Math.round(val) + '%' }); } }
    for (const m of db.prepare('SELECT * FROM vfc_mastery WHERE user_id=?').all(uid)) ev.push({ topic: m.topic, kind: m.kind, correct: !!m.correct, date: m.date, item: m.item });
    return ev;
  }

  // ---------- records ----------
  const rowOut = r => ({ ...r, rules: JSON.parse(r.rules || '{}'), baseline: JSON.parse(r.baseline || '{}') });
  const getCh = (uid, id) => { const r = db.prepare('SELECT * FROM vfc_challenges WHERE id=? AND user_id=?').get(Number(id), uid); return r ? rowOut(r) : null; };
  function baselineOf(ctx, tpl, ch) { const b = { savingsConfirmed: ctx.savings.confirmed, savingsSelf: ctx.savings.selfReported, totalDebt: Dd(ctx.debts.reduce((s, d) => s + C(d.balance), 0)), date: ctx.today };
    b.util = ctx.util;
    if (tpl.kind === 'debt' && ch.debt_id) { const d = ctx.debts.find(z => z.id === ch.debt_id); b.debts = d ? { [d.id]: d.balance } : {}; b.debtsVerified = !!(d && d.prov === 'verified'); }
    if (tpl.kind === 'debtall') { const inc = ctx.debts.filter(d => d.balance > 0 && (!ch.rules.include || ch.rules.include.includes(d.id))); b.debts = Object.fromEntries(inc.map(d => [d.id, d.balance])); b.debtsVerified = inc.length > 0 && inc.every(d => d.prov === 'verified'); }
    if (ch.goal_id) { const g = ctx.goals.find(z => z.id === ch.goal_id); b.goalSaved = g ? g.saved : 0; } return b; }
  function view(uid, ch, ctx) { ctx = ctx || ctxFor(uid, ch); ctx.entries = db.prepare('SELECT * FROM vfc_entries WHERE user_id=? AND challenge_id=? ORDER BY date').all(uid, ch.id);
    const ev = V.evaluate(ch, ctx); const hist = db.prepare('SELECT date,action,from_status,to_status,version,reason FROM vfc_events WHERE user_id=? AND challenge_id=? ORDER BY id').all(uid, ch.id);
    return { id: ch.id, template: ch.template, title: ch.title, status: ch.status, version: ch.version, start: ch.start, end: ch.end, goalId: ch.goal_id, debtId: ch.debt_id, rules: ch.rules, progress: ev, history: hist, next: nextAction(ch, ev) }; }
  function nextAction(ch, ev) { if (ch.status === 'paused') return 'Paused - resume when you are ready.'; if (ev.ineligible) return ev.ineligible; if (ev.done) return 'Target reached. Mark it complete, or keep going.';
    const k = V.byKey[ch.template].kind; return k === 'nospend' ? 'Mark today when it ends, or add a statement and I will check it.' : k === 'deposits' || k === 'paychecks' ? 'Record this week\'s deposit (or add a savings statement).' : k === 'debt' || k === 'debtall' ? 'Update the balance from your next statement.' : k === 'goal' ? 'Add to the goal from Payday or the Goal Architect.' : k === 'awareness' ? 'Review today\'s spending.' : 'Keep going - progress updates from your records.'; }

  // ---------- trackers (VFC-03, 04, 06) ----------
  function sinking(uid) { const ctx = ctxFor(uid); const st = ctx.st; const PD = require('./payday');
    const conf = db.prepare('SELECT pay_date,confirmed FROM paychecks WHERE user_id=? AND confirmed IS NOT NULL').all(uid).map(r => { let o = {}; try { o = JSON.parse(r.confirmed); } catch {} return { date: r.pay_date, o }; });
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const blocks = (db.prepare("SELECT value FROM facts WHERE user_id=? AND key='vfc_blocks' ORDER BY updated DESC LIMIT 1").get(uid) || {}).value;
    const funds = []; for (const b of st.bills.filter(b => !b.cancelled && PD.SINKING.includes(b.frequency))) { const bb = { name: b.name, amount: b.amount, frequency: b.frequency, dueMonth: b.due_month, dueDay: b.due_day, dueDate: b.due_date }; const due = PD.nextDue(bb, ctx.today);
      const step = b.frequency === 'quarterly' ? 3 : b.frequency === 'semiannual' ? 6 : 12; const prevDue = due && b.frequency !== 'once' ? (() => { const dt = new Date(due + 'T00:00:00Z'); dt.setUTCMonth(dt.getUTCMonth() - step); return dt.toISOString().slice(0, 10); })() : null;
      const key = 'sink:' + norm(b.name) + '|'; const alloc = conf.filter(r => !prevDue || r.date > prevDue).reduce((s, r) => s + Object.entries(r.o).filter(([k]) => k.startsWith(key)).reduce((a, [, val]) => a + C(val), 0), 0);
      const planned = ctx.plans.filter(p => !p.confirmed && p.payDate >= ctx.today && (!due || p.payDate < due)).reduce((s, p) => s + p.lines.filter(l => l.kind === 'sinking' && l.bill === b.name).reduce((a, l) => a + C(l.amount), 0), 0);
      funds.push({ id: 'bill:' + b.id, name: b.name, target: b.amount, allocated: Dd(alloc), planned: Dd(planned), due, source: 'yearly or one-time bill', blocks: Number(blocks) || 10 }); }
    for (const g of ctx.goals) funds.push({ id: 'goal:' + g.id, name: g.name, target: g.target, allocated: g.saved || 0, planned: 0, due: g.target_date || null, source: 'goal', blocks: Number(blocks) || 10 });
    return { ...V.sinkingColumns(funds, { today: ctx.today, paydays: ctx.paydays, freePerPaycheck: ctx.freePerPaycheck }), freePerPaycheck: ctx.freePerPaycheck, asOf: ctx.today }; }
  // ---------- VFC-04 milestones: rebuilt from the balance history and kept; withdrawn ones never come back from the same entry ----------
  function syncMilestones(uid) {
    const by = {}; for (const f of db.prepare("SELECT id,entity_id,value,as_of,source FROM field_log WHERE user_id=? AND entity='debt' AND field='balance'").all(uid)) (by[f.entity_id] ||= []).push(f);
    const now = Object.fromEntries(db.prepare('SELECT id,name FROM debts WHERE user_id=?').all(uid).map(d => [d.id, d.name])); const pk = Object.fromEntries(db.prepare('SELECT debt_id,name FROM debt_peaks WHERE user_id=?').all(uid).map(p => [p.debt_id, p.name])); const out = {};
    for (const [id0, hist] of Object.entries(by)) { const id = Number(id0); const rows = db.prepare('SELECT * FROM vfc_milestones WHERE user_id=? AND debt_id=?').all(uid, id); const r = V.debtMilestones(hist, { withdrawn: rows.filter(x => x.status === 'withdrawn').map(x => x.fp) });
      const name = now[id] || pk[id] || (rows[0] && rows[0].debt_name) || 'A removed debt';
      for (const m of r.milestones) { const ex = rows.find(x => x.threshold === m.threshold);
        if (!ex) db.prepare("INSERT INTO vfc_milestones(user_id,debt_id,debt_name,threshold,basis,date,first_date,balance,peak,source,fp,status,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,'achieved',?,?)").run(uid, id, name, m.threshold, m.basis, m.date, m.date, m.balance, m.peak, m.source, m.fp, now0(), now0());
        else if ((ex.status === 'achieved' && ex.basis !== 'verified' && m.basis === 'verified') || (ex.status === 'withdrawn' && m.basis === 'verified' && m.fp !== ex.fp)) db.prepare("UPDATE vfc_milestones SET basis='verified', status='achieved', date=?, balance=?, peak=?, source=?, fp=?, updated=? WHERE id=?").run(m.date, m.balance, m.peak, m.source, m.fp, now0(), ex.id); }
      out[id] = { ...r, name, removed: !now[id] }; }
    return out;
  }
  const now0 = () => new Date().toISOString();
  function milestoneRows(uid) { return db.prepare('SELECT id,debt_id,debt_name,threshold,basis,date,first_date,balance,peak,source,status,reason FROM vfc_milestones WHERE user_id=? ORDER BY debt_id, threshold').all(uid); }
  function debts(uid) { const ctx = ctxFor(uid); const peaks = Object.fromEntries(db.prepare('SELECT debt_id,peak FROM debt_peaks WHERE user_id=?').all(uid).map(p => [p.debt_id, p.peak]));
    const hist = syncMilestones(uid); const ms = milestoneRows(uid);
    const rows = ctx.debts.map(d => { const h = hist[d.id]; const B = h && h.peak != null ? Math.max(h.peak, d.balance || 0) : Math.max(peaks[d.id] || 0, d.balance || 0); const g = V.debtGrid({ baseline: B, current: d.balance, cell: V.niceCell(B), asOf: d.balanceDate, source: d.prov === 'verified' ? 'statement' : 'self-reported' }); return { id: d.id, name: d.name, apr: d.apr, grid: g, basis: d.prov, best: h ? h.best : null, belowBest: !!(h && h.belowBest), milestones: ms.filter(m => m.debt_id === d.id) }; });
    const B = rows.reduce((s, r) => s + C(r.grid.baseline || 0), 0), cur = rows.reduce((s, r) => s + C(r.grid.current || 0), 0); const all = V.debtGrid({ baseline: Dd(B), current: Dd(cur), cell: V.niceCell(Dd(B)), source: rows.every(r => r.basis === 'verified') ? 'statement' : 'mixed' });
    const removed = Object.entries(hist).filter(([, h]) => h.removed).map(([id, h]) => ({ id: Number(id), name: h.name, milestones: ms.filter(m => m.debt_id === Number(id)) })).filter(r => r.milestones.length);
    return { debts: rows, combined: all, removed, milestoneNote: 'Milestones are the first time a debt reached 25%, 50%, 75% of its highest balance paid down, or was paid off. Verified ones come from statements; typed balances are self-reported. A correction never counts, and deleting a debt never creates one. If you borrow again, current progress falls but milestones you reached stay in your history.', note: 'Each grid starts from the highest balance on record for that debt. A cell fills as the balance falls - interest and fees are not progress, and new borrowing empties cells again. Statement balances are verified; typed balances are self-reported.' }; }
  function emergency(uid) { const ctx = ctxFor(uid); const t = (db.prepare("SELECT value FROM facts WHERE user_id=? AND key='vfc_emergency_target' ORDER BY updated DESC LIMIT 1").get(uid) || {}).value;
    const target = Number(t) > 0 ? Number(t) : ctx.c.starterTarget || null;
    // each dollar once: savings already held in other goals' buckets are not emergency money (a goal named for the emergency fund is the same money)
    const held = ctx.goals.filter(g => !/emergency/i.test(g.name)).reduce((s, g) => s + C(g.saved || 0), 0); const less = v => v == null ? null : Dd(Math.max(0, C(v) - held));
    return { ...V.emergencyJar({ confirmed: less(ctx.savings.confirmed), selfReported: less(ctx.savings.selfReported), target, essentialsMonthly: ctx.essentialsMonthly, irregularIncome: (ctx.st.profile.pay_schedule || {}).value === 'irregular' }), inGoals: Dd(held), perPaycheckFree: ctx.freePerPaycheck }; }

  // ---------- recommendations (VFC-09) ----------
  function signals(uid) { const ctx = ctxFor(uid); const c = ctx.c; const t90 = V.addDays(ctx.today, -90), t60 = V.addDays(ctx.today, -60);
    const fees = ctx.txs.filter(x => x.date >= t90 && x.amount < 0 && /overdraft|\bnsf\b|insufficient funds/i.test(String(x.description) + ' ' + String(x.category))).length; const sav = new Set(ctx.accounts.filter(a => a.type === 'savings').map(a => a.id));
    const dining = (c.st.categoryMonthlyAvg || {}); const dm = ['Dining', 'Food delivery', 'Restaurants', 'Fast food', 'Coffee'].reduce((s, k) => s + (dining[k] || 0), 0); const flex = c.st.flow ? c.st.flow.flexible : null;
    const veh = (ctx.st.bills || []).find(b => /registration|car insurance|auto insurance|inspection|tires|maintenance/i.test(b.name) && ['yearly', 'quarterly', 'once'].includes(b.frequency));
    const dna = db.prepare("SELECT key FROM facts WHERE user_id=? AND area='dna' AND value='confirmed'").all(uid).map(f => f.key.replace('profile:', ''));
    const declined = db.prepare("SELECT reason FROM vfc_events WHERE user_id=? AND challenge_id IS NULL AND action='declined'").all(uid).map(r => r.reason);
    const active = db.prepare("SELECT template FROM vfc_challenges WHERE user_id=? AND status IN ('active','paused','draft')").all(uid).map(r => r.template);
    const q = db.prepare('SELECT scores FROM quiz_results WHERE user_id=? ORDER BY id DESC LIMIT 1').get(uid); let iq = null; try { const s = q ? JSON.parse(q.scores) : null; iq = s && s.Investing != null ? Math.round(s.Investing) : null; } catch {}
    const last = ctx.txs.reduce((m, x) => x.date > m ? x.date : m, ''); const stale = last && V.daysBetween(last, ctx.today) > 45 ? V.daysBetween(last, ctx.today) : 0;
    return { today: ctx.today, incomeKnown: !!(c.incomeMonthly || c.st.income.monthly), flowShortfall: c.flowShortfall, overdraftFees90: fees, utilization: ctx.util, savings: ctx.savings.confirmed ?? ctx.savings.selfReported ?? 0, freeMonthly: c.surplus,
      diningMonthly: Math.round(dm), diningShare: flex ? Math.round(dm / flex * 100) : 0, withdrawals60: ctx.txs.filter(x => sav.has(x.account_id) && x.amount < 0 && x.date >= t60).length, dna, vehicleSoon: veh ? veh.name : null, investQuiz: iq, goals: ctx.goals.length, budgetAbandoned: stale, declined, active }; }

  // ---------- routes ----------
  async function handle(uid, p, m, url, req, res) {
    if (!p.startsWith('/api/vfc')) return undefined;
    if (p === '/api/vfc/catalog' && m === 'GET') return json(res, 200, { templates: V.CATALOG.map(t => ({ id: t.id, key: t.key, title: t.title, kind: t.kind, purpose: t.purpose, defaults: t.defaults })) });
    if (p === '/api/vfc' && m === 'GET') { const ctx = ctxFor(uid); const rows = db.prepare('SELECT * FROM vfc_challenges WHERE user_id=? ORDER BY id DESC').all(uid).map(rowOut);
      const list = rows.map(ch => view(uid, ch, { ...ctx })); return json(res, 200, { active: list.filter(c => ['active', 'paused', 'draft'].includes(c.status)), history: list.filter(c => ['completed', 'ended', 'archived'].includes(c.status)), allocation: V.allocation(rows.filter(r => ['active', 'paused'].includes(r.status)), ctx.goals), today: ctx.today }); }
    if (p === '/api/vfc/recommend' && m === 'GET') { const ig = INT.forUser(db, uid, todayStr()); if (ig.suspend.recommendations) return json(res, 200, { items: [], withheld: ig.suspend.recommendations, clarify: 'Challenge suggestions are paused until your records are complete and current: ' + ig.issues.filter(i => i.suspends.includes('recommendations')).map(i => i.text).join(' ') }); return json(res, 200, V.recommend(signals(uid))); }
    if (p === '/api/vfc/decline' && m === 'POST') { const b = await body(req); if (!V.byKey[b.key]) return json(res, 400, { error: 'Unknown challenge.' }); db.prepare("INSERT INTO vfc_events(user_id,challenge_id,date,action,reason,created) VALUES(?,NULL,?,'declined',?,?)").run(uid, todayStr(), b.key, now()); return json(res, 200, { ok: true }); }
    if (p === '/api/vfc/sinking' && m === 'GET') return json(res, 200, sinking(uid));
    if (p === '/api/vfc/debts' && m === 'GET') return json(res, 200, debts(uid));
    if (p === '/api/vfc/milestones' && m === 'GET') { syncMilestones(uid); return json(res, 200, { milestones: milestoneRows(uid) }); }
    { const wm = p.match(/^\/api\/vfc\/milestones\/(\d+)\/withdraw$/); if (wm && m === 'POST') { const b = await body(req); const r = db.prepare('SELECT * FROM vfc_milestones WHERE id=? AND user_id=?').get(Number(wm[1]), uid); if (!r) return json(res, 404, { error: 'Not found.' });
      db.prepare("UPDATE vfc_milestones SET status='withdrawn', reason=?, updated=? WHERE id=?").run(String(b.reason || 'You said that balance change was a correction, not a payment.').slice(0, 200), now0(), r.id); syncMilestones(uid); return json(res, 200, { milestones: milestoneRows(uid) }); } }
    if (p === '/api/vfc/emergency' && m === 'GET') return json(res, 200, emergency(uid));
    if (p === '/api/vfc/settings' && m === 'POST') { const b = await body(req); const P2f = (key, val) => P2.setFact(uid, { area: 'challenges', key, value: String(val), kind: 'preference', source: 'you' });
      if (b.emergencyTarget != null) { if (!(Number(b.emergencyTarget) > 0)) return json(res, 400, { error: 'Enter a target above zero.' }); P2f('vfc_emergency_target', Number(b.emergencyTarget)); }
      if (b.blocks != null) { const n = Math.round(Number(b.blocks)); if (!(n >= 4 && n <= 50)) return json(res, 400, { error: 'Choose 4 to 50 blocks.' }); P2f('vfc_blocks', n); } return json(res, 200, { ok: true }); }
    if (p === '/api/vfc/mastery' && m === 'GET') { const ev = masteryEvidence(uid); return json(res, 200, { topics: V.mastery(ev, todayStr()), levels: V.LEVELS, scenarios: Object.fromEntries(Object.entries(V.SCENARIOS).map(([k, list]) => [k, list.map(([q, o], i) => ({ i, q, o }))])),
      rubric: ['Learning: you started (a lesson or an attempt).', 'Understanding: a correct quick check or knowledge-check score of 70% or more for the topic.', 'Applying: a real-life scenario answered correctly.', 'Proficient: scenarios answered correctly at least 14 days apart, the latest one right.'], note: 'Reading a lesson alone is Learning, not proficiency. Nothing here asks you to spend or invest real money.' }); }
    if (p === '/api/vfc/mastery' && m === 'POST') { const b = await body(req); const list = V.SCENARIOS[b.topic]; if (!list || !list[b.i]) return json(res, 400, { error: 'Unknown question.' }); const ok = Number(b.answer) === list[b.i][2];
      db.prepare('INSERT INTO vfc_mastery(user_id,topic,kind,item,correct,date) VALUES(?,?,?,?,?,?)').run(uid, b.topic, 'scenario', 'scenario ' + b.i, ok ? 1 : 0, todayStr()); return json(res, 200, { correct: ok, answer: list[b.i][1][list[b.i][2]], level: V.masteryLevel(b.topic, masteryEvidence(uid), todayStr()) }); }
    if ((p === '/api/vfc/preview' || p === '/api/vfc') && m === 'POST') { const b = await body(req); const tpl = V.byKey[b.template]; if (!tpl) return json(res, 400, { error: 'Pick a challenge.' });
      if (b.start != null && b.start !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.start))) return json(res, 400, { error: 'Enter a start date.' });
      const ctx = ctxFor(uid); const rules = { ...tpl.defaults, ...(b.rules || {}) }; for (const k of ['amount', 'target', 'weekly', 'days', 'max', 'cells']) if (rules[k] != null && !(Number(rules[k]) >= 0)) return json(res, 400, { error: `${k} must be a number of zero or more.` });
      if (tpl.kind === 'debt' && !ctx.debts.some(d => d.id === Number(b.debtId))) return json(res, 400, { error: 'Pick the card or debt.' }); if (b.goalId != null && b.goalId !== '' && !ctx.goals.some(g => g.id === Number(b.goalId))) return json(res, 400, { error: 'Pick one of your goals.' });
      const ch = { id: 0, template: tpl.key, title: String(b.title || tpl.title).slice(0, 80), status: 'draft', rules, version: 1, start: b.start || ctx.today, end: rules.days ? V.addDays(b.start || ctx.today, rules.days - 1) : null, goal_id: b.goalId ? Number(b.goalId) : null, debt_id: b.debtId ? Number(b.debtId) : null };
      ch.baseline = baselineOf(ctx, tpl, ch); ctx.entries = [];
      // affordability (T07): a per-paycheck savings commitment is checked against what the next plan can give after must-haves
      const per = tpl.kind === 'deposits' ? Dd(C(rules.weekly) * (ctx.schedule === 'weekly' ? 1 : ctx.schedule === 'biweekly' ? 2 : 2)) : tpl.kind === 'paychecks' ? rules.amount : null; const aff = per != null ? V.affordability(per, ctx.freePerPaycheck) : null;
      const ev = V.evaluate(ch, ctx); if (p === '/api/vfc/preview') return json(res, 200, { preview: ev, affordability: aff, baseline: ch.baseline, note: 'A preview changes nothing.' });
      if (aff && aff.status === 'gap' && !b.acceptGap) return json(res, 409, { error: aff.note, affordability: aff });
      const r = db.prepare('INSERT INTO vfc_challenges(user_id,template,title,status,rules,version,start,end,goal_id,debt_id,baseline,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, ch.template, ch.title, b.activate === false ? 'draft' : 'active', JSON.stringify(rules), 1, ch.start, ch.end, ch.goal_id, ch.debt_id, JSON.stringify(ch.baseline), now(), now());
      const id = Number(r.lastInsertRowid); db.prepare('INSERT INTO vfc_events(user_id,challenge_id,date,action,from_status,to_status,version,rules_after,created) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, id, ctx.today, b.activate === false ? 'created' : 'approved', null, b.activate === false ? 'draft' : 'active', 1, JSON.stringify(rules), now());
      D.audit(db, uid, 'vfc_create', tpl.key); return json(res, 200, view(uid, getCh(uid, id))); }
    const mm = p.match(/^\/api\/vfc\/(\d+)(?:\/(\w+))?$/); if (!mm) return json(res, 404, { error: 'Not found.' }); const ch = getCh(uid, mm[1]); if (!ch) return json(res, 404, { error: 'Not found.' }); const sub = mm[2];
    if (!sub && m === 'GET') return json(res, 200, view(uid, ch));
    if (!sub && m === 'DELETE') { db.prepare('DELETE FROM vfc_entries WHERE user_id=? AND challenge_id=?').run(uid, ch.id); db.prepare('DELETE FROM vfc_events WHERE user_id=? AND challenge_id=?').run(uid, ch.id); db.prepare('DELETE FROM vfc_challenges WHERE id=?').run(ch.id); return json(res, 200, { ok: true, note: 'Deleted with its history. Your transactions, goals and balances are unchanged.' }); }
    if (sub === 'action' && m === 'POST') { const b = await body(req); const r = V.transition(ch, b.action, { today: todayStr(), rules: b.rules, reason: b.reason ? String(b.reason).slice(0, 200) : null }); if (r.error) return json(res, 400, { error: r.error }); if (r.unchanged) return json(res, 200, { ...view(uid, ch), unchanged: true });
      const n = r.ch; let baseline = ch.baseline; if (b.action === 'restart') baseline = baselineOf(ctxFor(uid), V.byKey[ch.template], n);
      db.prepare('UPDATE vfc_challenges SET status=?,rules=?,version=?,start=?,end=?,baseline=?,updated=? WHERE id=?').run(n.status, JSON.stringify(n.rules), n.version, n.start, n.end, JSON.stringify(baseline), now(), ch.id);
      db.prepare('INSERT INTO vfc_events(user_id,challenge_id,date,action,from_status,to_status,version,rules_before,rules_after,reason,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(uid, ch.id, r.event.date, r.event.action, r.event.from, r.event.to, r.event.version, r.event.rulesBefore ? JSON.stringify(r.event.rulesBefore) : null, r.event.rulesAfter ? JSON.stringify(r.event.rulesAfter) : null, r.event.reason, now());
      return json(res, 200, view(uid, getCh(uid, ch.id))); }
    if (sub === 'entry' && m === 'POST') { const b = await body(req); const kinds = ['day', 'deposit', 'reviewed', 'decision', 'emergency', 'progress']; if (!kinds.includes(b.kind)) return json(res, 400, { error: 'Unknown entry.' });
      const date = String(b.date || todayStr()).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'Enter a date.' }); if (date > todayStr()) return json(res, 400, { error: 'A day that has not happened yet cannot be recorded.' });
      if (b.kind === 'day' && !['ok', 'spent', 'clear'].includes(b.value)) return json(res, 400, { error: 'Mark the day as kept or spent.' }); const amt = b.amount != null ? Number(b.amount) : null; if (['deposit', 'progress'].includes(b.kind) && ch.rules.unit !== 'count' && !(amt > 0)) return json(res, 400, { error: 'Enter an amount above zero.' });
      if (b.kind === 'day' && b.value === 'clear') { db.prepare("DELETE FROM vfc_entries WHERE user_id=? AND challenge_id=? AND kind='day' AND date=?").run(uid, ch.id, date); return json(res, 200, view(uid, ch)); }
      // a deposit you type and the matching statement row count once; the entry is upgraded to verified when it matches (T08)
      let source = 'you', ref = String(b.ref || ''); if (b.kind === 'deposit') { const sav = new Set(db.prepare("SELECT id FROM accounts WHERE user_id=? AND type='savings'").all(uid).map(a => a.id)); const used = new Set(db.prepare("SELECT ref FROM vfc_entries WHERE user_id=? AND challenge_id=? AND kind='deposit' AND source='statement'").all(uid, ch.id).map(r => r.ref));
        const tx = db.prepare('SELECT id,date,amount,account_id FROM transactions WHERE user_id=? AND amount>0 AND ABS(amount-?)<0.005 AND date BETWEEN ? AND ?').all(uid, amt, V.addDays(date, -3), V.addDays(date, 3)).find(t => sav.has(t.account_id) && !used.has('tx:' + t.id));
        if (tx) { source = 'statement'; ref = 'tx:' + tx.id; } else if (!ref) ref = 'you:' + date + ':' + C(amt); }
      if (b.kind === 'day' || b.kind === 'reviewed') ref = '';
      db.prepare('INSERT INTO vfc_entries(user_id,challenge_id,date,kind,value,amount,ref,source,created) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(challenge_id,date,kind,ref) DO UPDATE SET value=excluded.value, amount=excluded.amount, source=excluded.source').run(uid, ch.id, date, b.kind, b.value != null ? String(b.value).slice(0, 40) : null, amt, ref, source, now());
      return json(res, 200, { ...view(uid, ch), recorded: { kind: b.kind, date, source } }); }
    if (sub === 'match' && m === 'POST') { // upgrade typed deposits that a later statement now shows (idempotent)
      const sav = new Set(db.prepare("SELECT id FROM accounts WHERE user_id=? AND type='savings'").all(uid).map(a => a.id)); let n = 0;
      for (const e of db.prepare("SELECT * FROM vfc_entries WHERE user_id=? AND challenge_id=? AND kind='deposit' AND source='you'").all(uid, ch.id)) { const used = new Set(db.prepare("SELECT ref FROM vfc_entries WHERE user_id=? AND challenge_id=? AND source='statement'").all(uid, ch.id).map(r => r.ref));
        const tx = db.prepare('SELECT id,account_id FROM transactions WHERE user_id=? AND amount>0 AND ABS(amount-?)<0.005 AND date BETWEEN ? AND ?').all(uid, e.amount, V.addDays(e.date, -3), V.addDays(e.date, 3)).find(t => sav.has(t.account_id) && !used.has('tx:' + t.id));
        if (tx) { db.prepare("UPDATE vfc_entries SET source='statement', ref=? WHERE id=?").run('tx:' + tx.id, e.id); n++; } } return json(res, 200, { ...view(uid, ch), upgraded: n }); }
    if (sub === 'outcome' && m === 'GET') return json(res, 200, summarize(uid, ch, ctxFor(uid)));
    return json(res, 404, { error: 'Not found.' });
  }
  // ---------- VFC-11 / VFC-10: challenge results for Financial Outcome Intelligence (Phase 6) ----------
  // Adherence (did the person keep to it) and money (did a measure improve) are kept apart, each with its basis:
  // verified (statements), self-reported (typed), projection (a pace, not a result) or missing (no evidence).
  const NEXT = { save100: 'save500', save500: 'save1000', awareness7: 'nospend15', nospend15: 'intentional30', dining: 'nospend15', cardzero: 'debtfree', overdraft: 'save100', subscriptions: 'dining', intentional30: 'save100', protect: 'save500', literacy: 'invest1' };
  function summarize(uid, ch, ctx) {
    const v = view(uid, ch, { ...ctx }); const ev = v.progress; const tpl = V.byKey[ch.template]; const kind = tpl.kind; const b = ch.baseline || {}; const today = ctx.today;
    const end = ev.end && ev.end < today ? ev.end : today; const days = Math.max(1, V.daysBetween(ch.start, end) + 1); const win = Array.from({ length: days }, (_, i) => V.addDays(ch.start, i)); const cov = win.filter(d => ctx.covered(d)).length;
    const prevS = V.addDays(ch.start, -days), prevE = V.addDays(ch.start, -1); const prevCov = Array.from({ length: days }, (_, i) => V.addDays(prevS, i)).filter(d => ctx.covered(d)).length;
    const spend = (a, z, cats) => ctx.txs.filter(t => t.date >= a && t.date <= z && t.amount < 0 && !t.xfer && !t.debt_id && cats.has(String(t.category || '').toLowerCase())).reduce((s2, t) => s2 - C(t.amount), 0);
    let fin = { measure: null, basis: 'missing', note: 'No record yet shows the money effect.' };
    const both = (before, after, basis, measure, unit, lowerIsBetter) => ({ measure, unit, before, after, change: before == null || after == null ? null : Dd(C(after) - C(before)), better: before == null || after == null ? null : lowerIsBetter ? C(after) < C(before) : C(after) > C(before), basis });
    if (kind === 'savings') { const vC = ctx.savings.confirmed != null && b.savingsConfirmed != null; fin = vC ? both(b.savingsConfirmed, ctx.savings.confirmed, 'verified', 'Savings balance', 'dollars') : b.savingsSelf != null && ctx.savings.selfReported != null ? both(b.savingsSelf, ctx.savings.selfReported, 'self-reported', 'Savings balance', 'dollars') : fin; }
    else if (kind === 'deposits' || kind === 'paychecks') { const en = db.prepare("SELECT amount,source FROM vfc_entries WHERE user_id=? AND challenge_id=? AND kind='deposit'").all(uid, ch.id); const ver = en.filter(e => e.source === 'statement').reduce((s2, e) => s2 + C(e.amount), 0), self = en.filter(e => e.source !== 'statement').reduce((s2, e) => s2 + C(e.amount), 0);
      fin = en.length ? { measure: 'Deposits to savings', unit: 'dollars', verified: Dd(ver), selfReported: Dd(self), change: Dd(ver + self), better: ver + self > 0, basis: self ? (ver ? 'mixed' : 'self-reported') : 'verified' } : fin; }
    else if (kind === 'debt' || kind === 'debtall') { const ids = kind === 'debt' ? [ch.debt_id] : Object.keys(b.debts || {}).map(Number); const live = ids.map(id => ctx.debts.find(d => d.id === id)).filter(Boolean);
      if (live.length) { const before = live.reduce((s2, d) => s2 + C((b.debts || {})[d.id] || 0), 0), after = live.reduce((s2, d) => s2 + C(d.balance), 0); fin = { ...both(Dd(before), Dd(after), live.every(d => d.prov === 'verified') && b.debtsVerified ? 'verified' : 'self-reported', 'Debt balance', 'dollars', true), note: ids.length > live.length ? 'Removed debts are left out.' : null }; } }
    else if (kind === 'category' || kind === 'nospend') { const cats = new Set((kind === 'category' ? ch.rules.categories || tpl.defaults.categories : ch.rules.restricted || tpl.defaults.restricted).map(x => String(x).toLowerCase()));
      fin = cov || prevCov ? { ...both(Dd(spend(prevS, prevE, cats)), Dd(spend(ch.start, end, cats)), cov === days && prevCov === days ? 'verified' : 'verified, incomplete', kind === 'category' ? 'Spending in these categories vs the same number of days before' : 'Spending on paused categories vs the same number of days before', 'dollars', true), coverage: { during: cov, before: prevCov, days } } : fin;
      if (kind === 'category' || kind === 'nospend') { const RP = require('./ripple'); const cmp = RP.comparePeriods({ txs: ctx.txs, category: [...cats], at: ch.start, today, days, covered: ctx.covered, minDays: 7, label: kind === 'category' ? 'these categories' : 'the paused categories', what: 'the challenge' }); fin = { ...fin, comparison: cmp }; } }
    else if (kind === 'overdraft') fin = { ...both(ev.fees.before, ev.fees.during, cov === days ? 'verified' : 'verified, incomplete', 'Overdraft fees (count) vs the same number of days before', 'count', true) };
    else if (kind === 'withdrawals') { const sav = new Set(ctx.accounts.filter(a => a.type === 'savings').map(a => a.id)); const cnt = (a, z) => ctx.txs.filter(t => sav.has(t.account_id) && t.amount < 0 && t.date >= a && t.date <= z).length; fin = sav.size ? both(cnt(prevS, prevE), ev.value, 'verified', 'Unplanned withdrawals from savings vs before', 'count', true) : fin; }
    else if ((kind === 'goal' || kind === 'custom') && ch.goal_id) { const g = ctx.goals.find(z => z.id === ch.goal_id); fin = g ? both(b.goalSaved ?? 0, g.saved || 0, g.account_id ? 'linked account' : 'self-reported', `${g.name} saved`, 'dollars') : fin; }
    else if (kind === 'subs') fin = { measure: 'Subscriptions confirmed gone (no charge for 35+ days)', unit: 'count', before: null, after: ev.confirmedGone.length, change: ev.confirmedGone.length, better: ev.confirmedGone.length > 0 ? true : null, basis: ev.confirmedGone.length ? 'verified' : 'missing' };
    else if (kind === 'credit') fin = b.util != null && ctx.util != null ? both(b.util, ctx.util, 'self-reported', 'Card utilization %', 'percent', true) : fin;
    else fin = { measure: null, basis: 'not a money measure', note: 'This challenge builds a habit or knowledge. Its money effect shows in your other measures, not here.' };
    // a pace is a projection, never a result
    const elapsed = Math.max(1, V.daysBetween(ch.start, today) + 1); let projection = null;
    if (!ev.done && ev.target > 0 && ev.value > 0 && !ev.lowerIsBetter && ['savings', 'deposits', 'paychecks', 'goal', 'debt', 'debtall', 'custom'].includes(kind)) { const left = ev.target - ev.value; const d2 = Math.ceil(left / (ev.value / elapsed)); if (d2 > 0 && d2 < 3650) projection = { text: `At the pace so far, the target would be reached around ${V.addDays(today, d2)}.`, date: V.addDays(today, d2), basis: 'projection' }; }
    const confidence = fin.basis === 'verified' ? (cov === days || !['category', 'nospend', 'overdraft'].includes(kind) ? 'high' : 'medium') : fin.basis === 'verified, incomplete' || fin.basis === 'mixed' || fin.basis === 'linked account' ? 'medium' : fin.basis === 'self-reported' ? 'low' : 'none';
    const adherence = { state: ev.done ? 'target reached' : ['completed', 'ended'].includes(ch.status) ? 'ended before the target' : ch.status === 'paused' ? 'paused' : 'in progress', pct: ev.pct, value: ev.value, target: ev.target, basis: ev.basis };
    const improvement = fin.better === true ? `improved (${fin.basis})` : fin.better === false ? `not improved (${fin.basis})` : fin.basis === 'not a money measure' ? 'not a money measure' : 'unknown - missing evidence';
    const caution = ev.done && fin.better !== true ? 'The challenge target was reached, but that alone does not show your money improved: ' + (fin.basis === 'not a money measure' ? 'this one measures a habit or knowledge.' : fin.better === false ? 'the money measure did not improve.' : 'there is no record yet of the money effect.') : null;
    const ended = ['completed', 'ended'].includes(ch.status) || ev.done || (ev.end && ev.end < today); const nk = NEXT[ch.template];
    const next = !ended ? v.next : fin.better === true && nk ? `Next: ${V.byKey[nk].title}.` : fin.better === false ? 'Try a smaller target, a longer window or a different challenge - nothing is lost.' : fin.basis === 'missing' ? 'Add statements for the challenge period so its money effect can be measured.' : 'Keep the habit going; the monthly review will show whether it lasts.';
    const extra = V.outcome({ ...ch, today }, ev, { coverageDays: ['category', 'nospend', 'overdraft', 'awareness'].includes(kind) ? cov : null, windowDays: days });
    if (fin.comparison) for (const c2 of fin.comparison.confounders || []) if (!extra.confounders.some(x => x === c2) && !/^Statements cover/.test(c2)) extra.confounders.push(c2);
    return { id: ch.id, title: ch.title, template: tpl.id, status: ch.status, period: { start: ch.start, end: ev.end || null }, strategy: { challenge: tpl.title, rules: ch.rules, version: ch.version, changes: v.history.filter(h => h.action === 'adjust').length },
      baseline: { date: b.date || ch.start, savings: b.savingsConfirmed ?? b.savingsSelf ?? null, totalDebt: b.totalDebt ?? null }, adherence, financial: fin, improvement, caution, projection, confidence, coverage: { days: cov, of: days }, confounders: extra.confounders, next, note: extra.note };
  }
  function outcomes(uid) { const ctx = ctxFor(uid); const rows = db.prepare("SELECT * FROM vfc_challenges WHERE user_id=? AND status<>'draft' ORDER BY id").all(uid).map(rowOut); const items = rows.map(ch => summarize(uid, ch, ctx));
    const n = f => items.filter(f).length;
    return { items, summary: { total: items.length, targetReached: n(i => i.adherence.state === 'target reached'), improvedVerified: n(i => i.financial.better === true && /verified/.test(i.financial.basis)), improvedSelfReported: n(i => i.financial.better === true && !/verified/.test(i.financial.basis)), notImproved: n(i => i.financial.better === false), missingEvidence: n(i => i.financial.better == null && i.financial.basis !== 'not a money measure'), reachedWithoutMeasuredImprovement: n(i => i.adherence.state === 'target reached' && i.financial.better !== true),
      note: 'Reaching a challenge target and money improving are counted separately. A result counts as verified only when statements cover it; projections are paces, not results.' } }; }
  return { handle, ctxFor, sinking, debts, emergency, signals, masteryEvidence, syncMilestones, outcomes, summarize };
}
module.exports = { makePhase7 };
