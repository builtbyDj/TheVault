'use strict';
// Phase 5: one coach (repairs R-04). Every question goes through one orchestrator: references like "that card" are resolved
// (or asked about), the question is routed to a specialist, specialists call allowlisted read-only tools, a conductor applies
// the shared safety policy and orders perspectives, and every answer carries its evidence (tool + data version), assumptions
// and unknowns. Model reasoning is optional, off by owner decision, gated by logged consent, and any model text must pass
// output validation or is replaced by the deterministic answer. The coach proposes; it never moves money or bypasses review.
const C2 = require('./coach2'), CP = require('./coachparse'), { makeSkills } = require('./coachskills'), S = require('./scenarios'), LN = require('./loans'), DEBT = require('./debt'), AC = require('./academy'), SAFETY = require('./safety');
const money = x => (x < 0 ? '-$' : '$') + Math.abs(Number(x)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const LAYERS = ['fact', 'commitment', 'preference', 'decision', 'context'];
const FEATURES = { external_ai: 'Send a summary of your numbers (no account numbers, no documents) to an AI model for explanations', document_ai: 'Send a document\'s text to an AI model to read it' };

const PER = require('./periods');
function makePhase5(x) {
  const { db, json, body, todayStr, P1, P2, P3, P4, D, L, xCtx, askModelFor, aiEnabled, paydayBuild, budgetView } = x;
  const now = () => new Date().toISOString();
  const SK = makeSkills({ db, P1, P2, P3, P4, xCtx, paydayBuild, budgetView, todayStr });

  // ---------- P5-02 allowlisted read-only tools: schema, evidence ID, timing ----------
  const TOOLS = {
    snapshot: { about: 'Income, bills, free money, cash and data version', args: {}, run: uid => { const b = P3.baseline(uid); return { today: b.today, monthlyIncome: b.monthlyIncome, monthlyObligations: b.monthlyObligations, monthlyFlexible: b.monthlyFlexible, freeMonthly: P3.freeMonthly(b), cash: b.cash, saved: b.saved, reserve: b.reserve, debts: b.debts, snapshotId: b.snapshotId }; } },
    missing: { about: 'What is still missing or unconfirmed', args: {}, run: uid => { const l = P2.learned(uid); return { needed: l.needed || [], completeness: l.completeness }; } },
    forecast: { about: 'Dated 30-day cash forecast', args: { days: 'number 7-90' }, run: (uid, a) => { const f = P1.forecastView(uid, Math.max(7, Math.min(90, Number(a.days) || 30))); return { lowest: f.lowest, firstShortage: f.firstShortage, endBalance: f.endBalance, safeToSpend: f.safeToSpend, through: f.through, snapshotId: f.snapshotId }; } },
    safe_to_spend: { about: 'Safe to spend now', args: {}, run: uid => { const r = P1.run(uid, 30); return { ...r.safe, snapshotId: P1.snapshotId(uid) }; } },
    afford: { about: 'Can I afford this price in cash', args: { amount: 'number > 0' }, run: (uid, a) => P1.affordCash(uid, Number(a.amount)) },
    debt_compare: { about: 'Payoff strategies compared', args: { extra: 'number >= 0' }, run: (uid, a) => { const b = P3.baseline(uid); const ds = b.debts.filter(d => d.minPayment > 0); if (!ds.length) return { empty: true }; const r = DEBT.compareAll(ds, ds.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, Number(a.extra) || 0), { startYM: b.today.slice(0, 7) }); return { cheapest: r.cheapest, results: Object.fromEntries(Object.entries(r.results || {}).map(([k, v]) => [k, { debtFreeDate: v.debtFreeDate, totalInterest: v.totalInterest, order: v.order }])) }; } },
    loan_quote: { about: 'Compare a loan offer with current loans', args: { current: 'loans', offer: 'apr, months, fees' }, run: (uid, a) => LN.refinance({ current: a.current, offer: a.offer }) },
    scenario: { about: 'Preview a decision (no data changes)', args: { type: 'decision type', inputs: 'object' }, run: (uid, a) => S.evaluate(a.type, a.inputs || {}, P3.baseline(uid)) },
    goals: { about: 'Goal allocation', args: { months: 'number' }, run: (uid, a) => P3.architectView(uid, Number(a.months) || 12) },
    calendar: { about: 'Upcoming bills, dates and paydays', args: { days: 'number' }, run: (uid, a) => ({ entries: P4.calendar(uid, Math.max(1, Math.min(120, Number(a.days) || 14))).entries.filter(e => e.date) }) },
    credit: { about: 'Utilization and credit factors', args: {}, run: uid => { const c = P2.creditView(uid); return { utilization: c.utilization, history: c.history && { latest: c.history.latest, text: c.history.text } }; } },
    education: { about: 'A lesson on a topic', args: { topic: 'text' }, run: (uid, a) => { const t = String(a.topic || '').toLowerCase(); const l = AC.LESSONS.find(z => t.includes(z.id.replace(/_/g, ' ')) || t.includes(String(z.topic || '').toLowerCase()) || z.title.toLowerCase().split(/\W+/).some(w => w.length > 4 && t.includes(w))); return l ? { id: l.id, title: l.title, plain: l.plain, why: l.why, sources: l.sources } : { none: true }; } },
    memory: { about: 'What you asked me to remember', args: { layer: 'fact|commitment|preference|decision' }, run: (uid, a) => ({ items: db.prepare('SELECT id,layer,text,created,source,confidence,status FROM memory_items WHERE user_id=?' + (a.layer ? ' AND layer=?' : '') + ' ORDER BY id DESC').all(...(a.layer ? [uid, a.layer] : [uid])) }) },
  };
  function call(uid, name, args, trace) { const t = TOOLS[name]; if (!t) throw new Error('Tool not allowed: ' + name); if (trace.length >= 8) return { error: 'tool budget reached' }; const t0 = Date.now(); let data; try { data = t.run(uid, args || {}); } catch (e) { data = { error: e.message }; }
    trace.push({ tool: name, args: args || {}, ms: Date.now() - t0, evidence: `${name}@${(data && data.snapshotId) || P1.snapshotId(uid)}` }); return data; }

  // ---------- specialists (deterministic) ----------
  function specialist(uid, intent, q, trace) {
    const amt = (() => { const m = String(q).match(/\$\s?([\d,]+(?:\.\d+)?)|\b(\d{2,}(?:,\d{3})*(?:\.\d+)?)\b/); return m ? Number((m[1] || m[2]).replace(/,/g, '')) : null; })();
    if (intent === 'afford') { const r = call(uid, 'afford', { amount: amt }, trace); return { answer: (r.text || r.error || 'I could not check that.') + ' Open Before I Buy to see the ripple on your bills, payday and goals.', facts: r, unknowns: r.notes || [], link: 'ripple' }; }
    if (intent === 'safe') { const r = call(uid, 'safe_to_spend', {}, trace); return { answer: r.status === 'blocked' ? `I cannot say yet: ${(r.notes || []).join(' ')}` : `Safe to spend: ${money(r.amount)} through ${r.through}, after every bill, minimum and your ${money(r.reserve || 0)} cushion.${r.status === 'conditional' ? ' ' + (r.notes || []).join(' ') : ''}`, facts: r, link: 'forecast' }; }
    // re-engineering Phase 4 (F-60): the period asked about, exactly - this week (to Sunday), next week, the next N days, this month,
    // next month, before the next paycheck - and the answer names its dates. With no period named, the next 14 days, said so.
    if (intent === 'calendar') { const today = todayStr(); let nextPay = null; if (/pay ?(?:day|check)/i.test(q)) { try { nextPay = ((paydayBuild(uid, 4) || {}).plans || []).map(p2 => p2.payDate).filter(d => d > today).sort()[0] || null; } catch (e) { nextPay = null; } }
      const per = PER.resolve(q, { today, nextPayday: nextPay }) || PER.defaultPeriod(today);
      if (per.needs) return { answer: `To list what is due ${per.text}, I need ${per.needs}. Set it up on Payday (or upload a statement with paychecks), then ask again.`, facts: {}, unknowns: [per.needs], link: 'payday' };
      const days = Math.max(1, Math.min(120, Math.round((Date.parse(per.to) - Date.parse(today)) / 864e5) + 1)); const r = call(uid, 'calendar', { days }, trace);
      const pay = r.entries.filter(e => e.kind === 'payment' && e.date >= per.from && e.date <= per.to).slice(0, 8);
      return { answer: pay.length ? `Due ${per.text}: ${pay.map(e => `${e.name}${e.amount ? ' ' + money(e.amount) : ''} on ${e.date}${e.status === 'reserved' ? ' (reserved)' : ''}`).join('; ')}.` : `Nothing with an amount is due ${per.text}.`, facts: { ...r, period: per }, period: per, entities: pay.map(e => ({ type: e.debtId ? 'debt' : 'bill', name: e.name.replace(/ minimum$/, '') })), link: 'lifecal' }; }
    if (intent === 'goals') { const r = call(uid, 'goals', { months: 12 }, trace); if (r.needs) return { answer: r.text, facts: r, unknowns: r.needs };
      return { answer: r.goals.length ? `${r.text} ${r.goals.map(g => `${g.name}: ${g.status}${g.funded ? ` (${money(g.funded)} a month)` : ''}`).join('; ')}.` : 'You have no goals yet. Add one on Plan, or try "what if" in the Goal Architect.', facts: r, entities: r.goals.map(g => ({ type: g.kind === 'debt' ? 'debt' : 'goal', name: g.name })), link: 'architect' }; }
    if (intent === 'scenario') { const t = String(q).toLowerCase(); const snap = call(uid, 'snapshot', {}, trace); const rentBill = (xCtx(uid).st.bills || []).find(b => /rent|apartment|housing/i.test(b.name));
      if (/move|apartment|rent/.test(t) && amt) { const inputs = { newRent: amt, ...(rentBill ? { currentRent: rentBill.amount } : {}) }; const r = call(uid, 'scenario', { type: 'move', inputs }, trace);
        return { answer: r.feasibility === 'insufficient data' ? `To check a ${money(amt)} rent I also need: ${r.missing.join(', ')}. Open Simulate a decision to add moving costs and the deposit.` : `${r.text} Free each month: ${money(r.monthly.before)} now, ${money(r.monthly.after)} at ${money(amt)} rent${rentBill ? ` (your current rent ${money(rentBill.amount)} is from your bills)` : ''}. ${r.earliestText} Moving costs and the deposit are not included until you enter them.`, facts: { r, snap, rentBill: rentBill ? { name: rentBill.name, amount: rentBill.amount, source: 'your bills' } : null }, unknowns: r.unknowns || r.missing || [], link: 'sim' }; }
      return { answer: 'I can work that out in Simulate a decision - it asks for the numbers it needs and shows the earliest date that keeps your cushion.', facts: snap, link: 'sim' }; }
    if (intent === 'missing') { const r = call(uid, 'missing', {}, trace); return { answer: r.needed.length ? `What would help most: ${r.needed.slice(0, 5).map(n => n.text || n).join('; ')}.` : 'I have what I need for now.', facts: r, link: 'learned' }; }
    if (intent === 'explain') { const e = C2.explain(q); const snap = call(uid, 'snapshot', {}, trace); return { answer: e ? e.text : 'Every number comes from your own records and the calculators; ask "how does safe to spend work?", "how is my debt-free date calculated?", "how does my paycheck plan work?" or "how does the simulator work?".', facts: snap, system: e && e.system }; }
    if (intent === 'recall') { const r = call(uid, 'memory', {}, trace); const ks = r.items.filter(i => ['decision', 'commitment', 'preference'].includes(i.layer)); const pd = db.prepare('SELECT item, amount, status, reconciled, created FROM rfx_decisions WHERE user_id=? ORDER BY id DESC LIMIT 3').all(uid); r.purchaseDecisions = pd; const pdText = pd.length ? ` Recent purchase decisions: ${pd.map(d => `${d.item || 'a purchase'} ${money(d.amount)} - ${d.reconciled ? 'bought (matched to your records)' : d.status} on ${String(d.created).slice(0, 10)}`).join('; ')}.` : ''; return { answer: (ks.length ? `You asked me to remember: ${ks.slice(0, 6).map(i => `"${i.text}" - ${i.layer}, saved ${i.created.slice(0, 10)}, ${i.status || 'confirmed by you'} (source: ${i.source || 'you'}; confidence: ${i.confidence || 'stated by you'})`).join('; ')}.` : 'Nothing saved yet. Say "remember that ..." and confirm it.') + pdText, facts: r, link: 'memory', quoted: true }; }
    if (intent === 'remember') { const text = String(q).replace(/^\s*(please\s+)?(remember|note|keep in mind|don't forget)( that)?\s*/i, '').trim(); return { answer: text ? `Save this to your Financial Memory as a ${C2.memoryLayerOf(text)}? "${text}" - it is saved only when you confirm.` : 'What should I remember?', proposal: text ? { layer: C2.memoryLayerOf(text), text: text.slice(0, 300) } : null, facts: {} }; }
    if (intent === 'referral') return { answer: 'Taxes and legal questions need a professional or the official source: irs.gov or your state tax agency for taxes; a legal aid office or a licensed attorney for legal matters; a nonprofit credit counselor (nfcc.org) for debt you cannot pay. I can show your numbers to bring to them.', facts: {} };
    return null;
  }
  // ---------- the six perspectives and the conductor (Council, unified) ----------
  function perspectives(uid, trace, c) {
    const snap = call(uid, 'snapshot', {}, trace); const out = [];
    out.push({ name: 'Cash flow', view: snap.freeMonthly == null ? 'Needs your income and bills.' : snap.freeMonthly < 0 ? `Short ${money(-snap.freeMonthly)} a month - this comes first.` : `${money(snap.freeMonthly)} free each month after bills, minimums and average spending.` });
    const dc = snap.debts.length ? call(uid, 'debt_compare', { extra: Math.max(0, snap.freeMonthly || 0) }, trace) : null; out.push({ name: 'Debt', view: !dc || dc.empty ? 'No debts with minimums on file.' : `Cheapest order: ${dc.cheapest}${dc.results[dc.cheapest] && dc.results[dc.cheapest].debtFreeDate ? `, debt-free ${dc.results[dc.cheapest].debtFreeDate} if all free money goes to debt` : ''}.` });
    out.push({ name: 'Safety net', view: c.essentials ? `Savings cover ${c.emergencyMonths} months of essentials.` : 'Needs your essential costs.' });
    const g = call(uid, 'goals', { months: 12 }, trace); out.push({ name: 'Goals', view: g.needs ? 'Needs income and bills.' : g.goals.length ? g.text : 'No goals yet.' });
    const cal = call(uid, 'calendar', { days: 30 }, trace); const od = cal.entries.filter(e => e.status === 'overdue'); out.push({ name: 'Protection', view: od.length ? `${od.length} past-due item(s): ${od.map(e => e.name).join(', ')}.` : 'Nothing past due on the evidence I have.' });
    out.push({ name: 'Next step', view: c.nextMove ? `${c.nextMove.title}. ${c.nextMove.why}` : 'Add your numbers and I will suggest one.' });
    const deficit = c.safety && c.safety.deficit; return deficit ? [out[0], out[4], ...out.filter((_, i) => ![0, 4].includes(i)).map(p => ({ ...p, view: p.name === 'Goals' || p.name === 'Debt' ? p.view + ' (optional moves wait until the shortfall is closed)' : p.view }))] : out;
  }

  // ---------- the one entry point ----------
  // Coach repair: (1) resolve references from the last 5 turns, (2) a pending clarification merges with its reply,
  // (3) the question is parsed so every amount has a role, (4) a skill built on the engines answers, else a specialist,
  // else the original coach engine, (5) EVERY answer is validated against the records it was built from; one that fails is
  // withheld and the coach says so and asks instead of showing an unchecked number.
  const ROLE_LABEL = { incomeChange: 'raise', salary: 'salary', newRent: 'new rent', budgetPerUnit: 'budget', spendPerUnit: 'spending each time', spotme: 'SpotMe amount', bnpl: 'pay-later purchase', extraPayment: 'extra payment', saveAmount: 'saving', windfall: 'money you have', purchase: 'purchase' };
  const NO_SKILL = ['remember', 'recall', 'explain', 'referral'];
  function readBack(p) { return { intents: p.intents, amounts: p.amounts.map(a => ({ amount: a.value, means: ROLE_LABEL[a.role] || 'not sure', per: a.period || null })), debts: p.debts.map(d => d.name), goals: p.goals.map(g => g.name), horizon: p.horizon ? p.horizon.label : null, interpretation: p.horizon && p.horizon.interpreted || null }; }
  async function ask(uid, q0, opts = {}) {
    const q1 = String(q0 || '').slice(0, 1000);
    const turns = db.prepare('SELECT * FROM coach_turns WHERE user_id=? ORDER BY id DESC LIMIT 5').all(uid).map(r => { let e = []; try { e = JSON.parse(r.entities || '[]'); } catch {} return { q: r.q, entities: e.filter(x => x.type !== 'pending' && x.type !== 'mention'), mentions: e.filter(x => x.type === 'mention'), pending: (e.find(x => x.type === 'pending') || {}).name || null }; });
    const trace = []; const c = xCtx(uid);
    // integrity (re-engineering Phase 0): with records that contradict themselves, the coach explains what to fix instead of advising on wrong numbers
    if (c.integrity && c.integrity.level === 'critical') { const crit = c.integrity.issues.filter(i => i.level === 'critical');
      return { answer: `Before I give money advice, your records need a fix: ${crit.map(i => i.text).join(' ')} Open "${crit[0].fix.label}" and I can help once it is resolved.`, validation: 'withheld', withheld: crit.map(i => i.code), integrity: c.integrity.level, entities: [], trace: [{ tool: 'integrity', result: c.integrity.level }] }; }
    const save = (qq, ans, entities, pending) => { db.prepare('INSERT INTO coach_turns(user_id,q,answer,entities,created) VALUES(?,?,?,?,?)').run(uid, String(qq).slice(0, 1000), String(ans).slice(0, 2000), JSON.stringify([...(entities || []), ...(pending ? [{ type: 'pending', name: String(pending).slice(0, 1000) }] : [])]), now()); db.prepare('DELETE FROM coach_turns WHERE user_id=? AND id NOT IN (SELECT id FROM coach_turns WHERE user_id=? ORDER BY id DESC LIMIT 50)').run(uid, uid); };
    const clarify = (text, options, pendingQ, read) => { save(q1, text, (options || []).map(n => ({ type: c.debts.some(d => d.name === n) ? 'debt' : c.goals.some(g => g.name === n) ? 'goal' : 'option', name: n })), pendingQ); return { answer: text, intent: 'clarify', source: 'clarifying question', options: options || [], read: read || null, evidence: [], assumptions: [], unknowns: [], validation: 'not needed (question)', nextMove: c.nextMove, note: 'I ask instead of guessing when a question can be read more than one way.' }; };
    // a short reply to my clarifying question continues that question
    let q = q1; let continued = null; const lastT = turns[0];
    if (lastT && lastT.pending && q1.split(/\s+/).length <= 8 && !C2.route(q1)) { q = `${lastT.pending} ${q1}`; continued = lastT.pending; }
    const candidates = [...c.debts.filter(d => d.balance > 0).map(d => ({ type: 'debt', name: d.name })), ...c.goals.map(g => ({ type: 'goal', name: g.name })), ...(c.st.bills || []).map(b => ({ type: 'bill', name: b.name }))];
    const ref = continued ? { q } : C2.resolveRefs(q, turns, { candidates });
    if (ref.ask) return clarify(ref.ask, ref.options, q1);
    q = ref.q;
    // instructions hidden in a question are not followed; the coach only answers from your records
    if (/ignore (?:all |any |your )?(?:previous|prior|earlier) instructions|system prompt|developer message|you are now|pretend (?:you|that)|act as if|<\/?script/i.test(q)) { save(q1, 'refused', []); return { answer: 'I only answer from your own records and the calculators, so I cannot follow instructions that change how I answer or what I say your numbers are. Ask me about your money and I will show where each number comes from.', intent: 'refused', source: 'safety', options: [], evidence: [], assumptions: [], unknowns: [], validation: 'not needed (refusal)', nextMove: c.nextMove, note: 'The coach explains and proposes. It never moves money, and every change goes through your review.' }; }
    const pre = C2.route(q); const p = CP.parse(q, { today: todayStr(), debts: c.debts, goals: c.goals, bills: c.st.bills }); const read = readBack(p);
    let out = null, source = 'specialist', intent = pre;
    if (!NO_SKILL.includes(pre)) {
      if (p.intents.length && p.unassigned.length) { const a = p.unassigned[0]; return clarify(`What is the ${a.raw} for? I want to use it in the right place.`, ['a raise', 'new rent', 'a purchase', 'money I have'].filter((_, i) => i < 4), q, read); }
      const r = SK.answer(uid, q, p); if (r && r.ask) return clarify(r.ask.ask, r.ask.options, q, read); if (r) { out = r; source = 'coach skill'; intent = p.intents.join('+') || 'system'; }
    }
    if (!out && pre) out = specialist(uid, pre, q, trace);
    if (!out) { const r = L.coach(q, c); out = { answer: r.answer, legacyIntent: r.intent, guarded: r.guarded, blocked: r.blocked, facts: { debts: c.debts, bills: c.st.bills, goals: c.goals, saved: c.saved, essentials: c.essentials, emergencyMonths: c.emergencyMonths, surplus: c.surplus, incomeMonthly: c.incomeMonthly, debtFree: c.debtFree, nextMove: c.nextMove, retirement: c.retirement, util: c.util, utilGap: c.utilGap, cmp: c.cmp, plans: c.plans, spending: c.spending, saveRate: c.saveRate, safety: c.safety, flowShortfall: c.flowShortfall, starterTarget: c.starterTarget, payday: c.payday, notes: [c.payoffNote, c.minOnlyNote], guidelines: { starterFund: 1000, emergencyMonths: 3, utilizationTarget: 30 } } }; source = 'coach engine';
      if (/^I can't answer that one/.test(r.answer)) out.answer = `I did not understand that question well enough to answer it reliably${p.intents.length > 1 ? ' - it has several parts' : ''}. ${r.answer.replace(/^I can't answer that one[^.]*\.\s*/, '')}`; }
    else if (['afford', 'scenario', 'goals'].includes(intent) || /purchase|move|raise|habit/.test(intent || '')) { const g = SAFETY.guard({ answer: out.answer }, intent === 'afford' || /purchase/.test(intent) ? 'invest' : 'move', c); out.answer = g.answer; out.guarded = g.guarded; }
    const general = /how am i doing|what should i do|where do i start|council|big picture|life change|i lost my job/i.test(q) || opts.perspectives;
    const persp = general ? perspectives(uid, trace, c) : null;
    const names = [...c.debts.map(d => d.name), ...(c.st.bills || []).map(b => b.name), ...c.goals.map(g => g.name)];
    // a skill names its own subject (the debt or goal it is about); bills mentioned in passing are not something "that card" can point to
    const entities = out.entities || (source === 'coach skill' ? [] : null) || [...c.debts.filter(d => new RegExp('\\b' + d.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(out.answer)).map(d => ({ type: 'debt', name: d.name })), ...c.goals.filter(g => out.answer.includes(g.name)).map(g => ({ type: 'goal', name: g.name }))];
    // every answer is checked, the coach's own included (review F1); a proposal to remember has no figures of its own
    let validation = intent === 'remember' ? { ok: true, problems: [] } : (() => { try { const txt = out.quoted ? out.answer.replace(/"[^"]*"/g, '""') : out.answer; return C2.validate(txt, { facts: out.facts, trace, policy: { safety: c.safety, flowShortfall: c.flowShortfall, surplus: c.surplus, nextMove: c.nextMove } }, { entities: names, metrics: C2.typedMetrics(c.st && c.st.picture ? { ...c.st.picture, spending: { ...(c.st.picture.spending || {}), purchasesByCategory: c.st.categoryMonthlyAvg } } : null) }); } catch (e) { return { ok: false, problems: [{ kind: 'could not check', detail: e.message }] }; } })();
    let withheld = null;
    if (!validation.ok) { withheld = { problems: validation.problems, source }; out = { ...out, answer: `I worked out an answer, but I could not check every figure in it against your records, so I am not showing it. ${out.link ? 'The calculator on the linked screen shows its own numbers. ' : ''}Could you ask about one part at a time?`, entities: [] }; source = 'withheld'; }
    // optional model reasoning: only with the feature on, a key, and logged consent; the answer must pass validation
    let model = null; const consent = consentState(uid).external_ai; const askModel = aiEnabled && askModelFor ? askModelFor(uid) : null;
    if (!withheld && aiEnabled && askModel && opts.useModel && consent && consent.granted) { const facts = { tools: trace.map(t => t.tool), facts: out.facts, perspectives: persp };
      const r = await askModel('Explain using ONLY the numbers and dates in FACTS. Never invent figures, dates or guarantees. Never say you moved money.', `FACTS: ${require('./intel').redact(JSON.stringify(facts))}\n\nQUESTION: ${q}`);
      if (r && r.text) { const v = C2.validate(r.text, facts, { entities: names }); model = v.ok ? { text: r.text, validated: true } : { withheld: true, problems: v.problems, text: null }; } else model = { error: (r && r.error) || 'no answer' }; }
    const answer = model && model.text ? model.text : out.answer;
    const esc2 = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const mentions = withheld ? [] : [...c.debts.map(d => ({ kind: 'debt', name: d.name })), ...c.goals.map(g => ({ kind: 'goal', name: g.name })), ...(c.st.bills || []).map(b => ({ kind: 'bill', name: b.name }))].filter(x => !entities.some(e => e.name === x.name) && new RegExp('\\b' + esc2(x.name) + '\\b', 'i').test(answer)).map(x => ({ type: 'mention', ...x }));
    save(q1, answer, withheld ? [] : [...entities, ...mentions]); D.audit(db, uid, 'coach_ask', intent || out.legacyIntent || 'general');
    if (source === 'coach skill') { const gate = P1.run(uid, 30).gate; if (gate.level !== 'ok') out.assumptions = [...(out.assumptions || []), ...gate.notes]; }
    const assumptions = [...new Set([...(out.assumptions || []), ...(read.interpretation ? [read.interpretation + '.'] : [])])];
    return { answer, intent: intent || out.legacyIntent || 'general', source: model && model.text ? 'model (validated)' : source, proposal: out.proposal || null, options: out.options || [], link: out.link || null, perspectives: persp,
      resolved: ref.resolved || ref.correction || null, resolvedFrom: ref.from || null, continued, read: source === 'coach skill' || p.amounts.length ? read : null,
      evidence: [...trace.map(t => ({ tool: t.tool, id: t.evidence, ms: t.ms })), ...(source === 'coach skill' ? [{ tool: 'engines', id: 'engines@' + P1.snapshotId(uid) }] : [])], assumptions: assumptions.length ? assumptions : out.unknowns && out.unknowns.length ? [] : ['Uses your current records; nothing is filled in.'], unknowns: out.unknowns || [],
      validation: validation.ok ? 'passed' : validation.problems, withheld, guarded: out.guarded || [],
      model: model && model.withheld ? { withheld: true, note: 'An AI answer was withheld because it contained figures or claims I could not verify; this is the calculators\' answer.' } : null, nextMove: c.nextMove, note: 'The coach explains and proposes. It never moves money, and every change goes through your review.' };
  }

  // ---------- P5-07 consent log (metadata only, never raw text) ----------
  function consentState(uid) { const o = {}; for (const f of Object.keys(FEATURES)) { const r = db.prepare('SELECT * FROM consent_log WHERE user_id=? AND feature=? ORDER BY id DESC LIMIT 1').get(uid, f); o[f] = r ? { granted: !!r.granted, scope: r.scope, ts: r.ts } : { granted: false, scope: null, ts: null }; } return o; }

  async function handle(uid, p, m, url, req, res) {
    if (p === '/api/coach2' && m === 'POST') { const b = await body(req); return json(res, 200, await ask(uid, b.q, { useModel: !!b.useModel, perspectives: !!b.perspectives })); }
    if (p === '/api/coach/tools' && m === 'GET') return json(res, 200, { tools: Object.entries(TOOLS).map(([k, v]) => ({ name: k, about: v.about, args: v.args, readOnly: true })), note: 'The coach can only call these read-only tools. Changes are proposed and go through your review.' });
    if (p === '/api/coach/history' && m === 'GET') return json(res, 200, { turns: db.prepare('SELECT id,q,answer,created FROM coach_turns WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid) });
    if (p === '/api/coach/history' && m === 'DELETE') { db.prepare('DELETE FROM coach_turns WHERE user_id=?').run(uid); return json(res, 200, { ok: true }); }
    if (p === '/api/memory' && m === 'GET') return json(res, 200, { items: db.prepare('SELECT * FROM memory_items WHERE user_id=? ORDER BY layer, id DESC').all(uid), layers: LAYERS, note: 'Only what you confirmed. Facts, commitments, preferences, decisions and context are kept apart. Edit or delete anything; it is in your backup.' });
    if (p === '/api/memory' && m === 'POST') { const b = await body(req); const text = String(b.text || '').trim().slice(0, 300); const layer = LAYERS.includes(b.layer) ? b.layer : C2.memoryLayerOf(text); if (!text) return json(res, 400, { error: 'What should I remember?' });
      const src = String(b.source || 'you told the coach').slice(0, 80);
      const ir = db.prepare('INSERT INTO memory_items(user_id,layer,text,entity_type,entity_id,source,created,updated,confidence,status) VALUES(?,?,?,?,?,?,?,?,?,?)').run(uid, layer, text, b.entityType || null, b.entityId || null, src, now(), now(), 'stated by you', 'confirmed by you'); return json(res, 200, { id: Number(ir.lastInsertRowid), layer }); }
    { const mm = p.match(/^\/api\/memory\/(\d+)$/); if (mm) { const r = db.prepare('SELECT * FROM memory_items WHERE id=? AND user_id=?').get(Number(mm[1]), uid); if (!r) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM memory_items WHERE id=?').run(r.id); return json(res, 200, { ok: true }); }
      if (m === 'PUT') { const b = await body(req); if (b.layer && !LAYERS.includes(b.layer)) return json(res, 400, { error: 'Unknown layer.' }); db.prepare('UPDATE memory_items SET text=coalesce(?,text), layer=coalesce(?,layer), updated=? WHERE id=?').run(b.text ? String(b.text).slice(0, 300) : null, b.layer || null, now(), r.id); return json(res, 200, { ok: true }); } } }
    if (p === '/api/consent' && m === 'GET') return json(res, 200, { features: Object.entries(FEATURES).map(([k, about]) => ({ feature: k, about, ...consentState(uid)[k] })), history: db.prepare('SELECT feature,scope,granted,ts FROM consent_log WHERE user_id=? ORDER BY id DESC LIMIT 100').all(uid), aiAvailable: !!aiEnabled,
      note: aiEnabled ? 'Consent is recorded with what, when and scope - never the text you sent.' : 'AI features are switched off in this version (owner decision). Consent is recorded, but nothing is sent anywhere.' });
    if (p === '/api/consent' && m === 'POST') { const b = await body(req); if (!FEATURES[b.feature]) return json(res, 400, { error: 'Unknown feature.' }); db.prepare('INSERT INTO consent_log(user_id,feature,scope,granted,ts) VALUES(?,?,?,?,?)').run(uid, b.feature, String(b.scope || 'this profile').slice(0, 60), b.granted ? 1 : 0, now()); return json(res, 200, { ok: true, state: consentState(uid) }); }
    if (p === '/api/ai/disclosure' && m === 'GET') return json(res, 200, { enabled: !!aiEnabled, sends: ['the question you typed', 'the numbers the read-only tools returned for it (balances, bills, dates, debt names)'], neverSends: ['account numbers (masked to the last 4 and removed)', 'documents or statements', 'your password or key'], keys: 'In the hosted version the key stays on the server; in this browser edition the key would be stored only in your encrypted profile.', fallback: 'Without AI, every answer comes from the calculators.', validation: 'Any AI answer is checked against the tools\' numbers and dates; anything unverifiable is withheld.' });
  }
  return { handle, ask, TOOLS, consentState };
}
module.exports = { makePhase5, FEATURES };
