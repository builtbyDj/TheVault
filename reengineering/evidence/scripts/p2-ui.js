// Re-engineering Phase 2 in the built app (hosted URL or file:// single-file build). The 12 synthetic household statements
// (test/replica.js household(): 3 checking, 3 wallet, 3 numeric-date card, 3 month-name card) are selected together on the
// Add-statements screen and filed in the one confirmation pass; then the money picture: the savings account seen only in
// transfers is added, the regular payments are confirmed, and the figures are compared with the hand-computed baseline
// (test/replica-hand.js). Also: Payday's pay schedule from the deposits, one MRI, errors and outside requests.
// Usage: node reengineering/evidence/scripts/p2-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const R = require('../../../test/replica'); const { HAND } = require('../../../test/replica-hand');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `p2-${LABEL}-${name}.png`), fullPage: true });
(async () => {
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; const S = R.household();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Phase two ' + LABEL); await p.fill('#cp', 'phase2-ui-pass-1'); await p.fill('#cp2', 'phase2-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(11).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  const files = [...S.checking.map((t, i) => ['checking-' + i + '.txt', t]), ...S.wallet.map((t, i) => ['wallet-' + i + '.txt', t]), ...S.cardA.map((t, i) => ['card-a-' + i + '.txt', t]), ...S.cardB.map((t, i) => ['card-b-' + i + '.txt', t])];
  await go('docs'); await p.setInputFiles('#file', files.map(([name, t]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) }))); await p.click('button:has-text("Upload")');
  await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1200);
  if (await p.locator('button:has-text("File these")').count()) { await p.click('button:has-text("File these")'); await p.waitForTimeout(3000); }
  res.checks.filed = await p.evaluate(() => UPR.results ? UPR.results.map(r => [r.status, r.reconciles]) : UPR.lines.map(l => [l.status]));
  // the money picture before confirming: held, with the proposals and the mentioned savings account
  await p.click('#topicture'); await p.waitForSelector('#picture', { timeout: 20000 }); await p.waitForTimeout(800); await shot(p, '01-picture-held');
  res.checks.before = await p.evaluate(() => ({ left: document.getElementById('picleft').textContent, proposals: PIC.obligations.proposals.map(x => [x.name, x.kind, x.amount]), mentioned: PIC.transfers.mentioned.map(m => m.key), held: PIC.margin.held }));
  await p.click('#mentioned a.chip'); await p.waitForTimeout(1800); await p.waitForSelector('#oblreview'); await p.click('#oblreview button:has-text("Confirm these")'); await p.waitForTimeout(2200);
  await p.waitForSelector('#picture'); await shot(p, '02-picture-confirmed');
  res.checks.after = await p.evaluate(() => ({ left: document.getElementById('picleft').textContent, income: PIC.income.monthly, next: PIC.income.nextPayday, weekday: PIC.income.weekday, billsMonthly: PIC.obligations.billsMonthly, minimums: PIC.obligations.debtMinimums, flex: PIC.spending.flexibleMonthly, flexByMonth: PIC.spending.flexByMonth, margin: PIC.margin, months: PIC.monthsCovered, accounts: PIC.accounts.map(a => [a.name, a.type]) }));
  const A = res.checks.after; const r2 = n => Math.round(n * 100) / 100;
  res.checks.matchesHand = { income: A.income === HAND.incomeMonthly, bills: A.billsMonthly === r2(HAND.obligations.rent + HAND.obligations.power + HAND.obligations.phone + HAND.obligations.insurance), minimums: A.minimums === r2(HAND.minimums.northwind + HAND.minimums.lumen + HAND.obligations.car), flex: A.flex === HAND.flexMonthly, margin: A.margin.monthly === HAND.margin && A.margin.low === HAND.marginLow && A.margin.high === HAND.marginHigh, months: A.months.length === 3, friday: new Date(A.next + 'T00:00:00Z').getUTCDay() === 5 };
  // Payday reads the schedule from the deposits; one MRI on Financial DNA and the game screen
  await go('payday', 'PD=null'); await p.waitForTimeout(1800); await shot(p, '03-payday');
  res.checks.payday = await p.evaluate(async () => { const r = (await api('/api/payday')).j; return { payFrom: r.payFrom ? r.payFrom.keys : null, first: r.plans[0] ? [r.plans[0].payDate, r.plans[0].income, r.plans[0].status] : null }; });
  res.checks.mri = await p.evaluate(async () => { const d = (await api('/api/dna')).j, g = (await api('/api/game')).j; return { same: JSON.stringify(d.mri.scores.map(s => s.score)) === JSON.stringify(g.mri.scores.map(s => s.score)), dna: d.mri.scores.map(s => [s.key, s.score]), months: d.monthsCovered, overall: [d.mri.overall, g.mri.overall] }; });
  await go('home'); await p.waitForTimeout(1500); await shot(p, '04-home');
  res.checks.state = await p.evaluate(async () => { const s = (await api('/api/state')).j; return { flowRemaining: s.flow ? s.flow.remaining : null }; }); res.checks.matchesHand.flow = res.checks.state.flowRemaining === HAND.margin;
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, matchesHand: res.checks.matchesHand, payday: res.checks.payday, mriSame: res.checks.mri.same, months: res.checks.mri.months, before: res.checks.before.held, filed: res.checks.filed.length }, null, 1)); await b.close();
})();
