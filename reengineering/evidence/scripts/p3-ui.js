// Re-engineering Phase 3 in the built app (hosted URL or file:// single-file build): the first look from an empty Vault.
// Home's start card -> the seven-step journey -> all documents at once (12 synthetic household statements plus 2 synthetic
// paystubs, whose read values must BOTH be offered for review - INV-1) -> one confirmation pass -> the money picture ->
// what needs attention first -> patterns -> the plan by paycheck. Synthetic replica documents only (test/replica.js).
// Usage: node reengineering/evidence/scripts/p3-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const R = require('../../../test/replica');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `p3-${LABEL}-${name}.png`), fullPage: true });
(async () => {
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; const S = R.household();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Phase three ' + LABEL); await p.fill('#cp', 'phase3-ui-pass-1'); await p.fill('#cp2', 'phase3-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(3).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  // 1. Home for someone with nothing yet: the start card; Start opens the first look
  await go('home'); await p.waitForTimeout(1500); res.checks.startCard = await p.locator('text=Let\'s understand your money').count(); await shot(p, '01-home-start');
  await p.click('button:has-text("Start")'); await p.waitForSelector('#journey', { timeout: 20000 }); await p.waitForTimeout(600);
  res.checks.journeyStart = await p.evaluate(() => ({ done: JNY.doneCount, next: JNY.next, steps: JNY.steps.map(s => s.label) })); await shot(p, '02-journey-start');
  // 2. all documents at once, including two paystubs
  const stub = (pd, net) => `Earnings Statement\nExample Services Co\nPay Period: 11/01/2026 - 11/14/2026\nPay Date: ${pd}\nGross Pay $2,100.00\nNet Pay $${net}\nYTD Gross $42,000.00\n`;
  const files = [...S.checking.map((t, i) => ['checking-' + i + '.txt', t]), ...S.wallet.map((t, i) => ['wallet-' + i + '.txt', t]), ...S.cardA.map((t, i) => ['card-a-' + i + '.txt', t]), ...S.cardB.map((t, i) => ['card-b-' + i + '.txt', t]), ['paystub-1113.txt', stub('11/13/2026', '1,750.50')], ['paystub-1127.txt', stub('11/27/2026', '1,750.50')]];
  await p.evaluate(() => { JNY = null; }); await go('docs'); await p.setInputFiles('#file', files.map(([name, t]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) }))); await p.click('button:has-text("Upload")');
  await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1200);
  res.checks.report = await p.evaluate(() => UPR.lines.map(l => [l.name, l.status])); res.checks.queue = await p.evaluate(() => EXQ.map(e => e._file));
  if (await p.locator('button:has-text("File these")').count()) { await p.click('button:has-text("File these")'); await p.waitForTimeout(3000); }
  await go('docs'); await p.waitForTimeout(800); res.checks.queueShown = await p.locator('#exqueue').count() ? await p.locator('#exqueue').textContent() : null; await shot(p, '03-review-queue');
  if (res.checks.queueShown) { await p.click('button:has-text("Confirm and save")'); await p.waitForTimeout(1500); await go('docs'); await p.waitForTimeout(600); res.checks.queueSecond = await p.locator('#exqueue').count() ? await p.locator('#exqueue').textContent() : null; await p.evaluate(() => exNext()); await p.waitForTimeout(500); }
  // 3. the first look after filing: confirm what the statements show in one pass
  await go('journey', 'JNY=null'); await p.waitForSelector('#journey'); await p.waitForTimeout(800); res.checks.afterUpload = await p.evaluate(() => ({ done: JNY.doneCount, next: JNY.next, priorities: JNY.priorities.map(x => x.title) })); await shot(p, '04-journey-after-upload');
  await go('obligations', 'PIC=null'); await p.waitForSelector('#picture'); await p.waitForTimeout(800); if (await p.locator('#mentioned a.chip').count()) { await p.click('#mentioned a.chip'); await p.waitForTimeout(1800); }
  await p.waitForSelector('#oblreview'); await p.click('#oblreview button:has-text("Confirm these")'); await p.waitForTimeout(2200);
  await go('journey', 'JNY=null'); await p.waitForSelector('#journey'); await p.waitForTimeout(1000);
  res.checks.final = await p.evaluate(() => ({ done: JNY.doneCount, of: JNY.steps.length, next: JNY.next, steps: JNY.steps.map(s => [s.key, s.done]), priorities: JNY.priorities.map(x => [x.rank, x.title]), patterns: JNY.patterns.map(b => [b.key, b.status, b.pattern || null]) }));
  await shot(p, '05-journey-confirmed');
  await go('payday', 'PD=null'); await p.waitForTimeout(1800); await shot(p, '06-plan-by-paycheck'); res.checks.payday = await p.evaluate(async () => { const r = (await api('/api/payday')).j; return { payFrom: r.payFrom ? r.payFrom.keys : null, first: r.plans[0] ? [r.plans[0].payDate, r.plans[0].income, r.plans[0].status] : null }; });
  await go('home'); await p.waitForTimeout(1800); res.checks.homeCard = await p.locator('#jhome').count(); await shot(p, '07-home');
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, startCard: res.checks.startCard, journeyStart: res.checks.journeyStart.done, queue: res.checks.queue, queueShown: res.checks.queueShown, queueSecond: res.checks.queueSecond, afterUpload: res.checks.afterUpload, final: res.checks.final, payday: res.checks.payday, homeCard: res.checks.homeCard }, null, 1)); await b.close();
})();
