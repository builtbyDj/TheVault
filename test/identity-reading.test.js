'use strict';
/* Phase B, root causes R1 and R2, on synthetic layouts written for this test (not the ones the fixes were made against):
   - the issuer is never a summary label, a section header or a product name, and is read in any letter case (findings 2, 17);
   - one card whose issuer is printed two ways is one group, filed only after the person confirms; two cards are never put
     together on matching last four digits and balances alone, and the API refuses an unconfirmed group;
   - the statement period is read in every printed form and never taken from a fee date (finding 27);
   - balances printed in a summary table (labels on one row, values under them) are read, so the statement is checked (15, 16, 18). */
const test = require('node:test'); const assert = require('node:assert/strict');
const ST = require('../src/statement'); const RPG = require('../src/repair');
const D = require('../src/db'); const { createApp } = require('../src/server');

const pad = (s, n) => String(s).padEnd(n);
/* a card statement, laid out in fixed columns the way the production PDF reader writes a page */
function card({ head, issuerLine, last4, periodLine, summary, rows }) {
  return [...head, issuerLine, `Account ending in ${last4}`, periodLine, ...summary, '', pad('Date', 10) + pad('Description', 34) + 'Amount',
    ...rows.map(([d, desc, a]) => pad(d, 10) + pad(desc, 34) + a), ''].filter(x => x != null).join('\n');
}
const sameLine = (prev, nb, min) => [`Previous Balance $${prev}`, `New Balance $${nb}`, `Minimum Payment Due $${min}`, 'Payment Due Date 12/14/2026', 'Credit Limit $1,500.00'];
const table = (prev, pay, fees, int, nb, min) => ['Account Summary', pad('Previous Balance', 20) + pad('Payments', 14) + pad('Fees Charged', 16) + pad('Interest Charged', 20) + 'New Balance',
  pad(`$${prev}`, 20) + pad(`-$${pay}`, 14) + pad(`+$${fees}`, 16) + pad(`+$${int}`, 20) + `$${nb}`, pad('Minimum Payment Due', 24) + 'Payment Due Date', pad(`$${min}`, 24) + 'Dec 14, 2026', 'Credit Limit $900.00'];

test('B-17 a section header, a summary label or a product name is never the issuer; an issuer in capitals is', () => {
  const a = ST.readStatement(card({ head: ['Payments', 'Available Credit           $412.00'], issuerLine: 'Secured Visa Credit Card', last4: '7714', periodLine: 'Statement Period: 10/16/2026 - 11/15/2026', summary: sameLine('300.00', '312.50', '35.00'), rows: [['11/02', 'BOOKSHOP 22', '$12.50']] })).identity;
  assert.equal(a.kind, 'card_statement'); assert.equal(a.last4, '7714'); assert.equal(a.institution, null, 'no issuer is printed, so none is invented');
  const b = ST.readStatement(card({ head: ['Payments'], issuerLine: 'KESTRELMOOR CREDIT UNION', last4: '7714', periodLine: 'Statement Period: 10/16/2026 - 11/15/2026', summary: sameLine('300.00', '312.50', '35.00'), rows: [['11/02', 'BOOKSHOP 22', '$12.50']] })).identity;
  assert.match(b.institution || '', /kestrelmoor credit union/i);
});

test('B-27 the statement period is read in each printed form and is never the date of one fee', () => {
  const forms = [['Statement Period: Oct 16 - Nov 15, 2026', '2026-10-16', '2026-11-15'], ['Billing Cycle: 10/16/26 to 11/15/26', '2026-10-16', '2026-11-15'], ['Opening/Closing Date 10/16/2026 - 11/15/2026', '2026-10-16', '2026-11-15'],
    ['Statement Period: Dec 16, 2025 - Jan 15, 2026', '2025-12-16', '2026-01-15'], ['Statement Period: Dec 16 - Jan 15, 2026', '2025-12-16', '2026-01-15'], ['Statement period: 16 October 2026 to 15 November 2026', '2026-10-16', '2026-11-15']];
  for (const [line, start, end] of forms) { const r = ST.readStatement(card({ head: [], issuerLine: 'Kestrelmoor Bank', last4: '7714', periodLine: line, summary: sameLine('300.00', '309.00', '35.00'), rows: [['11/15', 'LATE FEE', '$9.00']] }));
    assert.deepEqual(r.period, { start, end }, line); assert.notEqual(r.period.start, r.period.end, line); }
});

