'use strict';
// Phase 4 Financial Life Calendar (P4-04, repairs R-03), Annual Expense Forecaster (P4-05) and in-app reminders (P4-06).
// One schedule built from the existing stores: bills (every frequency) are payments, deadlines are appointments or dates,
// debt minimums and paydays come from the debt list and the pay schedule. Nothing is invented: an amount is shown only when
// it is on file, dates only as entered. Pure functions; the routes in phase4.js supply the data.
const PD = require('./payday');
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// bills [{id,name,amount,due_day,frequency,due_month,due_day2,due_date,prov,paid_from_account_id}], debts, deadlines [{id,name,date,kind,amount?}],
// paydays [{date, amount, source}], paid: [{billKey, date}] (from approved plan actions / matched transactions), reserved: {billNameNorm: amount}
// A past date is "overdue" only with evidence: an approved plan item for it is unpaid (planned), or statements cover the days
// after it (coveredThrough) and show no matching payment. Otherwise it is "not confirmed" - never assumed missed or paid.
function build({ from, to, today, bills = [], debts = [], deadlines = [], paydays = [], paid = [], reserved = {}, accounts = [], leaseEnd = null, planned = {}, coveredThrough = null }) {
  const out = []; const acct = id => (accounts.find(a => a.id === id) || {}).name || null;
  const isPaid = (name, date) => paid.some(p => norm(p.name) === norm(name) && Math.abs(days(p.date, date)) <= 5);
  const status = (name, date, amount, sinking) => { if (isPaid(name, date)) return 'paid'; if (date < today) return planned[norm(name) + '|' + date] || (coveredThrough && days(date, coveredThrough) >= 3) ? 'overdue' : 'not confirmed'; const r = reserved[norm(name) + '|' + date] ?? reserved[norm(name)] ?? 0;
    if (amount && r >= amount - 0.005) return 'reserved'; if (sinking && r > 0) return 'reserving'; return 'unconfirmed'; };
  for (const b of bills.filter(b => !b.cancelled)) {
    const f = b.frequency || 'monthly'; const sinking = PD.SINKING.includes(f); const rec = { weekly: 'every week', biweekly: 'every 2 weeks', semimonthly: 'twice a month', monthly: 'monthly', quarterly: 'every 3 months', semiannual: 'every 6 months', yearly: 'every year', once: 'one time' }[f];
    let dates = [];
    if (sinking) { let d = from; for (let k = 0; k < 8; k++) { const n = PD.nextDue({ frequency: f, dueMonth: b.due_month, dueDay: b.due_day, dueDate: b.due_date }, d); if (!n || n > to) break; dates.push(n); if (f === 'once') break; d = PD.addDays(n, 1); } }
    else dates = PD.occurrences([{ name: b.name, amount: b.amount, dueDay: b.due_day, dueDay2: b.due_day2, freq: f, anchor: b.due_date }], from, PD.addDays(to, 1)).map(o => o.due);
    if (!dates.length && !b.due_day && !b.due_date && !b.due_month) out.push({ date: null, name: b.name, kind: 'payment', amount: b.amount, recurrence: rec, source: 'your bills', billId: b.id, account: acct(b.paid_from_account_id), status: 'needs a date', amountStatus: b.prov === 'verified' ? 'confirmed' : 'estimated' });
    for (const d of dates) out.push({ date: d, name: b.name, kind: 'payment', amount: b.amount, recurrence: rec, sinking, source: 'your bills', billId: b.id, account: acct(b.paid_from_account_id), status: status(b.name, d, b.amount, sinking), reservedSoFar: sinking ? D(C(reserved[norm(b.name)] || 0)) : null, amountStatus: b.prov === 'verified' ? 'confirmed' : 'estimated' });
  }
  const billNames = new Set(bills.map(b => norm(b.name)));
  for (const d of debts.filter(d => d.balance > 0 && d.min_payment > 0 && d.due_day && !billNames.has(norm(d.name))))
    for (const o of PD.occurrences([{ name: d.name, amount: d.min_payment, dueDay: d.due_day }], from, PD.addDays(to, 1))) out.push({ date: o.due, name: d.name + ' minimum', kind: 'payment', amount: d.min_payment, recurrence: 'monthly', source: 'your debts', debtId: d.id, account: acct(d.paid_from_account_id), status: status(d.name, o.due, d.min_payment, false), amountStatus: 'confirmed' });
  for (const dl of deadlines) if (dl.date >= from && dl.date <= to) out.push({ date: dl.date, name: dl.name, kind: dl.amount ? 'payment' : 'appointment', amount: dl.amount || null, recurrence: 'one time', source: 'your dates', deadlineId: dl.id, status: dl.date < today ? 'past' : 'upcoming', amountStatus: dl.amount ? 'estimated' : null, note: dl.kind && dl.kind !== 'custom' ? dl.kind : null });
  for (const p of paydays) if (p.date >= from && p.date <= to) out.push({ date: p.date, name: p.source ? 'Payday: ' + p.source : 'Payday', kind: 'payday', amount: p.amount, recurrence: p.recurrence || null, source: 'your pay schedule', status: p.date < today ? 'past' : 'expected - confirm when it arrives', amountStatus: p.actual ? 'confirmed' : 'expected' });
  if (leaseEnd && leaseEnd >= from && leaseEnd <= to) out.push({ date: leaseEnd, name: 'Lease ends', kind: 'appointment', amount: null, source: 'your living profile', status: 'upcoming' });
  return out.sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || a.name.localeCompare(b.name));
}

