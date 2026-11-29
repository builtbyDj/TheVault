'use strict';
// Phase 4 Pivot Engine (P4-01..P4-03, FLI-5): one versioned change event for every life change. An event is proposed with its
// facts, effective date and evidence; its impact is previewed (free money, debt-free date, goals); confirming applies a list of
// reversible operations atomically; reverting restores the values it replaced. Past transactions are never touched and a
// hypothetical is never recorded as actual. Pure: the routes in phase4.js run the operations.
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const ok = v => v != null && v !== '' && Number.isFinite(Number(v));
const PPY = { weekly: 52, biweekly: 26, 'semi-monthly': 24, monthly: 12 };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// Each type: fields (required to confirm), optional, and ops(input, ctx) -> { ops, monthlyIncome, monthlyCost, oneTime, notes, reassess }
// ctx: { profile: {key: value}, bills: [...], debts: [...], ppy }
const TYPES = {
  raise: { label: 'Raise or promotion', fields: [['newPaycheck', 'New take-home per paycheck (from your paystub)'], ['effectiveDate', 'Date of the first bigger paycheck']], optional: [['oldGross', 'Old annual salary (gross)'], ['newGross', 'New annual salary (gross)'], ['lastOldPay', 'Date of the last paycheck at the old pay'], ['netSource', 'Where the take-home number comes from (paystub / estimate)']],
    apply: (i, c) => { const ppy = c.ppy || 12; const newMonthly = D(C(i.newPaycheck) * ppy / 12); const oldMonthly = Number(c.profile.monthly_income || 0);
      return { ops: [{ op: 'profile', key: 'paycheck_amount', value: String(i.newPaycheck) }, { op: 'profile', key: 'monthly_income', value: String(newMonthly) }, ...(ok(i.newGross) ? [{ op: 'profile', key: 'salary_annual', value: String(i.newGross) }] : [])],
        monthlyIncome: D(C(newMonthly) - C(oldMonthly)), reassess: ['payoff dates and extra payments', 'emergency savings', 'housing and vehicle goals', 'retirement contributions', 'your personal allowance', 'savings deadlines', 'lifestyle creep'] }; } },
  job_loss: { label: 'Job loss', fields: [['effectiveDate', 'Last day of pay'], ['replacementMonthly', 'Income per month meanwhile (unemployment, gigs; 0 if none)']], optional: [],
    apply: (i, c) => ({ ops: [{ op: 'profile', key: 'monthly_income', value: String(i.replacementMonthly) }, { op: 'profile', key: 'paycheck_amount', value: '0' }], monthlyIncome: D(C(i.replacementMonthly) - C(c.profile.monthly_income || 0)), mode: 'survival',
      notes: ['Survival mode: essentials and minimums first; extra debt payments pause.', 'Apply for unemployment in the first week and call lenders about hardship options before a payment is missed.'], reassess: ['how long your cash lasts', 'which bills come first', 'hardship options on each debt'] }) },
  rent_increase: { label: 'Rent increase', fields: [['billId', 'Which bill is your rent'], ['newAmount', 'New rent'], ['effectiveDate', 'When it starts']], optional: [],
    apply: (i, c) => { const b = c.bills.find(x => x.id === Number(i.billId)); if (!b) return { error: 'Choose your rent bill.' }; return { ops: [{ op: 'bill.update', id: b.id, set: { amount: Number(i.newAmount) } }], monthlyCost: D(C(i.newAmount) - C(b.amount)), reassess: ['housing affordability', 'whether moving would cost less (Simulator > Move)'] }; } },
  debt_paid_off: { label: 'Debt paid off', fields: [['debtId', 'Which debt'], ['effectiveDate', 'Date paid off']], optional: [],
    apply: (i, c) => { const d = c.debts.find(x => x.id === Number(i.debtId)); if (!d) return { error: 'Choose the debt.' }; return { ops: [{ op: 'debt.update', id: d.id, set: { balance: 0, balance_date: i.effectiveDate } }], monthlyCost: D(-C(d.min_payment || 0)),
      notes: [`${money(d.min_payment || 0)} a month is freed. It is counted once - decide its one job (next debt, savings or a goal) in your next paycheck plan.`], reassess: ['the next debt in your payoff order', 'emergency savings', 'goal dates'] }; } },
  new_loan: { label: 'New loan', fields: [['name', 'Lender or loan name'], ['balance', 'Amount owed'], ['apr', 'APR'], ['minPayment', 'Monthly payment'], ['dueDay', 'Due day of the month'], ['effectiveDate', 'Start date']], optional: [['interestMethod', 'Interest method (monthly / daily)']],
    apply: i => ({ ops: [{ op: 'debt.add', row: { name: String(i.name).slice(0, 60), balance: Number(i.balance), apr: Number(i.apr), min_payment: Number(i.minPayment), due_day: Number(i.dueDay), interest_method: ['monthly', 'daily'].includes(i.interestMethod) ? i.interestMethod : null, balance_date: i.effectiveDate, prov_balance: 'verified', prov_apr: 'verified' } }], monthlyCost: Number(i.minPayment), reassess: ['cash flow each paycheck', 'debt-free date', 'goal dates'] }) },
  medical_emergency: { label: 'Medical emergency', fields: [['amount', 'Amount owed'], ['effectiveDate', 'Bill date']], optional: [['planMonthly', 'Payment plan per month (if arranged)'], ['dueDate', 'Due date (if no plan)']],
    apply: i => ok(i.planMonthly) && Number(i.planMonthly) > 0 ? { ops: [{ op: 'bill.add', row: { name: 'Medical payment plan', amount: Number(i.planMonthly), due_day: Number(String(i.effectiveDate).slice(8, 10)), frequency: 'monthly', prov: 'verified' } }], monthlyCost: Number(i.planMonthly), notes: ['Ask for an itemized bill and about financial assistance; interest-free plans are common.'], reassess: ['cash reserves', 'recovery plan'] }
      : { ops: [{ op: 'bill.add', row: { name: 'Medical bill', amount: Number(i.amount), frequency: 'once', due_date: isDate(i.dueDate) ? i.dueDate : i.effectiveDate, prov: 'verified' } }], oneTime: Number(i.amount), notes: ['Ask for an itemized bill, about financial assistance, and for an interest-free payment plan before paying by card.'], reassess: ['cash reserves', 'recovery plan'] } },
  new_subscription: { label: 'New subscription or bill', fields: [['name', 'Name'], ['amount', 'Amount'], ['frequency', 'How often (monthly / yearly / weekly)'], ['effectiveDate', 'First charge date']], optional: [],
    apply: i => { const f = ['monthly', 'yearly', 'weekly', 'quarterly', 'biweekly'].includes(i.frequency) ? i.frequency : 'monthly'; const d = String(i.effectiveDate);
      return { ops: [{ op: 'bill.add', row: { name: String(i.name).slice(0, 60), amount: Number(i.amount), frequency: f, due_day: Number(d.slice(8, 10)), due_month: f === 'yearly' || f === 'quarterly' ? Number(d.slice(5, 7)) : null, due_date: f === 'weekly' || f === 'biweekly' ? d : null, prov: 'verified' } }], monthlyCost: D(C(i.amount) * ({ weekly: 52, biweekly: 26, monthly: 12, quarterly: 4, yearly: 1 }[f]) / 12), reassess: ['subscriptions you could drop', 'your allowance'] }; } },
  separation: { label: 'Relationship or household change', fields: [['newMonthlyIncome', 'Your take-home per month after the change'], ['effectiveDate', 'Date']], optional: [['rentBillId', 'Your housing bill (if it changes)'], ['newRent', 'Your new housing cost']],
    apply: (i, c) => { const ops = [{ op: 'profile', key: 'monthly_income', value: String(i.newMonthlyIncome) }]; let cost = 0; const b = c.bills.find(x => x.id === Number(i.rentBillId));
      if (b && ok(i.newRent)) { ops.push({ op: 'bill.update', id: b.id, set: { amount: Number(i.newRent) } }); cost = D(C(i.newRent) - C(b.amount)); }
      return { ops, monthlyIncome: D(C(i.newMonthlyIncome) - C(c.profile.monthly_income || 0)), monthlyCost: cost, notes: ['Shared bills and accounts may need new owners - list which ones you now pay alone.'], reassess: ['housing', 'shared debts', 'emergency savings'] }; } },
  moving: { label: 'Moving', fields: [['rentBillId', 'Your current housing bill'], ['newRent', 'New rent'], ['moveCost', 'Moving costs (deposit, truck, setup)'], ['effectiveDate', 'Move date']], optional: [],
    apply: (i, c) => { const b = c.bills.find(x => x.id === Number(i.rentBillId)); if (!b) return { error: 'Choose your housing bill.' };
      return { ops: [{ op: 'bill.update', id: b.id, set: { amount: Number(i.newRent) } }, { op: 'bill.add', row: { name: 'Moving costs', amount: Number(i.moveCost), frequency: 'once', due_date: i.effectiveDate, prov: 'estimated' } }], monthlyCost: D(C(i.newRent) - C(b.amount)), oneTime: Number(i.moveCost), reassess: ['moving fund', 'commute and utilities', 'goal dates'] }; } },
  business: { label: 'Starting a business', fields: [['startup', 'Startup costs'], ['monthlyCosts', 'Monthly business costs'], ['effectiveDate', 'Start date']], optional: [],
    apply: i => ({ ops: [{ op: 'bill.add', row: { name: 'Business costs', amount: Number(i.monthlyCosts), frequency: 'monthly', due_day: Number(String(i.effectiveDate).slice(8, 10)), prov: 'estimated' } }, ...(Number(i.startup) > 0 ? [{ op: 'bill.add', row: { name: 'Business startup', amount: Number(i.startup), frequency: 'once', due_date: i.effectiveDate, prov: 'estimated' } }] : [])],
      monthlyCost: Number(i.monthlyCosts), oneTime: Number(i.startup), notes: ['Business revenue is not counted until it is received - record it as income when it arrives.'], reassess: ['personal runway', 'tax set-aside'] }) },
  unexpected_expense: { label: 'Unexpected expense', fields: [['name', 'What it is'], ['amount', 'Amount'], ['effectiveDate', 'Due date']], optional: [],
    apply: i => ({ ops: [{ op: 'bill.add', row: { name: String(i.name).slice(0, 60), amount: Number(i.amount), frequency: 'once', due_date: i.effectiveDate, prov: 'verified' } }], oneTime: Number(i.amount), reassess: ['cash before the due date', 'recovery plan'] }) },
  new_goal: { label: 'New savings goal', fields: [['name', 'Goal'], ['target', 'Amount'], ['effectiveDate', 'Target date']], optional: [],
    apply: i => ({ ops: [{ op: 'goal.add', row: { name: String(i.name).slice(0, 60), target: Number(i.target), saved: 0, kind: 'savings', target_date: i.effectiveDate, priority: 5 } }], reassess: ['goal order and per-paycheck amounts (Goal Architect)'] }) },
};

