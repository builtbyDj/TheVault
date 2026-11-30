'use strict';
// Visual Financial Challenge Engine (owner addendum 2026-11-30, spec/sources/visual-financial-challenges.md).
// Pure and deterministic, integer cents. A challenge is a VIEW and an intervention over records that already exist
// (goals, debts, accounts, transactions, paychecks, lessons) - it never stores a second balance and never moves money.
// Verified = from reconciled statements/imports; self-reported = typed by the person; unknown = no evidence either way.
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const pct1 = (num, den) => den > 0 ? Math.round((num / den) * 1000) / 10 : null;
const DAY = 864e5; const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const money = x => (x < 0 ? '-$' : '$') + Math.abs(Number(x)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ---------- VFC-03 sinking fund columns ----------
// funds: [{ id, name, target, allocated (confirmed), planned (reserved, not confirmed), due, blocks }]; paydays: dated
// paychecks from the payday plan; freePerPaycheck: what the next plan can give after must-haves (null = unknown).
function sinkingColumns(funds, { today, paydays = [], freePerPaycheck = null } = {}) {
  const cols = funds.map(f => {
    const t = C(f.target), a = Math.max(0, C(f.allocated)), blocks = Math.max(1, Math.round(Number(f.blocks) || 10)); const planned = Math.max(0, C(f.planned));
    if (!(t > 0)) return { ...f, target: D(t), allocated: D(a), status: 'needs a target', pct: null, blocks, perBlock: null, full: 0, partial: 0, remaining: null };
    const per = t / blocks; const filled = Math.min(blocks, a / per); const full = Math.floor(filled + 1e-9); const partial = full < blocks ? Math.round((filled - full) * 100) / 100 : 0;
    // a per-paycheck amount needs a date to save toward: without one, nothing is spread over invented paychecks
    const remaining = Math.max(0, t - a); const eligible = f.due ? paydays.filter(p => p >= today && p < f.due) : [];
    const perPaycheck = remaining && eligible.length ? Math.ceil(remaining / eligible.length) : 0;
    const status = !remaining ? (a > t ? 'over target' : 'funded') : !f.due ? 'no due date - add one to get a per-paycheck amount' : !eligible.length ? 'due before your next payday' : 'saving';
    return { id: f.id, name: f.name, source: f.source || 'goal', due: f.due || null, target: D(t), allocated: D(a), planned: D(planned), remaining: D(remaining), over: D(Math.max(0, a - t)), pct: pct1(a, t), blocks, perBlock: D(Math.round(per)), perBlockExact: per / 100, full, partial, eligiblePaydays: eligible.length, perPaycheck: D(perPaycheck), status };
  });
  const sum = k => D(cols.reduce((s, c) => s + C(c[k] || 0), 0)); const needNext = cols.filter(c => c.status === 'saving').sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  // funding check for the next paycheck: earliest due first; never more than the plan can give
  let left = freePerPaycheck == null ? null : Math.max(0, C(freePerPaycheck)); const plan = needNext.map(c => { if (left == null) return { name: c.name, need: c.perPaycheck, gets: null };
    const g = Math.min(left, C(c.perPaycheck)); left -= g; return { name: c.name, need: c.perPaycheck, gets: D(g), short: D(C(c.perPaycheck) - g) }; });
  const gap = plan.some(p => p.short > 0);
  return { columns: cols, totals: { target: sum('target'), allocated: sum('allocated'), remaining: sum('remaining'), planned: sum('planned') }, nextPaycheck: plan,
    gap, note: gap ? 'Not every fund can get its share from the next paycheck after bills, essentials and minimums. Earlier due dates come first; the others show what they still need.' : 'Planned set-asides are not saved money until you confirm them on Payday.' };
}

// ---------- VFC-04 debt grid ----------
// baseline: balance when the challenge started (or the debt's recorded peak); current: today's balance from the ledger.
function debtGrid({ baseline, current, cell, asOf = null, source = null }) {
  const B = C(baseline), cur = C(current); if (!(B > 0) || current == null) return { status: 'baseline unknown', pct: null, note: 'Add the starting balance (a statement works best) to draw the grid.' };
  const cv = Math.max(1, C(cell || niceCell(D(B)))); const cells = Math.ceil(B / cv); const red = B - cur;
  const filled = Math.max(0, Math.min(cells, red / cv)); const full = Math.floor(filled + 1e-9); const partial = full < cells ? Math.round((filled - full) * 100) / 100 : 0;
  return { baseline: D(B), current: D(cur), reduction: D(red), remaining: D(Math.max(0, cur)), pct: red > 0 ? pct1(red, B) : 0, cell: D(cv), cells, full, partial, asOf, source, verified: source === 'statement' || source === 'verified',
    borrowedMore: red < 0 ? D(-red) : 0, note: red < 0 ? `The balance is ${money(D(-red))} above where this started, so current progress is zero. Earlier milestones stay in your history.` : null };
}
function niceCell(b) { const t = b / 50; const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]; return steps.find(s => s >= t) || Math.ceil(t / 1000) * 1000; }
// what a payment does to the balance: interest and fees first
function paymentEffect({ payment, interest = 0, fees = 0 }) { const r = C(payment) - C(interest) - C(fees); return { payment: D(C(payment)), interest: D(C(interest)), fees: D(C(fees)), balanceReduction: D(r) }; }
// a verified milestone needs a verified balance; corrections and deleted accounts never create one
function milestones(prev = [], grid, { basis, kind = 'balance' } = {}) {
  const best = prev.reduce((m, x) => Math.max(m, x.cells || 0), 0); if (!grid || grid.pct == null || grid.full <= best) return prev;
  if (kind !== 'balance' || basis !== 'verified') return prev; return [...prev, { cells: grid.full, reduction: grid.reduction, asOf: grid.asOf, basis }];
}

