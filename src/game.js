'use strict';
// The Vault game layer. Pure, deterministic functions - no database, no randomness, no clock reads.
// Design rules (from the product spec):
//   * Reward saving, paying debt down, learning, consistency and honest data entry - NEVER spending or borrowing.
//   * Missing a week never costs XP, keys or items. Streaks have automatic shields.
//   * No gambling mechanics (no loot boxes, no random rewards). Everything is earned and visible in advance.
//   * Game numbers sit on top of the real engines; they never change a financial calculation.
const r2 = n => Math.round(n * 100) / 100;
const money = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const sum = a => a.reduce((s, x) => s + (x || 0), 0);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ---- levels ---------------------------------------------------------------------------------------
// XP needed to go from level L to L+1 grows gently: 100, 150, 200, ...
const stepXp = L => 100 + 50 * (L - 1);
const xpAtLevel = L => { let t = 0; for (let i = 1; i < L; i++) t += stepXp(i); return t; };
const TITLES = [[1, 'Spark'], [3, 'Saver'], [5, 'Planner'], [7, 'Strategist'], [10, 'Vault Keeper'], [15, 'Money Mentor'], [20, 'Legend of the Vault']];
function levelInfo(xp) {
  let L = 1; while (xpAtLevel(L + 1) <= xp) L++;
  const base = xpAtLevel(L), next = xpAtLevel(L + 1);
  const title = [...TITLES].reverse().find(([l]) => L >= l)[1];
  return { level: L, title, xp, levelStartXp: base, nextLevelXp: next, intoLevel: xp - base, levelSize: next - base, pct: Math.round((xp - base) / (next - base) * 100) };
}

