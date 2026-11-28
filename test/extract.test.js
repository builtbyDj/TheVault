const test = require('node:test'); const assert = require('node:assert/strict'); const X = require('../src/extract');
const card = `Capital One Quicksilver\nStatement Closing Date: Oct 24, 2026\nPayment Due Date: Nov 18, 2026\nNew Balance: $4,012.55\nMinimum Payment Due: $125.00\nCredit Limit: $5,000\nAnnual Fee: $0.00\nPurchases 29.99% (v)\nPromotional offer 0% APR on balance transfer until Mar 15, 2027`;
test('card statement fields extracted with evidence', async () => {
  const r = await X.extractDocument(card); assert.equal(r.type, 'card_statement'); const f = r.fields;
  assert.equal(f.balance.value, 4012.55); assert.equal(f.min_payment.value, 125); assert.equal(f.apr.value, 29.99); assert.equal(f.payment_due_date.value, '2026-11-18'); assert.equal(f.closing_date.value, '2026-10-24'); assert.equal(f.card_limit.value, 5000);
  assert.equal(f.promo_apr.value, 0); assert.equal(f.promo_ends.value, '2027-03-15'); assert.ok(f.apr.evidence.includes('29.99')); assert.equal(r.needsConfirmation, true);
});
test('missing fields are reported, never invented', async () => { const r = await X.extractDocument('Minimum Payment Due: $35.00\nAPR information on back'); assert.ok(r.missing.includes('apr') && r.missing.includes('balance')); assert.equal(r.fields.balance, undefined); });
test('paystub net pay, date and frequency guess', async () => {
  const r = await X.extractDocument('Earnings Statement\nPay Period: 10/12/2026 - 10/25/2026\nPay Date: 10/30/2026\nGross Pay $1,540.00\nNet Pay $1,203.17\nYTD Gross $30,000.00'); assert.equal(r.type, 'paystub'); assert.equal(r.fields.net_pay.value, 1203.17); assert.equal(r.fields.pay_date.value, '2026-10-30'); assert.equal(r.fields.pay_frequency_guess.value, 'biweekly');
});
test('LLM output is dropped if the number is not in the document (anti-hallucination)', async () => {
  const fake = async () => ({ json: async () => ({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"balance": 9999.99, "apr": 29.99, "min_payment": 125}' }] }) });
  // Changed in Phase 0 (audit defect 19): a document only goes to a model with explicit consent for that upload.
  let sent = 0; const counting = async (...x) => { sent++; return fake(...x); };
  await X.extractDocument(card, { key: 'k', fetchFn: counting }); assert.equal(sent, 0, 'no consent -> nothing sent');
  const r = await X.extractDocument(card.replace('New Balance: $4,012.55', 'Balance forthcoming'), { key: 'k', consent: true, fetchFn: fake }); assert.equal(r.fields.balance, undefined); assert.ok(r.dropped.includes('balance')); assert.equal(r.fields.apr.value, 29.99);
});
test('unknown document is not guessed', async () => { const r = await X.extractDocument('Dear customer, welcome!'); assert.equal(r.type, 'unknown'); assert.deepEqual(r.fields, {}); });
