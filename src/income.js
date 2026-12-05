'use strict';
// Income from paychecks, frequency first (re-engineering Phase 2, RE-17). A calendar-month average overstates biweekly
// pay in a three-paycheck month and understates it in a two-paycheck month. Instead: find each payer's deposits, detect
// the cadence from the gaps between them (weekly, biweekly, semi-monthly, monthly), then normalise:
// monthly = mean paycheck x paychecks per year / 12. The next payday is projected from the dates the money actually
// landed in your account (the observed weekday or days of the month), not from a typed or paystub date, which can differ
// by a day or two when a bank posts pay early (INV-2). Reimbursements, transfers, refunds and loan proceeds are never pay.
const r2 = n => Math.round(n * 100) / 100; const day = d => Date.parse(d + 'T00:00:00Z') / 864e5; const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
const PER_YEAR = { weekly: 52, biweekly: 26, 'semi-monthly': 24, monthly: 12 };
const payerKey = t => String(t.description || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(payroll|deposit|direct|dep|ach|credit|from|the|inc|llc|co|ppd|id)\b/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 3).join(' ') || 'pay';
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mode = a => { const c = {}; for (const x of a) c[x] = (c[x] || 0) + 1; return Number(Object.entries(c).sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0]); };
// the two paydays of a semi-monthly schedule: the days of the month split where the gap between them is widest (1st/15th, 15th/last, 5th/20th...)
function twoDays(dom) { const u = [...new Set(dom)].sort((a, b) => a - b); if (u.length < 2) return [dom, []]; let at = 0, big = -1; for (let i = 1; i < u.length; i++) if (u[i] - u[i - 1] > big) { big = u[i] - u[i - 1]; at = i; }
  const cut = u[at]; return [dom.filter(x => x < cut), dom.filter(x => x >= cut)]; }
/* covered(date): is a statement on file for that day? A gap between two paychecks that spans days with no statement on file
   (a missing month) says nothing about the schedule, so it is left out; a gap inside statements you have is kept (a real missed paycheck) */
function cadence(dates, covered) {
  if (dates.length < 2) return { frequency: null, why: 'only one paycheck so far' };
  const all = dates.slice(1).map((d, i) => day(d) - day(dates[i])); const unseen = (a, b) => { for (let n = day(a) + 1; n < day(b); n++) if (!covered(iso(n))) return true; return false; };
  const gaps = covered ? all.filter((x, i) => !unseen(dates[i], dates[i + 1])) : all; const bridged = all.length - gaps.length;
  if (!gaps.length) return { frequency: null, why: 'the paychecks are separated by months with no statement on file' };
  const r = cadence0(dates, gaps); if (r.frequency && bridged) { r.bridged = bridged; r.why += ` (${bridged} gap${bridged === 1 ? '' : 's'} across months with no statement on file left out)`; } return r;
}
function cadence0(dates, gaps) {
  const g = median(gaps);
  const dom = dates.map(d => Number(d.slice(8, 10))); const near = (a, b) => Math.abs(a - b) <= 2 || Math.abs(a - b) >= 27;
  if (g >= 6 && g <= 8 && gaps.every(x => x >= 5 && x <= 9)) return { frequency: 'weekly', why: `paid every ${Math.round(g)} days` };
  // semi-monthly: two fixed days of the month (gaps 13-18); biweekly: a steady 14 days (the weekday never changes)
  if (g >= 12 && g <= 17) {
    const wd = dates.map(d => new Date(d + 'T00:00:00Z').getUTCDay()); const sameWd = wd.filter(x => x === mode(wd)).length >= dates.length - 1;
    const [lows, highs] = twoDays(dom); const steadyDays = lows.length && highs.length && lows.every(x => near(x, lows[0])) && highs.every(x => near(x, highs[0]));
    if (sameWd && gaps.every(x => x >= 12 && x <= 16)) return { frequency: 'biweekly', why: `paid every ${Math.round(g)} days, always on the same weekday` };
    if (steadyDays && gaps.every(x => x >= 10 && x <= 20)) return { frequency: 'semi-monthly', why: `paid twice a month, around the ${mode(lows)} and the ${mode(highs)}` };
    if (gaps.every(x => x >= 10 && x <= 18)) return { frequency: 'biweekly', why: `paid about every ${Math.round(g)} days` };
  }
  if (g >= 27 && g <= 33 && gaps.every(x => x >= 24 && x <= 37)) return { frequency: 'monthly', why: `paid once a month, around day ${mode(dom)}` };
  return { frequency: null, why: `the gaps between paychecks (${gaps.map(Math.round).join(', ')} days) do not follow a schedule` };
}
// the next date this stream should land, after asOf, from the observed pattern
function nextPay(s, asOf) {
  const last = s.dates[s.dates.length - 1]; const a = day(asOf);
  if (s.frequency === 'weekly' || s.frequency === 'biweekly') { const step = s.frequency === 'weekly' ? 7 : 14; const wd = mode(s.dates.map(d => new Date(d + 'T00:00:00Z').getUTCDay()));
    // anchor on the latest paycheck that landed on the usual weekday (a holiday shift does not move the schedule)
    const anchor = [...s.dates].reverse().find(d => new Date(d + 'T00:00:00Z').getUTCDay() === wd) || last; let n = day(anchor); while (n <= a) n += step; return iso(n); }
  const dom = s.dates.map(d => Number(d.slice(8, 10))); const days = s.frequency === 'semi-monthly' ? twoDays(dom).map(mode) : [mode(dom)];
  for (let k = 0; k < 3; k++) { const base = new Date(Date.UTC(Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7)) - 1 + k, 1)); for (const dd of days) { const ml = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate(); const c = iso(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), Math.min(dd, ml)) / 864e5); if (c > asOf) return c; } }
  return null;
}
/**
 * txs: rows that are not own-account transfers (the caller leaves paired and pending transfers out), each with
 * {date, amount, description, category}. Pay is a deposit categorised as Income.
 */
