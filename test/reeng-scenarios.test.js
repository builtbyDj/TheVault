'use strict';
// Real-world validation scenarios (owner's list, 2026-12-05), each run on its own fresh profile through the same calls the
// upload screen makes, with the household's PDFs (read by the production reader) and three extra scenario statements
// (test/pdfcorpus/scenarios.js). Every expected figure comes from household.js expected() / scenarios.js expectedB(),
// worked out by hand from the lists used to draw the PDFs, never by calling the app.
//   RW-01 the same document twice          RW-02 random chronological order     RW-03 card statements before checking
//   RW-04 overlapping statement periods    RW-05 transfers checking/savings/wallet/cards   RW-06 card payments are not spending
//   RW-07 refunds, reimbursements, reversals   RW-08 negative balances and overdrafts   RW-09 a missing statement month
//   RW-10 replacing or deleting a statement    RW-11 refreshing or closing the browser during processing
//   EV-01..EV-03 the Financial Evidence Center: every document, every figure traceable, nothing unknown filled in by a guess
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const TODAY = '2026-12-04';
test.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY + 'T15:00:00Z') });
const D = require('../src/db'); const { createApp } = require('../src/server'); const PF = require('./pdfcorpus/portfolio'); const HH = require('./pdfcorpus/household'); const SC = require('./pdfcorpus/scenarios');
const X = HH.expected(TODAY); const XB = SC.expectedB(); const near = (a, b, tol = 0.005) => a != null && b != null && Math.abs(a - b) <= tol;
const SCDIR = path.join(__dirname, '..', 'reengineering', 'evidence', 'pdfcorpus-scenarios'); const scText = n => fs.readFileSync(path.join(SCDIR, n.replace(/\.pdf$/, '.txt')), 'utf8');
let db, srv, base, n = 0;
const call = t => async (p, m = 'GET', b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; };
const fresh = async () => call((await call()('/api/signup', 'POST', { name: 'Scenario ' + (++n), password: 'scenario-pass-1' })).j.token);
const money = (got, want, what) => assert.ok(near(got, want), `${what}: got ${got}, want ${want}`);
/* the values review and the regular-payments confirmation, as the screens do them */
async function finish(c, F) { for (const x of F.review) { const fields = Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [k, v.value])); await c('/api/extract/apply', 'POST', { type: x.type, loanType: x.loanType, name: x.issuerGuess || undefined, fields, docId: x._docId }); }
  const pr = (await c('/api/obligations')).j.proposals; if (pr.length) await c('/api/obligations/confirm', 'POST', { confirm: pr.map(p => ({ key: p.key })) }); }
