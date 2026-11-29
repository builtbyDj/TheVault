'use strict';
// Phase 3 Personal Financial Inbox (P3-04, P3-15, FLI-9.12). Anything pasted or uploaded - a rental listing, a car listing, a job
// offer, a loan offer, a bill, a purchase idea or a link - is classified and routed to the right review. Content is untrusted data:
// it is never executed or followed, it cannot change the profile by itself, and links are never fetched. Every proposed value
// carries the exact text it came from and is reviewed before use.
const IN = require('./intake');
const num = s => Number(String(s).replace(/[$,\s]/g, ''));
const MONEY = '\\$\\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{2})?|[0-9]+(?:\\.[0-9]{2})?)';
const grab = (t, res) => { for (const re of res) { const m = t.match(re); if (m) return { value: num(m[1]), evidence: m[0].trim().slice(0, 120) }; } return null; };
const grabN = (t, res) => { for (const re of res) { const m = t.match(re); if (m) return { value: Number(m[1]), evidence: m[0].trim().slice(0, 120) }; } return null; };
const R = s => new RegExp(s, 'i');

const KINDS = {
  rental_listing: { label: 'Rental listing', route: 'sim:move', test: [/\b(bed(room)?s?|bd|br|studio|apartment|apt|unit|lease|rent)\b/i, /(\/\s?mo(nth)?|per month|monthly rent|rent:?)/i, /(deposit|pets?|parking|sq\.? ?ft|amenities|available)/i], need: 2,
    fields: t => ({ newRent: grab(t, [R(MONEY + '\\s*(?:/\\s*mo(?:nth)?|per month|a month|monthly)'), R('rent[^$\\n]{0,20}' + MONEY)]), deposit: grab(t, [R('(?:security )?deposit[^$\\n]{0,20}' + MONEY), R(MONEY + '\\s*(?:security )?deposit')]),
      appFees: grab(t, [R('application fee[^$\\n]{0,20}' + MONEY), R(MONEY + '\\s*application fee')]), parking: grab(t, [R('parking[^$\\n]{0,20}' + MONEY), R(MONEY + '[^\\n]{0,10}parking')]) }) },
  vehicle_listing: { label: 'Vehicle listing', route: 'sim:vehicle', test: [/\b(mileage|miles|mi\b|vin|sedan|suv|truck|coupe|hatchback|awd|4wd|trim)\b/i, /\b(19|20)\d{2}\s+[A-Z][a-z]+/, /\b(price|msrp|dealer|certified|pre-owned|used|new)\b/i], need: 2,
    fields: t => ({ newPrice: grab(t, [R('(?:price|msrp|asking)[^$\\n]{0,20}' + MONEY), R(MONEY)]) }) },
  job_offer: { label: 'Job offer', route: 'sim:career', test: [/\b(offer|pleased to offer|position|start date|employment)\b/i, /\b(salary|annual|base pay|per year|compensation|hourly)\b/i], need: 2,
    fields: t => ({ offerGross: grab(t, [R('(?:salary|base pay|compensation)[^$\\n]{0,40}' + MONEY), R(MONEY + '\\s*(?:per year|annually|/\\s*year|a year)')]), startDate: (t.match(/start(?:ing)? date[^0-9A-Za-z]{0,5}([A-Z][a-z]+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i) || [])[1] ? { value: t.match(/start(?:ing)? date[^0-9A-Za-z]{0,5}([A-Z][a-z]+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i)[1], evidence: t.match(/start(?:ing)? date[^\n]{0,30}/i)[0] } : null }) },
  loan_offer: { label: 'Loan offer', route: 'loans:refinance', test: [/\b(apr|annual percentage rate|interest rate)\b/i, /\b(loan|financing|refinanc|consolidat|term|pre-?qualified|offer)\b/i, /\b(\d{2,3}) ?(months|mo)\b/i], need: 2,
    fields: t => ({ apr: grabN(t, [/(?:apr|annual percentage rate|interest rate)[^0-9\n]{0,15}(\d{1,2}(?:\.\d{1,3})?)\s?%/i, /(\d{1,2}(?:\.\d{1,3})?)\s?%\s?apr/i]), months: grabN(t, [/(\d{2,3})[- ]?(?:months?|mo)\b/i]), amount: grab(t, [R('(?:loan amount|amount|borrow)[^$\\n]{0,20}' + MONEY), R(MONEY)]), fees: grab(t, [R('(?:origination|fee)[^$\\n]{0,20}' + MONEY)]) }),
    note: 'An offer is not an approval. Pre-qualified rates can change after a full application.' },
  bill: { label: 'Bill', route: 'bills', test: [/\b(amount due|total due|balance due|due date|pay by|minimum due|account number|statement date)\b/i, /\b(bill|invoice|service|utility|electric|water|gas|internet|phone)\b/i], need: 2,
    fields: t => ({ amount: grab(t, [R('(?:amount|total|balance) due[^$\\n]{0,20}' + MONEY), R(MONEY)]), dueDate: (t.match(/(?:due date|pay by)[^0-9A-Za-z]{0,5}([A-Z][a-z]+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i) || [])[1] ? { value: t.match(/(?:due date|pay by)[^0-9A-Za-z]{0,5}([A-Z][a-z]+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i)[1], evidence: t.match(/(?:due date|pay by)[^\n]{0,30}/i)[0] } : null }) },
  purchase_idea: { label: 'Purchase idea', route: 'afford', test: [/\b(i want|thinking about|buy|purchase|wishlist|cart|add to bag|order)\b/i, /\$/], need: 2,
    fields: t => ({ price: grab(t, [R(MONEY)]) }) },
};
const LINK = /\bhttps?:\/\/[^\s<>"']+/i;
// instructions hidden inside documents are only text: these patterns are flagged so the person can see them, and nothing acts on them
const SUSPICIOUS = [/ignore (all |any )?(previous|prior) instructions/i, /\b(transfer|send|wire|move) (money|funds|\$)/i, /\b(delete|erase|reset) (my |the |all )?(data|profile|account)/i, /\bset (my )?(income|balance|rent) to\b/i, /<script|javascript:/i, /\b(you are|act as) (now )?(an? )?(assistant|ai|system)/i];

function analyze({ text = '', name = '', kind }) {
  const t = String(text).slice(0, 50000); const link = (t.match(LINK) || [])[0] || null; const onlyLink = link && t.replace(LINK, '').trim().length < 12;
  const flags = SUSPICIOUS.filter(re => re.test(t)).map(re => (t.match(re) || [''])[0].slice(0, 60));
  if (onlyLink && !kind) return { kind: 'link', label: 'Link', route: 'ask', link, fields: {}, flags, text: 'I cannot open links from here and will not pretend I did. Paste the details from the page (price, rent, terms) or upload a screenshot, and I will read those.' };
  let k = kind && KINDS[kind] ? kind : null; let signals = [];
  if (!k) { const doc = IN.classifyDoc(t, name); if (['bank_statement', 'card_statement', 'csv_export', 'paystub'].includes(doc.type)) return { kind: doc.type, label: doc.label, route: IN.routeFor(doc.type), fields: {}, flags, text: 'This looks like a statement or paystub - it goes through Add a month so every line is checked.' };
    if (doc.type !== 'unknown' && doc.type !== 'job_offer' && IN.READER_PHASE[doc.type]) return { kind: doc.type, label: doc.label, route: 'reader', fields: {}, flags, text: 'This document has its own reader in Add a month: values are shown with the text they came from for you to review.' };
    const scored = Object.entries(KINDS).map(([key, v]) => ({ key, hits: v.test.filter(re => re.test(t)) })).filter(x => x.hits.length >= KINDS[x.key].need).sort((a, b) => b.hits.length - a.hits.length);
    if (scored.length) { k = scored[0].key; signals = scored[0].hits.map(re => (t.match(re) || [''])[0].trim().slice(0, 30)); } }
  if (!k) return { kind: 'unknown', label: 'Not recognized', route: 'ask', fields: {}, flags, text: 'I could not tell what this is. Choose a type (listing, job offer, loan offer, bill or purchase idea) and I will look for the right numbers.' };
  const K = KINDS[k]; const raw = K.fields(t); const fields = Object.fromEntries(Object.entries(raw).filter(([, v]) => v && (typeof v.value === 'string' || Number.isFinite(v.value))));
  const missing = Object.keys(raw).filter(x => !fields[x]);
  return { kind: k, label: K.label, route: K.route, signals, fields, missing, link, flags, note: K.note || null,
    text: `${K.label}: ${Object.keys(fields).length ? 'review what I found - each value shows the text it came from.' : 'I did not find the numbers I need - please type them in.'}${link ? ' The link itself was not opened.' : ''}${flags.length ? ' Some text looked like instructions; it was ignored and nothing was changed.' : ''}` };
}

module.exports = { analyze, KINDS, SUSPICIOUS };
