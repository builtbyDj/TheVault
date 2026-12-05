'use strict';
// Parses Chime-style statement text (pdftotext -layout) into transactions and reconciles totals.
const money = s => { const n = Number(String(s).replace(/[$,]/g, '')); return Math.round(n * 100) / 100; };

function parseStatement(text) {
  const lines = text.replace(/\f/g, '').split('\n');
  const begin = text.match(/Beginning balance on [^\n]*?(-?\$[\d,]+\.\d\d)/);
  const end = text.match(/Ending balance on [^\n]*?(-?\$[\d,]+\.\d\d)/);
  const txs = [];
  const re = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(.+?)\s{2,}([A-Za-z][A-Za-z ]*?)\s{2,}(-?\$[\d,]+\.\d\d)\s+(-?\$[\d,]+\.\d\d)/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const [, mo, d, y, desc, type, amt] = m;
    txs.push({
      date: `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`,
      description: desc.trim(), type, amount: money(amt),
      // the row's own detail line: the line under it, but only when that line is not the next transaction (re-engineering RE-13)
      detail: /^\s*\d{1,2}\/\d{1,2}\/\d{4}\s/.test(lines[i + 1] || '') ? '' : (lines[i + 1] || '').trim()
    });
  }
  const summary = {};
  for (const k of ['Deposits', 'Purchases', 'Transfers', 'Round Up Transfers', 'Fees', 'SpotMe Tips', 'ATM Withdrawals', 'Adjustments']) {
    const mm = text.match(new RegExp('^' + k + '\\s+(-?\\$[\\d,]+\\.\\d\\d)', 'm'));
    if (mm) summary[k] = money(mm[1]);
  }
  const res = { beginning: begin ? money(begin[1]) : null, ending: end ? money(end[1]) : null, summary, transactions: txs };
  const sum = txs.reduce((a, t) => a + t.amount, 0);
  res.computedEnding = res.beginning == null ? null : Math.round((res.beginning + sum) * 100) / 100;
  res.reconciles = res.ending != null && res.computedEnding === res.ending;
  return res;
}

// Rule-based categorizer. Deterministic; unknown -> 'Other' (never guessed).
const RULES = [
  [/payroll|direct dep|mypay|salary|paycheck|wages/i, 'Income'],
  [/kroger|walmart|wal-mart|aldi|meijer|target|costco|grocer|sprouts|supermarket|\bmarket\b|\bfoods\b/i, 'Groceries'],
  [/pharmacy|drugstore|\bcvs\b|walgreens|rite aid|clinic|medical|dental|dentist|doctor|hospital|urgent care|optometr|physician|pediatric/i, 'Medical'],
  [/chick|mcdonald|wendy|taco|starbucks|dunkin|burger|pizza|subway|doordash|uber eats|grubhub|cafe|restaurant|panera|chipotle|sonic|popeyes|kfc/i, 'Dining'],
  [/\bbp\b|shell|speedway|marathon|circle k|kwik|gas|petro|fuel|exxon|sunoco|casey/i, 'Gas'],
  [/duke energy|energy|electric|water|utilit|vectren|citizens|sewer|trash/i, 'Utilities'],
  [/\brent\b|apartment|\bapts?\b|property m|landlord|realty|mortgage|hoa\b/i, 'Housing'],
  [/cash app/i, 'Cash App (unclassified)'],
  [/uber ?\* ?eats|uber eats/i, 'Dining'],
  [/comcast|xfinity|verizon|t-mobile|at&t|spectrum|internet|wireless|cellular|\bphone\b|telecom|broadband/i, 'Phone/Internet'],
  [/progressive|geico|state farm|allstate|insurance/i, 'Insurance'],
  [/netflix|hulu|spotify|disney|hbo|apple\.com|google \*|youtube|prime|subscription/i, 'Subscriptions'],
  [/vw credit/i, 'Car loan'],
  [/credit one|capital one|capitalone|synchrony|discover|self finance|vw credit|southstate|lead bank|loan|payment/i, 'Debt payment'],
  [/ross|amazon|tj ?maxx|marshalls|shein|temu|old navy|kohl/i, 'Shopping'],
  [/round up|savings/i, 'Savings transfer']
];
// opts.payrollWords: extra employer names (from the user's profile) that mark a deposit as pay.
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function categorize(t, opts = {}) {
  if (t.type === 'Round Up Transfer') return 'Savings transfer';
  if (t.type === 'Refund') return 'Refund';
  const words = String(opts.payrollWords || '').split(',').map(w => w.trim()).filter(Boolean).map(escRe);
  const payRe = new RegExp(['payroll', 'direct dep', 'mypay', 'salary', 'paycheck', 'wages', ...words].join('|'), 'i');
  if (t.type === 'Deposit' && payRe.test(t.description + ' ' + (t.detail || ''))) return 'Income';
  if (t.type === 'Deposit') { const h0 = t.description + ' ' + (t.detail || ''); return /loan (proceeds|disbursement|funding|deposit)|personal loan|loan advance|disbursement/i.test(h0) ? 'Loan proceeds' : /brokerage|robinhood|fidelity|vanguard|schwab|e\*?trade|webull|coinbase|sale of (stock|shares)/i.test(h0) ? 'Investment transfer' : /reimburs|expense report/i.test(h0) ? 'Reimbursement' : /\brefund|\breturn(ed)?\b|\brevers(al|ed)\b|chargeback|merchant credit|purchase credit/i.test(h0) ? 'Refund' : 'Other deposit'; }
  const hay = t.description + ' ' + (t.detail || '');
  for (const [re, c] of RULES) if (re.test(hay)) return c;
  if (t.type === 'Deposit') return 'Income';
  return 'Other';
}
module.exports = { parseStatement, categorize, money };
