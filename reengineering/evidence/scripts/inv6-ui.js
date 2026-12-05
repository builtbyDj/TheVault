// INV-6: screens the real-world investigation did not exercise, opened on a confirmed replica household profile (12 synthetic
// statements, savings account added, regular payments confirmed). For each screen: it renders, no page error, no outside
// request, and the figures it shows that the picture also holds (take-home, what is left each month, months covered) match
// the picture or are held/absent - never a different number. Usage: node reengineering/evidence/scripts/inv6-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const R = require('../../../test/replica');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], screens: {} };
(async () => {
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; const S = R.household();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push({ at: res.current, msg: e.message })); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Screens ' + LABEL); await p.fill('#cp', 'inv6-ui-pass-1'); await p.fill('#cp2', 'inv6-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(5).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async t => { res.current = t; await p.evaluate(t2 => { try { closeOverlay(); } catch (x) {} tab = t2; render(); }, t); await p.waitForTimeout(2200); };
  const files = [...S.checking, ...S.wallet, ...S.cardA, ...S.cardB].map((t, i) => ({ name: 'doc-' + i + '.txt', mimeType: 'text/plain', buffer: Buffer.from(t) }));
  await go('docs'); await p.setInputFiles('#file', files); await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1000);
  if (await p.locator('button:has-text("File these")').count()) { await p.click('button:has-text("File these")'); await p.waitForTimeout(3000); }
  await p.evaluate(async () => { const rc = (await api('/api/reconcile')).j; for (const m of rc.mentioned) await api('/api/reconcile/mentioned', 'POST', { key: m.key, confirm: true }); const ob = (await api('/api/obligations')).j; await api('/api/obligations/confirm', 'POST', { confirm: ob.proposals.map(x => ({ key: x.key })) }); });
  const pic = await p.evaluate(async () => (await api('/api/picture')).j); const fmt = n => n == null ? null : '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  res.picture = { income: pic.income.monthly, left: pic.margin.monthly, months: pic.monthsCovered };
  const SCREENS = ['spend', 'architect', 'lifecal', 'memory', 'journal', 'review', 'me', 'ripple', 'challenges', 'forecast', 'progress', 'roadmap', 'sim', 'dashboard'];
  for (const t of SCREENS) { const before = res.errors.length; await go(t); const text = await p.evaluate(() => document.body.innerText);
    // money figures on the screen that are close to the picture's but not equal would be a conflicting calculation
    const nums = [...text.matchAll(/\$([\d,]+\.\d\d)/g)].map(m => Number(m[1].replace(/,/g, '')));
    const nearIncome = nums.filter(n => Math.abs(n - pic.income.monthly) / pic.income.monthly < 0.12 && Math.abs(n - pic.income.monthly) > 0.011);
    res.screens[t] = { rendered: text.length > 200, errors: res.errors.length - before, showsIncome: text.includes(fmt(pic.income.monthly)), showsLeft: pic.margin.monthly != null && text.includes(fmt(pic.margin.monthly)), nearButNotIncome: [...new Set(nearIncome)], context: [...new Set(nearIncome)].map(v => { const k = text.indexOf('$' + v.toLocaleString('en-US', { minimumFractionDigits: 2 })); return text.slice(Math.max(0, k - 120), k + 30).replace(/\s+/g, ' '); }) };
    await p.screenshot({ path: path.join(SHOTS, `inv6-${LABEL}-${t}.png`), fullPage: false }); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, picture: res.picture, screens: res.screens })); await b.close();
})();