function paySchedule(txs, asOf = new Date().toISOString().slice(0, 10), covered = null) {
  const pay = txs.filter(t => t.amount > 0 && t.category === 'Income'); const groups = {};
  for (const t of pay) (groups[payerKey(t)] ||= []).push(t);
  const streams = Object.entries(groups).map(([payer, ts]) => { ts.sort((x, y) => x.date.localeCompare(y.date)); const dates = ts.map(t => t.date); const c = cadence(dates, covered); const rawMean = ts.reduce((s, t) => s + t.amount, 0) / ts.length; const mean = r2(rawMean);
    const s = { payer, label: ts[ts.length - 1].description, count: ts.length, mean, frequency: c.frequency, why: c.why, bridged: c.bridged || 0, dates, last: dates[dates.length - 1], amounts: ts.map(t => t.amount) };
    s.monthly = c.frequency ? r2(rawMean * PER_YEAR[c.frequency] / 12) : null; s.next = c.frequency ? nextPay(s, asOf) : null;
    s.days = c.frequency === 'semi-monthly' ? twoDays(s.dates.map(d => Number(d.slice(8, 10)))).map(mode) : c.frequency === 'monthly' ? [mode(s.dates.map(d => Number(d.slice(8, 10))))] : null;
    s.weekday = c.frequency === 'weekly' || c.frequency === 'biweekly' ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][mode(dates.map(d => new Date(d + 'T00:00:00Z').getUTCDay()))] : null; return s; })
    .sort((a, b) => (b.monthly || 0) - (a.monthly || 0));
  const regular = streams.filter(s => s.frequency && s.count >= 3); const irregular = streams.filter(s => !regular.includes(s));
  const monthly = regular.length ? r2(regular.reduce((x, s) => x + s.monthly, 0)) : null; const primary = regular[0] || null;
  return { monthly, primary, streams, regular, irregular, next: primary ? primary.next : null,
    basis: primary ? `${primary.label}: ${primary.count} paychecks, ${primary.why}; $${primary.mean.toFixed(2)} on average x ${PER_YEAR[primary.frequency]} a year / 12` + (regular.length > 1 ? ` (plus ${regular.length - 1} other regular source${regular.length > 2 ? 's' : ''})` : '') : 'No regular paycheck found yet (at least 3 deposits from the same payer on a schedule are needed).' };
}
module.exports = { paySchedule, cadence, nextPay, payerKey, PER_YEAR };
