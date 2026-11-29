'use strict';
// Phase 3: one shared scenario model and evaluator for every decision (P3-01..P3-11). A scenario is a set of changes -
// one-time costs, monthly changes, income changes and temporary gaps - laid over a baseline snapshot. Nothing here
// touches actual data. Every required input must be given; missing ones come back as questions (no defaults, R-01).
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const addMonths = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };
const LN = require('./loans'), DEBT = require('./debt');

// ---- decision types: required fields (label) and how they become changes ----
const req = (o, fields) => fields.filter(([k]) => o[k] == null || o[k] === '' || !Number.isFinite(Number(o[k]))).map(([, l]) => l);
const opt = (o, k) => (o[k] == null || o[k] === '' || !Number.isFinite(Number(o[k])) ? 0 : Number(o[k]));
const TYPES = {
  move: { label: 'Move to a new place', fields: [['newRent', 'New monthly rent'], ['currentRent', 'Current monthly rent']], optional: [['deposit', 'Security deposit'], ['appFees', 'Application fees'], ['movingCosts', 'Moving costs (truck, help)'], ['furniture', 'Furniture and setup'], ['overlapMonths', 'Months paying both rents'], ['breakFee', 'Lease break fee'], ['rentersInsurance', 'Renters insurance per month (change)'], ['parking', 'Parking per month (change)'], ['utilities', 'Utilities per month (change)'], ['commute', 'Commute per month (change)'], ['depositRefund', 'Deposit back from current place']],
    build: i => ({ monthly: [['Rent difference', opt(i, 'newRent') - opt(i, 'currentRent')], ['Renters insurance', opt(i, 'rentersInsurance')], ['Parking', opt(i, 'parking')], ['Utilities', opt(i, 'utilities')], ['Commute', opt(i, 'commute')]],
      oneTime: [['Security deposit', opt(i, 'deposit')], ['Application fees', opt(i, 'appFees')], ['Moving costs', opt(i, 'movingCosts')], ['Furniture and setup', opt(i, 'furniture')], ['Paying both rents', opt(i, 'overlapMonths') * opt(i, 'newRent')], ['Lease break fee', opt(i, 'breakFee')]],
      inflow: [['Deposit refund (uncertain)', opt(i, 'depositRefund'), 'uncertain']], unknownIfZero: ['deposit', 'movingCosts', 'utilities', 'rentersInsurance'] }) },
  vehicle: { label: 'Change vehicle', fields: [['newPrice', 'Price of the vehicle you want'], ['apr', 'Loan APR (from a real quote)'], ['months', 'Loan term in months']], optional: [['payoff', 'Current loan payoff (dated quote)'], ['tradeIn', 'Trade-in value (quote or estimate)'], ['taxesFees', 'Taxes and fees'], ['down', 'Down payment'], ['currentPayment', 'Current car payment'], ['insuranceChange', 'Insurance per month (change)'], ['fuelChange', 'Fuel per month (change)'], ['maintenanceChange', 'Maintenance per month (change)'], ['registrationYear', 'Registration per year (change)']],
    build: i => { const eq = i.payoff != null && i.payoff !== '' && i.tradeIn != null && i.tradeIn !== '' ? LN.carEquity({ payoff: opt(i, 'payoff'), value: opt(i, 'tradeIn'), newPrice: opt(i, 'newPrice'), taxesFees: opt(i, 'taxesFees'), down: opt(i, 'down'), apr: opt(i, 'apr'), months: opt(i, 'months') }) : null;
      const principal = eq ? eq.newPrincipal : D(C(i.newPrice) + C(opt(i, 'taxesFees')) - C(opt(i, 'down'))); const pay = LN.paymentFor(principal, opt(i, 'apr'), opt(i, 'months')); const a = LN.amortize({ principal, apr: opt(i, 'apr'), payment: pay });
      return { monthly: [['New car payment', pay], ['Current car payment ends', -opt(i, 'currentPayment')], ['Insurance', opt(i, 'insuranceChange')], ['Fuel', opt(i, 'fuelChange')], ['Maintenance', opt(i, 'maintenanceChange')], ['Registration (monthly share)', D(C(opt(i, 'registrationYear')) / 12)]], oneTime: [['Down payment', opt(i, 'down')]],
        extra: { principal, payment: pay, totalInterest: a.totalInterest, totalCost: D(C(a.totalPaid) + C(opt(i, 'down'))), equity: eq ? eq.equity : null, rolledIn: eq ? eq.rolledIn : 0, explain: eq ? eq.explain : null }, unknownIfZero: ['insuranceChange', 'fuelChange', 'maintenanceChange'], notes: ['A quote is not an approval - the lender decides.'] }; } },
  career: { label: 'Change jobs', fields: [['newNetMonthly', 'New take-home per month (from the offer or a paystub estimate)'], ['currentNetMonthly', 'Current take-home per month']], optional: [['gapMonths', 'Months without pay between jobs'], ['transitionCosts', 'One-time costs (moving, training, clothes)'], ['benefitWaitMonths', 'Months until benefits start'], ['benefitGapMonthly', 'Monthly cost while waiting for benefits'], ['commuteChange', 'Commute per month (change)'], ['startMonthOffset', 'Months until the new job starts']],
    build: i => ({ income: [['New job take-home', D(C(i.newNetMonthly) - C(i.currentNetMonthly)), Number(i.startMonthOffset || 0) + Number(i.gapMonths || 0)]], monthly: [['Commute', opt(i, 'commuteChange')]], oneTime: [['Transition costs', opt(i, 'transitionCosts')]],
      gap: opt(i, 'gapMonths') > 0 ? { months: opt(i, 'gapMonths'), monthly: -Number(i.currentNetMonthly), start: Number(i.startMonthOffset || 0) } : null, temp: opt(i, 'benefitWaitMonths') > 0 ? { months: opt(i, 'benefitWaitMonths'), monthly: -opt(i, 'benefitGapMonthly'), start: Number(i.startMonthOffset || 0) + Number(i.gapMonths || 0) } : null,
      notes: ['An offer is not income until it is paid. Plan for the time between your last old paycheck and your first new one.'] }) },
  business: { label: 'Start a business', fields: [['startup', 'Startup costs'], ['monthlyCosts', 'Monthly business costs']], optional: [['expectedProfit', 'Expected monthly revenue (not counted as income)'], ['taxReservePct', 'Tax set-aside % you chose'], ['workingCapital', 'Working capital to keep']],
    build: i => ({ monthly: [['Business costs', opt(i, 'monthlyCosts')]], oneTime: [['Startup costs', opt(i, 'startup')], ['Working capital', opt(i, 'workingCapital')]], upside: opt(i, 'expectedProfit') ? [['Revenue if it comes (optimistic only)', opt(i, 'expectedProfit') * (1 - opt(i, 'taxReservePct') / 100)]] : [], notes: ['Projected revenue is never counted as income in the expected case - only in the optimistic one.'] }) },
  home: { label: 'Buy a home', fields: [['price', 'Home price'], ['down', 'Down payment'], ['apr', 'Mortgage rate (from a real quote)'], ['months', 'Mortgage term in months'], ['currentRent', 'Current monthly rent']], optional: [['closing', 'Closing costs'], ['taxesYear', 'Property taxes per year'], ['insuranceYear', 'Home insurance per year'], ['hoa', 'HOA per month'], ['maintenancePct', 'Maintenance per year (% of price)'], ['moving', 'Moving costs'], ['reserveMonths', 'Months of costs to keep in reserve']],
    build: i => { const principal = D(C(i.price) - C(i.down)); const pay = LN.paymentFor(principal, opt(i, 'apr'), opt(i, 'months'));
      return { monthly: [['Mortgage payment', pay], ['Property taxes', D(C(opt(i, 'taxesYear')) / 12)], ['Home insurance', D(C(opt(i, 'insuranceYear')) / 12)], ['HOA', opt(i, 'hoa')], ['Maintenance', D(C(opt(i, 'price')) * opt(i, 'maintenancePct') / 100 / 12)], ['Rent ends', -opt(i, 'currentRent')]],
        oneTime: [['Down payment', opt(i, 'down')], ['Closing costs', opt(i, 'closing')], ['Moving', opt(i, 'moving')]], extra: { principal, payment: pay }, unknownIfZero: ['closing', 'taxesYear', 'insuranceYear'], notes: ['Nothing here says you would qualify for a mortgage - only a lender can.'] }; } },
  vacation: { label: 'Plan a trip', fields: [['total', 'Total trip cost']], optional: [['nonrefundable', 'Nonrefundable part'], ['bookBy', 'Months until you must book']],
    build: i => ({ monthly: [], oneTime: [['Trip', opt(i, 'total')]], notes: opt(i, 'nonrefundable') ? [`${money(opt(i, 'nonrefundable'))} cannot be refunded once booked.`] : [] }) },
  job_loss: { label: 'Losing a job', fields: [['months', 'Months without that paycheck'], ['replacement', 'Monthly income meanwhile (unemployment, gigs; 0 if none)'], ['currentNetMonthly', 'Your current take-home per month']], optional: [],
    build: i => ({ gap: { months: Number(i.months), monthly: -(Number(i.currentNetMonthly) - Number(i.replacement)), start: 0 } }) },
  baby: { label: 'Having a baby', fields: [['monthly', 'Extra monthly costs (child care, supplies)'], ['oneTime', 'One-time costs (gear, medical)']], optional: [['leaveMonths', 'Months of leave'], ['incomeDuringLeave', 'Your take-home per month during leave'], ['currentNetMonthly', 'Current take-home per month']],
    build: i => ({ monthly: [['Baby costs', opt(i, 'monthly')]], oneTime: [['One-time costs', opt(i, 'oneTime')]], gap: opt(i, 'leaveMonths') > 0 && i.incomeDuringLeave != null && i.incomeDuringLeave !== '' && i.currentNetMonthly != null && i.currentNetMonthly !== '' ? { months: opt(i, 'leaveMonths'), monthly: -(Number(i.currentNetMonthly) - Number(i.incomeDuringLeave)), start: 0 } : null,
      missingExtra: opt(i, 'leaveMonths') > 0 && (i.incomeDuringLeave == null || i.incomeDuringLeave === '') ? ['Your take-home per month during leave'] : [] }) },
  school: { label: 'Going back to school', fields: [['monthly', 'Tuition and books per month'], ['incomeCut', 'Less take-home per month (fewer hours; 0 if none)'], ['months', 'How many months']], optional: [],
    build: i => ({ temp: { months: Number(i.months), monthly: -(Number(i.monthly) + Number(i.incomeCut)), start: 0 } }) },
  medical: { label: 'A medical bill', fields: [['oneTime', 'Bill amount']], optional: [['monthlyPlan', 'Payment plan per month (if any)']], build: i => ({ oneTime: opt(i, 'monthlyPlan') ? [] : [['Medical bill', opt(i, 'oneTime')]], monthly: opt(i, 'monthlyPlan') ? [['Medical payment plan', opt(i, 'monthlyPlan')]] : [] }) },
  separation: { label: 'Relationship or household change', fields: [['monthlyChange', 'Change in your monthly costs (positive = more)']], optional: [['oneTime', 'One-time costs'], ['incomeChange', 'Change in household take-home you keep (negative = less)']],
    build: i => ({ monthly: [['Household costs', opt(i, 'monthlyChange')]], oneTime: [['One-time costs', opt(i, 'oneTime')]], income: opt(i, 'incomeChange') ? [['Household income', opt(i, 'incomeChange'), 0]] : [] }) },
  insurance: { label: 'Insurance change', fields: [['premiumChange', 'Premium change per month']], optional: [['deductible', 'New deductible to keep in reserve']], build: i => ({ monthly: [['Premium', opt(i, 'premiumChange')]], reserveExtra: opt(i, 'deductible') }) },
  purchase: { label: 'A purchase', fields: [['price', 'Price']], optional: [], build: i => ({ oneTime: [['Purchase', opt(i, 'price')]] }) },
};

