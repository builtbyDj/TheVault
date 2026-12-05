/* Rollback check (2026-12-05). One browser profile, one address. The folder served at that address is switched between builds
   the way a GitHub Pages rollback switches the site:
     1. new build: create a profile, file statements (checking, a card, a paystub), confirm, note the figures
     2. switch to the 630f1c7 build, reload: the same profile signs in and shows the same accounts, rows, balances and debts
     3. switch back to the new build, reload: the same again, and the Evidence Center opens
   When the first build can change passwords (Product DNA PD-03), the password is changed before switching, and every later
   sign-in uses the new one: a password changed on the new build also opens the profile on the other build.
   The page's service worker fetches from the network first, so a reload picks up whichever build is being served.
   Run with the two builds the other way round (old first) to show that a profile made on the live build opens unchanged in the new one.
   Usage: node rollback-ui.js <url> <served symlink> <first build dist> <second build dist> <out.json> */
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [URL0, LINK, NEW, OLD, OUT] = process.argv.slice(2); const EV = path.join(__dirname, '..'); let PW = 'rollback-pass-1';
const res = { errors: [], external: [], stages: {}, checks: [] }; const check = (what, got, want) => res.checks.push({ what, got, want, ok: JSON.stringify(got) === JSON.stringify(want) });
/* the test server answers 'not modified' by file date, so every file of the build being switched to is dated now */
const touch = d => { const t = new Date(); for (const f of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); if (f.isDirectory()) touch(q); else fs.utimesSync(q, t, t); } };
const serve = dir => { touch(dir); try { fs.unlinkSync(LINK); } catch (e) {} fs.symlinkSync(dir, LINK); };
(async () => {
  serve(NEW); const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 860 } }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(new URL(URL0).origin) && !/^(data|blob):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const snap = async () => { const st = await api('/api/state'); const ac = await api('/api/accounts'); const ds = await api('/api/documents/status'); const ver = await p.evaluate(() => fetch('version.json', { cache: 'no-store' }).then(r => r.json())); return { build: ver.commit, accounts: (ac.accounts || ac).map(a => [a.name, a.type, a.balance, a.txCount]).sort(), debts: (st.debts || []).map(d => [d.name, d.balance, d.apr, d.min_payment]).sort(), documents: ds.total, transactions: (ac.accounts || ac).reduce((n, a) => n + (a.txCount || 0), 0) }; };
  const signIn = async () => { await p.goto(URL0); await p.waitForTimeout(2500); const r = await p.evaluate(pw => _api('/api/login', 'POST', { name: 'Rollback check', password: pw }).then(x => { if (x.ok) afterLogin(x.j.token); return x.ok; }), PW); await p.waitForTimeout(2500); return r; };
  await p.goto(URL0); await p.waitForTimeout(2500);
  if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Rollback check'); await p.fill('#cp', PW); await p.fill('#cp2', PW); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} tab = 'docs'; render(); }); await p.waitForTimeout(1500);
  const files = ['checking-2026-10.pdf', 'checking-2026-11.pdf', 'juniper-2026-11.pdf', 'paystub-2026-11-20.pdf'];
  await p.setInputFiles('#file', files.map(n => ({ name: n, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-household', n)) })));
  await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 120000 }); await p.waitForTimeout(1500);
  for (let i = 0; i < 3 && await p.locator('button:has-text("File these")').count(); i++) { await p.click('button:has-text("File these")'); await p.waitForTimeout(4000); }
  for (let i = 0; i < 6; i++) { if (!await p.evaluate(() => !!EX)) break; await p.click('button:has-text("Confirm and save")'); await p.waitForTimeout(1500); }
  const A = await snap(); res.stages.newBuild = A;
  const pc = await p.evaluate(pw => _api('/api/password', 'POST', { current: pw, next: 'rollback-pass-changed-2' }).then(r => r.status), PW); res.passwordChanged = pc === 200; if (pc === 200) { PW = 'rollback-pass-changed-2'; await p.evaluate(async () => { await logout(); }); }
  serve(OLD); const okOld = await signIn(); const B = await snap(); res.stages.oldBuild = B; res.stages.oldBuildHome = (await p.evaluate(() => document.body.innerText)).slice(0, 300);
  serve(NEW); const okNew = await signIn(); const C = await snap(); res.stages.backToNew = C;
  await p.evaluate(() => { tab = 'evidence'; render(); }); await p.waitForTimeout(2500); const ev = fs.existsSync(path.join(NEW, 'vault-evidence.js')) ? await p.evaluate(() => !!document.querySelector('#evidence')) : true;
  check('data was created on the new build', A.documents >= 4 && A.accounts.length >= 2, true);
  const want = d => JSON.parse(fs.readFileSync(path.join(d, 'version.json'), 'utf8')).commit; check('served build switched to ' + want(OLD), B.build, want(OLD)); check('the other build signs in to the profile', okOld, true);
  check('the other build shows the same accounts, balances and rows', B.accounts, A.accounts); check('the other build shows the same debts', B.debts, A.debts); check('the other build shows the same documents', B.documents, A.documents); check('the other build shows the same transactions', B.transactions, A.transactions);
  check('served build switched back', C.build, A.build); check('new build signs in again', okNew, true); check('new build: same accounts', C.accounts, A.accounts); check('new build: same debts', C.debts, A.debts); check('new build: same documents', C.documents, A.documents);
  check('Evidence Center opens after the round trip', ev, true); if (res.passwordChanged) check('the password changed on the first build opens the profile on the other build', okOld, true); check('no page errors', res.errors.length, 0); check('no outside requests', res.external.length, 0);
  await b.close(); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); const bad = res.checks.filter(c => !c.ok);
  console.log(`${res.checks.length - bad.length} of ${res.checks.length} checks passed`); bad.forEach(c => console.log('FAIL', c.what, JSON.stringify(c.got), JSON.stringify(c.want))); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
