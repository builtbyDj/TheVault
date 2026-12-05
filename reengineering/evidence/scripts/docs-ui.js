// F-62 in the built app: documents waiting for an account survive closing the upload report, and can be read again (PDF included).
// Synthetic replica statements only; the PDF is rendered here from a replica statement's text.
// Usage: node reengineering/evidence/scripts/docs-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const R = require('../../../test/replica');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `docs-${LABEL}-${name}.png`), fullPage: true });
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const S = R.household();
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  // a PDF made from a synthetic checking statement, laid out in a fixed-width font like a printed statement
  const pp = await b.newPage(); await pp.setContent(`<pre style="font:9px monospace">${S.checking[0].replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`); const pdf = await pp.pdf({ format: 'Letter' }); await pp.close();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Docs ' + LABEL); await p.fill('#cp', 'docs-ui-pass-1'); await p.fill('#cp2', 'docs-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  // 1. upload: a wallet statement (takes the starting account), the checking statement as a PDF, and a card statement
  await go('docs'); await p.setInputFiles('#file', [{ name: 'wallet-0.txt', mimeType: 'text/plain', buffer: Buffer.from(S.wallet[0]) }, { name: 'checking-0.pdf', mimeType: 'application/pdf', buffer: pdf }, { name: 'card-a-0.txt', mimeType: 'text/plain', buffer: Buffer.from(S.cardA[0]) }]);
  await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1200);
  res.checks.firstReport = await p.evaluate(() => UPR.lines.map(l => [l.name, l.status])); await shot(p, '01-report');
  // 2. the report is closed without filing (as happened in the real-world test): everything held only on the screen is gone
  await p.evaluate(() => { UPR = null; EXQ = []; EX = null; DST = null; JNY = null; }); await go('home'); await go('journey', 'JNY=null'); await p.waitForTimeout(800);
  res.checks.stepAfterClose = await p.evaluate(() => { const s = JNY.steps.find(x => x.key === 'upload'); return { done: s.done, detail: s.detail }; });
  await go('docs', 'DST=null'); await p.waitForTimeout(1500); await p.waitForSelector('#docstatus');
  res.checks.statusCard = await p.evaluate(() => ({ text: document.querySelector('#docstatus').textContent.slice(0, 160), unread: DST.unread, docs: DST.docs.map(d => [d.name, d.status, d.read]) })); await p.locator('#docstatus').scrollIntoViewIfNeeded(); await shot(p, '02-documents-after-close');
  // 3. read the unread ones again (the PDF is read from its stored original, here in the browser), then file them in one pass
  await p.click('#docstatus button:has-text("Read the")'); await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1500);
  res.checks.reReport = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what]), groups: UPR.plan ? UPR.plan.groups.length : 0 })); await shot(p, '03-read-again');
  if (await p.locator('button:has-text("File these")').count()) { await p.click('button:has-text("File these")'); await p.waitForTimeout(3000); }
  await go('docs', 'DST=null'); await p.waitForTimeout(1500); res.checks.after = await p.evaluate(() => ({ unread: DST.unread, docs: DST.docs.map(d => [d.name, d.status, d.rows, d.account]) })); await p.locator('#docstatus').scrollIntoViewIfNeeded(); await shot(p, '04-all-read');
  await go('journey', 'JNY=null'); await p.waitForTimeout(800); res.checks.stepAfter = await p.evaluate(() => { const s = JNY.steps.find(x => x.key === 'upload'); return { done: s.done, detail: s.detail }; });
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 2)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