// ---------- VFC-04 debt milestones from the balance history (persisted by phase7) ----------
// history: one debt's balance entries [{ value, as_of, source }] (field_log). Thresholds are the share of the highest balance
// paid down: 25, 50, 75 and 100 (paid off). Each threshold counts once per debt, first time reached.
// - verified only from statement or document balances (the same rule as Phase 6 outcomes); typed balances are self-reported
// - a correction (source "correction", or an entry the person withdrew) is never progress: it resets the starting point
// - new borrowing raises the highest balance; current progress falls, milestones already reached stay
// - deleting a debt adds no entry, so it can never create a milestone
const VERIFIED_SRC = /statement|document|report|loan|lease|import|reader|card statement|auto loan|student loan|retirement/i;
const MS = [25, 50, 75, 100];
const fpOf = h => `${h.as_of}|${Number(h.value)}|${h.source || ''}`;
function debtMilestones(history, { withdrawn = [] } = {}) {
  const rows = [...history].filter(h => h.value != null && h.value !== '' && Number.isFinite(Number(h.value))).sort((a, b) => String(a.as_of).localeCompare(String(b.as_of)) || (a.id || 0) - (b.id || 0));
  const isCorr = h => /correction/i.test(h.source || '') || withdrawn.includes(fpOf(h));
  const pass = list => { let peak = null; const got = {}; let best = null;
    for (const h of list) { const v = C(h.value); if (isCorr(h)) { peak = v; continue; } if (peak == null || v > peak) { peak = v; continue; }
      const red = peak - v; if (peak > 0 && (!best || red / peak > best.share)) best = { share: red / peak, pct: Math.round(red / peak * 1000) / 10, date: h.as_of, balance: D(v), peak: D(peak), basis: VERIFIED_SRC.test(h.source || '') ? 'verified' : 'self-reported' }; for (const t of MS) if (!got[t] && peak > 0 && (t === 100 ? v <= 0 : red * 100 >= t * peak)) got[t] = { threshold: t, date: h.as_of, balance: D(v), peak: D(peak), source: h.source || null, fp: fpOf(h) }; }
    return { got, peak, best }; };
  const ver = pass(rows.filter(h => VERIFIED_SRC.test(h.source || '') || isCorr(h))); const all = pass(rows);
  const out = MS.map(t => ver.got[t] ? { ...ver.got[t], basis: 'verified' } : all.got[t] ? { ...all.got[t], basis: 'self-reported' } : null).filter(Boolean);
  const peak = all.peak, cur = rows.length ? C(rows[rows.length - 1].value) : null;
  const best = all.best ? { pct: all.best.pct, date: all.best.date, balance: all.best.balance, peak: all.best.peak, basis: all.best.basis } : null;
  const curPct = peak > 0 && cur != null ? Math.max(0, Math.round((peak - cur) / peak * 1000) / 10) : null;
  return { milestones: out, peak: peak == null ? null : D(peak), current: cur == null ? null : D(cur), currentPct: curPct, best, belowBest: best && curPct != null && curPct < best.pct };
}

// ---------- VFC-05 no-spend calendar ----------
const ESSENTIAL = /^(rent|housing|mortgage|utilities|groceries|gas|fuel|medical|health|pharmacy|medication|pet|pet care|insurance|bills?|phone\/internet|phone|internet|transportation|transit|child ?care|education|debt payment|car loan|savings transfer)$/i;
function noSpend({ start, days = 30, target = 15, consecutive = false, restricted = [], exceptions = [], today, txs = [], manual = {}, covered = () => false }) {
  const R = new Set(restricted.map(x => String(x).toLowerCase())); const ex = exceptions.map(x => String(x).toLowerCase()).filter(Boolean);
  const out = []; for (let i = 0; i < days; i++) { const d = addDays(start, i); const m = manual[d];
    if (d > today) { out.push({ date: d, state: 'future' }); continue; }
    const hits = txs.filter(t => t.date === d && t.amount < 0 && !t.xfer && !t.debt_id && R.has(String(t.category || '').toLowerCase()) && !ESSENTIAL.test(String(t.category || '')) && !ex.some(e => String(t.description || '').toLowerCase().includes(e)));
    if (hits.length) { out.push({ date: d, state: 'missed', basis: 'imported', spent: D(hits.reduce((s, t) => s - C(t.amount), 0)), what: hits.map(t => t.description).slice(0, 3), note: m === 'ok' ? 'You marked this day, but your statement shows a restricted purchase.' : null }); continue; }
    if (m === 'spent') { out.push({ date: d, state: 'missed', basis: 'self-reported' }); continue; }
    if (covered(d)) { out.push({ date: d, state: 'kept', basis: 'verified' }); continue; }
    if (m === 'ok') { out.push({ date: d, state: 'kept', basis: 'self-reported' }); continue; }
    out.push({ date: d, state: d === today ? 'today' : 'unknown' }); }
  const kept = out.filter(x => x.state === 'kept'); let run = 0, best = 0; for (const x of out) { if (x.state === 'kept') { run++; best = Math.max(best, run); } else if (x.state !== 'future' && x.state !== 'today') run = 0; }
  const count = consecutive ? best : kept.length; const open = out.filter(x => ['future', 'today', 'unknown'].includes(x.state)).length;
  return { days: out, target, consecutive, counted: count, verified: kept.filter(x => x.basis === 'verified').length, selfReported: kept.filter(x => x.basis === 'self-reported').length, missed: out.filter(x => x.state === 'missed').length, unknown: out.filter(x => x.state === 'unknown').length, future: out.filter(x => x.state === 'future').length,
    done: count >= target, stillPossible: count + open >= target, rules: { restricted: [...R], exceptions: ex, essentialsAlwaysAllowed: true } };
}

// ---------- VFC-06 emergency jar ----------
function emergencyJar({ confirmed = null, selfReported = null, target, essentialsMonthly = null, irregularIncome = false }) {
  const amt = confirmed != null ? C(confirmed) : C(selfReported); const T = C(target); const basis = confirmed != null ? 'verified' : selfReported != null ? 'self-reported' : 'unknown';
  const opts = []; if (essentialsMonthly > 0) { const e = C(essentialsMonthly); opts.push({ label: 'Starter: one month of essentials', amount: D(e) }, { label: '3 months of essentials', amount: D(e * 3) }); if (irregularIncome) opts.push({ label: '6 months (your income changes month to month)', amount: D(e * 6) }); }
  return { confirmed: confirmed == null ? null : D(C(confirmed)), selfReported: selfReported == null ? null : D(C(selfReported)), amount: D(amt), basis, target: T > 0 ? D(T) : null, pct: T > 0 ? pct1(amt, T) : null, remaining: T > 0 ? D(Math.max(0, T - amt)) : null,
    full: T > 0 ? Math.min(10, Math.floor(amt / T * 10 + 1e-9)) : 0, partial: T > 0 && amt < T ? Math.round((amt / T * 10 - Math.floor(amt / T * 10 + 1e-9)) * 100) / 100 : 0, targetOptions: opts,
    note: 'Only cash you can reach counts: no investments and no available credit. Using it in an emergency is what it is for - progress updates and the plan picks up from there.' };
}