// P4-05: expensive months from the calendar's payments. No fixed threshold: a month is flagged when it has payments that are
// not monthly (yearly, quarterly, one-time), and the extra over the person's own typical month is shown.
function forecast(entries, from) {
  const byMonth = {}; for (const e of entries.filter(e => e.kind === 'payment' && e.date && e.amount)) { const k = e.date.slice(0, 7); (byMonth[k] = byMonth[k] || { month: k, total: 0, irregular: [] }).total += C(e.amount); if (e.sinking || e.recurrence === 'one time') byMonth[k].irregular.push({ name: e.name, amount: e.amount, date: e.date }); }
  const months = []; let ym = from.slice(0, 7); for (let i = 0; i < 12; i++) { months.push(byMonth[ym] || { month: ym, total: 0, irregular: [] }); let [y, m] = ym.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } ym = `${y}-${String(m).padStart(2, '0')}`; }
  const sorted = months.map(m => m.total).sort((a, b) => a - b); const typical = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
  const rows = months.map(m => ({ month: m.month, label: MONTHS[Number(m.month.slice(5)) - 1] + ' ' + m.month.slice(0, 4), total: D(m.total), overTypical: D(Math.max(0, m.total - typical)), irregular: m.irregular, expensive: m.irregular.length > 0 }));
  const heavy = rows.filter(r => r.expensive).sort((a, b) => b.total - a.total);
  return { typicalMonth: D(typical), months: rows, text: heavy.length ? `Heavier months ahead: ${heavy.slice(0, 3).map(r => `${r.label} (${r.irregular.map(i => i.name).join(', ')})`).join('; ')}. Set aside from each paycheck before they arrive.` : 'No yearly, quarterly or one-time payments on file for the next 12 months. Add renewals, registrations and annual fees so they are planned.' };
}

