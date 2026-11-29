'use strict';
// Coach repair (owner authorization 2026-11-29): understand a question before answering it. Every amount, period, date,
// debt, goal and condition is given its role from the words around it; several decisions in one question are kept apart;
// anything that cannot be assigned reliably is returned as a clarifying question. Pure - no data access, no calculations.
const WORDN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, eighteen: 18, twenty: 20, thirty: 30 };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const nOf = s => (s == null ? null : WORDN[String(s).toLowerCase()] ?? (Number.isFinite(Number(String(s).replace(/,/g, ''))) ? Number(String(s).replace(/,/g, '')) : null));
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// role keywords; the nearest keyword to an amount (same clause, within 40 characters) decides its role
const ROLES = [
  ['incomeChange', /\braise\b|\bpromotion\b|pay (?:bump|increase)|\bmore (?:take[- ]home|pay)\b|income (?:goes up|increase)/],
  ['salary', /\bsalary\b|\bannual (?:pay|income)\b|\bmake\b|\bearn(?:ing)?\b/],
  ['newRent', /\brent\b|\bapartment\b|\blease\b|\bmove (?:in)?to\b|\bmoving (?:in)?to\b/],
  ['budgetPerUnit', /\bbudget(?:ed)?\b/],
  ['spendPerUnit', /\blunch\b|\bcoffee\b|\bdinner\b|\bbreakfast\b|\btakeout\b|\bdelivery\b|\beating out\b/],
  ['spotme', /\bspot ?me\b/],
  ['bnpl', /\bafterpay\b|\bklarna\b|\baffirm\b|\bpay in 4\b|\bbuy now,? pay later\b|\bbnpl\b/],
  ['extraPayment', /\bextra\b.{0,20}\b(?:payment|toward|on my)\b|\bpay (?:an )?extra\b/],
  ['saveAmount', /\bsave\b|\bsavings\b|\bput away\b/],
  ['windfall', /\bi (?:have|got|received) (?:an? )?(?:extra )?\$|\bextra\b|\bbonus\b|\btax refund\b|\bleft ?over\b|\bwindfall\b/],
  ['purchase', /\bbuy\b|\bpurchase\b|\bcost(?:s)?\b|\bprice\b|\bafford\b|\btickets?\b|\bspend(?:ing)?\b|\bon (?:a|an|the)\b/],
];
const CLAUSE = /[,;.?!]|\band\b|\bbut\b|\bthen\b/g;

