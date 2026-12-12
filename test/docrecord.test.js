'use strict';
/* Phase B, root cause R3: one record of what happened to each document. The document list, the Evidence Center and the upload
   result must agree, waiting rows are never "duplicate", waiting documents say how many rows were read, and the state after a
   plan is confirmed is recorded (findings 3, 19, 28). Synthetic customers only. */
const test = require('node:test'); const assert = require('node:assert/strict');
const TODAY = '2026-11-04';
test.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY + 'T15:00:00Z') });
const H = require('./system/harness'); const C = require('./system/customers'); const DR = require('../src/docrecord');
const R = {};
test.before(async () => { const w = C.p2pCardsWaiting(); R.waiting = await H.start(w, { fileWaiting: false }); R.filed = await H.start(C.p2pCardsWaiting(), { fileWaiting: true }); });
test.after(() => { for (const s of Object.values(R)) s.stop(); test.mock.timers.reset(); });

test('B-R3 unit: waiting rows are counted as waiting, duplicates only once filed', () => {
  assert.deepEqual(DR.counts({ status: 'needs your confirmation', found: 12 }, 0), { read: 12, filed: 0, new: 0, duplicates: 0, waiting: 12 });
  assert.deepEqual(DR.counts({ status: 'filed', found: 12, added: 9 }, 9), { read: 12, filed: 9, new: 9, duplicates: 3, waiting: 0 });
  assert.deepEqual(DR.counts({ status: 'filed', found: 21, added: 0 }, 0), { read: 21, filed: 0, new: 0, duplicates: 21, waiting: 0 });
  const s = DR.summarize([{ group: 'filed', counts: { waiting: 0 } }, { group: 'waiting', counts: { waiting: 7 } }, { group: 'notRead', counts: { waiting: 0 } }]);
  assert.equal(s.headline, '3 stored: 1 filed, 1 read and waiting for you, 1 not read.'); assert.equal(s.rowsWaiting, 7);
});

test('B-3 card statements waiting for an account: no row is called a duplicate, and each says how many rows were read', async () => {
  const r = R.waiting; const ev = (await r.c('/api/evidence')).j; const waiting = ev.documents.filter(d => d.group === 'waiting');
  assert.ok(waiting.length >= 3, 'the card statements wait for an account');
  for (const d of waiting) { assert.equal(d.counts.duplicates, 0, d.name); assert.ok(d.counts.rowsWaitingToBeFiled > 0, d.name); assert.equal(d.counts.imported, 0); }
  const st = (await r.c('/api/documents/status')).j;
  for (const d of st.docs.filter(x => x.group === 'waiting')) assert.match(d.note, /^Not filed yet: .* \d+ rows? read from it wait/);
});

test('B-28 the document list and the Evidence Center count the same documents in the same groups', async () => {
  for (const r of [R.waiting, R.filed]) { const st = (await r.c('/api/documents/status')).j; const ev = (await r.c('/api/evidence')).j;
    const a = st.summary, b = ev.documentSummary || ev.docSummary;
    assert.ok(b, 'evidence publishes its document summary');
    for (const k of ['total', 'filed', 'waiting', 'notRead', 'setAside', 'headline']) assert.equal(b[k], a[k], k);
    assert.equal(a.filed + a.waiting + a.notRead + a.setAside, a.total, 'every document is in exactly one group');
    const byId = Object.fromEntries(ev.documents.map(d => [d.id, d])); for (const d of st.docs) assert.equal(byId[d.id].group, d.group, d.name); }
});

test('B-19 after a plan is confirmed, each filed document records its new and read counts', async () => {
  const r = R.filed; const filed = r.confirm.results.filter(x => x.status === 'filed'); assert.ok(filed.length >= 3);
  const ev = (await r.c('/api/evidence')).j;
  for (const x of filed) { const d = ev.documents.find(y => y.id === x.docId); assert.equal(d.counts.extracted, x.found); assert.equal(d.counts.newWhenFiled, x.added); assert.equal(d.counts.duplicates, x.found - x.added); assert.equal(d.counts.rowsWaitingToBeFiled, 0); }
  assert.equal((await r.c('/api/documents/status')).j.summary.waiting, 0);
});