// ---- weeks & streaks ------------------------------------------------------------------------------
function isoWeek(date) { // 'YYYY-Www'
  const d = new Date(Date.parse(date.slice(0, 10) + 'T00:00:00Z')); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3);
  const y = d.getUTCFullYear(), first = new Date(Date.UTC(y, 0, 4)); const w = 1 + Math.round(((d - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
const mondayOf = date => { const d = new Date(Date.parse(date.slice(0, 10) + 'T00:00:00Z')); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
// activeDates: dates (YYYY-MM-DD) on which the person did something meaningful.
// Rules: a week counts if it has any activity. One shield is earned per 4 active weeks in a row (max 2).
// A single missed week uses a shield automatically instead of breaking the streak. The current week
// never breaks a streak - you still have until Sunday.
function streak(activeDates, today) {
  const weeks = new Set(activeDates.map(mondayOf)); const thisMon = mondayOf(today);
  if (!weeks.size) return { current: 0, best: 0, shields: 0, activeThisWeek: false, shieldsUsed: 0, weeksActive: 0, message: 'Do one thing for your money this week to start a streak.' };
  const first = [...weeks].sort()[0]; let cur = 0, best = 0, shields = 0, used = 0, run = 0;
  for (let w = first; w <= thisMon; w = addDays(w, 7)) {
    if (weeks.has(w)) { cur++; run++; if (run % 4 === 0 && shields < 2) shields++; }
    else if (w === thisMon) { /* this week is still open */ }
    else if (shields > 0) { shields--; used++; run = 0; }
    else { cur = 0; run = 0; }
    best = Math.max(best, cur);
  }
  const activeThisWeek = weeks.has(thisMon);
  const message = activeThisWeek ? `${cur}-week streak. Nice and steady.` : cur ? `Your ${cur}-week streak is safe - do one money task before Sunday to extend it.` : 'Fresh start this week. One small task starts a new streak.';
  return { current: cur, best, shields, activeThisWeek, shieldsUsed: used, weeksActive: weeks.size, message };
}

// ---- avatar catalog -------------------------------------------------------------------------------
// slot -> items. cost = Vault Keys. req = milestone that must be reached first (checked against unlocks).
const CATALOG = {
  species: [ // soft clay friends - original characters
    { id: 'blob', name: 'Mochi', cost: 0 }, { id: 'cat', name: 'Whisker', cost: 0 }, { id: 'bot', name: 'Boxy', cost: 0 }, { id: 'bear', name: 'Bruno', cost: 0 },
    { id: 'pebble', name: 'Pebble', cost: 0 }, { id: 'puff', name: 'Puff', cost: 0 }, { id: 'bean', name: 'Jelly Bean', cost: 0 }, { id: 'bud', name: 'Sprig', cost: 0 },
    { id: 'owl', name: 'Hoot', cost: 2 }, { id: 'fox', name: 'Ember', cost: 2 }, { id: 'drop', name: 'Droplet', cost: 2 }, { id: 'dumpling', name: 'Bao', cost: 2 },
    { id: 'ghost', name: 'Wisp', cost: 3 }, { id: 'hopper', name: 'Hopper', cost: 3 }, { id: 'lop', name: 'Lop', cost: 3 }, { id: 'acorn', name: 'Nutmeg', cost: 3 }, { id: 'peak', name: 'Peaky', cost: 3 },
    { id: 'dragon', name: 'Vault Dragon', cost: 5, req: 'level10', reqLabel: 'Reach level 10' }
  ],
  color: [
    { id: 'terracotta', name: 'Terracotta', cost: 0, hex: '#C8714E' }, { id: 'cream', name: 'Cream', cost: 0, hex: '#ECE6DC' }, { id: 'cobalt', name: 'Cobalt', cost: 0, hex: '#2443C9' }, { id: 'amber', name: 'Apricot', cost: 0, hex: '#F4B36B' },
    { id: 'sage', name: 'Sage', cost: 0, hex: '#A9BC97' }, { id: 'celery', name: 'Celery', cost: 0, hex: '#C4CF8E' }, { id: 'blush', name: 'Blush', cost: 0, hex: '#E9A9A4' }, { id: 'lavender', name: 'Lavender', cost: 0, hex: '#BBA9DD' },
    { id: 'sky', name: 'Sky', cost: 0, hex: '#86B6E3' }, { id: 'mint', name: 'Mint', cost: 0, hex: '#A9D8B8' }, { id: 'butter', name: 'Butter', cost: 0, hex: '#F1D27C' }, { id: 'coral', name: 'Coral', cost: 0, hex: '#E8826F' },
    { id: 'teal', name: 'Teal', cost: 0, hex: '#7FC7B4' }, { id: 'violet', name: 'Violet', cost: 0, hex: '#8F7BE0' }, { id: 'plum', name: 'Plum', cost: 0, hex: '#8C5A86' }, { id: 'cocoa', name: 'Cocoa', cost: 0, hex: '#9A6A50' }, { id: 'ink', name: 'Midnight', cost: 0, hex: '#3E4157' },
    { id: 'gold', name: 'Solid Gold', cost: 4, hex: '#E2B23C', req: 'starter_fund', reqLabel: 'Save a $1,000 starter fund' }
  ],
  eyes: [{ id: 'round', name: 'Round', cost: 0 }, { id: 'happy', name: 'Happy', cost: 0 }, { id: 'sleepy', name: 'Sleepy', cost: 0 }, { id: 'sparkle', name: 'Sparkle', cost: 1 }, { id: 'wink', name: 'Wink', cost: 1 }],
  mouth: [{ id: 'none', name: 'No mouth', cost: 0 }, { id: 'smile', name: 'Smile', cost: 0 }, { id: 'grin', name: 'Grin', cost: 0 }, { id: 'o', name: 'Oh!', cost: 0 }, { id: 'cat', name: 'Kitty', cost: 1 }],
  hat: [
    { id: 'none', name: 'No hat', cost: 0 }, { id: 'cap', name: 'Cap', cost: 1 }, { id: 'beanie', name: 'Beanie', cost: 1 }, { id: 'party', name: 'Party hat', cost: 1 },
    { id: 'top', name: 'Top hat', cost: 3 }, { id: 'wizard', name: 'Wizard hat', cost: 3, req: 'quiz', reqLabel: 'Take the knowledge check' },
    { id: 'crown', name: 'Debt Slayer crown', cost: 0, req: 'boss', reqLabel: 'Defeat a debt boss (pay a debt off)' },
    { id: 'halo', name: 'Safety halo', cost: 0, req: 'starter_fund', reqLabel: 'Save a $1,000 starter fund' }
  ],
  glasses: [{ id: 'none', name: 'None', cost: 0 }, { id: 'round', name: 'Round glasses', cost: 1 }, { id: 'shades', name: 'Shades', cost: 2 }, { id: 'star', name: 'Star shades', cost: 3, req: 'streak4', reqLabel: 'Keep a 4-week streak' }, { id: 'monocle', name: 'Monocle', cost: 3, req: 'level5', reqLabel: 'Reach level 5' }],
  acc: [{ id: 'none', name: 'None', cost: 0 }, { id: 'bowtie', name: 'Bow tie', cost: 1 }, { id: 'scarf', name: 'Scarf', cost: 2 }, { id: 'chain', name: 'Gold chain', cost: 4, req: 'level7', reqLabel: 'Reach level 7' }, { id: 'cape', name: 'Hero cape', cost: 3, req: 'boss', reqLabel: 'Defeat a debt boss' }],
  pet: [{ id: 'none', name: 'None', cost: 0 }, { id: 'coin', name: 'Coin sprite', cost: 2 }, { id: 'piggy', name: 'Piggy bank', cost: 3, req: 'save500', reqLabel: 'Save $500' }, { id: 'babydragon', name: 'Baby dragon', cost: 5, req: 'level15', reqLabel: 'Reach level 15' }],
  bg: [
    { id: 'studio', name: 'Studio', cost: 0 }, { id: 'lavender', name: 'Lavender', cost: 0 }, { id: 'sunset', name: 'Sunset', cost: 1 }, { id: 'ocean', name: 'Ocean', cost: 1 }, { id: 'forest', name: 'Forest', cost: 2 },
    { id: 'galaxy', name: 'Galaxy', cost: 3, req: 'level10', reqLabel: 'Reach level 10' }, { id: 'vault', name: 'Golden vault', cost: 4, req: 'three_months', reqLabel: 'Cover 3 months of essentials' }
  ],
  pig: [{ id: 'none', name: 'Auto', cost: 0 }, ...Array.from({ length: 31 }, (_, i) => ({ id: 'pig-' + String(i + 1).padStart(2, '0'), name: 'Pig ' + (i + 1), cost: 0 }))],
  aura: [{ id: 'none', name: 'None', cost: 0 }, { id: 'sparkle', name: 'Sparkles', cost: 2 }, { id: 'flame', name: 'Focus flame', cost: 3, req: 'streak4', reqLabel: 'Keep a 4-week streak' }, { id: 'rainbow', name: 'Rainbow', cost: 5, req: 'level20', reqLabel: 'Reach level 20' }]
};
const SLOTS = Object.keys(CATALOG);
const itemOf = (slot, id) => (CATALOG[slot] || []).find(i => i.id === id);
const itemKey = (slot, id) => slot + ':' + id;
function defaultAvatar(seedText = 'vault') {
  let h = 0; for (const ch of String(seedText)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const free = s => CATALOG[s].filter(i => !i.cost && !i.req);
  const p = (s, k) => { const f = free(s); return f[(h >>> k) % f.length].id; };
  return { species: p('species', 0), color: p('color', 3), eyes: p('eyes', 6), mouth: p('mouth', 9), hat: 'none', glasses: 'none', acc: 'none', pet: 'none', bg: 'studio', aura: 'none' };
}
// Returns {ok, avatar} or {ok:false, error}. Free items are always allowed; others must be owned.
function validateAvatar(cfg, owned, unlocks) {
  const out = {}; const own = new Set(owned || []);
  for (const s of SLOTS) {
    const id = cfg && cfg[s] != null ? String(cfg[s]) : (s === 'bg' ? 'studio' : s === 'mouth' || s === 'pig' ? 'none' : CATALOG[s][0].id); const it = itemOf(s, id);
    if (!it) return { ok: false, error: `Unknown ${s}.` };
    const freeNow = !it.cost && (!it.req || unlocks[it.req]);
    if (!freeNow && !own.has(itemKey(s, id))) return { ok: false, error: `${it.name} is not unlocked yet.` };
    out[s] = id;
  }
  return { ok: true, avatar: out };
}
function catalogView(owned, unlocks, keys) {
  const own = new Set(owned || []);
  return Object.fromEntries(SLOTS.map(s => [s, CATALOG[s].map(it => {
    const locked = it.req && !unlocks[it.req]; const have = (!it.cost && !locked) || own.has(itemKey(s, it.id));
    return { ...it, slot: s, owned: have, locked: !!locked, canBuy: !have && !locked && keys >= it.cost };
  })]));
}
function buy(slot, id, owned, unlocks, keys) {
  const it = itemOf(slot, id); if (!it) return { ok: false, error: 'No such item.' };
  if (it.req && !unlocks[it.req]) return { ok: false, error: `Locked: ${it.reqLabel}.` };
  if ((owned || []).includes(itemKey(slot, id)) || !it.cost) return { ok: false, error: 'You already have this.' };
  if (keys < it.cost) return { ok: false, error: `You need ${it.cost - keys} more Vault Key${it.cost - keys === 1 ? '' : 's'}.` };
  return { ok: true, cost: it.cost, key: itemKey(slot, id), item: it };
}

// ---- milestones (unlock gates for items) ----------------------------------------------------------
function unlocks({ level, streakBest, saved, emergencyMonths, bossesDefeated, quizTaken }) {
  return { level5: level >= 5, level7: level >= 7, level10: level >= 10, level15: level >= 15, level20: level >= 20, streak4: streakBest >= 4, save500: saved >= 500, starter_fund: saved >= 1000, three_months: emergencyMonths >= 3, boss: bossesDefeated > 0, quiz: !!quizTaken };
}

// ---- XP rules -------------------------------------------------------------------------------------
// Events the server records when the person acts (key must be unique per occurrence -> idempotent).
const XP = {
  welcome: [50, 1, 'Opened your Vault'], upload: [40, 0, 'Added a statement'], payday_start: [30, 0, 'Used Payday Mode'], payday_confirm: [100, 1, 'Confirmed what you did with a paycheck'],
  contribute: [15, 0, 'Moved money into a savings bucket'], strategy: [80, 1, 'Approved a debt strategy'], quiz: [60, 0, 'Took the knowledge check'], lesson: [25, 0, 'Read a lesson'],
  challenge_start: [20, 0, 'Started a challenge'], checkin: [40, 0, 'Weekly check-in'], negotiation: [75, 1, 'Negotiated a bill'], discovery: [60, 0, 'Told the Vault about you'],
  capsule: [40, 0, 'Wrote to future you'], sub_review: [15, 0, 'Reviewed a subscription'], sub_cancel: [60, 1, 'Cancelled a subscription you did not need'], avatar: [20, 0, 'Styled your avatar'], daily: [10, 0, 'Daily money check'], life_sim: [20, 0, 'Ran a life simulation'], invoice: [15, 0, 'Logged an invoice'], budget: [30, 0, 'Set a category budget'], csv: [40, 0, 'Imported transactions']
};
// Awards derived from the current state (re-checked every time; keys make them one-time).
function derivedAwards(s) {
  const out = []; const add = (key, xp, keys, reason) => out.push({ key, xp, keys, reason });
  for (const step of s.onboarding || []) if (step.done) add('setup:' + step.key, 60, 0, `Setup: ${step.label}`);
  if ((s.onboarding || []).length && s.onboarding.every(x => x.done)) add('setup:all', 200, 2, 'Finished setting up your Vault');
  for (const d of s.debtRows || []) if (d.apr != null) add('apr:' + d.id, 30, 0, `Found the APR for ${d.name}`);
  for (const a of s.achievements || []) if (a.earned) add('ach:' + a.key, 150, 1, `Achievement: ${a.label}${a.basis === 'self-reported' ? ' (from numbers you entered)' : ''}`);
  for (const b of s.bosses || []) if (b.defeated) add('boss:' + b.id, 500, 3, `Defeated ${b.name}`);
  for (const g of s.goals || []) if (g.target > 0 && g.saved >= g.target) add('goal:' + g.id, 250, 2, `Filled the ${g.name} bucket`);
  const paid = Math.floor(Math.max(0, s.debtPaidDown || 0) / 100); for (let i = 1; i <= Math.min(paid, 500); i++) add('paydown:' + i, 50, i % 5 === 0 ? 1 : 0, `Paid debt down another $100 (total $${i * 100})`);
  const sv = Math.floor(Math.max(0, s.savingsGrowth || 0) / 100); for (let i = 1; i <= Math.min(sv, 500); i++) add('saved:' + i, 50, i % 5 === 0 ? 1 : 0, `Saved another $100 (total $${i * 100})`);
  if (s.streak && s.streak.current >= 4) add('streak:4', 120, 1, '4-week streak'); if (s.streak && s.streak.current >= 12) add('streak:12', 300, 2, '12-week streak');
  return out;
}

// ---- weekly quests --------------------------------------------------------------------------------
// Chosen from the person's real situation; completion is detected automatically.
// s: {week, weekStart, debtRows, plans, bills, events (this week's xp keys), lessonsRead, quizTaken, negotiables, capsules, avatarSet, goals, today}
function quests(s) {
  const q = []; const ev = new Set(s.events || []); const hasEv = p => [...ev].some(k => k.startsWith(p));
  const add = (id, title, detail, xp, keys, done, tab) => q.push({ id, title, detail, xp, keys, done: !!done, tab });
  const noApr = (s.debtRows || []).find(d => d.apr == null);
  if (noApr) add('apr', `Find the APR for ${noApr.name}`, 'It is printed on your statement near "Annual Percentage Rate". The debt plan can\'t be exact without it.', 60, 1, false, 'plan');
  const recent = (s.plans || []).filter(p => p.payDate <= s.today && p.payDate >= addDays(s.today, -10));
  const unconf = recent.find(p => !p.confirmed); const conf = recent.find(p => p.confirmed);
  if (unconf || conf) add('payday', unconf ? `Confirm your ${unconf.payDate} paycheck` : 'Confirm a paycheck', 'Open Payday, type what you actually paid, and tap Confirm. Debt balances update automatically.', 80, 1, !unconf, 'payday');
  if (!(s.bills || []).length) add('bills', 'Add your bills with due days', 'Rent first, then phone, internet, insurance. This is what makes Payday Mode accurate.', 60, 1, false, 'plan');
  add('lesson', 'Read one lesson', 'Pick any lesson on the Coach tab and tap "I read this".', 40, 0, hasEv('lesson:'), 'coach');
  if ((s.goals || []).length) add('bucket', 'Add to a savings bucket', 'Even $10 counts. It is tracked in the app (your bank balance does not change).', 40, 0, hasEv('contribute:'), 'home');
  else add('goal', 'Create your first savings bucket', 'Name something you want - an emergency fund, a trip, a new apartment.', 40, 0, false, 'home');
  if (!s.quizTaken) add('quiz', 'Take the 16-question knowledge check', 'No grades. It decides which lessons you see first.', 60, 1, false, 'coach');
  const neg = (s.negotiables || [])[0]; if (neg && !s.negotiated) add('negotiate', `Ask ${neg.name} for a better rate`, 'Use the phone script in Insights > Bill negotiation, then record what happened.', 100, 2, false, 'insights');
  if (s.subsUnreviewed > 0) add('subs', `Review ${s.subsUnreviewed} recurring charge${s.subsUnreviewed === 1 ? '' : 's'}`, 'Keep, could cancel, or cancel. Cancelled ones free up money on payday.', 50, 1, false, 'subs');
  if (s.lastMonth && s.lastMonth < addDays(s.today.slice(0, 8) + '01', -1).slice(0, 7)) add('month', 'Add last month\'s statement', 'Any bank: PDF, CSV or screenshot. Fresh numbers keep every plan honest.', 80, 1, false, 'addmonth');
  if (!s.capsules) add('capsule', 'Write a note to future you', 'Seal a message that opens when you hit a goal or a date you choose.', 40, 1, false, 'quest');
  if (!s.avatarSet) add('avatar', 'Style your avatar', 'Open Avatar Studio and make it yours.', 20, 0, false, 'avatar');
  add('checkin', 'Do your weekly check-in', 'Tap "Check in" on the Quests screen - a 30-second look at your week.', 40, 0, hasEv('checkin:'), 'quest');
  // keep it light: at most 5 quests, unfinished first, stable order
  const core = new Set(['lesson', 'checkin']); const extra = q.filter(x => !core.has(x.id)).slice(0, 4);
  const list = q.filter(x => core.has(x.id) || extra.includes(x));
  return [...list.filter(x => !x.done), ...list.filter(x => x.done)].map(x => ({ ...x, key: `quest:${s.week}:${x.id}` }));
}

// ---- debt bosses ----------------------------------------------------------------------------------
const BOSS_KIND = [[25, 'Dragon'], [20, 'Beast'], [10, 'Brute'], [0, 'Minion']];
function bosses({ debtRows, peaks, payoffDates, order, today }) {
  const pk = Object.fromEntries((peaks || []).map(p => [p.debt_id, p]));
  return (debtRows || []).map(d => {
    const peak = Math.max(d.balance || 0, pk[d.id]?.peak || 0); const hp = Math.max(0, d.balance || 0);
    const apr = d.apr; const kind = apr == null ? ['?', 'Mystery'] : BOSS_KIND.find(([a]) => apr >= a);
    const attack = apr == null ? null : r2(hp * apr / 1200);
    const rank = (order || []).indexOf(d.name);
    let h = 0; for (const ch of d.name) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
    const defeated = peak > 0 && hp <= 0.005;
    const tips = [];
    if (apr == null) tips.push('Reveal its weakness: enter the APR from your statement.');
    if (d.card_limit) { const u = Math.round(hp / d.card_limit * 100); tips.push(`Utilization ${u}%.${u > 30 && d.closing_day ? ` Paying before day ${d.closing_day} (statement closing) helps your credit report most.` : ''}`); }
    if (d.promo_ends) tips.push(`Promo rate ends ${d.promo_ends}.`);
    return { id: d.id, name: d.name, kind: kind[1], seed: h, hp: r2(hp), maxHp: r2(peak), hpPct: peak > 0 ? Math.round(hp / peak * 100) : 100, damage: r2(peak - hp), attack, apr,
      defeated, defeatedOn: pk[d.id]?.defeated || (defeated ? today : null), target: rank === 0 && !defeated, rank: rank >= 0 ? rank + 1 : null, payoffDate: (payoffDates || {})[d.name] || null, tips };
  }).sort((a, b) => (a.defeated - b.defeated) || ((a.rank ?? 99) - (b.rank ?? 99)));
}

// ---- financial weather ----------------------------------------------------------------------------
// A daily one-glance forecast: how much breathing room until the next paycheck.
// s: {today, plans, surplus, saved, checking, deadlines(next 14 days)}
const SKY = { sunny: ['sunny', 'Sunny'], partly: ['partly', 'Mostly clear'], cloudy: ['cloudy', 'Cloudy'], rain: ['rain', 'Rainy'], storm: ['storm', 'Storm warning'], fog: ['fog', 'Foggy'] };
function weather(s) {
  // the next paycheck's plan also counts money already in the accounts (cashCounted): use that picture when it exists
  const eff = p => !(p.cashCounted && p.byAccount) ? p.status : p.byAccount.shortfall > 0.005 ? 'shortfall' : p.status === 'shortfall' ? 'tight' : p.status;
  const plans = (s.plans || []).map(p => ({ ...p, status: eff(p), unfunded: p.cashCounted && p.byAccount ? (p.byAccount.shortfall > 0.005 ? [{ name: 'all accounts', short: p.byAccount.shortfall }] : []) : p.unfunded })); const cur = [...plans].reverse().find(p => p.payDate <= s.today) || null; const next = plans.find(p => p.payDate > s.today) || null;
  const fc = plans.filter(p => p.payDate >= (cur ? cur.payDate : s.today)).slice(0, 3).map(p => ({ date: p.payDate, sky: p.status === 'shortfall' ? 'storm' : p.status === 'tight' ? 'cloudy' : 'sunny', label: p.status === 'shortfall' ? 'short' : p.status === 'tight' ? 'tight' : 'covered', icon: SKY[p.status === 'shortfall' ? 'storm' : p.status === 'tight' ? 'cloudy' : 'sunny'][0] }));
  if (!plans.length) {
    const sky = s.surplus == null ? 'fog' : s.surplus < 0 ? 'rain' : s.surplus < 100 ? 'cloudy' : 'partly';
    return { sky, icon: SKY[sky][0], label: SKY[sky][1], pressure: s.surplus == null ? null : clamp(Math.round(60 - s.surplus / 10)), headline: s.surplus == null ? 'Not enough data for a forecast yet.' : s.surplus < 0 ? `Your months run about ${money(-s.surplus)} short.` : `About ${money(s.surplus)} a month of breathing room.`,
      detail: ['Set up Payday to get a paycheck-by-paycheck forecast.'], tip: 'Payday > Pay setup takes about a minute.', forecast: [], mood: sky === 'rain' ? 'worried' : 'calm' };
  }
  const daysToPay = next ? daysBetween(s.today, next.payDate) : null; const pers = cur ? (cur.lines.find(l => l.kind === 'personal') || {}).amount || 0 : 0;
  const dueSoon = (s.deadlines || []).filter(d => d.daysAway >= 0 && d.daysAway <= (daysToPay ?? 7));
  let sky = 'sunny';
  if (cur && cur.status === 'shortfall') sky = 'storm'; else if (cur && cur.status === 'tight') sky = 'cloudy'; else if (pers < 25) sky = 'partly';
  if (s.checking != null && s.checking < 0) sky = 'storm';
  if (sky === 'sunny' && s.surplus != null && s.surplus < 0) sky = 'partly';
  const perDay = daysToPay ? r2(pers / Math.max(1, daysToPay)) : null;
  const pressure = clamp(Math.round({ sunny: 15, partly: 35, cloudy: 55, rain: 70, storm: 90 }[sky] + dueSoon.length * 3));
  if (!cur && next) { sky = next.status === 'shortfall' ? 'rain' : next.status === 'tight' ? 'cloudy' : 'partly'; }
  const nextShort = next ? sum((next.unfunded || []).map(u => u.short)) : 0;
  const headline = !cur ? (next.status === 'shortfall' ? `Heads up: your ${next.payDate} paycheck looks ${money(nextShort)} short of what's due. Plan now, not on payday.` : `Next payday ${next.payDate} (${daysToPay} day${daysToPay === 1 ? '' : 's'}). Your paycheck plan starts then.`) : sky === 'storm' ? `This paycheck is short ${money(sum((cur.unfunded || []).map(u => u.short)))}. Protect the essentials first.` : daysToPay != null ? `${daysToPay} day${daysToPay === 1 ? '' : 's'} to payday · ${money(pers)} free to spend${perDay != null ? ` (about ${money(perDay)}/day)` : ''}.` : `${money(pers)} free to spend this pay period.`;
  const detail = [...dueSoon.slice(0, 3).map(d => `${d.name}${d.amount ? ' ' + money(d.amount) : ''} due ${d.date}`), ...(s.checking != null && s.checking < 0 ? [`Checking is ${money(s.checking)} - an overdraft risk.`] : [])];
  const tip = sky === 'storm' ? 'Call the biller before the due date and ask for a short extension - it is often free.' : sky === 'cloudy' ? 'Tight, but covered. Skip one convenience purchase this week.' : 'Clear skies. A small transfer to a savings bucket keeps it that way.';
  return { sky, icon: SKY[sky][0], label: SKY[sky][1], pressure, headline, detail, tip, daysToPay, perDay, forecast: fc, mood: sky === 'storm' ? 'worried' : sky === 'cloudy' || sky === 'rain' ? 'calm' : 'happy' };
}

// ---- Financial MRI: six scores -------------------------------------------------------------------
// Each 0-100 with a plain diagnosis and one treatment. null = not enough data (never guessed).
function mri(s) {
  const inc = s.incomeMonthly; const out = [];
  const add = (key, label, score, diagnosis, treatment) => out.push({ key, label, score: score == null ? null : Math.round(clamp(score)), diagnosis, treatment });
  if (inc && s.surplus != null) { const r = s.surplus / inc; add('cashflow', 'Cash flow', 50 + r * 250, s.surplus < 0 ? `You spend about ${money(-s.surplus)} more than you take in each month.` : `You keep about ${money(s.surplus)} (${Math.round(r * 100)}%) of what you earn.`, s.surplus < 0 ? 'Close the gap first: the Payday tab shows which bills land on which check.' : 'Give that surplus a job before payday arrives.'); }
  else add('cashflow', 'Cash flow', null, 'Needs your income and bills.', 'Upload a statement or enter your take-home pay.');
  if (inc && s.debtMin != null) { const dti = s.debtMin / inc; add('debt', 'Debt load', 100 - dti * 250, s.debtMin ? `Minimum payments take ${Math.round(dti * 100)}% of your income.` : 'No debt payments recorded.', dti >= 0.4 ? 'At this level, ask lenders about hardship plans or talk to a nonprofit credit counselor (NFCC).' : s.debtMin ? 'Follow your approved payoff order - every extra dollar shortens it.' : 'Keep it that way: avoid new high-APR balances.'); }
  else add('debt', 'Debt load', null, 'Needs income and debt minimums.', 'Add debts with their minimum payments.');
  if (s.essentials) { const m = s.saved / s.essentials; add('safety', 'Safety net', m / 3 * 100, `Savings cover ${m.toFixed(1)} months of essentials.`, m < 0.33 ? 'Aim for a $1,000 starter fund first.' : m < 3 ? 'Keep building toward 3 months.' : 'Solid. Consider the next goal.'); }
  else add('safety', 'Safety net', null, 'Needs your essential costs.', 'Add bills and upload a statement.');
  if (s.utilization != null) { const u = s.utilization; add('credit', 'Credit use', u <= 10 ? 100 : u <= 30 ? 100 - (u - 10) * 1.5 : u <= 50 ? 70 - (u - 30) * 1.25 : Math.max(5, 45 - (u - 50) * 0.9), `Cards are ${u}% used.`, u > 30 ? 'Getting each card under 30% (before its statement closing day) usually helps scores. No score is guaranteed.' : 'Low utilization - nice.'); }
  else add('credit', 'Credit use', null, 'Needs card limits.', 'Add each card\'s credit limit on the Plan tab.');
  if (s.quiz != null) add('knowledge', 'Money know-how', s.quiz, `Knowledge check: ${s.quiz}%.`, s.quiz < 80 ? 'Read the lessons ranked for you on the Coach tab.' : 'You know your stuff. Teach someone.');
  else add('knowledge', 'Money know-how', null, 'Not measured yet.', 'Take the 16-question knowledge check (no grades).');
  const conf = s.dataConfidence; add('clarity', 'Data clarity', conf, conf == null ? 'Nothing entered yet.' : `${conf}% of what the plan needs is confirmed.`, conf != null && conf < 100 ? (s.missing && s.missing[0]) || 'Confirm your numbers on the Plan tab.' : 'Everything the plan needs is in.');
  const known = out.filter(x => x.score != null); const overall = known.length ? Math.round(sum(known.map(x => x.score)) / known.length) : null;
  const weakest = known.length ? [...known].sort((a, b) => a.score - b.score)[0] : null;
  return { scores: out, overall, grade: overall == null ? null : overall >= 80 ? 'Strong' : overall >= 60 ? 'Steady' : overall >= 40 ? 'Recovering' : 'Needs care', focus: weakest ? { label: weakest.label, treatment: weakest.treatment } : null, note: 'A snapshot from the numbers you supplied - not a credit score and not a judgment.' };
}

// ---- Life simulator --------------------------------------------------------------------------------
// "What happens to my money if...". Every amount is the person's own input; nothing is filled in (R-01). Missing inputs come back as questions.
const LIFE = {
  baby: { label: 'Having a baby', fields: [['monthly', 'Extra monthly costs (childcare, diapers, formula)'], ['oneTime', 'One-time costs (gear, medical)'], ['incomeLossMonths', 'Months of leave (0 if none)']], optional: [['leaveIncome', 'Your take-home per month during leave']] },
  job_loss: { label: 'Losing my job', fields: [['months', 'Months without that paycheck'], ['replacement', 'Monthly income meanwhile (unemployment, gigs; 0 if none)']] },
  move: { label: 'Moving', fields: [['rentChange', 'Rent change per month (negative = cheaper)'], ['oneTime', 'Moving costs + deposit']] },
  car: { label: 'Buying a car', fields: [['payment', 'Monthly car payment (from a quote)'], ['insurance', 'Extra insurance per month (from a quote)'], ['down', 'Down payment']] },
  raise: { label: 'Getting a raise', fields: [['monthly', 'Extra take-home per month']] },
  medical: { label: 'Surprise medical bill', fields: [['oneTime', 'Bill amount']] },
  side: { label: 'Starting a side hustle', fields: [['monthly', 'Expected profit per month (after costs)'], ['startup', 'Startup costs']] },
  school: { label: 'Going back to school', fields: [['monthly', 'Tuition/books per month'], ['incomeCut', 'Less income per month (fewer hours; 0 if none)']] }
};
function lifeSim(ev, params, s) {
  const L = LIFE[ev]; if (!L) return { error: 'Unknown life event.' };
  const p = {}; const ok = v => v != null && v !== '' && Number.isFinite(Number(v)); for (const [k] of [...L.fields, ...(L.optional || [])]) if (params && ok(params[k])) p[k] = Number(params[k]);
  const missing = L.fields.filter(([k]) => p[k] == null).map(([, l]) => l); if (ev === 'baby' && p.incomeLossMonths > 0 && p.leaveIncome == null) missing.push(L.optional[0][1]);
  if (missing.length) return { event: ev, label: L.label, fields: L.fields, optional: L.optional || [], missing, error: `I need ${missing.join(', ').toLowerCase()} - I will not fill these in for you.` };
  const inc = s.incomeMonthly || 0, sur = s.surplus ?? 0, saved = s.saved || 0, ess = s.essentials || 0;
  let monthlyChange = 0, oneTime = 0, temp = null;
  if (ev === 'baby') { monthlyChange = -p.monthly; oneTime = p.oneTime; if (p.incomeLossMonths > 0) temp = { months: p.incomeLossMonths, monthly: -(inc - p.leaveIncome) }; }
  if (ev === 'job_loss') { temp = { months: p.months, monthly: -inc + p.replacement }; }
  if (ev === 'move') { monthlyChange = -p.rentChange; oneTime = p.oneTime; }
  if (ev === 'car') { monthlyChange = -(p.payment + p.insurance); oneTime = p.down; }
  if (ev === 'raise') monthlyChange = p.monthly;
  if (ev === 'medical') oneTime = p.oneTime;
  if (ev === 'side') { monthlyChange = p.monthly; oneTime = p.startup; }
  if (ev === 'school') monthlyChange = -(p.monthly + p.incomeCut);
  const newSurplus = r2(sur + monthlyChange); const tempGap = temp ? r2(-(sur + monthlyChange + temp.monthly)) : 0;
  const needed = r2(oneTime + Math.max(0, tempGap) * (temp ? temp.months : 0));
  const afterSaved = r2(saved - needed); const runway = newSurplus < 0 ? (afterSaved > 0 ? r2(afterSaved / -newSurplus) : 0) : null;
  const ready = afterSaved >= 0 && newSurplus >= 0; const shortBy = r2(Math.max(0, -afterSaved));
  const prepMonths = shortBy > 0 && sur > 0 ? Math.ceil(shortBy / sur) : null;
  const steps = [];
  if (shortBy > 0) steps.push(prepMonths ? `Build ${money(shortBy)} more first - about ${prepMonths} month${prepMonths === 1 ? '' : 's'} at your current ${money(sur)}/month surplus.` : `You would be ${money(shortBy)} short. Your current numbers have no monthly surplus to save it from, so income or costs must change first.`);
  if (newSurplus < 0) steps.push(`Afterwards your months would run ${money(-newSurplus)} short${runway ? `; savings would last about ${runway} months` : runway === 0 ? ' and your savings would already be used up' : ''}. Plan which costs change before it happens.`);
  if (newSurplus > sur) steps.push(`That frees ${money(newSurplus - sur)}/month. Decide its job now (debt, buffer, goal) so it doesn't disappear.`);
  if (ev === 'job_loss') steps.push('Apply for unemployment the first week, call lenders about hardship programs before you miss a payment, and pause extra debt payments - minimums only.');
  if (ev === 'baby') steps.push('Check your employer\'s parental leave and add the baby to health insurance within 30 days of birth (a special enrollment window).');
  if (ev === 'car') steps.push('Get pre-approved at a credit union before the dealership, and compare the total cost, not the monthly payment.');
  if (ev === 'medical') steps.push('Ask for an itemized bill, ask about financial assistance (nonprofit hospitals must have a policy), and request an interest-free payment plan.');
  if (ev === 'side') steps.push('Set aside money for taxes on side profit (Income > tax set-aside works out self-employment tax; income-tax rates are yours to enter) and track hours so you know your real hourly rate.');
  if (!steps.length) steps.push('Your plan absorbs this. Keep your buffer intact.');
  const score = clamp(Math.round(50 + (afterSaved >= 0 ? 25 : -25 * Math.min(1, shortBy / Math.max(1, needed))) + (newSurplus >= 0 ? 25 : -25 * Math.min(1, -newSurplus / Math.max(1, inc * 0.2)))));
  return { event: ev, label: L.label, inputs: p, fields: L.fields, before: { surplus: r2(sur), saved: r2(saved), emergencyMonths: ess ? r2(saved / ess) : null }, after: { surplus: newSurplus, saved: afterSaved, emergencyMonths: ess ? r2(Math.max(0, afterSaved) / ess) : null }, cashNeeded: needed, shortBy, runwayMonths: runway, prepMonths, readiness: score, ready, steps,
    assumptions: ['Uses your current monthly surplus/shortfall, savings and essentials.', temp ? `Temporary change lasts ${temp.months} months.` : null, 'Every amount is your own input - use real quotes where you can.', 'An estimate, not a guarantee.'].filter(Boolean) };
}

// ---- time capsules ---------------------------------------------------------------------------------
function capsuleState(c, s) { // s: {today, totalDebt, saved, goalsDone[]}
  let ready = false, why = '';
  if (c.unlock_when === 'debt_free') { ready = s.totalDebt <= 0.005 && s.hadDebt; why = 'Opens when you are debt-free'; }
  else if (c.unlock_when === 'starter_fund') { ready = s.saved >= 1000; why = 'Opens when you save $1,000'; }
  else if (c.unlock_when && c.unlock_when.startsWith('goal:')) { ready = (s.goalsDone || []).includes(Number(c.unlock_when.slice(5))); why = 'Opens when that bucket is full'; }
  else { ready = !!c.unlock_date && c.unlock_date <= s.today; why = 'Opens on ' + c.unlock_date; }
  return { id: c.id, created: c.created, why, ready, opened: c.opened, message: ready ? c.message : null, unlock_date: c.unlock_date, unlock_when: c.unlock_when };
}

// ---- monthly recap ("Vault Wrapped") ------------------------------------------------------------
function recap(events, month) {
  const ev = events.filter(e => e.ts.slice(0, 7) === month); const by = k => ev.filter(e => e.key.startsWith(k)).length;
  return { month, xp: sum(ev.map(e => e.xp)), keys: sum(ev.map(e => e.keys)), actions: ev.length, paychecks: by('payday_confirm:'), lessons: by('lesson:'), contributions: by('contribute:'), bossesDefeated: by('boss:'), debtHundreds: by('paydown:'), savedHundreds: by('saved:'), best: [...ev].sort((a, b) => b.xp - a.xp)[0] || null };
}

module.exports = { levelInfo, xpAtLevel, isoWeek, mondayOf, streak, CATALOG, SLOTS, defaultAvatar, validateAvatar, catalogView, buy, unlocks, XP, derivedAwards, quests, bosses, weather, mri, LIFE, lifeSim, capsuleState, recap, addDays, daysBetween };