test('B-15/16/18 balances in a summary table are read, so the statement is checked and reconciles', () => {
  const r = ST.readStatement(card({ head: [], issuerLine: 'Kestrelmoor Bank', last4: '3321', periodLine: 'Statement Period: Oct 21, 2026 - Nov 19, 2026', summary: table('640.10', '50.00', '29.00', '11.42', '630.52', '30.00'),
    rows: [['11/03', 'PAYMENT - THANK YOU', '-$50.00'], ['11/19', 'LATE FEE', '$29.00'], ['11/19', 'INTEREST CHARGE', '$11.42']] }));
  assert.equal(r.beginning, -640.10); assert.equal(r.ending, -630.52); assert.equal(r.reconciles, true); assert.equal(r.transactions.length, 3);
  assert.deepEqual(r.period, { start: '2026-10-21', end: '2026-11-19' });
});

test('B-2 grouping: one card with its issuer printed two ways is one group that needs confirmation; two cards with matching balances stay apart', () => {
  const det = { 1: { institution: 'Kestrelmoor Bank', last4: '5050', kind: 'card_statement' }, 2: { institution: 'KESTRELMOOR BANK, N.A.', last4: '5050', kind: 'card_statement' }, 3: { institution: 'Available Credit', last4: '5050', kind: 'card_statement' } };
  const st = [{ id: 1, period_start: '2026-08-02', period_end: '2026-09-01', opening: -100, closing: -120 }, { id: 2, period_start: '2026-09-02', period_end: '2026-10-01', opening: -120, closing: -130 }, { id: 3, period_start: '2026-10-02', period_end: '2026-11-01', opening: -130, closing: -140 }];
  const g = RPG.groupCardStatements(st, s => det[s.id]); assert.equal(g.length, 1, 'one card, not split by how its issuer was printed'); assert.match(g[0].needsConfirmation || '', /Confirm these statements are the same account/);
  /* the same issuer in two letter cases is not a doubt */
  const g2 = RPG.groupCardStatements(st.slice(0, 2), s => det[s.id]); assert.equal(g2.length, 1); assert.equal(g2[0].needsConfirmation, null);
  /* two different cards whose balances happen to carry over: different numbers, never one group */
  const two = RPG.groupCardStatements([{ id: 1, period_start: '2026-08-02', period_end: '2026-09-01', opening: -100, closing: -120 }, { id: 2, period_start: '2026-09-02', period_end: '2026-10-01', opening: -120, closing: -130 }], s => ({ 1: { institution: 'Kestrelmoor Bank', last4: '5050' }, 2: { institution: 'Kestrelmoor Bank', last4: '6060' } })[s.id]);
  assert.equal(two.length, 2);
  /* no number on either: joined only by the balance carrying over, so it must be confirmed */
  const bare = RPG.groupCardStatements([{ id: 1, period_start: '2026-08-02', period_end: '2026-09-01', opening: -100, closing: -120 }, { id: 2, period_start: '2026-09-02', period_end: '2026-10-01', opening: -120, closing: -130 }], () => ({ institution: null, last4: null }));
  assert.ok(bare.every(x => x.statements.length === 1 || /only their balances tie them together/.test(x.needsConfirmation || '')));
});

