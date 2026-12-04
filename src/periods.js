'use strict';
// Time periods in plain language (re-engineering Phase 4, F-60). "This week", "next week", "the next 7 days", "the next 14
// days", "this month", "next month" and "before my next paycheck" are different periods, and an answer must use exactly the
// one asked about and say which dates it covers. Weeks run Monday to Sunday. Dates are calendar days (YYYY-MM-DD, UTC).
const DAY = 864e5; const d2n = d => Date.parse(d + 'T00:00:00Z'); const n2d = n => new Date(n).toISOString().slice(0, 10);
const add = (d, k) => n2d(d2n(d) + k * DAY); const dow = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pretty = d => `${WD[dow(d)]} ${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, ninety: 90 };
const num = w => /^\d+$/.test(w) ? Number(w) : WORDS[w] || null;
const endOfMonth = d => n2d(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0));

/**
 * The period a question asks about, or null when it names none.
 * today: YYYY-MM-DD; nextPayday: YYYY-MM-DD or null (when the question needs it and it is unknown, the result says so).
 */
function resolve(text, { today, nextPayday = null } = {}) {
  const t = String(text || '').toLowerCase().replace(/[’']/g, "'");
  const P = (key, from, to, label) => ({ key, from, to, days: Math.round((d2n(to) - d2n(from)) / DAY) + 1, label, text: from === to ? `${label} (${pretty(from)})` : `${label} (${pretty(from)} to ${pretty(to)})` });
  if (/\bbefore (?:my |the )?(?:next )?pay ?(?:day|check)\b|\buntil (?:my |the )?(?:next )?pay ?(?:day|check)\b|\bbetween now and (?:my |the )?(?:next )?pay ?(?:day|check)\b/.test(t)) {
    if (!nextPayday) return { key: 'before_payday', needs: 'your next payday', text: 'before your next paycheck' };
    const to = add(nextPayday, -1); return to < today ? P('before_payday', today, today, 'before your next paycheck (it is today)') : P('before_payday', today, to, 'before your next paycheck on ' + pretty(nextPayday)); }
  if (/\btoday\b/.test(t)) return P('today', today, today, 'today');
  if (/\btomorrow\b/.test(t)) return P('tomorrow', add(today, 1), add(today, 1), 'tomorrow');
  const nd = t.match(/\b(?:next|coming|within(?: the next)?|in the next|over the next)\s+(\d+|[a-z]+)\s+days?\b/); if (nd && num(nd[1])) { const n = Math.min(366, num(nd[1])); return P('next_n_days', today, add(today, n - 1), `the next ${n} day${n === 1 ? '' : 's'}`); }
  const nw = t.match(/\b(?:next|coming|within(?: the next)?|in the next|over the next)\s+(\d+|[a-z]+)\s+weeks?\b/); if (nw && num(nw[1])) { const n = num(nw[1]) * 7; return P('next_n_days', today, add(today, n - 1), `the next ${n} days`); }
  if (/\bnext fortnight\b|\bnext couple (?:of )?weeks\b/.test(t)) return P('next_n_days', today, add(today, 13), 'the next 14 days');
  if (/\bnext week\b/.test(t)) { const from = add(today, 7 - dow(today)); return P('next_week', from, add(from, 6), 'next week'); }
  if (/\b(?:this|the rest of (?:the|this)) week\b|\bthis weekend\b/.test(t)) { if (/weekend/.test(t)) { const sat = add(today, Math.max(0, 5 - dow(today))); return P('weekend', sat < today ? today : sat, add(today, 6 - dow(today)), 'this weekend'); } return P('this_week', today, add(today, 6 - dow(today)), 'this week'); }
  if (/\bnext month\b/.test(t)) { const from = n2d(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1)); return P('next_month', from, endOfMonth(from), 'next month'); }
  if (/\b(?:this|the rest of (?:the|this)) month\b|\bby the end of (?:the|this) month\b|\bbefore the month ends\b/.test(t)) return P('this_month', today, endOfMonth(today), 'the rest of this month');
  return null;
}
// the default when a question names no period: the next 14 days, said explicitly
const defaultPeriod = today => resolve('next 14 days', { today });
module.exports = { resolve, defaultPeriod, pretty, add, dow };