// ---------- shared funding (VFC-07, T06): one goal's dollars are counted once however many challenges use it ----------
function allocation(challenges, goals) { const ids = [...new Set(challenges.map(c => c.goal_id).filter(Boolean))]; const by = Object.fromEntries(goals.map(g => [g.id, g]));
  return { goals: ids.map(id => ({ id, name: by[id] && by[id].name, saved: by[id] ? D(C(by[id].saved)) : 0, challenges: challenges.filter(c => c.goal_id === id).map(c => c.id) })), total: D(ids.reduce((s, id) => s + (by[id] ? C(by[id].saved) : 0), 0)) }; }
// affordability of a per-paycheck contribution (T07): never ahead of bills, essentials and minimums
function affordability(perPaycheck, freePerPaycheck) { if (freePerPaycheck == null) return { status: 'unknown', note: 'Set up Payday first so I can check this against your bills.' };
  const need = C(perPaycheck), free = Math.max(0, C(freePerPaycheck)); return need <= free ? { status: 'fits', free: D(free) } : { status: 'gap', free: D(free), gap: D(need - free), suggested: D(free), note: `That is ${money(D(need - free))} more per paycheck than is left after bills, essentials and minimums. Bills come first - try ${money(D(free))} or a later date.` }; }

// ---------- VFC-07 lifecycle ----------
const MOVES = { draft: { approve: 'active', archive: 'archived' }, active: { pause: 'paused', adjust: 'active', complete: 'completed', end: 'ended', restart: 'active', archive: 'archived' }, paused: { resume: 'active', adjust: 'paused', restart: 'active', end: 'ended', archive: 'archived' },
  completed: { restart: 'active', archive: 'archived' }, ended: { restart: 'active', archive: 'archived' }, archived: { restart: 'active' } };
function transition(ch, action, { today, rules, reason } = {}) {
  const to = (MOVES[ch.status] || {})[action]; if (!to) { const same = { pause: 'paused', resume: 'active', complete: 'completed', archive: 'archived', approve: 'active', end: 'ended' }[action] === ch.status; return same ? { unchanged: true, ch } : { error: `A ${ch.status} challenge cannot ${action}.` }; }
  const next = { ...ch, status: to }; let version = ch.version || 1;
  if (action === 'adjust') { if (!rules) return { error: 'What should change?' }; next.rules = { ...ch.rules, ...rules }; version++; }
  if (action === 'restart') { next.start = today; next.end = ch.rules && ch.rules.days ? addDays(today, ch.rules.days - 1) : ch.end ? addDays(today, daysBetween(ch.start, ch.end)) : null; version++; }
  if (action === 'approve') { next.start = ch.start || today; }
  next.version = version; return { ch: next, event: { action, from: ch.status, to, version, rulesBefore: action === 'adjust' ? ch.rules : undefined, rulesAfter: action === 'adjust' ? next.rules : undefined, reason: reason || null, date: today } };
}

// ---------- VFC-08 mastery rubric ----------
const TOPICS = [
  ['budgeting', 'Budgeting', ['budgeting', 'basics'], ['Budgeting', 'Planning']], ['credit', 'Credit management', ['credit'], ['Credit']], ['debt', 'Debt and interest', ['borrowing', 'debt'], ['Debt', 'Interest']],
  ['emergency', 'Emergency funds', ['saving', 'savings'], ['Savings']], ['sinking', 'Sinking funds', ['saving', 'savings'], []], ['index', 'Index funds and ETFs', ['investing'], ['Investing']],
  ['retirement', 'Retirement accounts', ['retirement'], ['Retirement']], ['taxes', 'Taxes and income', ['taxes', 'income'], []], ['insurance', 'Insurance', ['insurance', 'protection'], []]];
