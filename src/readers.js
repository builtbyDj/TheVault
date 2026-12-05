'use strict';
// Phase 2 document readers (P2-08). Deterministic: a value is returned only when its text is found in the document, and the
// matching text is kept as evidence. Nothing is inferred; missing fields are listed so the person can type them.
const num = s => { const n = Number(String(s).replace(/[$,\s]/g, '')); return Number.isFinite(n) ? n : null; };
const MONEY = '\\$?\\s?(-?[\\d,]+(?:\\.\\d{2})?)';
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function toDate(s) {
  let m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
  m = String(s).match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/); if (m && MON[m[1].toLowerCase()]) return `${m[3]}-${String(MON[m[1].toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return null;
}
const DATE = '(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2},?\\s+\\d{4})';
// field spec: [key, label, regex (capture group 1 = value), kind: money|pct|date|int|text]
function grab(text, specs) {
  const fields = {}, missing = [];
  for (const [key, label, re, kind] of specs) {
    const m = String(text).match(re); let v = null;
    if (m) { const raw = m.slice(1).find(x => x != null) ?? m[1]; /* the first group that matched (a pattern may offer alternatives) */ v = kind === 'money' ? num(raw) : kind === 'pct' ? num(raw) : kind === 'int' ? parseInt(String(raw).replace(/,/g, ''), 10) : kind === 'date' ? toDate(raw) : String(raw).trim().slice(0, 60); }
    if (v == null || (typeof v === 'number' && !Number.isFinite(v))) missing.push(label); else fields[key] = { value: v, label, evidence: m[0].trim().slice(0, 80) };
  }
  return { fields, missing };
}
const R = {
  credit_score: t => { const g = grab(t, [
    ['score', 'Score', /(?:credit score|fico(?:®)?(?: score)?(?: \d+)?|vantagescore(?: \d(?:\.\d)?)?|your score)[^\d]{0,40}?\b([3-8]\d\d)\b/i, 'int'],
    ['bureau', 'Bureau', /\b(Experian|Equifax|TransUnion)\b/i, 'text'], ['model', 'Scoring model', /\b(FICO(?:®)?\s?(?:Score)?\s?\d{0,2}|VantageScore\s?\d(?:\.\d)?)\b/i, 'text'],
    ['date', 'Date', new RegExp('(?:as of|updated|on|date)[:\\s]*' + DATE, 'i'), 'date']]);
    if (g.fields.score && (g.fields.score.value < 300 || g.fields.score.value > 900)) { delete g.fields.score; g.missing.push('Score'); } return g; },
  credit_report: t => { const count = re => (String(t).match(re) || []).length; const g = grab(t, [
    ['late_payments', 'Late payments', /late payments?[:\s]+(\d+)/i, 'int'], ['collections', 'Collections', /collections?(?: accounts?)?[:\s]+(\d+)/i, 'int'], ['inquiries_12m', 'Hard inquiries', /(?:hard )?inquiries(?:[^\n:]*:\s*|\s+)(\d+)\b(?!\s*months)/i, 'int'],
    ['total_accounts', 'Total accounts', /total accounts[:\s]+(\d+)/i, 'int'], ['bureau', 'Bureau', /\b(Experian|Equifax|TransUnion)\b/i, 'text'], ['date', 'Report date', new RegExp('(?:report date|as of|date)[:\\s]*' + DATE, 'i'), 'date']]);
    if (!g.fields.late_payments && count(/\b(30|60|90)\s*days?\s*late\b/gi)) { g.fields.late_payments = { value: count(/\b(30|60|90)\s*days?\s*late\b/gi), label: 'Late payments', evidence: 'counted "30/60/90 days late" entries' }; g.missing = g.missing.filter(x => x !== 'Late payments'); }
    return g; },
  student_loan: t => { const g = grab(t, [
    ['servicer', 'Servicer', /\b(MOHELA|Nelnet|Aidvantage|EdFinancial|Navient|Sallie Mae|Great Lakes|Earnest|SoFi|College Ave|Discover Student Loans)\b/i, 'text'],
    ['balance', 'Current balance', new RegExp('(?:current|outstanding|principal|total)\\s+(?:principal\\s+)?balance[:\\s]*' + MONEY, 'i'), 'money'], ['apr', 'Interest rate', /interest rate[:\s]*([\d.]+)\s*%/i, 'pct'],
    ['payment', 'Monthly payment', new RegExp('(?:monthly payment|amount due|payment due|current amount due)[:\\s]*' + MONEY, 'i'), 'money'], ['due_date', 'Due date', new RegExp('due date[:\\s]*' + DATE, 'i'), 'date']]);
    const fed = /\bdirect (sub|unsub|plus|consolidat)|federal student|studentaid\.gov|\bFFEL\b/i.test(t), priv = /private (student )?loan|Sallie Mae|SoFi|Earnest|College Ave|Discover Student/i.test(t);
    if (fed !== priv) g.fields.loan_type = { value: fed ? 'federal' : 'private', label: 'Federal or private', evidence: fed ? 'federal loan wording' : 'private lender wording' }; else g.missing.push('Federal or private');
    return g; },
  auto_loan: t => grab(t, [
    ['lender', 'Lender', /\b(Ally(?: Auto)?|VW Credit|Toyota Financial|Honda Financial|Ford Credit|GM Financial|Santander Consumer|Capital One Auto|Chase Auto|Westlake|Exeter|CarMax Auto)\b/i, 'text'],
    ['payoff', 'Payoff amount', new RegExp('payoff(?: amount| quote)?[:\\s]*' + MONEY, 'i'), 'money'], ['balance', 'Principal balance', new RegExp('(?:principal|current|outstanding) balance[:\\s]*' + MONEY, 'i'), 'money'],
    ['apr', 'APR', /(?:apr|annual percentage rate|interest rate)[:\s]*([\d.]+)\s*%/i, 'pct'], ['payment', 'Monthly payment', new RegExp('(?:monthly payment|payment amount|payment due|amount due)[:\\s]*' + MONEY, 'i'), 'money'],
    ['remaining_months', 'Months remaining', /(?:\b(\d{1,3})[ \t]+(?:payments|months)[ \t]+remaining|(?:payments|months)[ \t]+remaining[: \t]+(\d{1,3})\b|remaining term[: \t]*(\d{1,3})\b)/i, 'int'], ['due_date', 'Due date', new RegExp('due date[:\\s]*' + DATE, 'i'), 'date']]),
  lease: t => grab(t, [
    ['rent', 'Monthly rent', new RegExp('monthly rent[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['deposit', 'Security deposit', new RegExp('security deposit[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['due_day', 'Rent due day', /due (?:on )?the (\d{1,2})(?:st|nd|rd|th)/i, 'int'], ['late_fee', 'Late fee', new RegExp('late (?:fee|charge)[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['end_date', 'Lease end', new RegExp('(?:ending|end date|expires|terminat\\w*|through)[^\\d]{0,15}' + DATE, 'i'), 'date'], ['start_date', 'Lease start', new RegExp('(?:commenc\\w*|start date|beginning)[^\\d]{0,15}' + DATE, 'i'), 'date']]),
  insurance: t => { const g = grab(t, [
    ['premium', 'Premium', new RegExp('premium[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['deductible', 'Deductible', new RegExp('deductible[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['renewal', 'Renewal / expiration', new RegExp('(?:renewal|expiration|expires|policy period ends?)[^\\d]{0,20}' + DATE, 'i'), 'date'], ['kind', 'Type', /\b(auto|car|renters|home(?:owners)?|health|life|dental|pet)\b/i, 'text']]);
    const per = String(t).match(/premium[^\n]{0,40}?(per month|monthly|\/mo|per year|annual|yearly|6 months|six months|semi-annual)/i); if (per) g.fields.premium_period = { value: /month|\/mo/i.test(per[1]) ? 'monthly' : /6|six|semi/i.test(per[1]) ? 'semiannual' : 'yearly', label: 'Premium period', evidence: per[0].slice(0, 60) }; else g.missing.push('Premium period');
    return g; },
  retirement: t => grab(t, [
    ['balance', 'Account balance', new RegExp('(?:vested|total|ending|account) balance[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['contribution_pct', 'Your contribution %', /(?:your|employee)\s+contribution[^\d]{0,20}([\d.]+)\s*%/i, 'pct'],
    ['match', 'Employer match', /(?:employer match|match)[^\n]{0,40}?([\d.]+%[^\n]{0,30})/i, 'text'], ['plan', 'Plan type', /\b(401\s?\(?k\)?|403\s?\(?b\)?|Roth IRA|Traditional IRA|IRA|457\(?b\)?)\b/i, 'text']]),
  job_offer: t => grab(t, [
    ['salary', 'Annual salary', new RegExp('(?:annual (?:base )?salary|base salary|salary of|compensation of)[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['start_date', 'Start date', new RegExp('start(?:ing)? date[^\\dA-Za-z]{0,5}' + DATE, 'i'), 'date'],
    ['title', 'Position', /position of\s+([A-Z][A-Za-z ]{2,40}?)(?:[.,\n]|$)/, 'text'], ['bonus', 'Bonus', new RegExp('(?:signing|sign-on|annual) bonus[^\\d$]{0,20}' + MONEY, 'i'), 'money']]),
  utility_bill: t => grab(t, [
    ['amount', 'Amount due', new RegExp('(?:amount due|total due|balance due)[^\\d$]{0,10}' + MONEY, 'i'), 'money'], ['due_date', 'Due date', new RegExp('due date[^\\dA-Za-z]{0,5}' + DATE, 'i'), 'date'],
    ['provider', 'Provider', /^\s*([A-Z][A-Za-z&. ]{2,40}(?:Electric|Energy|Water|Gas|Power|Utilities|Utility))/m, 'text']]),
  paystub: t => grab(t, [
    ['gross', 'Gross pay', new RegExp('gross (?:pay|earnings)[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['net', 'Net pay', new RegExp('net pay[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['federal_tax', 'Federal income tax', new RegExp('federal (?:income )?(?:tax|withholding)[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['state_tax', 'State income tax', new RegExp('state (?:income )?(?:tax|withholding)[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['social_security', 'Social Security', new RegExp('(?:social security|oasdi)[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['medicare', 'Medicare', new RegExp('medicare[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['retirement', 'Retirement deduction', new RegExp('(?:401\\s?\\(?k\\)?|403\\s?\\(?b\\)?|retirement)[^\\d$]{0,20}' + MONEY, 'i'), 'money'], ['health', 'Health insurance', new RegExp('(?:medical|health|dental|vision)[^\\d$]{0,20}' + MONEY, 'i'), 'money'],
    ['pay_date', 'Pay date', new RegExp('(?:pay date|check date)[^\\dA-Za-z]{0,5}' + DATE, 'i'), 'date']]),
};
function read(type, text) { const f = R[type]; if (!f) return null; const g = f(String(text || '')); return { type, ...g, note: 'Every value was found in the document - check each one before saving. Anything missing can be typed in.' }; }
module.exports = { read, TYPES: Object.keys(R), toDate };
