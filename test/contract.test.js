'use strict';
/* T1, the data contract (system corrective plan, Phase A). For several synthetic customers, in complete and incomplete states,
   every screen's data is read through the API and walked: no held or unknown figure may carry a number anywhere. Also checks
   that debts the documents show but that are not on file make debt minimums unknown, never zero. */
const test = require('node:test'); const assert = require('node:assert/strict');
const TODAY = '2026-11-04';
test.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY + 'T15:00:00Z') });
const H = require('./system/harness'); const C = require('./system/customers'); const FIG = require('../src/figure');
const R = {};
test.before(async () => {
  for (const cust of C.ALL()) { const s = await H.start(cust); R[cust.key] = { cust, s, crawl: await H.crawl(s.c) }; }
  const w = C.p2pCardsWaiting(); const s2 = await H.start(w, { fileWaiting: true }); R['p2p-cards-filed'] = { cust: w, s: s2, crawl: await H.crawl(s2.c) };
});
test.after(() => { for (const r of Object.values(R)) r.s.stop(); test.mock.timers.reset(); });

test('T1 the figure contract: held and unknown carry no number; status follows the weakest input', () => {
  const f = FIG.figure({ key: 'x', value: 12, status: 'calculated', holds: ['OBLIGATIONS_INCOMPLETE'] }); assert.equal(f.value, null); assert.equal(f.status, 'held'); assert.match(f.holdText, /not confirmed yet/);
  assert.equal(FIG.figure({ key: 'y', value: null, status: 'verified' }).status, 'unknown');
  const d = FIG.derive({ key: 'z', inputs: [FIG.figure({ key: 'a', value: 10, status: 'verified' }), FIG.figure({ key: 'b', value: 4, status: 'estimated' })], compute: (a, b) => a - b });
  assert.equal(d.value, 6); assert.equal(d.status, 'estimated');
  const h = FIG.derive({ key: 'z', inputs: [FIG.figure({ key: 'a', value: 10, status: 'verified' }), FIG.figure({ key: 'b', value: 4, status: 'calculated', holds: ['BILL_PAYMENT_UNCONFIRMED'] })], compute: (a, b) => a - b });
  assert.equal(h.value, null); assert.equal(h.status, 'held');
  assert.deepEqual(FIG.violations({ a: { status: 'held', value: 3 }, b: { held: ['X'], monthly: 5 }, c: { status: 'unknown', value: null } }), ['$.a.value (held)', '$.b.monthly (held)']);
});

test('T1 the crawler reaches the screens (at least 60 data sources per customer)', () => {
  for (const [k, r] of Object.entries(R)) assert.ok(Object.keys(r.crawl).length >= 60, `${k}: only ${Object.keys(r.crawl).length} sources answered`);
});

test('T1 no screen, engine or answer shows a number for a held or unknown figure, for every customer and state', () => {
  const bad = []; for (const [k, r] of Object.entries(R)) for (const [src, j] of Object.entries(r.crawl)) for (const v of FIG.violations(j)) bad.push(`${k} ${src} ${v}`);
  assert.deepEqual(bad, []);
});

test('A-1 cards and loans the documents show but that are not on file: minimums unknown (never $0), margins held, with the reason', async () => {
  const r = R['p2p-cards-waiting']; const pic = (await r.s.c('/api/picture')).j;
  assert.equal(pic.debtState.complete, false); assert.equal(pic.debtState.waitingDocuments.length, r.cust.facts.cardsWaiting);
  assert.ok(pic.debtState.unlinkedPayments.count >= 1, JSON.stringify(pic.debtState.unlinkedPayments));
  assert.equal(pic.obligations.debtMinimums, null); assert.equal(pic.obligations.monthly, null); assert.equal(pic.margin.monthly, null);
  assert.ok(pic.integrity.issues.some(i => i.code === 'DEBTS_INCOMPLETE'));
  assert.equal(pic.figures.debtMinimums.status, 'unknown'); assert.equal(pic.figures.margin.value, null);
  const ev = (await r.s.c('/api/evidence')).j; const mg = ev.figures.find(f => f.key === 'margin'); assert.equal(mg.value, null); assert.ok(['held', 'unknown'].includes(mg.status)); assert.doesNotMatch(mg.source, /[A-Z]{4,}_[A-Z]{4,}/, 'no internal code shown');
  const cards = ev.figures.find(f => f.key === 'spend:cards'); assert.equal(cards.value, null); assert.equal(cards.status, 'unknown');
});

test('A-2 a debt paid every month with no statement on file is never "no debt"', async () => {
  const r = R['debt-no-statements']; const pic = (await r.s.c('/api/picture')).j;
  assert.equal(pic.debtState.complete, false); assert.equal(pic.debtState.state, 'incomplete'); assert.equal(pic.obligations.debtMinimums, null);
});

test('A-3 a person with no debt anywhere in their documents: debt minimums are a calculated zero and nothing is held for debts', async () => {
  const r = R['no-debt-saver']; const pic = (await r.s.c('/api/picture')).j;
  assert.equal(pic.debtState.complete, true); assert.equal(pic.debtState.state, 'none seen in your statements'); assert.equal(pic.obligations.debtMinimums, 0);
  assert.ok(!pic.integrity.issues.some(i => i.code === 'DEBTS_INCOMPLETE'));
});

test('A-4 What if and the Future screen: with what is left each month held, nothing is projected and no $0 surplus or "closing the gap" conclusion is given', async () => {
  const r = R['p2p-cards-waiting']; const x = (await r.s.c('/api/x/dashboard')).j;
  assert.equal(x.now.surplus, null); assert.match(x.now.surplusWhy, /^Held: /); assert.doesNotMatch(x.answers.whatToChange, /No monthly surplus|closing the gap/);
  const pr = (await r.s.c('/api/x/project', 'POST', { extraDebt: 100, extraSave: 50 })).j; for (const k of ['continue', 'recommended', 'custom']) { assert.equal(pr[k].held, true); assert.deepEqual(pr[k].rows, []); assert.equal(pr[k].availablePerMonth, null); }
  assert.equal(pr.recommended.allocation.extraDebt, null);
});

test('A-5 savings never entered and no savings statement: savings are unknown, never "$0 saved"', async () => {
  const r = R['p2p-cards-waiting']; const x = (await r.s.c('/api/x/dashboard')).j;
  assert.equal(x.now.savings, null); assert.equal(x.now.emergencyMonths, null);
  const l = (await r.s.c('/api/x/learn')).j; const ef = JSON.stringify(l); assert.doesNotMatch(ef, /You have \$0(\.00)? saved/); assert.match(ef, /savings are not on file yet/);
  const co = (await r.s.c('/api/coach2', 'POST', { q: 'how much is in my emergency fund' })).j; assert.doesNotMatch(JSON.stringify(co), /\$0(\.00)? saved/);
  const s2 = R['no-debt-saver']; await s2.s.c('/api/profile', 'POST', { key: 'emergency_saved', value: 1200 }); const x2 = (await s2.s.c('/api/x/dashboard')).j; assert.equal(x2.now.savings, 1200); assert.ok(x2.now.emergencyMonths == null || x2.now.emergencyMonths > 0);
});

