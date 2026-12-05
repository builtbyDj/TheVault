/* F-85 in the built app (2026-12-05): a bill whose name shares a word with a shop is asked about on the "Regular payments"
   screen instead of being guessed; the answer is given with the mouse or the keyboard, is kept, and changes spending only when it
   should. Synthetic statement: reengineering/evidence/pdfcorpus-scenarios/sc-b-checking-2026-09.txt.
   Usage: node bill-match-ui.js <url-or-file> <shots dir> <out.json> <label> */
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
  const flex = async () => (await api('/api/picture')).spending.flexibleMonthly; const stillq = () => p.evaluate(() => (document.querySelector('#stillq') || {}).innerText || '');
  await p.goto(TARGET); await wait(2500); await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
  await p.fill('#cn', 'Bills ' + LABEL); await p.fill('#cp', 'bills-pass-1234'); await p.fill('#cp2', 'bills-pass-1234'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
  await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); tab = 'docs'; render(); }); await wait(800);
  await p.setInputFiles('#file', [{ name: 'sc-b-checking-2026-09.txt', mimeType: 'text/plain', buffer: Buffer.from(TEXT) }]); await UW.uploadAndWait('statement', ['sc-b-checking-2026-09.txt']); await UW.fileThese('statement');
  const base = await flex(); res.baseline = base; check('the statement is filed (flexible spending known)', typeof base === 'number' && base > 0);
  /* 1. a bill sharing one word with the grocery store: asked, not guessed */
  await api('/api/bills', 'POST', { name: 'Market Street Parking', amount: 45, due_day: 1 }); await go('obligations');
  let q = await stillq(); check('asked: "Is GREENLEAF MARKET ... your Market Street Parking bill?"', /GREENLEAF MARKET/.test(q) && /Market Street Parking/.test(q));
  check('spending unchanged until answered', await flex(), base);
  check('the question is in the Evidence Center under figures to confirm', (await api('/api/evidence')).confirm.some(t => /GREENLEAF MARKET/.test(t) && /Market Street Parking/.test(t)));
  check('two answers offered as keyboard-reachable buttons', await p.locator('#stillq .chip[role=button][tabindex="0"]').count(), 2);
  await p.locator('#stillq').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `billmatch-${LABEL}-01-question.png`), fullPage: false });
  /* answered with the keyboard: Tab to "No, it is not", Enter */
  await p.locator('#stillq .chip:has-text("No, it is not")').focus(); await p.keyboard.press('Enter'); await wait(1500);
  check('keyboard "No": the question is gone', /GREENLEAF/.test(await stillq()), false); check('keyboard "No": spending unchanged', await flex(), base);
  const links1 = JSON.parse((await api('/api/state')).profile.bill_links.value); check('the answer is kept', Object.values(links1).some(l => (l.no || []).includes('greenleaf market')), true);
  /* 2. two shops both called Depot: neither counted; "Yes" with the mouse for one of them */
  await api('/api/bills', 'POST', { name: 'Depot', amount: 60, due_day: 10 }); await go('obligations'); q = await stillq();
  check('two payees both match "Depot": both asked, neither counted', [/HOMEWARE DEPOT/.test(q), /OFFICE DEPOT/.test(q), /More than one payee/.test(q), await flex() === base], [true, true, true, true]);
  await p.locator('#stillq .q', { hasText: 'HOMEWARE DEPOT' }).locator('.chip:has-text("Yes, it is that bill")').click(); await wait(1500);
  const f2 = await flex(); check('mouse "Yes" for HOMEWARE DEPOT: its 37.49 now counts as the bill', Math.abs(base - f2 - 37.49) < 0.005); check('and nothing more is asked about Depot', /DEPOT/.test(await stillq()), false);
  await p.screenshot({ path: path.join(SHOTS, `billmatch-${LABEL}-02-answered.png`), fullPage: false });
  /* 3. after reloading and signing in again, both answers still hold */
  await p.reload(); await wait(2500);
  const st = await p.evaluate(async nm => { const r = await _api('/api/login', 'POST', { name: nm, password: 'bills-pass-1234' }); if (r.ok) afterLogin(r.j.token); return r.status; }, 'Bills ' + LABEL); await wait(2500); await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); });
  check('signed in again', st, 200); check('after signing in again: spending is the same', Math.abs((await flex()) - f2) < 0.005); await go('obligations'); check('after signing in again: nothing is asked again', /GREENLEAF|DEPOT/.test(await stillq()), false);
  res.passed = res.checks.filter(c => c.ok).length; res.failed = res.checks.filter(c => !c.ok).map(c => c.what);
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await b.close();
  console.log(`${res.passed} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests${res.failed.length ? '; FAIL ' + res.failed.join(' | ') : ''}`);
  process.exit(res.failed.length || res.errors.length || res.external.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