// baseline: { today 'YYYY-MM-DD', cash, monthlyIncome, monthlyObligations, monthlyFlexible, reserve (cushion $), emergencyTarget, paychecksPerYear, debts[], snapshotId }
function evaluate(type, inputs, baseline, { horizon = 60, uncertaintyPct = 15, compareStarts = [0, 3, 6] } = {}) {
  const T = TYPES[type]; if (!T) return { error: 'Unknown decision type.' };
  const missing = req(inputs || {}, T.fields); const bmiss = ['monthlyIncome', 'monthlyObligations'].filter(k => baseline[k] == null);
  if (missing.length || bmiss.length) return { type, feasibility: 'insufficient data', missing: [...missing, ...bmiss.map(k => k === 'monthlyIncome' ? 'Your take-home income (Plan tab)' : 'Your bills (Plan tab)')], text: 'I need a few more numbers before I can say anything about this - I will not fill them in for you.' };
  const ch = T.build(inputs); const extraMissing = ch.missingExtra || [];
  const sumC = a => (a || []).reduce((s, x) => s + C(x[1]), 0);
  const monthlyDelta = -sumC(ch.monthly); const oneTime = sumC(ch.oneTime); const inflowUncertain = sumC(ch.inflow);
  const base = C(baseline.monthlyIncome) - C(baseline.monthlyObligations) - C(baseline.monthlyFlexible || 0); // free money each month today
  const after = base + monthlyDelta; const reserve = C(baseline.reserve || 0) + C(ch.reserveExtra || 0);
  const incomeAt = mi => (ch.income || []).reduce((s, [, amt, startAt]) => s + (mi >= (startAt || 0) ? C(amt) : 0), 0);
  const tempAt = mi => [ch.gap, ch.temp].filter(Boolean).reduce((s, g) => s + (mi >= g.start && mi < g.start + g.months ? C(g.monthly) : 0), 0);
  // month-by-month path for a given start month (0 = now) and a cost multiplier
  const path = (startMonth, costMult = 1, incomeMult = 1, upside = 0) => { let cash = C(baseline.cash || 0); const pts = []; let shortAt = null;
    for (let mi = 0; mi < horizon; mi++) { const started = mi >= startMonth; const rel = mi - startMonth;
      cash += started ? Math.round(base + monthlyDelta * costMult) + Math.round(incomeAt(rel) * incomeMult) + Math.round(tempAt(rel)) + Math.round(upside) : base;
      if (started && rel === 0) cash -= Math.round(oneTime * costMult);
      if (shortAt == null && cash < reserve) shortAt = mi; pts.push(D(cash)); }
    return { pts, shortAt }; };
  // earliest sustainable start: the first month where starting then never drops below your cushion through the horizon
  // a start is sustainable only if, once every temporary change has ended, the month is not permanently short
  const finalMonthly = after + (ch.income || []).reduce((x, [, amt]) => x + C(amt), 0);
  let earliest = null; if (finalMonthly >= 0) for (let s = 0; s <= Math.min(horizon - 1, 60); s++) { const p = path(s); if (p.shortAt == null) { earliest = s; break; } }
  const exp = path(earliest ?? 0), cons = path(earliest ?? 0, 1 + uncertaintyPct / 100, 1 - uncertaintyPct / 100), opt2 = path(earliest ?? 0, 1 - uncertaintyPct / 100, 1, sumC(ch.upside));
  const baseOnly = path(horizon + 1); const ymNow = baseline.today.slice(0, 7);
  const unknowns = (ch.unknownIfZero || []).filter(k => !Number(inputs[k])).map(k => (T.optional.find(o => o[0] === k) || [k, k])[1]);
  const afterSurplus = D(after); const savedAfter = C(baseline.saved || 0) - Math.max(0, oneTime - Math.max(0, C(baseline.cash || 0) - C(baseline.saved || 0)));
  // FLI-3.07: no universal cushion threshold - vulnerability comes only from the person's own numbers
  const vulnReasons = after < 0 ? [] : [...(savedAfter <= 0 ? ['You would have no emergency savings left after the one-time costs.'] : []),
    ...(baseline.emergencyTarget > 0 && savedAfter > 0 && savedAfter < C(baseline.emergencyTarget) ? [`Emergency savings would be ${money(D(savedAfter))}, below the ${money(baseline.emergencyTarget)} target you set.`] : []),
    ...(baseline.monthlySwing > 0 && after < C(baseline.monthlySwing) ? [`Your months usually swing by about ${money(baseline.monthlySwing)}; ${money(D(after))} a month left over would not absorb a normal swing.`] : [])];
  const vulnerable = vulnReasons.length > 0;
  const feasibility = finalMonthly < 0 ? 'not feasible' : earliest == null ? 'not feasible' : unknowns.length || extraMissing.length || vulnerable || inflowUncertain ? 'conditional' : 'feasible';
  const ppy = baseline.paychecksPerYear || 12; const perPay = x => D(Math.round(x * 12 / ppy));
  const savingNeeded = Math.max(0, oneTime + reserve - C(baseline.cash || 0));
  const monthsToSave = savingNeeded > 0 ? (base > 0 ? Math.ceil(savingNeeded / base) : null) : 0;
  const steps = []; if (savingNeeded > 0) steps.push(base > 0 ? `Save ${money(D(savingNeeded))} first - about ${money(D(base))} a month (${money(perPay(base))} a paycheck) for ${monthsToSave} month(s) if all of your free money goes here and nothing else claims it.` : `Save ${money(D(savingNeeded))} first - your plan has no free money each month yet, so this needs income or cost changes.`);
  if (after < 0) steps.push(`After the change you would be ${money(D(-after))} a month short. It needs ${money(D(-after))} more take-home (${money(D(C(baseline.monthlyIncome) - after))} a month in total) or that much less in monthly costs.`);
  if (earliest == null) steps.push(`On current numbers there is no start date within ${Math.round(horizon / 12)} years that keeps your cushion. A credible path needs the income or cost change above first.`);
  if (unknowns.length) steps.push(`Get real numbers for: ${unknowns.join(', ')}.`); if (extraMissing.length) steps.push(`Still needed: ${extraMissing.join(', ')}.`);
  if (earliest != null && earliest > 0) steps.push(`Earliest start that keeps your cushion intact: ${addMonths(ymNow, earliest)}.`);
  const at = (pts, h) => (h === 0 ? D(C(baseline.cash || 0)) : pts[h - 1]); const horizons = [0, 3, 6, 12, 24, 36, 60].filter(h => h <= horizon).map(h => ({ month: h === 0 ? 'now' : `${h} months`, baseline: at(baseOnly.pts, h), withDecision: at(exp.pts, h) }));
  const lowest = pts => D(Math.min(...pts.map(C)));
  const starts = [...new Set([...compareStarts, ...(inputs.customStart != null && inputs.customStart !== '' ? [Number(inputs.customStart)] : []), ...(earliest != null ? [earliest] : [])])].filter(x => x >= 0 && x < horizon).sort((a, b) => a - b);
  const compare = starts.map(st => { const pth = path(st); return { start: st === 0 ? 'now' : `in ${st} months (${addMonths(ymNow, st)})`, month: addMonths(ymNow, st), keepsCushion: pth.shortAt == null, lowestCash: lowest(pth.pts), firstShort: pth.shortAt == null ? null : addMonths(ymNow, pth.shortAt) }; });
  let debtImpact = null; const ds = (baseline.debts || []).filter(d => d.balance > 0 && d.minPayment > 0);
  if (ds.length) { const mins = ds.reduce((x, d) => x + C(d.minPayment), 0); const sim = extraC => DEBT.simulate(ds, D(mins + Math.max(0, extraC)), 'avalanche', { startYM: ymNow });
    const b0 = sim(base), a0 = sim(after); debtImpact = { minimumsKept: true, extraBefore: D(Math.max(0, base)), extraAfter: D(Math.max(0, after)), debtFreeBefore: b0.debtFreeDate || null, debtFreeAfter: a0.debtFreeDate || null, interestBefore: b0.totalInterest ?? null, interestAfter: a0.totalInterest ?? null,
      text: b0.debtFreeDate && a0.debtFreeDate ? (b0.debtFreeDate === a0.debtFreeDate ? `Debt-free date unchanged (${a0.debtFreeDate}) if all free money goes to debt.` : `If all free money goes to debt: debt-free ${b0.debtFreeDate} today, ${a0.debtFreeDate} with this change (${money(D(C(a0.totalInterest) - C(b0.totalInterest)))} more interest).`) : 'Minimum payments stay first either way.', estimate: (b0.estimateDebts || []).length > 0 }; }
  const requiredIncomeMonthly = after < 0 ? D(C(baseline.monthlyIncome) - after) : null;
  return { type, label: T.label, compare, debtImpact, requiredIncomeMonthly, startsFor: earliest == null ? null : addMonths(ymNow, earliest), vulnerableBecause: vulnReasons, baselineSnapshot: baseline.snapshotId || null, inputs, feasibility, earliestStart: earliest == null ? null : addMonths(ymNow, earliest), earliestText: earliest == null ? `No start within ${horizon} months keeps your cushion on current numbers.` : earliest === 0 ? 'You could start now without dropping below your cushion.' : `Earliest sustainable start: ${addMonths(ymNow, earliest)}.`,
    oneTimeTotal: D(oneTime), oneTimeItems: (ch.oneTime || []).filter(x => x[1]).map(([n, a]) => ({ name: n, amount: D(C(a)) })), monthlyItems: (ch.monthly || []).filter(x => x[1]).map(([n, a]) => ({ name: n, amount: D(C(a)) })),
    monthly: { before: D(base), after: afterSurplus, change: D(monthlyDelta) }, perPaycheck: { before: perPay(base), after: perPay(after) }, yearlyChange: D(monthlyDelta * 12), savingNeeded: D(savingNeeded), monthsToSave,
    outlooks: { conservative: cons.pts[Math.min(horizon - 1, 12)], expected: exp.pts[Math.min(horizon - 1, 12)], optimistic: opt2.pts[Math.min(horizon - 1, 12)], at: '12 months', note: `Conservative = costs ${uncertaintyPct}% higher and new income ${uncertaintyPct}% lower; optimistic = costs ${uncertaintyPct}% lower${sumC(ch.upside) ? ' and business revenue arrives' : ''}.` },
    horizons, steps, risks: [...vulnReasons, ...(inflowUncertain ? ['The deposit refund is not counted until you have it.'] : []), ...(ch.gap ? [`${ch.gap.months} month(s) with less income (${money(D(-C(ch.gap.monthly)))} a month less).`] : [])],
    assumptions: ['Uses your current take-home, bills, minimum payments and average flexible spending.', 'Money is free only after every bill, minimum and your cushion.', ...(ch.notes || [])], unknowns: [...unknowns, ...extraMissing], extra: ch.extra || null,
    text: feasibility === 'feasible' ? 'Affordable on current numbers.' : feasibility === 'conditional' ? 'Possible on paper, but it depends on numbers that are not confirmed or leaves you vulnerable.' : 'Not affordable on current numbers - see what would need to change.' };
}