const LEVELS = ['Not started', 'Learning', 'Understanding', 'Applying', 'Proficient'];
// Scenario checks: applying the idea to a situation. Concepts only - no yearly figures (limits, brackets, rates).
const SCENARIOS = {
  budgeting: [['Your paycheck is $1,200. Rent $700 and the phone $60 are due before the next one, and groceries run about $150. How much can safely go to everything else?', ['$290', '$500', '$1,200'], 0], ['Your plan says $80 for dining out and you have spent $60 with 10 days left. What keeps the plan intact?', ['Keep the last $20 for the 10 days or move money from another flexible line', 'Use the rent money and pay it back later', 'Stop tracking until next month'], 0]],
  credit: [['Your card limit is $1,000 and the statement balance is $450. What is the utilization?', ['45%', '4.5%', '55%'], 0], ['You can pay $200 extra on a card this month. When does paying it lower the balance the card usually reports?', ['Before the statement closing date', 'Only after the due date', 'It never changes the reported balance'], 0]],
  debt: [['You pay $100 on a card that charged $15 of interest this month. By how much does the balance fall, with no new purchases?', ['$85', '$100', '$115'], 0], ['Card A is $900 at 29% and card B is $2,000 at 18%. With minimums covered, where does an extra $50 cost you the least overall?', ['Card A (highest rate)', 'Card B (highest balance)', 'Split it evenly'], 0]],
  emergency: [['Which of these counts toward an emergency fund?', ['Cash in a savings account you can reach this week', 'The unused limit on a credit card', 'Money in an index fund'], 0], ['You used $300 of your emergency fund for a car repair. What is the right next step?', ['Rebuild it a little each paycheck; using it for a real emergency is its purpose', 'Treat it as a failure and stop saving', 'Put the next repair on a card instead'], 0]],
  sinking: [['Car insurance of $600 is due in 6 months and you are paid twice a month. About how much per paycheck covers it?', ['$50', '$100', '$600'], 0], ['What is the difference between a sinking fund and an emergency fund?', ['A sinking fund is for a known future cost; an emergency fund is for surprises', 'They are the same thing', 'A sinking fund is an investment account'], 0]],
  index: [['What does an index fund hold?', ['Many companies that make up a market index', 'One company chosen by a manager', 'A guaranteed amount of interest'], 0], ['You have no emergency savings and a 27% card balance. Where should a spare $200 usually go before investing?', ['The card or a starter emergency fund', 'An index fund, because markets always rise', 'A single stock'], 0]],
  retirement: [['Your employer matches contributions up to a percentage of pay. Why is capturing the full match usually a priority?', ['The match is extra pay you only get if you contribute', 'It is required by law', 'It lowers your taxes to zero'], 0], ['Money in a workplace retirement plan is usually...', ['Meant for retirement; taking it out early can cost taxes and penalties', 'Available any time without cost', 'The same as a checking account'], 0]],
  taxes: [['Your gross pay is $2,000 and your paystub shows $1,620 take-home. Which number should your budget use?', ['$1,620', '$2,000', 'The average of the two'], 0], ['You start freelancing on the side. What is a sensible habit?', ['Set aside part of each payment for taxes and check the official source for how much', 'Ignore it until a letter arrives', 'Assume no tax is owed on side income'], 0]],
  insurance: [['Your car policy has a $1,000 deductible. A $3,000 covered repair happens. About what do you pay?', ['$1,000', '$3,000', 'Nothing'], 0], ['Why compare insurance quotes at renewal?', ['Prices and coverage change; the same coverage can cost less elsewhere', 'Switching always lowers your credit score', 'Renewals are always the cheapest option'], 0]],
};
// evidence: [{ topic, kind: 'lesson' | 'check' | 'quiz' | 'scenario', correct, date, item }]
function masteryLevel(topic, evidence, today) {
  const ev = evidence.filter(e => e.topic === topic).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!ev.length) return { topic, level: 0, label: LEVELS[0], evidence: [], next: 'Start with the short lesson.', review: null, status: 'no evidence yet' };
  const right = k => ev.filter(e => e.kind === k && e.correct); const sc = right('scenario');
  const retained = sc.length >= 2 && daysBetween(sc[0].date, sc[sc.length - 1].date) >= 14 && ev.filter(e => e.kind === 'scenario').slice(-1)[0].correct;
  const level = retained ? 4 : sc.length ? 3 : (right('check').length || right('quiz').length) ? 2 : 1;
  const wrong = ev.filter(e => ['check', 'quiz', 'scenario'].includes(e.kind) && !e.correct).length; const last = ev[ev.length - 1].date;
  const review = level === 4 ? addDays(last, 60) : level === 3 ? addDays(sc[sc.length - 1].date, 14) : addDays(last, 7);
  const next = level === 1 ? (wrong ? 'Read the lesson again, then try its quick check.' : 'Answer the lesson\'s quick check.') : level === 2 ? 'Try a real-life scenario.' : level === 3 ? `Retake a scenario on or after ${review} to show it stuck.` : `Review on ${review}.`;
  return { topic, level, label: LEVELS[level], lastAssessed: last, review, next, needsReview: wrong > 0 && level <= 1, evidence: ev.slice(-5), status: level === 1 && wrong ? 'attempted - needs review' : 'demonstrated' };
}
function mastery(evidence, today) { return TOPICS.map(([k, label]) => ({ ...masteryLevel(k, evidence, today), label: LEVELS[masteryLevel(k, evidence, today).level], name: label })); }

// ---------- VFC-03..06, C01..C22 catalog ----------
const T = (id, key, title, kind, purpose, defaults, extra = {}) => ({ id, key, title, kind, purpose, defaults, ...extra });
const CATALOG = [
  T('VFC-C01', 'awareness7', '7-day spending awareness', 'awareness', 'Look at every purchase for seven days. Days your statements cover count automatically; others you confirm.', { days: 7 }),
  T('VFC-C02', 'nospend15', '15-day no-spend', 'nospend', 'Keep to your own no-spend rules on 15 days within 30. Essentials are always allowed.', { days: 30, target: 15, restricted: ['Dining', 'Shopping', 'Entertainment', 'Food delivery', 'Coffee'], consecutive: false }),
  T('VFC-C03', 'intentional30', '30-day intentional spending', 'intentional', 'For 30 days, decide purchases on purpose: plan them, wait on the ones you are unsure about, and look back at each decision.', { days: 30, target: 12 }),
  T('VFC-C04', 'save100', '$100 savings challenge', 'savings', 'Build a first $100 cushion in savings.', { amount: 100, days: 60 }),
  T('VFC-C05', 'save500', '$500 emergency challenge', 'savings', 'Reach an affordable first reserve.', { amount: 500, days: 120 }),
  T('VFC-C06', 'save1000', '$1,000 emergency challenge', 'savings', 'A higher reserve, when your starter cushion is in place.', { amount: 1000, days: 180 }),
  T('VFC-C07', 'week52', '52-week savings challenge', 'deposits', 'A deposit every week for a year, amount of your choosing; only deposits you make count.', { weekly: 10, weeks: 52 }),
  T('VFC-C08', 'paycheck26', '26-paycheck savings challenge', 'paychecks', 'A deposit from every biweekly paycheck for a year (some years have 27).', { amount: 20 }),
  T('VFC-C09', 'cardzero', 'Credit card elimination', 'debt', 'Pay one card down to a confirmed zero, cell by cell.', { cells: 50 }),
  T('VFC-C10', 'debtfree', 'Debt-free journey', 'debtall', 'Every included debt in one picture, down to zero.', { cells: 100 }),
  T('VFC-C11', 'overdraft', 'Overdraft escape', 'overdraft', 'Go a stretch with no overdraft fees, using Recovery when money is tight.', { days: 60 }),
  T('VFC-C12', 'subscriptions', 'Subscription cleanup', 'subs', 'Review every recurring charge; a cancellation counts once no new charge appears.', {}),
  T('VFC-C13', 'dining', 'Dining-out reset', 'category', 'Spend no more than your own target on eating out for 30 days, compared with the 30 days before.', { days: 30, amount: 150, categories: ['Dining', 'Food delivery', 'Restaurants', 'Fast food', 'Coffee'] }),
  T('VFC-C14', 'protect', 'Savings protection', 'withdrawals', 'Keep savings in savings; real emergencies are always allowed and marked as such.', { days: 60, max: 0 }),
  T('VFC-C15', 'vacation', 'Vacation challenge', 'goal', 'Fund a trip through its goal, without new debt.', { goalName: 'Vacation' }),
  T('VFC-C16', 'vehicle', 'Dream vehicle challenge', 'goal', 'Fund an affordable vehicle plan through its goal; check it first in Simulate a decision.', { goalName: 'Vehicle' }),
  T('VFC-C17', 'apartment', 'Apartment challenge', 'goal', 'Save the deposit, first month and moving costs before you move.', { goalName: 'Apartment' }),
  T('VFC-C18', 'invest1', 'First investment challenge', 'learn_invest', 'Learn how investing works and check whether you are ready. Buying anything is never required.', {}),
  T('VFC-C19', 'retire', 'Retirement contribution challenge', 'retire', 'Set a contribution you can sustain after essentials, and learn how your plan works.', { pct: null }),
  T('VFC-C20', 'literacy', 'Financial literacy challenge', 'literacy', 'Show what you know, then apply it, topic by topic.', { topics: 3, level: 3 }),
  T('VFC-C21', 'credit', 'Credit rebuilding journey', 'credit', 'Confirmed credit actions: lower utilization, on-time minimums, a score history from real sources. No score change is ever promised.', {}),
  T('VFC-C22', 'custom', 'Custom challenge', 'custom', 'Your objective, your rules, your measure.', { unit: 'dollars', target: 100, days: 30 }),
];
const byKey = Object.fromEntries(CATALOG.map(t => [t.key, t]));

