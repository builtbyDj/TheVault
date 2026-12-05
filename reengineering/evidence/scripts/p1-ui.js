// Re-engineering Phase 1 in the built app (hosted URL or file:// single-file build). The 15 synthetic replica statements
// (3 checking, 3 wallet, 3 numeric-date card, 3 secured card, 3 month-name card; test/replica.js) are selected together on the
// Add-statements screen. Checks: every file identified, the upload report, one confirmation pass, the resulting accounts and
// debts, no account changed type, errors and outside requests.
// Usage: node reengineering/evidence/scripts/p1-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const R = require('../../../test/replica');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `p1-${LABEL}-${name}.png`), fullPage: true });
(async () => { const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; const S = R.caseSet();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Phase one ' + LABEL); await p.fill('#cp', 'phase1-ui-pass-1'); await p.fill('#cp2', 'phase1-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(7).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  const files = [...S.checking.map((t, i) => ['checking-' + (i + 8) + '.txt', t]), ...S.cardA.map((t, i) => ['statement-a' + i + '.txt', t]), ...S.wallet.map((t, i) => ['wallet-' + i + '.txt', t]), ...S.cardB.map((t, i) => ['statement-b' + i + '.txt', t]), ...S.cardC.map((t, i) => ['statement-c' + i + '.txt', t])];
  await go('docs'); await p.setInputFiles('#file', files.map(([name, t]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) }))); await p.click('button:has-text("Upload")');
  await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1500);
  res.checks.report = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what]), groups: UPR.plan ? UPR.plan.groups.map(g => [g.kind, g.files.length, g.suggestedName, g.existing && g.existing.confidence, (g.identifiedBy || []).join('; ')]) : [] }));
  res.checks.allIdentified = res.checks.report.lines.every(l => l[2] && l[2] !== 'unidentified'); await shot(p, '01-upload-report');
  const typesBefore = await p.evaluate(async () => (await api('/api/accounts')).j.accounts.map(a => [a.id, a.type]));
  await p.click('button:has-text("File these")'); await p.waitForTimeout(3000); res.checks.results = await p.evaluate(() => UPR.results && UPR.results.map(r => [r.name, r.status, r.found, r.reconciles])); await shot(p, '02-filed');
  res.checks.after = await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts; const d = (await api('/api/debts')).j; const ig = (await api('/api/integrity')).j; return { accounts: a.filter(x => x.active !== 0).map(x => [x.id, x.name, x.type]), debts: d.map(x => [x.name, x.balance, x.apr, x.min_payment, x.card_limit]).sort((x, y) => x[1] - y[1]), integrity: ig.level, issues: ig.issues.map(i => i.code) }; });
  res.checks.noTypeChange = typesBefore.every(([id, t]) => { const n = res.checks.after.accounts.find(x => x[0] === id); return !n || n[2] === t; });
  await go('accts', 'ACC=null'); await p.waitForTimeout(1500); await shot(p, '03-accounts');
  await go('debtX', 'DP=null'); await p.waitForTimeout(1500); await shot(p, '04-debts');
  res.checks.homeActions = await (async () => { await go('home'); await p.waitForTimeout(1200); return p.locator('#next3 .row').count(); })();
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, ...res.checks }, null, 1)); await b.close(); })();