// P3-12/13 Goal Architect. goals: [{name, target, saved, months (horizon) | targetDate, priority (1 = first), kind}] ; surplus: free money per month
function architect({ goals, surplusMonthly, paychecksPerYear = 12, straightLine = false, today }) {
  const ppy = paychecksPerYear; const sur = C(surplusMonthly); const out = []; let used = 0;
  const monthsOf = g => g.months ? Number(g.months) : g.targetDate && today ? Math.max(1, Math.round((Date.parse(g.targetDate) - Date.parse(today)) / (30.4375 * 864e5))) : null;
  const ordered = [...goals].sort((a, b) => (a.priority || 9) - (b.priority || 9) || (monthsOf(a) || 999) - (monthsOf(b) || 999));
  // exact need per goal (fractional cents), total rounded up once, then split back by largest remainder so the parts add up to the total (cents conserved)
  const exact = ordered.map(g => { const m = monthsOf(g); const left = Math.max(0, C(g.target) - C(g.saved || 0)); return m ? (g.payment != null ? Math.max(0, C(g.payment)) : left / m) : null; });
  const totalExact = exact.reduce((x, v) => x + (v || 0), 0); const totalC = Math.ceil(totalExact - 1e-6); const floors = exact.map(v => v == null ? null : Math.floor(v + 1e-6)); let rem = totalC - floors.reduce((x, v) => x + (v || 0), 0);
  [...exact.keys()].filter(i => exact[i] != null).sort((a, b) => (exact[b] - floors[b]) - (exact[a] - floors[a])).forEach(i => { if (rem > 0 && exact[i] - floors[i] > 1e-6) { floors[i]++; rem--; } });
  ordered.forEach((g, idx) => { const m = monthsOf(g); const left = Math.max(0, C(g.target) - C(g.saved || 0)); const need = floors[idx];
    const give = need == null ? 0 : Math.max(0, Math.min(need, sur - used)); used += give; const short = need == null ? null : need - give;
    const finish = give > 0 ? Math.ceil(left / give) : null;
    out.push({ name: g.name, target: D(C(g.target)), saved: D(C(g.saved || 0)), months: m, neededMonthly: need == null ? null : D(need), funded: D(give), perPaycheck: D(Math.round(give * 12 / ppy)), gapMonthly: short == null ? null : D(short),
      onTrack: need != null && short === 0, finishMonths: finish, kind: g.kind || 'savings', debtNote: g.debtNote || null, status: need == null ? 'needs a target date' : short === 0 ? 'on track' : give > 0 ? `delayed: done in about ${finish} months at this pace` : 'waiting for earlier goals' }); });
  const totalNeed = out.reduce((s, g) => s + C(g.neededMonthly || 0), 0);
  return { goals: out, totalTarget: D(goals.reduce((s, g) => s + C(g.target), 0)), totalNeededMonthly: D(totalNeed), surplusMonthly: D(sur), allocated: D(used), unallocated: D(sur - used), gapMonthly: D(Math.max(0, totalNeed - sur)),
    text: totalNeed <= sur ? `Every goal fits: ${money(D(totalNeed))} a month of your ${money(D(sur))}.` : `Your goals need ${money(D(totalNeed))} a month but ${money(D(sur))} is free - ${money(D(totalNeed - sur))} short. Lower-priority goals move later, or income or costs must change.`,
    note: straightLine ? 'Straight-line view (no interest, no current savings) - an illustration, not a repayment quote.' : 'Each dollar is allocated once, after bills, minimums and your cushion. A transfer to a goal is not savings until it is in the account.' };
}