// ctx: { today, goals, debts, savings:{confirmed,selfReported}, txs, covered(d), accounts, entries (this challenge's), paydays, schedule,
//        freePerPaycheck, flowShortfall, subs, scores, util, onTimeMinimums, mastery, lessons, wishlist, profile, essentialsMonthly }
function evaluate(ch, ctx) {
  const t = byKey[ch.template]; if (!t) return { error: 'Unknown template.' }; const r = { ...t.defaults, ...(ch.rules || {}) }; const today = ctx.today; const start = ch.start || today;
  const end = r.days ? addDays(start, r.days - 1) : null; const inWin = d => d >= start && (!end || d <= end) && d <= today; const en = ctx.entries || []; const base = ch.baseline || {};
  const out = (o) => ({ template: t.id, title: ch.title || t.title, start, end, ...o, pct: o.pct != null ? Math.max(0, Math.min(100, o.pct)) : o.target > 0 ? Math.max(0, Math.min(100, pct1(o.value, o.target))) : null });
  switch (t.kind) {
    case 'awareness': { const days = []; for (let i = 0; i < r.days; i++) { const d = addDays(start, i); if (d > today) { days.push({ date: d, state: 'future' }); continue; } const cov = ctx.covered(d); const man = en.some(e => e.kind === 'reviewed' && e.date === d);
        days.push({ date: d, state: cov || man ? 'reviewed' : 'open', basis: cov ? 'verified' : man ? 'self-reported' : null, spent: D(ctx.txs.filter(x => x.date === d && x.amount < 0 && !x.xfer).reduce((s, x) => s - C(x.amount), 0)) }); }
      const n = days.filter(x => x.state === 'reviewed').length; return out({ value: n, target: r.days, unit: 'days', done: n >= r.days, days, basis: days.some(x => x.basis === 'self-reported') ? 'mixed' : 'verified' }); }
    case 'nospend': { const manual = Object.fromEntries(en.filter(e => e.kind === 'day').map(e => [e.date, e.value])); const cal = noSpend({ start, days: r.days, target: r.target, consecutive: r.consecutive, restricted: r.restricted, exceptions: r.exceptions || [], today, txs: ctx.txs, manual, covered: ctx.covered });
      return out({ value: cal.counted, target: r.target, unit: 'days', done: cal.done, calendar: cal, basis: cal.selfReported && cal.verified ? 'mixed' : cal.selfReported ? 'self-reported' : 'verified' }); }
    case 'intentional': { const dec = en.filter(e => e.kind === 'decision' && inWin(e.date)).length + (ctx.wishlist || []).filter(w => w.decided && inWin(String(w.decided).slice(0, 10))).length;
      return out({ value: dec, target: r.target, unit: 'decisions', done: dec >= r.target && today >= end, basis: 'self-reported', note: 'Each planned purchase, wait or look-back you record counts. It measures the habit, not money saved.' }); }
    case 'savings': { const conf = ctx.savings.confirmed, self = ctx.savings.selfReported; const useConf = conf != null && base.savingsConfirmed != null;
      const now = useConf ? conf : self, from = useConf ? base.savingsConfirmed : base.savingsSelf; if (now == null || from == null) return out({ value: 0, target: r.amount, unit: 'dollars', done: false, basis: 'unknown', note: 'Add your savings balance (a statement, or type it) to track this.' });
      const v = D(C(now) - C(from)); return out({ value: Math.max(0, v), target: r.amount, unit: 'dollars', done: v >= r.amount, basis: useConf ? 'verified' : 'self-reported', withdrawn: v < 0 ? D(-C(v)) : 0, note: v < 0 ? 'Savings are below where this started. If that was an emergency, it is what the money is for - the challenge picks up from here.' : null }); }
    case 'deposits': { const dep = en.filter(e => e.kind === 'deposit' && e.date >= start); const weeks = []; for (let w = 0; w < r.weeks; w++) { const ws = addDays(start, w * 7), we = addDays(ws, 6); const got = dep.filter(e => e.date >= ws && e.date <= we).reduce((s, e) => s + C(e.amount), 0);
        weeks.push({ week: w + 1, from: ws, planned: r.pattern === 'increasing' ? D(C(r.weekly) * (w + 1)) : D(C(r.weekly)), actual: D(got), state: ws > today ? 'future' : got > 0 ? 'deposited' : 'none yet' }); }
      const target = weeks.reduce((s, w) => s + C(w.planned), 0), got = dep.reduce((s, e) => s + C(e.amount), 0); return out({ value: D(got), target: D(target), unit: 'dollars', done: got >= target, weeks, basis: dep.every(e => e.source === 'statement') && dep.length ? 'verified' : dep.length ? 'self-reported' : 'unknown', note: 'Only deposits you made count - planned amounts are not saved money.' }); }
    case 'paychecks': { if (ctx.schedule !== 'biweekly') return out({ value: 0, target: null, unit: 'paychecks', done: false, basis: 'unknown', ineligible: 'This one follows biweekly paychecks. Your pay schedule is ' + (ctx.schedule || 'not set') + ' - the 52-week or a custom challenge fits better.' });
      const yearEnd = addDays(start, 364); const pays = (ctx.payAnchor ? biweeklyFrom(ctx.payAnchor, start, yearEnd) : []); const dep = en.filter(e => e.kind === 'deposit' && e.date >= start);
      const rows = pays.map(p => { const got = dep.filter(e => Math.abs(daysBetween(p, e.date)) <= 3).reduce((s, e) => s + C(e.amount), 0); return { payday: p, planned: D(C(r.amount)), actual: D(got), state: p > today ? 'future' : got ? 'deposited' : 'none yet' }; });
      const got = dep.reduce((s, e) => s + C(e.amount), 0); const target = C(r.amount) * pays.length; return out({ value: D(got), target: D(target), unit: 'dollars', done: got >= target && pays.length > 0, paychecks: rows, count: pays.length, basis: dep.length && dep.every(e => e.source === 'statement') ? 'verified' : dep.length ? 'self-reported' : 'unknown', note: pays.length === 27 ? 'This year has 27 paydays.' : null }); }
    case 'debt': { const d = ctx.debts.find(x => x.id === ch.debt_id); if (!d) return out({ value: 0, target: null, done: false, basis: 'unknown', note: 'That card is no longer on file, so it cannot count as paid off.' });
      const B = base.debts && base.debts[d.id] != null ? base.debts[d.id] : r.baseline; const g = debtGrid({ baseline: B, current: d.balance, cell: r.cell || (B ? D(Math.ceil(C(B) / r.cells)) : null), asOf: d.balanceDate || today, source: d.prov === 'verified' ? 'statement' : 'self-reported' });
      const zero = C(d.balance) <= 0; return out({ value: g.reduction != null ? Math.max(0, g.reduction) : 0, target: g.baseline, pct: g.pct, unit: 'dollars', grid: g, done: zero && d.prov === 'verified', zeroSelfReported: zero && d.prov !== 'verified', basis: d.prov === 'verified' ? 'verified' : 'self-reported', debt: { id: d.id, name: d.name, apr: d.apr }, note: zero && d.prov !== 'verified' ? 'At zero by your entry - a statement showing $0 confirms it.' : g.note }); }
    case 'debtall': { const ids = Object.keys(base.debts || {}).map(Number); const now = ids.map(id => ctx.debts.find(x => x.id === id)).filter(Boolean); const gone = ids.filter(id => !ctx.debts.find(x => x.id === id));
      const B = now.reduce((s, d) => s + C(base.debts[d.id]), 0), cur = now.reduce((s, d) => s + C(d.balance), 0); const g = debtGrid({ baseline: D(B), current: D(cur), cell: r.cell || (B ? D(Math.ceil(B / r.cells)) : null), source: now.every(d => d.prov === 'verified') ? 'statement' : 'mixed' });
      return out({ value: Math.max(0, g.reduction || 0), target: g.baseline, pct: g.pct, unit: 'dollars', grid: g, perDebt: now.map(d => ({ name: d.name, baseline: D(C(base.debts[d.id])), current: D(C(d.balance)), verified: d.prov === 'verified' })), done: now.length > 0 && cur <= 0 && now.every(d => d.prov === 'verified'), basis: now.every(d => d.prov === 'verified') ? 'verified' : 'mixed',
        note: gone.length ? `${gone.length} debt(s) were removed from your records, so they are left out of the starting total instead of counting as paid off.` : g.note }); }
    case 'overdraft': { const fee = x => x.amount < 0 && /overdraft|\bnsf\b|insufficient funds|returned item fee/i.test(String(x.description) + ' ' + String(x.category)); const inW = ctx.txs.filter(x => inWin(x.date) && fee(x)); const prevS = addDays(start, -r.days); const before = ctx.txs.filter(x => x.date >= prevS && x.date < start && fee(x));
      const covDays = Array.from({ length: Math.max(0, Math.min(r.days, daysBetween(start, today) + 1)) }, (_, i) => addDays(start, i)).filter(d => ctx.covered(d)).length; const elapsed = Math.max(0, Math.min(r.days, daysBetween(start, today) + 1));
      return out({ value: inW.length ? 0 : covDays, target: r.days, unit: 'days without a fee', done: !inW.length && today >= end && covDays >= r.days, fees: { during: inW.length, duringAmount: D(inW.reduce((s, x) => s - C(x.amount), 0)), before: before.length, beforeAmount: D(before.reduce((s, x) => s - C(x.amount), 0)) }, coverage: { days: covDays, of: elapsed }, basis: covDays === elapsed ? 'verified' : 'mixed', note: covDays < elapsed ? `${elapsed - covDays} day(s) are not covered by a statement yet, so they cannot count.` : null }); }
    case 'subs': { const list = ctx.subs || []; const reviewed = list.filter(s => s.decision); const cancelled = list.filter(s => s.decision === 'cancel'); const confirmed = cancelled.filter(s => s.updated && daysBetween(String(s.updated).slice(0, 10), today) >= 35 && !(ctx.txs || []).some(x => x.amount < 0 && x.date > String(s.updated).slice(0, 10) && String(x.description).toLowerCase().includes(String(s.name).toLowerCase().split(/\s+/)[0])));
      return out({ value: reviewed.length, target: list.length, unit: 'subscriptions reviewed', done: list.length > 0 && reviewed.length === list.length && confirmed.length === cancelled.length, cancelled: cancelled.map(s => s.name), confirmedGone: confirmed.map(s => s.name), basis: 'mixed', note: 'A cancellation is confirmed when no new charge appears for at least 35 days after you cancel.' }); }
    case 'category': { const cats = new Set(r.categories.map(x => String(x).toLowerCase())); const spend = (a, b) => ctx.txs.filter(x => x.date >= a && x.date <= b && x.amount < 0 && !x.xfer && cats.has(String(x.category || '').toLowerCase())).reduce((s, x) => s - C(x.amount), 0);
      const now = spend(start, today < end ? today : end), prev = spend(addDays(start, -r.days), addDays(start, -1)); const covDays = Array.from({ length: Math.max(0, Math.min(r.days, daysBetween(start, today) + 1)) }, (_, i) => addDays(start, i)).filter(d => ctx.covered(d)).length;
      return out({ value: D(now), target: r.amount, pct: r.amount > 0 ? pct1(now, C(r.amount)) : null, unit: 'dollars spent', lowerIsBetter: true, done: today >= end && now <= C(r.amount), previousPeriod: D(prev), coverage: covDays, basis: covDays ? 'verified' : 'unknown', note: covDays < Math.min(r.days, daysBetween(start, today) + 1) ? 'Some days are not covered by statements yet; the total may rise when you add them.' : null }); }
    case 'withdrawals': { const sav = new Set((ctx.accounts || []).filter(a => a.type === 'savings').map(a => a.id)); const w = ctx.txs.filter(x => sav.has(x.account_id) && x.amount < 0 && inWin(x.date)); const marked = new Set(en.filter(e => e.kind === 'emergency').map(e => e.ref));
      const unplanned = w.filter(x => !marked.has('tx:' + x.id)); return out({ value: unplanned.length, target: r.max, unit: 'unplanned withdrawals', lowerIsBetter: true, pct: null, done: today >= end && unplanned.length <= r.max, withdrawals: w.map(x => ({ id: x.id, date: x.date, amount: D(-C(x.amount)), emergency: marked.has('tx:' + x.id) })), basis: sav.size ? 'verified' : 'unknown', note: 'Tell me which withdrawals were emergencies - those are what savings are for and never count against you.' }); }
    case 'goal': { const g = (ctx.goals || []).find(x => x.id === ch.goal_id); if (!g) return out({ value: 0, target: r.target || null, unit: 'dollars', done: false, basis: 'unknown', note: 'Link a goal (or create one) to track this.' });
      const debtNow = ctx.debts.reduce((s, d) => s + C(d.balance), 0); const newDebt = base.totalDebt != null && debtNow > C(base.totalDebt) + 1; const items = r.items ? r.items.map(i => ({ name: i.name, amount: D(C(i.amount)) })) : null; const target = items ? D(items.reduce((s, i) => s + C(i.amount), 0)) : g.target;
      return out({ value: D(C(g.saved)), target, unit: 'dollars', done: C(g.saved) >= C(target) && C(target) > 0, goal: { id: g.id, name: g.name }, items, basis: g.account_id ? 'linked account' : 'self-reported', warning: newDebt ? 'Your debts are higher than when this started. Borrowed money is not counted as progress - check that the goal is funded from savings.' : null }); }
    case 'learn_invest': { const m = (ctx.mastery || []).find(x => x.topic === 'index') || { level: 0 }; const lessons = (ctx.lessons || []).filter(l => /invest|index|etf|compound|risk/.test(l.lesson)).length; const hiApr = ctx.debts.some(d => (d.apr || 0) >= 15 && d.balance > 0); const starter = (ctx.savings.confirmed ?? ctx.savings.selfReported ?? 0) >= 500;
      const steps = [{ name: 'Read the investing lessons', done: lessons >= 2 }, { name: 'Index funds and ETFs at Understanding or higher', done: m.level >= 2 }, { name: 'A scenario applied (Applying)', done: m.level >= 3 }, { name: 'Readiness checked', done: true, detail: [starter ? 'starter emergency savings in place' : 'build starter emergency savings first', hiApr ? 'pay down high-interest debt first' : 'no high-interest debt', ctx.flowShortfall > 0 ? 'close the monthly gap first' : 'monthly plan covers bills'].join('; ') }];
      const n = steps.filter(s => s.done).length; return out({ value: n, target: steps.length, unit: 'steps', done: n === steps.length, steps, ready: starter && !hiApr && !(ctx.flowShortfall > 0), basis: 'learning', note: 'Completing this never requires buying an investment.' }); }
    case 'retire': { if (ctx.flowShortfall > 0) return out({ value: 0, target: 2, unit: 'steps', done: false, basis: 'unknown', ineligible: 'Your plan is short each month. Essentials come first - this waits until the gap is closed.' });
      const cur = ctx.profile && ctx.profile.k401_pct != null ? Number(ctx.profile.k401_pct) : null; const want = r.pct != null ? Number(r.pct) : null; const m = (ctx.mastery || []).find(x => x.topic === 'retirement') || { level: 0 };
      const steps = [{ name: want != null ? `Contribution set to ${want}% (you confirm it with your employer)` : 'Choose a contribution you can sustain', done: want != null && cur != null && cur >= want }, { name: 'Retirement accounts at Understanding or higher', done: m.level >= 2 }];
      const n = steps.filter(s => s.done).length; return out({ value: n, target: 2, unit: 'steps', done: n === 2, steps, basis: 'self-reported', note: 'The contribution is what you tell me; your paystub confirms it.' }); }
    case 'literacy': { const ms = ctx.mastery || []; const n = ms.filter(x => x.level >= r.level).length; return out({ value: n, target: r.topics, unit: 'topics', done: n >= r.topics, topics: ms.map(x => ({ name: x.name, level: x.level, label: x.label })), basis: 'assessment' }); }
    case 'credit': { const u = ctx.util; const steps = [{ name: 'Overall card utilization at or under 30%', done: u != null && u <= 30, detail: u == null ? 'Add card limits' : `${u}% now` }, { name: 'Minimums paid on time for 3 confirmed paychecks', done: (ctx.onTimeMinimums || 0) >= 3, detail: `${ctx.onTimeMinimums || 0} confirmed` }, { name: 'A score history from a real source (at least 2 entries)', done: (ctx.scores || []).length >= 2, detail: `${(ctx.scores || []).length} on file` }];
      const n = steps.filter(s => s.done).length; return out({ value: n, target: 3, unit: 'actions', done: n === 3, steps, basis: 'mixed', note: 'These are actions that generally help. No score change is predicted or promised.' }); }
    case 'custom': { const g = ch.goal_id ? (ctx.goals || []).find(x => x.id === ch.goal_id) : null; let v;
      if (g && r.unit === 'dollars') v = D(C(g.saved) - C(base.goalSaved || 0)); else v = r.unit === 'dollars' ? D(en.filter(e => e.kind === 'progress' && inWin(e.date)).reduce((s, e) => s + C(e.amount), 0)) : en.filter(e => e.kind === 'progress' && inWin(e.date)).length;
      return out({ value: Math.max(0, v), target: r.target, unit: r.unit, done: v >= r.target, objective: r.objective || '', basis: g ? 'linked goal' : 'self-reported' }); }
  }
  return { error: 'Unhandled template.' };
}
function biweeklyFrom(anchor, from, to) { let d = anchor; while (d > from) d = addDays(d, -14); while (d < from) d = addDays(d, 14); const out = []; for (; d <= to; d = addDays(d, 14)) out.push(d); return out; }

