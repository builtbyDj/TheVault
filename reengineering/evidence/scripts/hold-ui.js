/* F-90 in the built app (2026-12-06): a payment that matches a bill only by amount and date is never silently the bill. The money
   picture shows "Left each month: held" with the reason and the question; answering "Yes, it is that bill" ends the hold and the
   payment leaves spending. Synthetic statement: reengineering/evidence/pdfcorpus-scenarios/sc-b-checking-2026-09.txt, where
   OAKHAVEN PROPERTY MGMT RENT 1,240.00 is paid on 09/01 and the bill is entered as "Landlord", a name the statement never uses.
   Usage: node hold-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: [] };
const check = (what, got, want = true) => res.checks.push({ what, got, want, ok: JSON.stringify(got) === JSON.stringify(want) });
const TEXT = fs.readFileSync(path.join(__dirname, '..', 'pdfcorpus-scenarios', 'sc-b-checking-2026-09.txt'), 'utf8');
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const UW = require('./upload-wait')(p, res);
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); });
  const wait = ms => p.waitForTimeout(ms); const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const go = async t => { await p.evaluate(t2 => { try { closeOverlay(); } catch (x) {} PIC = null; tab = t2; render(); }, t); await p.waitForFunction(() => typeof PIC !== 'undefined' && PIC, null, { timeout: 60000 }).catch(() => {}); await wait(600); };
  const txt = sel => p.evaluate(s => (document.querySelector(s) || {}).innerText || '', sel);
  await p.goto(TARGET); await wait(2500); await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
  await p.fill('#cn', 'Hold ' + LABEL); await p.fill('#cp', 'hold-pass-12345'); await p.fill('#cp2', 'hold-pass-12345'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
  await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); tab = 'docs'; render(); }); await wait(800);
  await p.setInputFiles('#file', [{ name: 'sc-b-checking-2026-09.txt', mimeType: 'text/plain', buffer: Buffer.from(TEXT) }]); await UW.uploadAndWait('statement', ['sc-b-checking-2026-09.txt']); await UW.fileThese('statement');
  const base = (await api('/api/picture')).spending.flexibleMonthly; res.baseline = base; check('the statement is filed (flexible spending known)', typeof base === 'number' && base > 0);
  const bill = await api('/api/bills', 'POST', { name: 'Landlord', amount: 1240, due_day: 1 }); await go('obligations');
  const pic = await api('/api/picture');
  check('the rent is not taken out of spending by amount and date alone', Math.abs(pic.spending.flexibleMonthly - base) < 0.005);
  check('"Left each month" shows held', (await txt('#picleft')).trim(), 'held');
  const card = await txt('#picture'); res.pictureText = card;
  check('the reason is shown on the picture', /match(es)? a bill only by amount and date/.test(card) && /OAKHAVEN PROPERTY MGMT RENT/.test(card) && /Landlord/.test(card));
  check('the spending line says how much may be the bill', /about \$1240\.00 a month that may be your bills' payments/.test(card));
  const q = await txt('#stillq'); check('asked under Still to answer, with both buttons', /OAKHAVEN PROPERTY MGMT RENT/.test(q) && /counted as spending until you say/.test(q) && await p.locator('#stillq .chip[role=button]').count() === 2);
  await p.locator('#picture').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `hold-${LABEL}-01-held.png`), fullPage: false });
  await p.locator('#stillq').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `hold-${LABEL}-02-question.png`), fullPage: false });
  await p.locator('#stillq .q', { hasText: 'OAKHAVEN' }).locator('.chip:has-text("Yes, it is that bill")').click(); await wait(1500); await go('obligations');
  const pic2 = await api('/api/picture');
  check('"Yes": the rent is the bill and leaves spending', Math.abs(base - pic2.spending.flexibleMonthly - 1240) < 0.005);
  check('"Yes": the bill hold is gone', pic2.integrity.issues.some(i => i.code === 'BILL_PAYMENT_UNCONFIRMED'), false);
  check('"Yes": the picture no longer gives this reason', /only by amount and date/.test(await txt('#picture')), false);
  check('"Yes": nothing left to answer about it', /OAKHAVEN/.test(await txt('#stillq')), false);
  check('bill on file unchanged', (await api('/api/state')).bills.some(x => x.id === (bill.id ?? (bill.bill || {}).id) || x.name === 'Landlord'));
  await p.locator('#picture').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `hold-${LABEL}-03-answered.png`), fullPage: false });
  res.passed = res.checks.filter(c => c.ok).length; res.failed = res.checks.filter(c => !c.ok).map(c => c.what);
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await b.close();
  console.log(`${res.passed} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests${res.failed.length ? '; FAIL ' + res.failed.join(' | ') : ''}`);
  process.exit(res.failed.length || res.errors.length || res.external.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
