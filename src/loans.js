'use strict';
// Phase 2 loan intelligence (P2-01). Pure, deterministic, integer cents. Every input is the person's own contract terms;
// anything missing is asked for, never assumed. No eligibility or approval claims; rules that change (student-loan plans)
// point to the official source instead of being restated here.
const C = x => Math.round(Number(x || 0) * 100), D = c => Math.round(c) / 100;
const money = x => (x < 0 ? '-$' : '$') + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const need = (o, keys) => keys.filter(([k]) => o[k] == null || o[k] === '' || Number.isNaN(Number(o[k]))).map(([, label]) => label);
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

// Payment that pays a loan off in n months (standard annuity formula), rounded up to the cent.
function paymentFor(principal, apr, months) { const P = Number(principal), r = Number(apr) / 100 / 12, n = Number(months); if (!(P > 0) || !(n > 0)) return null; if (!r) return D(Math.ceil((P / n) * 100)); return D(Math.ceil(((P * r) / (1 - Math.pow(1 + r, -n))) * 100)); }

// Month-by-month schedule. method 'monthly' = APR/12 on the balance; 'daily' = APR/365 x the real days in each month
// (starting from `start`, YYYY-MM). Unknown method -> refused (the caller labels the result an estimate instead).
// rates: optional variable-rate path [{ month: n, apr }] - from month n (1-based) the APR changes (a scenario, not a forecast)
function amortize({ principal, apr, payment, method = 'monthly', start = '2026-01', maxMonths = 600, extra = 0, rates = [] }) {
  const miss = need({ principal, apr, payment }, [['principal', 'the balance'], ['apr', 'the APR'], ['payment', 'the monthly payment']]); if (miss.length) return { needs: miss };
  if (!['monthly', 'daily'].includes(method)) return { needs: ['how this lender charges interest (monthly or daily)'] };
  let bal = C(principal), y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)) - 1, interestTotal = 0; const rows = [];
  for (let i = 0; i < maxMonths && bal > 0; i++) {
    const ap = [...rates].filter(r => r.month <= i + 1).sort((x, z) => z.month - x.month)[0]; const rate = ap ? Number(ap.apr) : Number(apr);
    const intr = Math.round(method === 'daily' ? (bal * (rate / 100) / 365) * daysInMonth(y, m) : bal * (rate / 100) / 12);
    const pay = Math.min(bal + intr, C(payment) + C(extra)); if (pay <= intr && i === 0) return { neverPaysOff: true, firstMonthInterest: D(intr), text: `A ${money(payment)} payment does not cover the ${money(D(intr))} of interest the first month - the balance would grow.` };
    bal = bal + intr - pay; interestTotal += intr; rows.push({ month: `${y}-${String(m + 1).padStart(2, '0')}`, apr: rate, payment: D(pay), interest: D(intr), principal: D(pay - intr), balance: D(bal) });
    if (++m > 11) { m = 0; y++; }
  }
  return { variable: rates.length > 0, months: rows.length, paidOff: bal <= 0, totalInterest: D(interestTotal), totalPaid: D(rows.reduce((s, r) => s + C(r.payment), 0)), payoffMonth: rows.length ? rows[rows.length - 1].month : null, schedule: rows, method };
}

// Refinance / consolidation break-even: keep the current loan(s) vs take one new loan (fees paid upfront or rolled in).
function refinance({ current, offer }) {
  const loans = Array.isArray(current) ? current : [current]; const miss = [];
  loans.forEach((l, i) => miss.push(...need(l, [['balance', `balance of loan ${i + 1}`], ['apr', `APR of loan ${i + 1}`], ['payment', `payment of loan ${i + 1}`]])));
  miss.push(...need(offer || {}, [['apr', 'the offer APR'], ['months', 'the offer term (months)']])); if (miss.length) return { needs: miss };
  const keep = loans.map(l => amortize({ principal: l.balance, apr: l.apr, payment: l.payment, method: l.method || 'monthly' }));
  if (keep.some(k => k.needs || k.neverPaysOff)) return { needs: ['current payments that pay the loans down'], detail: keep };
  const fees = Number(offer.fees || 0), rolled = !!offer.feesRolledIn; const principal = D(loans.reduce((s, l) => s + C(l.balance), 0) + (rolled ? C(fees) : 0));
  const pay = paymentFor(principal, offer.apr, offer.months); const neu = amortize({ principal, apr: offer.apr, payment: pay });
  const keepInterest = D(keep.reduce((s, k) => s + C(k.totalInterest), 0)), keepPay = D(loans.reduce((s, l) => s + C(l.payment), 0));
  const newCost = D(C(neu.totalInterest) + (rolled ? 0 : C(fees))); const saves = D(C(keepInterest) - C(newCost));
  // break-even month: when cumulative (interest + upfront fees) of the new loan drops below the old path's cumulative interest
  let cumOld = 0, cumNew = rolled ? 0 : C(fees), be = null; const oldBy = []; keep.forEach(k => k.schedule.forEach((r, i) => { oldBy[i] = (oldBy[i] || 0) + C(r.interest); }));
  for (let i = 0; i < Math.max(oldBy.length, neu.schedule.length); i++) { cumOld += oldBy[i] || 0; cumNew += neu.schedule[i] ? C(neu.schedule[i].interest) : 0; if (be == null && i > 0 && cumNew <= cumOld && saves > 0) be = i + 1; }
  const longer = neu.months > Math.max(...keep.map(k => k.months));
  return { current: { monthlyPayment: keepPay, totalInterest: keepInterest, months: Math.max(...keep.map(k => k.months)) }, offer: { principal, monthlyPayment: pay, totalInterest: neu.totalInterest, fees, months: neu.months, totalCost: newCost },
    saves, breakEvenMonth: be, worthIt: saves > 0,
    text: saves > 0 ? `On these terms the new loan costs ${money(saves)} less in interest and fees${be ? `, breaking even in month ${be}` : ''}. Payment ${money(pay)} vs ${money(keepPay)} now.${longer ? ' It also takes longer to pay off - a lower payment can still cost more over time.' : ''}` : `On these terms keeping what you have costs ${money(-saves)} less. A lower payment is not the same as a cheaper loan.`,
    note: 'Uses the terms you entered; an offer is not an approval. Check the final loan estimate for fees, prepayment penalties and whether the rate is fixed.' };
}