// ---------- VFC-09 recommendations (deterministic; observed behaviour, never a psychological cause) ----------
function recommend(sig) {
  const out = []; const add = (key, why, rules = {}, ask = null) => { if ((sig.declined || []).includes(key) || (sig.active || []).includes(key)) return; out.push({ key, template: byKey[key].id, title: byKey[key].title, purpose: byKey[key].purpose, why, rules, ask, reviewOn: addDays(sig.today, 14) }); };
  if (sig.incomeKnown === false) return { clarify: 'What is your take-home pay? I need it before suggesting any savings challenge.', items: [] };
  if (sig.flowShortfall > 0) { add('overdraft', `Your plan is short ${money(sig.flowShortfall)} a month - Recovery comes before any savings challenge.`); return { items: out.slice(0, 3), note: 'Savings challenges wait until bills are covered. Nothing here asks you to borrow.' }; }
  if (sig.overdraftFees90 > 0) add('overdraft', `${sig.overdraftFees90} overdraft fee(s) in the last 90 days in your statements.`);
  if (sig.utilization != null && sig.utilization >= 30) add('cardzero', `Your cards are at ${sig.utilization}% of their limits.`);
  if ((sig.savings || 0) <= 0 && sig.freeMonthly > 0) add('save100', 'No emergency savings on file, and your plan has room each month.', { amount: 100 });
  if (sig.diningMonthly > 0 && sig.diningShare >= 15) add('dining', `Eating out is about ${money(sig.diningMonthly)} a month, ${sig.diningShare}% of flexible spending.`, { amount: Math.round(sig.diningMonthly * 0.8) });
  if (sig.withdrawals60 >= 3) add('protect', `${sig.withdrawals60} withdrawals from savings in 60 days.`, {}, 'Were these planned or emergencies? I will not call them unnecessary - you tell me.');
  if ((sig.dna || []).includes('impulsive')) add('intentional30', 'You confirmed the Intentional Spending Journey pattern.');
  if (sig.vehicleSoon) add('custom', `A vehicle cost is coming up (${sig.vehicleSoon}). A vehicle sinking fund spreads it over your paychecks.`, { objective: 'Vehicle maintenance fund', unit: 'dollars' });
  if (sig.investQuiz != null && sig.investQuiz < 50) add('invest1', `Your knowledge check on investing was ${sig.investQuiz}%.`);
  if ((sig.goals || 0) >= 2) add('vacation', `You have ${sig.goals} goals - a challenge on one keeps the Goal Architect plan moving.`);
  if (sig.budgetAbandoned) add('awareness7', `Your latest records are ${sig.budgetAbandoned} days old. A 7-day restart gets things current without judging the gap.`);
  return { items: out.slice(0, 3), more: out.length > 3 ? out.length - 3 : 0, note: 'Picked from your records and what you confirmed. Accept, change or decline any of them.' };
}