function amountsIn(q) {
  const out = []; const re = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)(\s?[kK]\b)?/g; let m;
  while ((m = re.exec(q))) { let v = Number(m[1].replace(/,/g, '')); if (m[2]) v *= 1000; out.push({ value: v, raw: m[0].trim(), at: m.index, end: m.index + m[0].length }); }
  return out;
}
function periodOf(q, a) {
  const after = q.slice(a.end, a.end + 30).toLowerCase(), before = q.slice(Math.max(0, a.at - 16), a.at).toLowerCase();
  const m = after.match(/^\s*(?:a|per|\/|each|every)\s*(month|mo|year|yr|week|wk|day|paycheck)\b/) || after.match(/^\s*(monthly|yearly|annually|annual|weekly|daily)\b/) || before.match(/\b(monthly|yearly|annual|weekly|daily)\s*$/);
  if (!m) return null; const w = m[1]; return /^mo/.test(w) ? 'month' : /^(year|yr|annual)/.test(w) ? 'year' : /^(week|wk)/.test(w) ? 'week' : /^(day|daily)/.test(w) ? 'day' : w === 'paycheck' ? 'paycheck' : null;
}
function roleOf(q, a) {
  const L = q.toLowerCase(); const cuts = [...L.matchAll(CLAUSE)].map(m => m.index); const st = Math.max(-1, ...cuts.filter(c => c < a.at)), en = Math.min(L.length, ...cuts.filter(c => c >= a.end));
  let best = null; for (const [role, re] of ROLES) { const g = new RegExp(re.source, 'g'); let m;
    while ((m = g.exec(L))) { const s = m.index, e = s + m[0].length; const dist = e <= a.at ? a.at - e : s >= a.end ? s - a.end : 0; const sameClause = s > st && e <= en + 1; if (dist > 40) continue; const score = dist + (sameClause ? 0 : 25) + (role === 'purchase' ? 8 : role === 'windfall' ? 12 : 0); if (!best || score < best.score) best = { role, score }; } }
  return best ? best.role : null;
}
function horizonOf(q, today) {
  const L = q.toLowerCase(); const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
  let m = L.match(/\b(?:in|within|over|for(?: the next)?|next)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty)\s+months?\b/); if (m) return { months: nOf(m[1]), label: `${nOf(m[1])} months` };
  m = L.match(/\b(?:in|within)\s+(?:a|one)\s+year\b/); if (m) return { months: 12, label: '12 months' };
  m = L.match(/\b(?:in|within)\s+(\d+|two|three|four|five)\s+years?\b/); if (m) return { months: nOf(m[1]) * 12, label: `${nOf(m[1])} years` };
  // horizons count monthly payments from next month (the debt engine's convention) through the target month
  if (/\bby next year\b|\bnext year\b/.test(L)) return { months: (12 - mo) + 12, label: `by December ${y + 1}`, interpreted: `I read "next year" as by the end of ${y + 1}` };
  if (/\bby the end of (?:the|this) year\b|\bthis year\b/.test(L)) return { months: Math.max(1, 12 - mo), label: `by December ${y}`, interpreted: `I read "this year" as by the end of ${y}` };
  m = L.match(new RegExp(`\\bby\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?\\b`)); if (m) { const tm = MONTHS.indexOf(m[1]) + 1; const ty = m[2] ? Number(m[2]) : (tm >= mo ? y : y + 1); return { months: Math.max(1, (ty - y) * 12 + (tm - mo)), label: `by ${m[1][0].toUpperCase() + m[1].slice(1)} ${ty}` }; }
  return null;
}
function perWeekOf(q) { const L = q.toLowerCase(); const m = L.match(/\b(\d|one|two|three|four|five|six|seven)\s+(?:days?|times?)\s+(?:a|per|each)\s+week\b/); if (m) return nOf(m[1]); if (/\bevery day\b|\bdaily\b/.test(L)) return 7; if (/\bweekdays\b/.test(L)) return 5; return null; }