// Concepts (FLI-9) built on the same pieces
function lifestyleCost({ obligations, essentials, desiredExtras = 0, goalsMonthly = 0, savingsPct = 0 }) { const base = C(obligations) + C(essentials) + C(desiredExtras) + C(goalsMonthly); const need = Math.ceil(base / (1 - Math.min(0.9, savingsPct / 100))); return { netMonthlyNeeded: D(need), netYearlyNeeded: D(need * 12), parts: { obligations, essentials, desiredExtras, goalsMonthly, savingsPct } }; }
function salaryTarget({ netMonthlyNeeded, effectiveTaxPct }) { if (effectiveTaxPct == null || effectiveTaxPct === '') return { netYearly: D(C(netMonthlyNeeded) * 12), gross: null, text: `You need about ${money(D(C(netMonthlyNeeded) * 12))} a year take-home. Enter your effective tax and deduction rate (from a paystub: 1 - net / gross) to estimate the gross salary - I do not assume one.` };
  const g = Math.ceil(C(netMonthlyNeeded) * 12 / (1 - Number(effectiveTaxPct) / 100)); return { netYearly: D(C(netMonthlyNeeded) * 12), gross: D(g), text: `About ${money(D(g))} a year gross at the ${effectiveTaxPct}% you entered.` }; }
