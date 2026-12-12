/* Phase A gate in the built app (system corrective plan, 2026-12): with cards waiting to be filed and payments to lenders that
   match no debt on file, the money picture, the What if screen and the Evidence Center show "held" or "unknown" with a reason,
   never a number or $0. Synthetic customer: test/system/customers.js p2pCardsWaiting (checking statements only are uploaded and
   filed; the four card statements are uploaded and left waiting).
   Usage: node phase-a-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: [] };
const check = (what, got, want = true) => res.checks.push({ what, got, want, ok: JSON.stringify(got) === JSON.stringify(want) });
const C = require(path.join(__dirname, '..', '..', '..', 'test', 'system', 'customers.js'));
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const UW = require('./upload-wait')(p, res);
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); });
  const wait = ms => p.waitForTimeout(ms); const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const go = async t => { await p.evaluate(t2 => { try { closeOverlay(); } catch (x) {} PIC = null; XD = null; tab = t2; render(); }, t); await wait(1500); };
  const txt = sel => p.evaluate(s => (document.querySelector(s) || {}).innerText || '', sel);
  await p.goto(TARGET); await wait(2500); await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
  await p.fill('#cn', 'Phase A ' + LABEL); await p.fill('#cp', 'phase-a-pass-12345'); await p.fill('#cp2', 'phase-a-pass-12345'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
  await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); tab = 'docs'; render(); }); await wait(800);
  const cust = C.p2pCardsWaiting(); const files = cust.docs.map(d => ({ name: d.name.replace(/\.pdf$/, '.txt'), mimeType: 'text/plain', buffer: Buffer.from(d.text) }));
  await p.setInputFiles('#file', files); await UW.uploadAndWait('statements', files.map(f => f.name));
  const pic = await api('/api/picture'); res.debtState = pic.debtState;
  check('the cards and lender payments are recognised as debts not on file', pic.debtState && pic.debtState.complete, false);
  check('debt minimums are unknown, not $0', pic.obligations.debtMinimums, null);
  check('no margin number while held or unknown', [pic.margin.monthly, pic.margin.low, pic.margin.high], [null, null, null]);
  await go('obligations'); const card = await txt('#picture'); res.pictureText = card.slice(0, 1500);
  check('"Left each month" is not shown as a number', /Left each month[\s\S]{0,40}\$\d/.test(card), false);
  await p.locator('#picture').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(SHOTS, `phase-a-${LABEL}-01-picture.png`) });
  await go('future'); await p.waitForFunction(() => typeof XD !== 'undefined' && XD, null, { timeout: 60000 }).catch(() => {}); await wait(1200);
  const body = await p.evaluate(() => document.body.innerText); const wi = (body.match(/What if…\? \(live\)[\s\S]{0,400}/) || [''])[0]; res.whatIf = wi;
  check('What if says held with the reason, never "$0.00/month available"', /held/i.test(wi) && !/\$0\.00<\/b>\/month|\$0\.00\/month available/.test(wi), true);
  check('Future does not conclude "No monthly surplus... closing the gap"', /No monthly surplus to allocate/.test(body), false);
  await p.locator('text=What if…? (live)').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(SHOTS, `phase-a-${LABEL}-02-whatif.png`) });
  const ev = await api('/api/evidence'); const mg = ev.figures.find(f => f.key === 'margin'); check('Evidence Center margin: no number, plain reason', [mg.value, /[A-Z]{4,}_[A-Z]{4,}/.test(mg.source)], [null, false]);
  res.passed = res.checks.filter(c => c.ok).length; res.failed = res.checks.filter(c => !c.ok).map(c => c.what);
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await b.close();
  console.log(`${res.passed} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests${res.failed.length ? '; FAIL ' + res.failed.join(' | ') : ''}`);
  process.exit(res.failed.length || res.errors.length || res.external.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