// P4-06 reminders: in-app, explained, with the next action. prefs: {topics:{bills,paydays,annual,lease,overdue}, leadDays, annualLeadDays, leaseLeadDays, quietStart, quietEnd, showAmounts}
const DEFAULT_PREFS = { topics: { bills: true, paydays: true, annual: true, lease: true, overdue: true }, leadDays: 3, annualLeadDays: 30, leaseLeadDays: 90, quietStart: null, quietEnd: null, showAmounts: false, channels: { inApp: true, sms: false, email: false, push: false }, timezone: null };
function reminders({ entries, today, prefs = DEFAULT_PREFS, state = {}, balances = [] }) {
  const P = { ...DEFAULT_PREFS, ...prefs, topics: { ...DEFAULT_PREFS.topics, ...(prefs.topics || {}) } }; const out = [];
  const bal = balances.filter(b => b.balance != null).map(b => `${b.name} ${money(b.balance)} as of ${b.balanceDate || 'an unknown date'}`).join('; ');
  const add = (key, topic, title, prep, action, link, item) => { if (!P.topics[topic]) return; const s = state[key]; if (s && (s.dismissed || (s.snoozedUntil && s.snoozedUntil > today))) return; out.push({ key, topic, title, prep, action, link, date: item.date, amount: item.amount ?? null, lockScreen: P.showAmounts ? title : title.replace(/\$[\d,]+(\.\d{2})?/g, '').replace(/\s+/g, ' ').trim() }); };
  for (const e of entries.filter(e => e.date)) { const k = days(today, e.date);
    if (e.kind === 'payment' && e.status === 'overdue' && k >= -30) add(`overdue:${norm(e.name)}:${e.date}`, 'overdue', `${e.name} was due ${e.date}${e.amount ? ' (' + money(e.amount) + ')' : ''}`, 'If it is already paid, mark it paid - I will not assume it cleared.', 'Pay it or call the biller today: ask about a short extension or a payment plan before a late fee or a report.', 'payday', e);
    else if (e.kind === 'payment' && !e.sinking && e.status !== 'paid' && k >= 0 && k <= P.leadDays) add(`due:${norm(e.name)}:${e.date}`, 'bills', `${e.name} due in ${k === 0 ? 'today' : k + ' day' + (k === 1 ? '' : 's')}${e.amount ? ' - ' + money(e.amount) : ''}`, `${e.status === 'reserved' ? 'It is reserved in your approved plan.' : 'It is not reserved in an approved plan yet.'}${bal ? ' Last confirmed balances: ' + bal + ' - check the account before it is due.' : ' Add a current balance so I can check it is covered.'}`, e.account ? `Make sure ${e.account} has it by ${e.date}.` : `Make sure the paying account has it by ${e.date}.`, 'payday', e);
    else if (e.kind === 'payment' && e.sinking && e.status !== 'paid' && k >= 0 && k <= P.annualLeadDays) add(`annual:${norm(e.name)}:${e.date}`, 'annual', `${e.name} in ${k} days${e.amount ? ' - ' + money(e.amount) : ''}`, e.reservedSoFar != null ? `${money(e.reservedSoFar)} set aside so far.` : 'Nothing set aside yet.', 'Add it to your next two paycheck plans so it is covered before it arrives.', 'calendar', e);
    else if (e.kind === 'payday' && k === 0) add(`payday:${e.date}`, 'paydays', 'Payday today - did it arrive?', 'Paychecks are counted only when you confirm them.', 'Confirm the amount you received to recalculate this paycheck plan.', 'payday', e);
    else if (e.name === 'Lease ends' && k >= 0 && k <= P.leaseLeadDays) add(`lease:${e.date}`, 'lease', `Your lease ends in ${k} days`, 'Renewing and moving cost different amounts - compare before you decide.', 'Compare renewing with moving in the simulator.', 'sim', e); }
  const quiet = P.quietStart != null && P.quietEnd != null;
  return { reminders: out, prefs: P, delivery: { inApp: true, outside: false, text: 'Reminders show here in the app. Text, email and push reminders need a server, a verified contact and your consent - they are not available in this edition. Calendar export (.ics) works in any calendar app.' }, quietHours: quiet ? `Quiet ${P.quietStart}:00-${P.quietEnd}:00 applies to notifications outside the app.` : null };
}
function inQuiet(hour, p) { if (p.quietStart == null || p.quietEnd == null) return false; return p.quietStart <= p.quietEnd ? hour >= p.quietStart && hour < p.quietEnd : hour >= p.quietStart || hour < p.quietEnd; }

module.exports = { build, forecast, reminders, DEFAULT_PREFS, inQuiet };