function missingFor(type, input) { const T = TYPES[type]; return T.fields.filter(([k]) => { const v = input[k]; return k === 'effectiveDate' ? !isDate(v) : ['name', 'frequency'].includes(k) ? !String(v || '').trim() : !ok(v); }).map(([, l]) => l); }
function plan(type, input, ctx) {
  const T = TYPES[type]; if (!T) return { error: 'Unknown change.' }; const missing = missingFor(type, input || {});
  if (missing.length) return { type, label: T.label, missing, text: 'I need these before I can show what changes - nothing is filled in for you.' };
  const r = T.apply(input, ctx); if (r.error) return { type, label: T.label, error: r.error };
  return { type, label: T.label, ...r, monthlyIncome: r.monthlyIncome || 0, monthlyCost: r.monthlyCost || 0, oneTime: r.oneTime || 0, notes: r.notes || [], reassess: r.reassess || [] };
}
// P4-03 raise facts: gross change and percent from the numbers given; net only from a paystub or a labelled estimate; the gap between jobs or pay rates
function raiseFacts(i, ctx) {
  const out = {}; if (ok(i.oldGross) && ok(i.newGross)) { const a = C(i.oldGross), b = C(i.newGross); out.grossChange = D(b - a); out.grossPct = Math.round(((b - a) / a) * 1000) / 10; out.monthlyGross = [D(Math.round(a / 12)), D(Math.round(b / 12))];
    out.text = `${money(D(a))} to ${money(D(b))} is ${money(D(b - a))} more a year (+${out.grossPct}%) - ${money(out.monthlyGross[0])} to ${money(out.monthlyGross[1])} a month before taxes. Take-home depends on taxes, benefits and deductions, so the plan uses your paystub's take-home${i.netSource === 'estimate' ? ' (an estimate you entered - confirm it with your first new paystub)' : ''}.`; }
  if (isDate(i.lastOldPay) && isDate(i.effectiveDate)) { const gap = Math.round((Date.parse(i.effectiveDate) - Date.parse(i.lastOldPay)) / 864e5); const normal = { 52: 7, 26: 14, 24: 15, 12: 31 }[ctx.ppy || 12] || 14;
    out.gapDays = gap; out.gapText = gap > normal + 2 ? `${gap} days between your last old paycheck (${i.lastOldPay}) and the first new one (${i.effectiveDate}) - longer than your usual ${normal}. No paycheck is planned in between; bills due then come from cash on hand.` : gap < normal - 2 ? 'The first new paycheck comes sooner than usual and may cover a partial pay period - expect it to be smaller.' : null; }
  return out;
}
module.exports = { TYPES, plan, missingFor, raiseFacts, PPY };
