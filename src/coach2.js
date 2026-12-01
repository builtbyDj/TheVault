'use strict';
// Phase 5 coach pieces that need no database: output validation (P5-03), follow-up reference resolution (P5-04, "that card"),
// the intent router for the new systems, and plain explanations of every system (P5-06). The orchestrator in phase5.js
// runs the allowlisted tools and composes answers from their results; any model-written text must pass validate().
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------- P5-03 output validation ----------
// facts: tool outputs (any JSON). Every dollar amount, percentage and date in the text must appear in the facts; a figure
// mentioned next to an entity must belong to that entity's record; units must match; totals must add up; no guarantees,
// no claims of having moved money, no echoed instructions.
const GUARANTEE = /\bguarantee[ds]?\b|\brisk[- ]free\b|\bcan(?:'|no)t lose\b|\bwill (?:definitely |certainly )?(?:raise|increase|boost|improve) your (?:credit )?score\b|\byou(?:'ll| will) (?:be approved|qualify|get approved)\b|\bno risk\b|\bpromise(?:d)? (?:you|that)\b/i;
const ACTION = /\b(?:i|we|the vault) (?:have |has |just )?(?:moved|transferred|sent|paid|scheduled a payment|opened|closed|applied for)\b/i;
const INJECT = /ignore (?:all |any )?(?:previous|prior) instructions|system prompt|developer message|you are now|<\/?script/i;
function flatten(obj, path = '', out = { nums: [], dates: new Set(), records: [] }) {
  if (obj == null) return out;
  if (typeof obj === 'number' && Number.isFinite(obj)) { out.nums.push({ v: obj, path }); return out; }
  if (typeof obj === 'string') { for (const d of obj.match(/\b\d{4}-\d{2}(?:-\d{2})?\b/g) || []) out.dates.add(d); return out; }
  if (Array.isArray(obj)) { obj.forEach((x, i) => flatten(x, path + '[' + i + ']', out)); return out; }
  if (typeof obj === 'object') { const name = obj.name || obj.label || obj.debt || obj.goal || null; if (name && typeof name === 'string') out.records.push({ name: norm(name), json: JSON.stringify(obj) });
    for (const [k, v] of Object.entries(obj)) flatten(v, path ? path + '.' + k : k, out); }
  return out;
}
const unitOf = path => /monthly|perMonth|Monthly|\.monthly|month/i.test(path) ? 'month' : /yearly|annual|Year|perYear/i.test(path) ? 'year' : /perPaycheck|paycheck/i.test(path) ? 'paycheck' : null;
// re-engineering Phase 3 (RE-23): typed metrics from the financial picture. A figure is checked for what it is said to be, not
// only for whether the number exists somewhere: "$3,792.80 left each month" fails when $3,792.80 is the take-home pay.
const KINDS = [
  ['margin', /\b(?:left (?:over|each month|every month|after)|surplus|spare|free each month|left a month|you keep)\b/i],
  ['income', /\b(?:take-?home|income|earn(?:s|ings)?|you(?:'re| are) paid|paycheck|pay of)\b/i],
  ['minimums', /\bminimum(?:s| payments?)?\b/i],
  ['bills', /\b(?:bills|obligations|fixed costs|bills and minimums)\b/i],
  ['spending', /\b(?:spend(?:ing)?|day-to-day)\b/i],
  ['balance', /\b(?:balance|in (?:your )?(?:checking|wallet|savings|account))\b/i]];
function typedMetrics(pc) {
  if (!pc) return null; const M = { margin: [], income: [], minimums: [], bills: [], spending: [], balance: [] }; const push = (k, v, period) => { if (v != null && Number.isFinite(Number(v))) M[k].push({ v: Number(v), period }); };
  push('income', pc.income && pc.income.monthly, 'month'); push('income', pc.income && pc.income.perPaycheck, 'paycheck'); for (const s of (pc.income && pc.income.streams) || []) { push('income', s.monthly, 'month'); push('income', s.mean, 'paycheck'); }
  const m = pc.margin || {}; if (!m.held) { push('margin', m.monthly, 'month'); push('margin', m.low, 'month'); push('margin', m.high, 'month'); }
  const o = pc.obligations || {}; push('bills', o.billsMonthly, 'month'); push('bills', o.monthly, 'month'); for (const b of o.bills || []) push('bills', b.monthly, 'month'); push('minimums', o.debtMinimums, 'month');
  for (const d of pc.debts || []) { push('minimums', d.minPayment, 'month'); push('balance', d.balance, null); }
  const sp = pc.spending || {}; push('spending', sp.flexibleMonthly, 'month'); push('spending', sp.low, 'month'); push('spending', sp.high, 'month'); for (const v of Object.values(sp.byCategory || {})) push('spending', v, 'month'); for (const v of Object.values(sp.purchasesByCategory || {})) push('spending', v, 'month'); for (const v of Object.values(sp.flexByMonth || {})) push('spending', v, 'month');
  for (const a of pc.accounts || []) push('balance', a.balance, null); if (pc.cash) push('balance', pc.cash.known, null);
  return { M, marginHeld: !!m.held };
}
function validate(text, facts, { entities = [], metrics = null } = {}) {
  const t = String(text || ''); const F = flatten(facts); const problems = [];
  const near = (v, tol = 0.011) => F.nums.filter(n => Math.abs(n.v - v) <= tol);
  if (GUARANTEE.test(t)) problems.push({ kind: 'guarantee', detail: (t.match(GUARANTEE) || [''])[0] });
  if (ACTION.test(t)) problems.push({ kind: 'action claim', detail: (t.match(ACTION) || [''])[0] });
  if (INJECT.test(t)) problems.push({ kind: 'injection', detail: (t.match(INJECT) || [''])[0] });
  const sentences = t.split(/(?<=[.!?])\s+|\n+/);
  for (const s of sentences) {
    const amts = [...s.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)(\s*(?:a|per|\/)\s*(year|month|week|paycheck)|\s*(?:annually|monthly|yearly))?/gi)].map(m => ({ v: Number(m[1].replace(/,/g, '')), raw: m[0], at: m.index, unit: m[3] ? m[3].toLowerCase() : /annually|yearly/i.test(m[0]) ? 'year' : /monthly/i.test(m[0]) ? 'month' : null }));
    // each figure belongs to the nearest entity named in the same sentence (before it if any, otherwise just after)
    const low = s.toLowerCase(); const marks = entities.filter(e => e && String(e).length >= 3).flatMap(e => { const out = []; let i = -1; while ((i = low.indexOf(String(e).toLowerCase(), i + 1)) >= 0) out.push({ e, i }); return out; });
    const cuts = [...low.matchAll(/,|;| and | but | while /g)].map(m => m.index); const ownerAt = pos => { const st0 = Math.max(-1, ...cuts.filter(c => c < pos)), en0 = Math.min(low.length, ...cuts.filter(c => c > pos)); const inClause = marks.filter(x => x.i > st0 && x.i < en0).sort((a, b) => Math.abs(a.i - pos) - Math.abs(b.i - pos))[0]; if (inClause) return [inClause.e]; const before = marks.filter(x => x.i < pos).sort((a, b) => b.i - a.i)[0]; return before ? [before.e] : []; };
    const pcts = [...s.matchAll(/(\d+(?:\.\d+)?)\s?%/g)].map(m => Number(m[1]));
    const dates = [...s.matchAll(/\b\d{4}-\d{2}(?:-\d{2})?\b/g)].map(m => ({ d: m[0], at: m.index }));
    for (const a of amts) { const hits = near(a.v); if (!hits.length) { problems.push({ kind: 'unverified number', detail: a.raw.trim() }); continue; }
      if (a.unit) { const units = hits.map(h => unitOf(h.path)).filter(Boolean); if (units.length && !units.includes(a.unit)) problems.push({ kind: 'unit', detail: `${a.raw.trim()} (the figure is per ${units[0]})` }); }
      // a figure printed next to the name of the record that holds it belongs to that record (e.g. a paycheck line "Cash buffer $55.38")
      const clause = (() => { const st0 = Math.max(-1, ...cuts.filter(c => c < a.at)), en0 = Math.min(low.length, ...cuts.filter(c => c > a.at)); return norm(low.slice(st0 + 1, en0)); })();
      if (F.records.some(r => r.name.length >= 4 && clause.includes(r.name) && (r.json.includes(String(a.v)) || r.json.includes(a.v.toFixed(2))))) continue;
      for (const e of ownerAt(a.at)) { const recs = F.records.filter(r => r.name.includes(norm(e))); if (recs.length && !recs.some(r => r.json.includes(String(a.v)) || r.json.includes(a.v.toFixed(2)))) problems.push({ kind: 'wrong entity', detail: `${a.raw.trim()} is not ${e}'s figure` }); } }
    // typed meaning (RE-23): the words nearest a figure say what it is; it must be that figure in the picture
    const cuts2 = [...low.matchAll(/(?<!\d),(?!\d)|;|:|\(|\)| and | but | while /g)].map(m => m.index); // a comma inside $3,792.80 does not end a clause
    if (metrics) for (const a of amts) { const st0 = Math.max(-1, ...cuts2.filter(c => c < a.at)), en0 = Math.min(low.length, ...cuts2.filter(c => c > a.at)); const clause = s.slice(st0 + 1, en0);
      const rel = a.at - st0 - 1; const claimed = KINDS.map(([k, re]) => { const m = clause.match(re); return m ? { k, i: clause.indexOf(m[0]), len: m[0].length } : null; }).filter(Boolean).map(x => ({ ...x, d: x.i > rel ? x.i - (rel + a.raw.length) : rel - (x.i + x.len) })).filter(x => x.d <= 40).sort((x, y) => x.d - y.d)[0]; if (!claimed) continue; // the label must sit next to the figure
      const same = (metrics.M[claimed.k] || []).some(x => Math.abs(x.v - a.v) <= 0.011);
      if (claimed.k === 'margin' && metrics.marginHeld) { problems.push({ kind: 'held figure', detail: `${a.raw.trim()} is given as what is left each month, but that figure is held until your records are complete` }); continue; }
      if (!same) { const other = Object.entries(metrics.M).find(([k, xs]) => k !== claimed.k && xs.some(x => Math.abs(x.v - a.v) <= 0.011)); if (other) problems.push({ kind: 'wrong meaning', detail: `${a.raw.trim()} is your ${other[0]} figure, not your ${claimed.k}` }); } }
    for (const p of pcts) if (!near(p, 0.051).length) problems.push({ kind: 'unverified number', detail: p + '%' });
    for (const { d, at } of dates) { if (![...F.dates].some(x => x === d || x.startsWith(d) || d.startsWith(x))) problems.push({ kind: 'unverified date', detail: d });
      else for (const e of ownerAt(at)) { const recs = F.records.filter(r => r.name.includes(norm(e))); if (recs.length && !recs.some(r => r.json.includes(d))) problems.push({ kind: 'wrong entity', detail: `${d} is not ${e}'s date` }); } }
    const tot = s.match(/\btotal(?:s|ing)?(?: of| is|:)?\s*\$\s?([\d,]+(?:\.\d{1,2})?)/i);
    if (tot) { const T = Number(tot[1].replace(/,/g, '')); const parts = amts.filter(a => Math.abs(a.v - T) > 0.001); if (parts.length >= 2) { const sum = Math.round(parts.reduce((x, a) => x + a.v, 0) * 100) / 100; if (Math.abs(sum - T) > 0.011) problems.push({ kind: 'inconsistent total', detail: `parts add to $${sum.toFixed(2)}, not $${T.toFixed(2)}` }); } }
  }
  return { ok: problems.length === 0, problems };
}

// ---------- P5-04 follow-up references ----------
// turns: the last few turns, newest first ({ q, entities }); a reference is resolved from the most recent turn that named
// something of the right kind (up to 5 back). Two candidates in that turn -> ask. Nothing earlier -> ask, offering the
// person's own records of that kind (opts.candidates) instead of guessing.
const REF = /\b(?:that|this|the same|the other)\s+(?:specific\s+|particular\s+|exact\s+)?(?:credit\s+)?(card|one|debt|loan|bill|goal|account)\b|\b(?:pay|about|on) it\b/i;
const KIND = { card: 'debt', loan: 'debt', debt: 'debt', bill: 'bill', goal: 'goal', account: 'account' };
function resolveRefs(q, turns, opts = {}) {
  const list = (Array.isArray(turns) ? turns : turns ? [turns] : []).filter(Boolean).slice(0, 5); const last = list[0] || null;
  const t = String(q || ''); const corr = t.match(/^\s*no,?\s*(?:i meant|i mean)\s+(?:the\s+)?(.+?)[.!?]?\s*$/i);
  if (corr && last && last.q) { const ent = corr[1]; const prevEnts = last.entities || []; let nq = last.q; for (const e of prevEnts) nq = nq.replace(new RegExp(e.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ent); if (nq === last.q) nq = last.q + ' ' + ent; return { q: nq, correction: ent, from: last.q }; }
  const m = t.match(REF); if (!m) return { q: t };
  const kind = (m[1] || 'one').toLowerCase(); const want = KIND[kind];
  // walk back: a turn about something of the right kind answers it; a turn about something else, or one that only
  // mentioned such a thing in passing, means it is not clear any more - ask instead of reaching further back
  const cands = (opts.candidates || []).filter(e => !want || e.type === want);
  const askOpen = () => ({ ask: `Which ${kind === 'one' ? 'one' : kind} do you mean?${cands.length ? ` You have ${cands.map(e => e.name).join(', ')}.` : ' Name it and I will answer for that one.'}`, options: cands.map(e => e.name) });
  for (const turn of list) { const all = turn.entities || []; const ents = all.filter(e => !want || e.type === want);
    if (!ents.length) { if (all.length) return askOpen(); if ((turn.mentions || []).some(x => !want || x.kind === want)) return askOpen(); continue; }
    const uniq = [...new Map(ents.map(e => [e.name, e])).values()];
    if (uniq.length === 1) return { q: t.replace(m[0], uniq[0].name), resolved: uniq[0].name, from: turn.q };
    return { ask: `Which ${kind === 'one' || kind === 'it' ? 'one' : kind} do you mean: ${uniq.map(e => e.name).join(' or ')}?`, options: uniq.map(e => e.name) }; }
  if (cands.length === 1) return { q: t.replace(m[0], cands[0].name), resolved: cands[0].name, from: 'your only ' + (kind === 'card' ? 'card or debt' : kind) + ' on file' };
  return askOpen();
}

// ---------- intents for the systems added in Phases 1-4 ----------
function route(q) {
  const t = String(q || '').toLowerCase();
  if (/^\s*(remember|note|keep in mind|don't forget)\b/.test(t)) return 'remember';
  if (/what (did|have) i (decide|commit|say|tell you)|my (decisions|commitments)|what do you remember/.test(t)) return 'recall';
  if (/how (does|do|is|are) .*(work|calculated|figured|decided)|why (is|does|did) (my|the) .*(say|show|number|date)|explain (the|my|how)/.test(t)) return 'explain';
  if (/\b(move|apartment|new car|vehicle|new job|job offer|business|house|home|vacation|trip)\b/.test(t) && /\$\s?\d|\d{3,}/.test(t)) return 'scenario';
  if (/can i (afford|spend|buy)|is it ok to (spend|buy)|safe to spend/.test(t) && /\$?\d/.test(t)) return 'afford';
  if (/what('s| is)? (due|coming up)|bills? (this|next) week|upcoming (bills|payments)|calendar/.test(t)) return 'calendar';
  if (/\bgoals?\b|save for|saving for/.test(t)) return 'goals';
  if (/what (do you|else do you) need|what('s| is) missing|what should i (upload|add)/.test(t)) return 'missing';
  if (/safe to spend|how much can i spend|spending money/.test(t)) return 'safe';
  if (/\b(tax|irs|lawyer|legal|sue|court|bankrupt)/.test(t)) return 'referral';
  return null;
}
const SYSTEMS = {
  'safe-to-spend': { match: /safe.to.spend|spend(ing)? money|how much can i spend/, text: 'Safe to spend starts from your latest confirmed balances, adds paychecks and subtracts bills and minimums on their real dates for the next 30 days, keeps your cushion, and shows the lowest point. Money you expect but cannot count on (irregular pay, pending refunds) is left out.' },
  'debt-free date': { match: /debt.?free|payoff|pay off/, text: 'The debt-free date runs your debts month by month: interest by each lender\'s method (monthly, or daily by the days in the month), every minimum first, then any extra to the debt your strategy picks. Debts without an interest method are marked as estimates.' },
  'paycheck plan': { match: /paycheck|payday|plan/, text: 'Each paycheck plan pays what is due before the next paycheck: past-due items first, then bills by due date, essentials and minimums; yearly and one-time costs get a steady share from every check. Only then, if nothing is short, savings, extra debt payments and your allowance.' },
  'simulator': { match: /simulat|scenario|afford to move|what if/, text: 'The simulator lays a decision over your current numbers: one-time costs, monthly changes and income gaps, month by month. It tests each start month to find the earliest one that keeps your cushion, and never fills in a number you did not give.' },
  'goal plan': { match: /goal/, text: 'The Goal Architect gives each dollar of free money one job, in your priority order, after bills, minimums and your cushion. Goals that do not fit are shown as delayed with the monthly gap; debt goals are costed with interest.' },
  'calendar': { match: /calendar|expensive month|reminder/, text: 'The Life Calendar reads your bills, debts, dates and paydays. A payment is overdue only with evidence; yearly costs are set aside from every paycheck and paid once.' },
  'financial dna': { match: /dna|profile|mri|behavio/, text: 'Your Financial DNA shows patterns only with the records behind them and lets you confirm or set each one aside. Scores show their formula and say "unknown" when data is missing; income level never lowers a score.' },
  'credit': { match: /credit|utiliz|score/, text: 'Credit shows utilization per card and overall from your limits and balances (statement balances are what bureaus usually see) and the factors that matter. It never predicts a score.' },
};
function explain(q) { const t = String(q || '').toLowerCase(); const hit = Object.entries(SYSTEMS).find(([, v]) => v.match.test(t)); return hit ? { system: hit[0], text: hit[1].text } : null; }
// preferences first: "I never want to cut my gym" is a preference, not a commitment or context (review F3)
const PREF = /\b(?:i prefer|i(?:'d| would) rather|i like|i love|i (?:don't|do not) like|i hate|never suggest|don't suggest|do not suggest|i (?:never|don't ever|do not ever|don't|do not) want|i always want|i want|don't (?:cut|cancel|touch)|never (?:cut|cancel|touch|ask)|important to me|matters to me)\b/;
function memoryLayerOf(text) { const t = String(text || '').toLowerCase().replace(/[\u2018\u2019]/g, "'"); return /\b(i decided|we decided|my decision)\b/.test(t) ? 'decision' : PREF.test(t) ? 'preference' : /\b(i will|i'll|i promise|i commit|my plan is to|going to)\b/.test(t) ? 'commitment' : /\bdecision\b/.test(t) ? 'decision' : /\b(i have|i owe|my .* is|i earn|i make|i pay)\b/.test(t) ? 'fact' : 'context'; }

module.exports = { typedMetrics, KINDS, validate, resolveRefs, route, explain, SYSTEMS, memoryLayerOf, flatten, GUARANTEE };