test('B-2 the API files an ambiguous group only after the person confirms it is one account', async () => {
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  try {
    const t = (await call()('/api/signup', 'POST', { name: 'Grouping Tester', password: 'system-test-pass-1' })).j.token; const c = call(t);
    const s1 = card({ head: [], issuerLine: 'Kestrelmoor Bank', last4: '5050', periodLine: 'Statement Period: 08/02/2026 - 09/01/2026', summary: sameLine('100.00', '120.00', '25.00'), rows: [['08/14', 'GROCER 18', '$20.00']] });
    const s2 = card({ head: ['Payments'], issuerLine: 'KESTRELMOOR CARD SERVICES', last4: '5050', periodLine: 'Statement Period: 09/02/2026 - 10/01/2026', summary: sameLine('120.00', '130.00', '25.00'), rows: [['09/14', 'GROCER 18', '$10.00']] });
    const s3 = card({ head: ['Available Credit'], issuerLine: '', last4: '5050', periodLine: 'Statement Period: 10/02/2026 - 11/01/2026', summary: sameLine('130.00', '140.00', '25.00'), rows: [['10/14', 'GROCER 18', '$10.00']] }).replace('\n\nAccount', '\nAccount');
    const ids = []; for (const [i, txt] of [s1, s2, s3].entries()) { const r = await c('/api/upload', 'POST', { name: `card-${i}.pdf`, mime: 'application/pdf', data: Buffer.from('%PDF ' + i).toString('base64'), text: txt }); ids.push({ docId: r.j.docId, text: txt, status: r.status, found: r.j.found, added: r.j.added }); }
    const plan = (await c('/api/upload/plan', 'POST', { docs: ids })).j; const cards = plan.groups.filter(g => g.kind === 'card_statement');
    assert.equal(cards.length, 1, JSON.stringify(plan.groups.map(g => [g.institution, g.last4, g.files.length])));
    const grp = cards[0]; const body = ok => ({ groups: [{ files: grp.files.map(f => ({ docId: f.docId, text: ids.find(x => x.docId === f.docId).text })), confirmedSame: ok, accountId: null, newAccount: { name: grp.suggestedName, type: grp.type, institution: grp.institution, last4: grp.last4 } }] });
    assert.match(grp.needsConfirmation || '', /issuer is printed as/, 'the issuer read two ways must be confirmed');
    { const no = (await c('/api/upload/confirm', 'POST', body(false))).j; assert.ok(no.results.every(x => x.status === 'not filed'), JSON.stringify(no.results)); assert.deepEqual(no.results.map(x => x.name).sort(), ['card-0.pdf', 'card-1.pdf', 'card-2.pdf'], 'each refused statement is named, so the screen can say which one waits'); assert.equal(((await c('/api/accounts')).j.accounts || (await c('/api/accounts')).j).filter(a => a.type === 'credit card').length, 0, 'no account is made without confirmation'); }
    const yes = (await c('/api/upload/confirm', 'POST', body(true))).j; assert.equal(yes.results.filter(x => x.status === 'filed').length, 3, JSON.stringify(yes.results));
    const accts = (await c('/api/accounts')).j; const list = accts.accounts || accts; assert.equal(list.filter(a => a.type === 'credit card').length, 1, 'one card account');
  } finally { srv.close(); }
});

test('B-31 a statement read as money you hold, whose type the statement does not say, is never filed by itself; the person chooses its type', async () => {
  const Lw = require('./system/layouts');
  const db = D.open(':memory:'); const srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
  try {
    const t = (await call()('/api/signup', 'POST', { name: 'Open Type Tester', password: 'system-test-pass-1' })).j.token; const c = call(t);
    const txt = Lw.WALLET.newestFirstDayFirst(Lw.walletTruth());
    const up = await c('/api/upload', 'POST', { name: 'wallet.pdf', mime: 'application/pdf', data: Buffer.from('%PDF w').toString('base64'), text: txt });
    assert.notEqual(up.status, 200, 'not filed at upload: ' + JSON.stringify(up.j && { found: up.j.found, added: up.j.added }));
    assert.equal(((await c('/api/accounts')).j.accounts || (await c('/api/accounts')).j).reduce((s, a) => s + (a.txCount || 0), 0), 0, 'no rows filed into the starting account');
    const plan = (await c('/api/upload/plan', 'POST', { docs: [{ docId: up.j.docId, text: txt }] })).j; const g = plan.groups[0];
    assert.equal(g.typeOpen, true, 'the plan says the type is open');
    const yes = (await c('/api/upload/confirm', 'POST', { groups: [{ files: [{ docId: up.j.docId, text: txt }], accountId: null, newAccount: { name: 'Pebble wallet', type: 'wallet', institution: g.institution, last4: g.last4 } }] })).j;
    assert.equal(yes.results[0].status, 'filed', JSON.stringify(yes.results));
    const list = (await c('/api/accounts')).j; assert.equal((list.accounts || list).filter(a => a.type === 'wallet').length, 1, 'filed into the wallet the person chose');
  } finally { srv.close(); }
});