// FLI-9.06: what one purchase means for another goal - money spent now is months of that goal's progress
function opportunityCost({ price, goals, surplusMonthly, goalIndex = 0, today }) {
  const plan = architect({ goals, surplusMonthly, today }); const g = plan.goals[goalIndex]; if (!g) return { error: 'Add a goal first to compare against.' };
  const months = g.funded > 0 ? Math.round((price / g.funded) * 10) / 10 : null;
  return { goal: g.name, price, fundedMonthly: g.funded, monthsOfProgress: months, text: months == null ? `${g.name} gets no money each month right now, so ${money(price)} would come straight out of what you have saved.` : `${money(price)} is about ${months} month(s) of progress on ${g.name} (${money(g.funded)} a month).` };
}
// FLI-9.04: one purchase moves every goal that is waiting for the same free money
function domino({ price, goals, surplusMonthly, today }) {
  const plan = architect({ goals, surplusMonthly, today }); const sur = C(surplusMonthly);
  if (!(sur > 0)) return { pushesBackMonths: null, effects: plan.goals.map(g => ({ name: g.name, before: g.status, after: 'no free money to delay - it would come from savings or credit' })), text: 'Your plan has no free money, so this would come from savings or credit.' };
  const delay = Math.ceil(C(price) / sur);
  return { pushesBackMonths: delay, effects: plan.goals.map(g => ({ name: g.name, before: g.finishMonths != null ? `done in about ${g.finishMonths} months` : g.status, after: g.finishMonths != null ? `done in about ${g.finishMonths + delay} months` : g.status })),
    text: `${money(price)} uses about ${delay} month(s) of your free money (${money(D(sur))} a month), so each goal waiting for that money finishes about ${delay} month(s) later.` };
}
// FLI-9.07: lost income, a repair and higher costs, month by month, from today's cash
function stressTest(baseline, { lostIncomeMonths = 0, replacementIncome = 0, repair = 0, costRisePct = 0 } = {}) {
  const inc = C(baseline.monthlyIncome), out = C(baseline.monthlyObligations) + C(baseline.monthlyFlexible || 0); let cash = C(baseline.cash || 0) - C(repair); let m = 0; const path = [];
  if (cash < 0) return { runwayMonths: 0, path: [D(cash)], text: `A ${money(repair)} repair is more than the ${money(baseline.cash || 0)} you have - it would go on credit or need a payment plan.` };
  while (m < 36) { const income = m < lostIncomeMonths ? C(replacementIncome) : inc; cash += income - Math.round(out * (1 + costRisePct / 100)); path.push(D(cash)); if (cash < 0) break; m++; }
  const what = [lostIncomeMonths ? `${lostIncomeMonths} month(s) without that income` : null, repair ? `a ${money(repair)} repair` : null, costRisePct ? `costs ${costRisePct}% higher` : null].filter(Boolean).join(', ') || 'no change';
  return { runwayMonths: m >= 36 ? '36+' : m, path, text: m >= 36 ? `With ${what}, your cash holds for at least 3 years on current numbers.` : `With ${what}, your cash runs out in month ${m + 1}.` };
}
// FLI-9.14: acting today vs later. Savings: what a delay leaves you short at the target date. Debt: the extra interest of starting later.
function costOfWaiting({ kind = 'savings', monthly, months = 12, delays = [3, 6], balance, apr, minPayment, method = 'monthly' }) {
  if (kind === 'debt') { const run = delay => { let bal = C(balance), m = 0, intr = 0; const r = Number(apr) / 100; while (bal > 0 && m < 600) { const i = Math.round(method === 'daily' ? bal * r / 365 * 30.4375 : bal * r / 12); bal += i; intr += i; bal -= Math.min(bal, C(minPayment) + (m >= delay ? C(monthly) : 0)); m++; } return { months: m, interest: intr }; };
    const now = run(0); return { now: { months: now.months, interest: D(now.interest) }, delays: delays.map(d => { const r = run(d); return { delay: d, months: r.months, interest: D(r.interest), costs: D(r.interest - now.interest) }; }), text: `Starting ${money(monthly)} extra a month today: paid off in ${now.months} months with ${money(D(now.interest))} interest.` }; }
  return { delays: delays.map(d => ({ delay: d, shortAtTarget: D(C(monthly) * d), catchUpMonthly: months > d ? D(Math.ceil(C(monthly) * months / (months - d))) : null })), text: `Saving ${money(monthly)} a month for ${months} months reaches ${money(D(C(monthly) * months))}. Each month of delay leaves ${money(monthly)} less, or a bigger monthly amount later.` };
}

module.exports = { TYPES, evaluate, architect, lifestyleCost, salaryTarget, opportunityCost, domino, stressTest, costOfWaiting, addMonths };