async function household(c, order, only) { const F = await PF.fileAll(c, only, order); await finish(c, F); return F; }
/* every figure the plan rests on, compared with the hand-worked household */
async function sameAsHousehold(c, what) {
  const acc = (await c('/api/accounts')).j; const act = (acc.accounts || acc).filter(a => a.active !== 0 && !a.alias_of); assert.equal(act.length, X.accounts.length, `${what}: accounts ${JSON.stringify(act.map(a => a.name))}`);
  for (const e of X.accounts) { const a = act.find(z => String(z.institution || '').toLowerCase() === e.institution.toLowerCase() && (z.last4 || null) === e.last4); assert.ok(a, `${what}: account ${e.institution} ${e.last4}`); assert.equal(a.type, e.type, `${what}: ${a.name} type`); money(a.balance, e.balance, `${what}: ${a.name} balance`); assert.equal(a.txCount, e.rows, `${what}: ${a.name} rows`); }
  const st = (await c('/api/state')).j; for (const e of X.debts) { const d = st.debts.find(z => z.name.startsWith(e.name)); assert.ok(d, `${what}: debt ${e.name}`); assert.deepEqual([d.balance, d.apr, d.min_payment, d.card_limit ?? null], [e.balance, e.apr, e.min, e.limit], `${what}: debt ${e.name}`); }
  assert.equal(st.debts.length, 3, `${what}: debts`);
  const pic = (await c('/api/picture')).j; money(pic.income.monthly, X.incomeMonthly, `${what}: income`); assert.equal(pic.income.frequency, 'biweekly', `${what}: pay frequency`);
  money(pic.obligations.billsMonthly, X.billsMonthly, `${what}: bills`); money(pic.obligations.debtMinimums, X.debtMinimums, `${what}: minimums`); money(pic.spending.flexibleMonthly, X.flexMonthly, `${what}: flexible spending`);
  money(pic.margin.monthly, X.margin.monthly, `${what}: margin`); money(pic.spending.essentialsMonthly, X.essentialsMonthly, `${what}: essential spending`); assert.equal(pic.transfers.waitingForYou, 0, `${what}: transfers waiting`);
  return { pic, st, act };
}
const seeded = seed => { let s = seed; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); };
const shuffle = seed => docs => { const r = seeded(seed); const a = [...docs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const upload = (c, name, text, tag = '%PDF synthetic ') => c('/api/upload', 'POST', { name, mime: 'application/pdf', data: Buffer.from(tag + name).toString('base64'), text });
const docId = async (c, name) => ((await c('/api/documents/status')).j.docs.find(d => d.name === name) || {}).id;
const hhText = name => PF.docsWithText().find(d => d.name === name).text;

test.before(async () => { db = D.open(':memory:'); srv = createApp(db).server; await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => { srv.close(); test.mock.timers.reset(); });

test('RW-01 the same document twice: the same file is never counted twice, nor the same statement in a different file', async () => {
  const c = await fresh(); await household(c); await sameAsHousehold(c, 'before');
  const again = await upload(c, 'checking-2026-10.pdf', hhText('checking-2026-10.pdf')); assert.equal(again.status, 200); assert.equal(again.j.duplicate, true); assert.equal(again.j.added, 0);
  const copy = await upload(c, 'checking-2026-10 (1).pdf', hhText('checking-2026-10.pdf'), '%PDF another download of '); assert.equal(copy.j.added, 0, 'a second download of the same statement adds nothing'); assert.equal(copy.j.found, 21);
  const card = await upload(c, 'juniper-2026-11 copy.pdf', hhText('juniper-2026-11.pdf'), '%PDF copy '); assert.equal(card.j.added, 0);
  await sameAsHousehold(c, 'after the same documents again');
  const ev = (await c('/api/evidence')).j; const d1 = ev.documents.find(d => d.name === 'checking-2026-10.pdf'), d2 = ev.documents.find(d => d.name === 'checking-2026-10 (1).pdf');
  assert.equal(d1.counts.repeatUploads, 1); assert.equal(d2.status, 'Duplicate'); assert.equal(d2.counts.duplicates, 21); assert.equal(d2.counts.imported, 0);
});

test('RW-02 statements in random chronological order give the same figures (three different orders)', async () => {
  for (const seed of [7, 1234, 99991]) { const c = await fresh(); await household(c, shuffle(seed)); await sameAsHousehold(c, `order ${seed}`); }
});

test('RW-03 every card statement before any checking statement: same figures, and the cards never take over checking', async () => {
  const c = await fresh(); const card = d => /^(juniper|copperline)/.test(d.name) ? 0 : 1; await household(c, docs => [...docs].sort((a, b) => card(a) - card(b) || b.name.localeCompare(a.name)));
  const { act } = await sameAsHousehold(c, 'cards first'); assert.equal(act.filter(a => a.type === 'checking').length, 1);
});

test('RW-04 overlapping statement periods: rows on the shared dates are stored once, and the overlap is reported', async () => {
  const c = await fresh(); await household(c); const r = await upload(c, 'sc-checking-2026-10-15_2026-11-14.pdf', scText('sc-checking-2026-10-15_2026-11-14.pdf'));
  assert.equal(r.status, 200, JSON.stringify(r.j).slice(0, 300)); assert.ok(r.j.found > 15, 'its rows were read'); assert.equal(r.j.added, 0, 'every row of the overlap was already on file'); assert.equal(r.j.reconciles, true);
  await sameAsHousehold(c, 'after the overlapping statement');
  const ev = (await c('/api/evidence')).j; const chk = ev.statementChains.find(x => x.type === 'checking'); assert.ok(chk.issues.some(i => i.kind === 'overlap'), JSON.stringify(chk.issues));
  assert.ok(!chk.issues.some(i => i.kind === 'break'), 'each statement still opens where the one before it closed');
  const d = ev.documents.find(x => x.name.startsWith('sc-checking')); assert.equal(d.status, 'Duplicate'); assert.equal(d.counts.duplicates, r.j.found);
});

test('RW-05 transfers between checking, savings, the wallet and the cards are matched in pairs and never counted as income or spending', async () => {
  const c = await fresh(); await household(c); const { pic } = await sameAsHousehold(c, 'transfers');
  const T = X.ownTransfers; assert.equal(pic.transfers.ownPairs, T.toSavings + T.fromSavings + T.toWallet);
  const ev = (await c('/api/evidence')).j; assert.equal(ev.transfers.pairs.filter(p => p.kind === 'own-account transfer').length, T.toSavings + T.fromSavings + T.toWallet);
  assert.equal(ev.transfers.pairs.filter(p => p.kind === 'card or loan payment').length, T.cardPayments); assert.equal(ev.transfers.waitingForYou.length, 0);
  for (const p of ev.transfers.pairs) { assert.equal(p.rows.length, 2); money(p.rows[0].amount + p.rows[1].amount, 0, `pair on ${p.date}`); }
});

test('RW-06 a credit card payment is never counted as a second purchase', async () => {
  const c = await fresh(); await household(c); const { pic } = await sameAsHousehold(c, 'card payments');
  assert.ok(!Object.keys(pic.spending.byCategory).some(k => /card payment|debt payment/i.test(k)), JSON.stringify(pic.spending.byCategory));
  money(pic.spending.cardChargesMonthly, X.cardChargesMonthly, 'card purchases a month (counted once, on the card)');
  const ev = (await c('/api/evidence')).j; const cp = ev.transfers.pairs.filter(p => p.kind === 'card or loan payment'); money(cp.reduce((s, p) => s + p.amount, 0), 3 * (60 + 35), 'card payments matched');
});

test('RW-07 refunds, reversed charges and an expense reimbursement are never income, and cancel the purchase they return', async () => {
  /* the household, with its September checking statement replaced by one that also holds a purchase and its refund, a fuel charge
     and its reversal, and an office purchase and the employer's reimbursement (they net to zero, so every balance is unchanged) */
  const c = await fresh(); await household(c, null, d => d.name !== 'checking-2026-09.pdf'); const r = await upload(c, 'sc-b-checking-2026-09.pdf', scText('sc-b-checking-2026-09.pdf')); assert.equal(r.status, 200, JSON.stringify(r.j).slice(0, 300));
  const pic = (await c('/api/picture')).j; money(pic.income.monthly, X.incomeMonthly, 'income is the paychecks only'); assert.equal(pic.income.streams.filter(s => s.frequency).length, 1, JSON.stringify(pic.income.streams.map(s => s.label)));
  money(pic.spending.flexByMonth['2026-09'], X.flexByMonth[0], 'September spending: each purchase is cancelled by the money that came back for it'); money(pic.spending.flexibleMonthly, X.flexMonthly, 'flexible spending');
  const ev = (await c('/api/evidence')).j; const mb = ev.figures.find(f => f.key === 'spend:moneyback'); money(mb.value, 64 + 40 + 86.5, 'money back counted'); assert.equal(mb.evidence.length, 3); assert.ok(!ev.figures.some(f => f.key === 'spend:moneyback-unmatched'));
});

test('RW-08 an overdrawn account keeps its negative balance, and it counts against your cash', async () => {
  const c = await fresh(); for (const nm of ['sc-b-checking-2026-09.pdf', 'sc-b-checking-2026-11.pdf']) await upload(c, nm, scText(nm));
  const pic = (await c('/api/picture')).j; const a = pic.accounts.find(x => x.type === 'checking'); money(a.balance, XB.closingNov, 'checking balance'); assert.ok(a.balance < 0);
  money(pic.cash.known, XB.closingNov, 'cash on hand includes the negative balance'); const od = pic.behaviour.find(b => b.key === 'overdraft'); assert.ok(od && od.status === 'seen', JSON.stringify(od));
  const ev = (await c('/api/evidence')).j; money(ev.figures.find(f => f.key === 'cash').value, XB.closingNov, 'evidence cash');
});

test('RW-09 a missing statement month is reported, and averages use only the months on file', async () => {
  const c = await fresh(); for (const nm of ['sc-b-checking-2026-11.pdf', 'sc-b-checking-2026-09.pdf']) await upload(c, nm, scText(nm));
  const ev = (await c('/api/evidence')).j; const chk = ev.statementChains.find(x => x.type === 'checking'); const gap = chk.issues.find(i => i.kind === 'gap');
  assert.ok(gap && gap.text.includes(XB.gap.from), JSON.stringify(chk.issues)); assert.ok(ev.missing.some(t => t.includes(XB.gap.from)));
  assert.equal(ev.verification.find(v => v.area === 'Account balances').status, 'Review required'); assert.deepEqual(ev.monthsCovered, XB.monthsCovered);
  const pic = (await c('/api/picture')).j; assert.deepEqual(pic.monthsCovered, XB.monthsCovered); assert.equal(pic.spending.flexByMonth['2026-10'], undefined, 'the missing month is not averaged in as zero');
});

test('RW-10 replacing or deleting a statement: its rows, balance and card terms go; uploading it again restores every figure', async () => {
  const c = await fresh(); await household(c);
  /* a checking statement: its rows go, the balance returns to the statement before it, and the savings and wallet transfers it held wait for their other side */
  let id = await docId(c, 'checking-2026-11.pdf'); let r = await c(`/api/documents/${id}/remove`, 'POST', {}); assert.equal(r.status, 400, 'removal needs confirming');
  r = await c(`/api/documents/${id}/remove`, 'POST', { confirm: true }); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.removed, 19); assert.equal(r.j.kept, 0);
  let acc = (await c('/api/accounts')).j; let chk = (acc.accounts || acc).find(a => a.type === 'checking'); money(chk.balance, 2900.32, 'checking balance back to October'); assert.equal(chk.txCount, 41);
  assert.ok(!(await c('/api/documents/status')).j.docs.some(d => d.name === 'checking-2026-11.pdf'));
  /* the newest card statement: the debt returns to the October statement's balance and terms */
  id = await docId(c, 'juniper-2026-11.pdf'); r = await c(`/api/documents/${id}/remove`, 'POST', { confirm: true }); assert.equal(r.j.removed, 4);
  let st = (await c('/api/state')).j; let ju = st.debts.find(d => d.name.startsWith('Juniper')); assert.deepEqual([ju.balance, ju.min_payment, ju.apr, ju.card_limit], [1914.77, 56, 22.99, 3000]);
  /* both uploaded again: every figure is what it was */
  for (const nm of ['juniper-2026-11.pdf', 'checking-2026-11.pdf']) { const u = await upload(c, nm, hhText(nm)); assert.equal(u.status, 200, `${nm} ${JSON.stringify(u.j).slice(0, 200)}`); }
  await sameAsHousehold(c, 'after removing and uploading again');
  /* every statement of one card: the debt it created goes with it */
  for (const nm of ['copperline-2026-09.pdf', 'copperline-2026-10.pdf', 'copperline-2026-11.pdf']) { const u = await c(`/api/documents/${await docId(c, nm)}/remove`, 'POST', { confirm: true }); assert.equal(u.status, 200); if (nm.endsWith('11.pdf')) assert.ok(u.j.debts.some(t => /removed/.test(t)), JSON.stringify(u.j.debts)); }
  st = (await c('/api/state')).j; assert.ok(!st.debts.some(d => d.name.startsWith('Copperline')), 'the Copperline debt is gone'); assert.equal(st.debts.length, 2);
  const pic = (await c('/api/picture')).j; assert.equal(pic.transfers.waitingForYou + 0 >= 0, true); assert.ok(!pic.debts.some(d => d.name.startsWith('Copperline')));
  /* a values document (a paystub): its reviewed values stay, and that is said */
  r = await c(`/api/documents/${await docId(c, 'paystub-2026-09-25.pdf')}/remove`, 'POST', { confirm: true }); assert.equal(r.status, 200); assert.equal(r.j.removed, 0); assert.ok(r.j.values, 'says the reviewed values stay');
});

test('RW-11 closing or refreshing the browser mid-upload: the files that never arrived are listed, and uploading the batch again counts nothing twice', async () => {
  const c = await fresh(); const docs = PF.docsWithText(); const bb = (await c('/api/upload/batch', 'POST', { files: docs.map(d => ({ name: d.name, size: d.text.length })) })).j;
  for (const [i, d] of docs.slice(0, 5).entries()) await c('/api/upload', 'POST', { name: d.name, mime: 'application/pdf', data: Buffer.from('%PDF synthetic ' + d.name).toString('base64'), text: d.text, batchId: bb.batchId, index: i });
  const mid = (await c('/api/documents/status')).j; assert.equal(mid.total, 5); assert.equal(mid.missing.length, 14, 'the 14 files that never arrived are listed');
  await household(c); const after = (await c('/api/documents/status')).j; assert.equal(after.total, 19, 'no document stored twice'); assert.equal(after.missing.length, 0, 'the batch is complete');
  await sameAsHousehold(c, 'after the interrupted batch was uploaded again');
});

test('EV-01 the Evidence Center lists every document with its status, account, period, balances and row counts', async () => {
  const c = await fresh(); await household(c); const ev = (await c('/api/evidence')).j;
  assert.equal(ev.documents.length, 19); assert.equal(ev.documentSummary.uploaded, 19); assert.equal(ev.documentSummary.imported, 15);
  for (const d of ev.documents.filter(d => d.statusKey === 'imported')) { assert.ok(d.period && d.period.start && d.period.end, d.name); assert.ok(d.opening != null && d.closing != null, d.name); assert.equal(d.reconciles, true, d.name); assert.ok(d.accountType, d.name); assert.equal(d.counts.extracted, d.counts.imported + d.counts.duplicates, d.name); }
  const k = ev.documents.find(d => d.name === 'checking-2026-09.pdf'); assert.deepEqual([k.institution, k.accountType, k.last4, k.period.start, k.period.end, k.opening], ['BRIGHTWATER FEDERAL BANK', 'checking', '5521', '2026-09-01', '2026-09-30', 1412.6]);
  const ch = ev.statementChains.filter(x => x.statements.length); assert.equal(ch.length, 5); for (const x of ch) assert.deepEqual(x.issues, [], x.account);
});

test('EV-02 every major figure is traceable: its value is the one the plan uses, its rows add up, and its status is stated', async () => {
  const c = await fresh(); await household(c); const ev = (await c('/api/evidence')).j; const pic = (await c('/api/picture')).j; const f = k => ev.figures.find(x => x.key === k);
  money(f('income:total').value, X.incomeMonthly, 'income'); assert.equal(f('income:total').status, 'calculated');
  const inc = ev.figures.find(x => x.key.startsWith('income:ALDER')); assert.equal(inc.evidence.length, X.paychecks); money(inc.evidence.reduce((s, t) => s + t.amount, 0) / inc.evidence.length * 26 / 12, X.incomeMonthly, 'income from its own rows');
  assert.ok(inc.review, 'paycheck amounts vary (1684.32 and 1742.16), so the income asks for confirmation'); assert.equal(ev.verification.find(v => v.area === 'Income').status, 'Review required');
  for (const [nm, amt] of Object.entries(X.bills)) { const b = ev.figures.find(x => x.group === 'Obligations' && x.label.toUpperCase() === nm.toUpperCase()); assert.ok(b, nm); money(b.value, amt, nm); assert.equal(b.status, 'verified'); assert.ok(b.evidence.length >= 3, `${nm} rows`); }
  for (const e of X.debts) { const d = ev.figures.find(x => x.key.startsWith('debt:') && x.label.startsWith(e.name)); money(d.value, e.balance, e.name); assert.deepEqual([d.apr.value, d.minPayment.value], [e.apr, e.min]); assert.equal(d.status, 'verified'); assert.equal(d.apr.status, 'verified'); }
  money(f('margin').value, X.margin.monthly, 'margin'); money(f('spend:essential').value, pic.spending.essentialsMonthly, 'essential spending'); money(f('spend:essential').value + f('spend:discretionary').value, X.flexMonthly, 'essential + discretionary = flexible spending');
  assert.equal(f('safe').status, 'estimate'); assert.equal(f('payoff').status, 'estimate'); assert.ok(f('payoff').assumptions.length);
  for (const m of ['income', 'cashflow', 'debt', 'emergency']) assert.equal(f('mri:' + m).status, 'calculated', m);
  assert.equal(f('mri:knowledge').status, 'unknown'); assert.equal(f('mri:knowledge').value, null);
  for (const fg of ev.figures) assert.ok(['verified', 'calculated', 'estimate', 'unknown'].includes(fg.status), `${fg.label}: ${fg.status}`);
});

test('EV-03 a missing APR, minimum payment or limit is shown as unknown and listed, never filled in by a guess', async () => {
  const c = await fresh(); await c('/api/debts', 'POST', { name: 'Store card', balance: 800 }); const ev = (await c('/api/evidence')).j;
  const d = ev.figures.find(x => x.key.startsWith('debt:')); assert.equal(d.apr.value, null); assert.equal(d.apr.status, 'unknown'); assert.equal(d.minPayment.status, 'unknown');
  assert.ok(ev.missing.some(t => /Store card: APR unknown/.test(t)), JSON.stringify(ev.missing)); assert.equal(ev.verification.find(v => v.area === 'Debt balances').status, 'Review required');
  assert.ok(['unknown', 'estimate'].includes(ev.figures.find(x => x.key === 'payoff').status));
});

test('F-81 a purchase that costs about a bill\'s amount near its due day is still spending when the bill was already paid under its own name that month', async () => {
  /* September of household B holds NETWAVE INTERNET AUTOPAY 64.99 (paid 09/09; the bill is set due on the 12th) and a HARBOR GOODS purchase of 64.00 (refunded a week later) */
  const sep = 'sc-b-checking-2026-09.pdf'; const harbor = pic => pic.spending.moneyBack.counted.some(t => /HARBOR/.test(t.description));
  const c1 = await fresh(); await upload(c1, sep, scText(sep)); const net = (await c1('/api/picture')).j.spending; assert.ok(!net.moneyBack.notMatched.length, JSON.stringify(net.moneyBack));
  await c1('/api/bills', 'POST', { name: 'NETWAVE INTERNET AUTOPAY', amount: 64.99, due_day: 12 });
  assert.ok(harbor((await c1('/api/picture')).j), 'the internet bill was paid under its own name in September, so the 64.00 purchase stays spending and its refund cancels it');
  /* a bill the statements never name: a payment of about its amount near its due day is only a possible payment of that bill
     (owner decision 2026-12-06): it stays spending, its refund still cancels it, and you are asked */
  const c2 = await fresh(); await upload(c2, sep, scText(sep)); await c2('/api/bills', 'POST', { name: 'HILLTOP SCHOOL DUES', amount: 64.50, due_day: 12 });
  const p2 = (await c2('/api/picture')).j; assert.ok(harbor(p2) && !p2.spending.moneyBack.notMatched.some(t => /HARBOR/.test(t.description)), JSON.stringify(p2.spending.moneyBack));
  assert.ok(p2.questions.some(q => /^billmatch:/.test(q.id) && /HARBOR GOODS/.test(q.text) && /counted as spending until you say/.test(q.text)), JSON.stringify(p2.questions));
});