// ---------- VFC-11 outcome review ----------
function outcome(ch, ev, { incomeBefore, incomeAfter, coverageDays, windowDays, irregular = [] } = {}) {
  const conf = []; if (incomeBefore != null && incomeAfter != null && incomeBefore > 0 && Math.abs(incomeAfter - incomeBefore) / incomeBefore >= 0.1) conf.push(`Income changed from ${money(incomeBefore)} to ${money(incomeAfter)} a month over the same time.`);
  if (coverageDays != null && windowDays && coverageDays < windowDays) conf.push(`${windowDays - coverageDays} of ${windowDays} days have no statement yet.`); for (const i of irregular) conf.push(`${i} fell in this period.`);
  const adherence = ev.done ? 'completed' : ev.pct != null ? `${ev.pct}% of the target` : 'in progress';
  return { template: ev.template, adherence, basis: ev.basis, verified: ev.basis === 'verified', value: ev.value, target: ev.target, confounders: conf,
    note: 'Keeping to a challenge and money getting better are measured separately. A drop in spending during a challenge does not prove the challenge caused it.', revise: !ev.done && ev.end && ev.end < (ch.today || '9') ? 'This did not reach its target. Try a smaller target, a longer window, or a different challenge - nothing is lost.' : null };
}

module.exports = { debtMilestones, fpOf, VERIFIED_SRC, MS, sinkingColumns, debtGrid, paymentEffect, milestones, noSpend, emergencyJar, allocation, affordability, transition, mastery, masteryLevel, TOPICS, LEVELS, SCENARIOS, CATALOG, byKey, evaluate, recommend, outcome, addDays, daysBetween, biweeklyFrom, niceCell, ESSENTIAL };
