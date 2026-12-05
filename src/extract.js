'use strict';
// Document extraction. Nothing here is auto-applied: it returns PROPOSALS with the source text evidence,
// and the user confirms. Every number must literally appear in the document text or it is dropped.
const L = require('./layout');
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const num = s => Number(String(s).replace(/[$,]/g, ''));
function isoDate(s, refYear) {
  if (!s) return null; s = s.trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return fmt(y, +m[1], +m[2]); }
  m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s*(\d{4})?$/); if (m && MON[m[1].slice(0, 3).toLowerCase()]) return fmt(+(m[3] || refYear || new Date().getFullYear()), MON[m[1].slice(0, 3).toLowerCase()], +m[2]);
  return null;
}
const fmt = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
const DATE = '([A-Za-z]{3,9}\\.?\\s+\\d{1,2},?\\s*\\d{0,4}|\\d{1,2}/\\d{1,2}/\\d{2,4})';
const MONEY = '\\$?\\s*(-?[\\d,]+\\.\\d{2})';
function grab(text, re, conv = x => x) { const m = text.match(re); if (!m) return null; const v = conv(m[1]); return v == null || Number.isNaN(v) ? null : { value: v, evidence: m[0].replace(/\s+/g, ' ').trim().slice(0, 140) }; }

function detectType(text) {
  if (/minimum payment/i.test(text) && /apr|annual percentage rate|interest charge|new balance|credit limit|payment due date/i.test(text)) return 'card_statement';
  if (/gross pay|net pay|ytd|year[- ]to[- ]date|earnings statement|pay stub|paystub/i.test(text)) return 'paystub';
  if (/loan|principal balance|payoff amount/i.test(text) && /monthly payment|payment due/i.test(text)) return 'loan_statement';
  return 'unknown';
}
// a value found by position (src/layout.js): the label's own cell, the next cell on its row, or the cell under it
function laid(M, label, kind, conv = x => x) { const f = L.field(M, label, kind, { below: true }); if (!f) return null; const v = conv(f.value); return v == null || Number.isNaN(v) ? null : { value: v, evidence: f.text.slice(0, 140), how: 'layout: ' + f.how }; }
const abs = m => (m ? Math.abs(m.value) : null);
function parseCardStatement(text) {
  const f = {}; const set = (k, v) => { if (v && !f[k]) f[k] = v; }; const M = L.model(text);
  set('balance', laid(M, /new\s+balance(?:\s+total)?/, 'money', abs)); set('balance', laid(M, /statement\s+balance/, 'money', abs)); set('min_payment', laid(M, /minimum\s+(?:payment|amount)(?:\s+due)?/, 'money', abs));
  set('payment_due_date', laid(M, /(?:payment\s+)?due\s+date/, 'date')); set('payment_due_date', laid(M, /(?<!minimum\s)payment\s+due\b/, 'date')); set('closing_date', laid(M, /(?:statement\s+)?closing\s+date/, 'date'));
  set('card_limit', laid(M, /(?:total\s+)?credit\s+(?:limit|line)/, 'money', abs));
  set('balance', grab(text, new RegExp('(?:new|statement) balance[^\\d\\-$]{0,20}' + MONEY, 'i'), num));
  set('min_payment', grab(text, new RegExp('minimum payment(?: due)?[^\\d\\-$]{0,20}' + MONEY, 'i'), num));
  set('payment_due_date', grab(text, new RegExp('payment due(?: date)?[:\\s]*' + DATE, 'i'), s => isoDate(s)));
  set('closing_date', grab(text, new RegExp('(?:statement )?closing date[:\\s]*' + DATE, 'i'), s => isoDate(s)));
  set('card_limit', grab(text, /credit (?:limit|line)[^\d$]{0,20}\$?\s*([\d,]+(?:\.\d{2})?)/i, num));
  set('annual_fee', grab(text, /annual fee[^\d$]{0,20}\$?\s*([\d,]+(?:\.\d{2})?)/i, num));
  const apr = grab(text, /purchases?[^\n%]{0,60}?(\d{1,2}(?:\.\d{1,2})?)\s*%/i, num) || grab(text, /(?:annual percentage rate|apr)[^\n%]{0,40}?(\d{1,2}(?:\.\d{1,2})?)\s*%/i, num);
  set('apr', apr);
  const promo = grab(text, /(?:promotional|intro(?:ductory)?)[^\n%]{0,50}?(\d{1,2}(?:\.\d{1,2})?)\s*%[^\n]{0,60}?(?:until|through|expires?)\s*:?\s*([A-Za-z]{3,9}\.?\s+\d{1,2},?\s*\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})/i, x => x);
  if (promo) { const m = text.match(/(?:promotional|intro(?:ductory)?)[^\n%]{0,50}?(\d{1,2}(?:\.\d{1,2})?)\s*%[^\n]{0,60}?(?:until|through|expires?)\s*:?\s*([A-Za-z]{3,9}\.?\s+\d{1,2},?\s*\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})/i); set('promo_apr', { value: num(m[1]), evidence: promo.evidence }); set('promo_ends', { value: isoDate(m[2]), evidence: promo.evidence }); }
  const issuer = (text.match(/^\s*([A-Z][A-Za-z&. ]{2,30}(?:Bank|Card|Credit|Financial|Capital One|Chase|Discover|Citi|Synchrony))/m) || [])[1];
  return { type: 'card_statement', issuerGuess: issuer ? issuer.trim() : null, fields: f };
}
function parsePaystub(text) {
  const f = {}; const set = (k, v) => { if (v && !f[k]) f[k] = v; }; const M = L.model(text);
  set('gross_pay', laid(M, /(?:total\s+)?gross(?:\s+(?:pay|earnings|wages))?\b/, 'money', abs)); set('net_pay', laid(M, /net\s+(?:pay|amount)/, 'money', abs)); set('pay_date', laid(M, /(?:pay|check|payment|deposit)\s+date/, 'date'));
  set('gross_pay', grab(text, new RegExp('gross pay[^\\d\\-$]{0,25}' + MONEY, 'i'), num));
  set('net_pay', grab(text, new RegExp('net pay[^\\d\\-$]{0,25}' + MONEY, 'i'), num));
  set('pay_date', grab(text, new RegExp('(?:pay date|check date|payment date)[:\\s]*' + DATE, 'i'), s => isoDate(s)));
  const per = text.match(new RegExp('(?:pay period|period)[^\\n]{0,20}?' + DATE + '\\s*(?:-|to|through)\\s*' + DATE, 'i'));
  if (per) { const a = isoDate(per[1]), b = isoDate(per[2]); if (a && b) { const days = Math.round((new Date(b) - new Date(a)) / 864e5) + 1; const freq = days <= 8 ? 'weekly' : days <= 15 ? (/semi/i.test(text) ? 'semi-monthly' : 'biweekly') : days <= 16 ? 'semi-monthly' : 'monthly'; f.pay_frequency_guess = { value: freq, evidence: per[0].replace(/\s+/g, ' ').slice(0, 120) + ` (${days} days)` }; } }
  return { type: 'paystub', fields: f };
}
// Anti-hallucination: keep only fields whose number/date literally appears in the source text.
function verifyAgainstSource(fields, text) {
  const flat = text.replace(/[\s,$]/g, '').toLowerCase(); const kept = {}, dropped = [];
  for (const [k, o] of Object.entries(fields)) {
    const v = o.value; let ok = true;
    if (typeof v === 'number') { const cands = [String(v), v.toFixed(2), String(Math.round(v))].map(x => x.replace(/,/g, '')); ok = cands.some(c => flat.includes(c)); }
    else if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) { const [y, m, d] = v.split('-').map(Number); const mn = Object.keys(MON).find(k2 => MON[k2] === m); ok = [`${m}/${d}/${y}`, `${m}/${d}/${String(y).slice(2)}`, `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`, `${mn}${d}`, `${mn}${String(d).padStart(2, '0')}`].some(c => flat.includes(c.toLowerCase().replace(/\s/g, ''))) || new RegExp(`${mn}[a-z]*\\.?\\s*0?${d}`, 'i').test(text); }
    if (ok) kept[k] = o; else dropped.push(k);
  }
  return { fields: kept, dropped };
}
// Optional LLM extraction (needs ANTHROPIC_API_KEY). Output is verified against the text like everything else.
async function llmExtract(text, type, { key, consent = false, fetchFn = fetch, model = process.env.VAULT_MODEL || 'claude-opus-5-5' } = {}) {
  if (!key || consent !== true) return null; // a document is only ever sent to a model with your explicit yes for that upload
  const schema = type === 'paystub' ? 'gross_pay, net_pay (numbers), pay_date (YYYY-MM-DD), pay_frequency_guess (weekly|biweekly|semi-monthly|monthly)' : 'balance, min_payment, card_limit, apr, annual_fee, promo_apr (numbers), payment_due_date, closing_date, promo_ends (YYYY-MM-DD)';
  const r = await fetchFn('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 4000, output_config: { effort: 'low' }, system: 'Extract fields from a financial document. Return ONLY JSON. Use null for anything not explicitly present. Never guess or compute.', messages: [{ role: 'user', content: `Fields: ${schema}\n\nDOCUMENT:\n${text.slice(0, 12000)}` }] }) });
  const j = await r.json(); if (j.stop_reason === 'refusal') return null; const t = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join(''); let o; try { o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { return null; }
  const fields = {}; for (const [k, v] of Object.entries(o)) if (v != null) fields[k] = { value: v, evidence: 'extracted by language model; verified against document text' };
  return fields;
}
async function extractDocument(text, opts = {}) {
  const type = detectType(text); if (type === 'unknown' || type === 'loan_statement') return { type, fields: {}, dropped: [], note: type === 'loan_statement' ? 'Loan statement recognized but not parsed yet. Enter balance, APR and payment by hand.' : 'Could not tell what this document is. Enter the numbers by hand - nothing was guessed.' };
  const h = type === 'paystub' ? parsePaystub(text) : parseCardStatement(text); let fields = h.fields;
  const llm = await llmExtract(text, type, opts).catch(() => null); if (llm) for (const [k, v] of Object.entries(llm)) if (!fields[k]) fields[k] = v;
  const v = verifyAgainstSource(fields, text);
  return { type, issuerGuess: h.issuerGuess || null, fields: v.fields, dropped: v.dropped, usedLanguageModel: !!llm, needsConfirmation: true, missing: (type === 'paystub' ? ['net_pay', 'pay_date'] : ['balance', 'min_payment', 'apr', 'payment_due_date']).filter(k => !v.fields[k]) };
}
module.exports = { extractDocument, detectType, parseCardStatement, parsePaystub, verifyAgainstSource, llmExtract, isoDate };