// Car equity: what you owe vs what the car is worth (quote or estimate), and what rolling negative equity into a new loan does.
function carEquity({ payoff, value, valueSource = 'estimate', newPrice, taxesFees = 0, down = 0, apr, months }) {
  const miss = need({ payoff, value }, [['payoff', 'your loan payoff amount (from the lender, with its date)'], ['value', 'the trade-in value (a written quote, or label it an estimate)']]); if (miss.length) return { needs: miss };
  const equity = D(C(value) - C(payoff)); const out = { equity, positive: equity >= 0, valueSource, text: equity >= 0 ? `You have about ${money(equity)} of equity (${valueSource}).` : `You owe ${money(-equity)} more than the car is worth (${valueSource}) - negative equity.` };
  if (newPrice != null) {
    const principal = D(C(newPrice) + C(taxesFees) - C(down) - (equity >= 0 ? C(equity) : 0) + (equity < 0 ? C(-equity) : 0)); out.newPrincipal = principal;
    out.rolledIn = equity < 0 ? -equity : 0; out.explain = equity < 0 ? `Rolling ${money(-equity)} of negative equity in means you borrow ${money(principal)} for a ${money(newPrice)} car - you would start the new loan already owing more than the car is worth.` : `Your equity lowers the new loan to ${money(principal)}.`;
    if (apr != null && months) { const pay = paymentFor(principal, apr, months); const a = amortize({ principal, apr, payment: pay }); out.payment = pay; out.totalInterest = a.totalInterest; out.totalPaid = a.totalPaid; }
  }
  return out;
}

// True cost of short-term credit, as an annual rate, so it can be compared with a card or a loan.
function bnplCost({ price, installments = 4, fees = 0, lateFee = 0, missed = 0 }) { const total = D(C(price) + C(fees) + C(lateFee) * missed); return { total, extra: D(C(total) - C(price)), perInstallment: D(Math.ceil((C(price) / installments)) / 1), text: fees || missed ? `This plan costs ${money(D(C(total) - C(price)))} more than paying ${money(price)} up front.` : `No fee if every installment is paid on time; each missed one can add a late fee.` }; }
function paydayLoanCost({ amount, fee, days }) { const miss = need({ amount, fee, days }, [['amount', 'the amount borrowed'], ['fee', 'the fee'], ['days', 'the loan length in days']]); if (miss.length) return { needs: miss };
  const apr = Math.round((fee / amount) * (365 / days) * 1000) / 10; return { apr, repay: D(C(amount) + C(fee)), text: `Borrowing ${money(amount)} for ${days} days with a ${money(fee)} fee is like a ${apr}% APR. Rolling it over repeats the fee each time.` }; }
const STUDENT = {
  federal: ['Federal loans have government repayment plans, including plans based on income, plus deferment, forbearance and possible forgiveness programs.', 'Rules and plan names change - check your options and current rules at studentaid.gov or with your servicer.', 'Refinancing federal loans into a private loan gives up those federal protections permanently.'],
  private: ['Private loans follow the lender\'s contract: hardship options vary by lender and are not guaranteed.', 'Rates may be fixed or variable - a variable rate can rise.', 'Refinancing may lower the rate; compare the total cost, not just the payment.'],
};
// Product-specific payoff projection for the debt engine: monthly or daily interest; unknown method is labelled.
function projectDebt(d, payment, start) {
  const method = d.interest_method || d.interestMethod; const a = amortize({ principal: d.balance, apr: d.apr, payment, method: method || 'monthly', start });
  return { ...a, estimate: !method, note: method ? null : `Interest method for ${d.name} is not known, so this uses APR/12 and is an estimate - set "monthly" or "daily" on the debt.` };
}

module.exports = { paymentFor, amortize, refinance, carEquity, bnplCost, paydayLoanCost, STUDENT, projectDebt };