// ctx: { today, debts: [{name}], goals: [{name}], bills: [{name}] }
function parse(q, ctx) {
  const text = String(q || ''); const L = text.toLowerCase();
  const amounts0 = amountsIn(text).map(a => ({ ...a, period: periodOf(text, a), role: roleOf(text, a) }));
  // a clarifying reply repeats an amount ("$300 a month"): it adds its period or role to the first mention instead of counting twice
  const amounts = []; for (const a of amounts0) { const prev = ctx.merge !== false && amounts.find(b => b.value === a.value && b.at < a.at && (!b.period || !b.role)); if (prev) { prev.period = prev.period || a.period; prev.role = prev.role || a.role; continue; } amounts.push(a); }
  // "from $X to $Y" keeps both in the role of the phrase
  const ft = text.match(/from\s+\$\s?([\d,]+(?:\.\d{1,2})?)\s*(?:k\b)?\s+to\s+\$\s?([\d,]+(?:\.\d{1,2})?)/i);
  if (ft && amounts.length >= 2) { const i = amounts.findIndex(a => a.value === Number(ft[1].replace(/,/g, ''))); if (i >= 0 && amounts[i + 1]) { const role = amounts[i].role || amounts[i + 1].role; amounts[i].role = amounts[i + 1].role = role; amounts[i].fromTo = 'from'; amounts[i + 1].fromTo = 'to'; } }
  const has = r => amounts.find(a => a.role === r) || null;
  const debts = (ctx.debts || []).filter(d => new RegExp(`\\b${esc(String(d.name).toLowerCase())}\\b`).test(L));
  const goals = (ctx.goals || []).filter(g => String(g.name).toLowerCase().split(/\W+/).filter(w => w.length >= 4 && !/^(fund|goal|save|savings)$/.test(w)).some(w => L.includes(w.slice(0, 5))));
  const horizon = horizonOf(text, ctx.today); const perWeek = perWeekOf(text);
  const want = re => re.test(L);
  const intents = [];
  if (has('incomeChange') || (want(/\braise\b|\bpromotion\b/) && !has('salary'))) intents.push('raise');
  if (has('salary') && amounts.filter(a => a.role === 'salary').length >= 2) intents.push('salary_change');
  if (has('newRent') || want(/\bmove (?:in)?to\b.*\b(apartment|place|house)\b/)) intents.push('move');
  if ((has('spendPerUnit') && (perWeek || has('budgetPerUnit'))) || (has('budgetPerUnit') && perWeek)) intents.push('habit_cost');
  if (want(/\bspot ?me\b/)) intents.push('spotme');
  if (want(/\bafterpay\b|\bklarna\b|\baffirm\b|\bpay in 4\b|\bbuy now,? pay later\b|\bbnpl\b/)) intents.push('bnpl');
  if (want(/\bpaid off\b|\bpay (?:it |this |that |my )?(?:\w+ )?off\b|\bdebt.?free\b/) && (debts.length || want(/\b(?:this|that|my|the)\s+(?:specific\s+|particular\s+)?(?:credit\s+)?(?:card|loan|debt)\b/))) intents.push('payoff');
  if (!intents.includes('payoff') && want(/\bdebt.?free\b|\bout of debt\b|\ball (?:my|of my) debts?\b.*\bpaid off\b/)) intents.push('debt_free');
  if (want(/\bemergency\b/) && want(/\bdebt|payments?\b/) && want(/\binstead\b|\brather\b|\bvs\.?\b|\bversus\b|\bor\b|\bprioriti/)) intents.push('save_vs_debt');
  if (want(/\bover ?spent\b|\bwent over\b|\bspent too much\b|\bblew my budget\b/)) intents.push('overspent');
  if (want(/\bfinancial dna\b|\bmy dna\b|\bhabit\b.*\b(first|work on|start)\b|\bwhich habit\b/)) intents.push('dna_habit');
  if (want(/\bwhich\b.*\bgoals?\b|\bgoals?\b.*\b(?:realistic|accomplish|achieve|reach|make)\b/)) intents.push('goals_within');
  if ((goals.length || want(/\bgoal\b/)) && (intents.includes('habit_cost') || intents.includes('move') || intents.includes('raise')) && !intents.includes('goals_within')) intents.push('goal_impact');
  if (has('windfall') && !intents.length) intents.push('windfall');
  if (has('purchase') && !intents.some(i => ['bnpl', 'spotme', 'move', 'habit_cost'].includes(i)) && want(/\bafford\b|\bcan i\b|\bshould i\b/)) intents.push('purchase');
  if (intents.includes('purchase')) for (const a of amounts) if (a.role === 'spendPerUnit') a.role = 'purchase';
  const used = { purchase: ['purchase', 'bnpl', 'spotme'], windfall: ['windfall'], incomeChange: ['raise'], newRent: ['move'], salary: ['salary_change'], spendPerUnit: ['habit_cost'], budgetPerUnit: ['habit_cost'], spotme: ['spotme'], bnpl: ['bnpl'], extraPayment: ['payoff', 'save_vs_debt'], saveAmount: ['save_vs_debt', 'goal_impact', 'goals_within'] };
  for (const a of amounts) if (a.role === 'purchase' && intents.includes('bnpl')) a.role = 'bnpl'; else if (a.role === 'purchase' && intents.includes('spotme')) a.role = 'spotme';
  // one single-amount question ("SpotMe ... $100", a reply to "how much?") takes the one amount nobody else claimed
  const single = { spotme: 'spotme', bnpl: 'bnpl', windfall: 'windfall', purchase: 'purchase' }[intents.length === 1 ? intents[0] : ''];
  if (single && !amounts.some(a => a.role === single)) { const free = amounts.filter(a => !a.role || !(used[a.role] || []).some(i => intents.includes(i))); if (free.length === 1) free[0].role = single; }
  const unassigned = amounts.filter(a => !a.role || !(used[a.role] || []).some(i => intents.includes(i)));
  return { text, amounts, intents, debts, goals, horizon, perWeek, unassigned, multi: intents.length > 1 };
}
module.exports = { parse, horizonOf, amountsIn, nOf };
