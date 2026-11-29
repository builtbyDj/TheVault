'use strict';
// Phase 2 credit intelligence (P2-02). Deterministic. It explains what is known to matter and what the person can do;
// it never predicts or promises a score change. Score history is only what the person recorded from a real source.
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

// cards: [{name, balance, limit, apr, closingDay, dueDay}]
function utilization(cards, target = 30) {
  const known = cards.filter(c => c.limit > 0); const unknown = cards.filter(c => !(c.limit > 0)).map(c => c.name);
  const per = known.map(c => { const u = pct(c.balance || 0, c.limit); const toTarget = D(Math.max(0, C(c.balance || 0) - Math.floor(C(c.limit) * target / 100))); return { name: c.name, balance: c.balance || 0, limit: c.limit, utilization: u, toTarget, apr: c.apr ?? null, closingDay: c.closingDay || null, dueDay: c.dueDay || null, reported: c.reported ? { balance: c.reported.balance, utilization: pct(c.reported.balance, c.limit), date: c.reported.date, note: 'statement balance - usually what the bureaus see' } : null }; });
  const bal = known.reduce((s, c) => s + C(c.balance || 0), 0), lim = known.reduce((s, c) => s + C(c.limit), 0);
  const overall = lim ? pct(bal, lim) : null; const overallToTarget = lim ? D(Math.max(0, bal - Math.floor(lim * target / 100))) : null;
  return { per, overall, totalBalance: D(bal), totalLimit: D(lim), overallToTarget, target, missingLimits: unknown,
    text: overall == null ? 'Add your credit limits to see utilization.' : `You are using ${overall}% of ${money(D(lim))} in limits (${money(D(bal))}). Getting to ${target}% overall means paying down ${money(overallToTarget)}.` };
}
// Two honest orders: lowest interest cost (highest APR first) and fastest utilization relief (highest utilization first).
function sequence(u) {
  const byUtil = [...u.per].sort((a, b) => (b.utilization || 0) - (a.utilization || 0)).filter(c => c.toTarget > 0).map(c => ({ name: c.name, pay: c.toTarget, why: `${c.utilization}% used - ${money(c.toTarget)} brings it to ${u.target}%` }));
  const withApr = u.per.filter(c => c.apr != null && c.balance > 0); const byApr = [...withApr].sort((a, b) => b.apr - a.apr).map(c => ({ name: c.name, apr: c.apr, why: `${c.apr}% APR` }));
  return { utilizationFirst: byUtil, interestFirst: byApr, note: 'Paying the highest APR first saves the most interest. Bringing each card under the target first lowers reported utilization faster. Always pay every minimum on time either way.' };
}
function timing(u) {
  return u.per.filter(c => c.closingDay).map(c => ({ name: c.name, text: `${c.name}: the balance on the statement closing date (day ${c.closingDay}) is what is usually reported. Paying before day ${c.closingDay}${c.dueDay ? ` - not only by the due date (day ${c.dueDay})` : ''} - lowers the reported balance.` }));
}
// factors: {latePayments, lastLate, collections, collectionsAmount, inquiries12m, oldestAccountMonths, totalAccounts}
const FACTOR_INFO = {
  payment_history: 'Paying on time every month matters most. A late payment is usually reported once it is 30 or more days past due - call the lender before that if you cannot pay.',
  utilization: 'How much of your limits you use. Lower is better; many people aim for under 30%, and lower still helps.',
  derogatory: 'Collections and charge-offs. You can ask for proof the debt is yours (validation) and dispute errors with the credit bureau for free.',
  age: 'How long your accounts have been open. Keeping older no-fee cards open can help.',
  inquiries: 'Hard inquiries from new credit applications. A few have a small, temporary effect; apply only when you need to.',
  mix: 'Having different kinds of credit matters least. Never borrow just to change your mix.',
};
function factors(f = {}) {
  const out = [];
  out.push({ key: 'payment_history', label: 'Payment history', status: f.latePayments == null ? 'unknown' : f.latePayments === 0 ? 'good' : 'needs attention', detail: f.latePayments == null ? 'Not entered' : f.latePayments === 0 ? 'No late payments recorded' : `${f.latePayments} late payment(s)${f.lastLate ? `, most recent ${f.lastLate}` : ''}`, info: FACTOR_INFO.payment_history });
  out.push({ key: 'derogatory', label: 'Collections and derogatory marks', status: f.collections == null ? 'unknown' : f.collections === 0 ? 'good' : 'needs attention', detail: f.collections == null ? 'Not entered' : f.collections === 0 ? 'None recorded' : `${f.collections} collection account(s)${f.collectionsAmount ? ` totaling ${money(f.collectionsAmount)}` : ''}`, info: FACTOR_INFO.derogatory });
  out.push({ key: 'age', label: 'Credit age', status: f.oldestAccountMonths == null ? 'unknown' : 'info', detail: f.oldestAccountMonths == null ? 'Not entered' : `Oldest account about ${Math.floor(f.oldestAccountMonths / 12)} years ${f.oldestAccountMonths % 12} months`, info: FACTOR_INFO.age });
  out.push({ key: 'inquiries', label: 'Hard inquiries', status: f.inquiries12m == null ? 'unknown' : f.inquiries12m <= 2 ? 'good' : 'needs attention', detail: f.inquiries12m == null ? 'Not entered' : `${f.inquiries12m} in the last 12 months`, info: FACTOR_INFO.inquiries });
  out.push({ key: 'mix', label: 'Total accounts', status: f.totalAccounts == null ? 'unknown' : 'info', detail: f.totalAccounts == null ? 'Not entered' : `${f.totalAccounts} accounts`, info: FACTOR_INFO.mix });
  return out;
}
// scores: [{score, bureau, model, date, source}] -> recorded history only
function history(scores) {
  const s = [...scores].filter(x => x.score >= 300 && x.score <= 900).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const last = s[s.length - 1] || null, prev = s.length > 1 ? s[s.length - 2] : null; const sameModel = last && prev && last.bureau === prev.bureau && last.model === prev.model;
  return { scores: s, latest: last, change: sameModel ? last.score - prev.score : null,
    text: !last ? 'Credit score: not provided. Add one from a real source (your card issuer, a bureau, or a credit report) - I will never estimate it.' : `${last.score} (${[last.bureau, last.model].filter(Boolean).join(' ') || 'source not given'}, ${last.date}).${sameModel ? ` ${last.score - prev.score >= 0 ? 'Up' : 'Down'} ${Math.abs(last.score - prev.score)} since ${prev.date} on the same scoring model.` : prev ? ' Earlier scores use a different bureau or model, so they are not compared.' : ''}`,
    promise: 'Scores move for many reasons. The steps here are known to matter, but no app can promise a specific score change.' };
}
function plan({ cards, factors: f, scores }) {
  const u = utilization(cards); const steps = [];
  steps.push('Pay every minimum on time - set up autopay for at least the minimum if you can.');
  if (u.overall != null && u.overall > u.target) steps.push(`Bring overall use under ${u.target}%: pay down ${money(u.overallToTarget)}, starting with the card order below.`);
  if (f && f.collections > 0) steps.push('For each collection: request validation, check the dates and amounts on your report, and dispute anything wrong (letter templates under Debt > Letters).');
  if (f && f.latePayments > 0) steps.push('If a late payment was a one-time mistake on an otherwise good record, a goodwill letter can ask the lender to remove it - it is a request, not a right.');
  steps.push('Check your credit reports for errors - you can get them for free from AnnualCreditReport.com.');
  return { utilization: u, sequence: sequence(u), timing: timing(u), factors: factors(f), history: history(scores || []), steps };
}

module.exports = { utilization, sequence, timing, factors, history, plan, FACTOR_INFO };
