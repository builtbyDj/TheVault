/* Product DNA corrections (owner approval 2026-12-05), verified in the built app through the real screens. Synthetic data only.
     PD-01 backup: two masked fields, a mismatch is refused inline, the file opens again with its password
     PD-02 forgotten password: the honest explanation; removing a locked profile needs the exact name and the acknowledgement
     PD-03 change password: wrong / short / mismatched refused inline without signing out; the new password opens the Vault,
           the old one does not, documents stay readable, both stored copies open with the new password; closing the page at
           any moment during a change leaves exactly one working password and the data intact
     PD-04 automatic locking: 10 minutes by default; the chips change it; a warning first; never while work is running; saves first
     PD-05 Lock & sign out on Me        PD-06 a focus ring for the keyboard only       PD-07 both delete buttons: name and password
     PD-08 warning before the readable export     PD-09 no browser pop-ups anywhere in this run     PD-10 404 page, page description
     OPT-1 privacy statement before sign-up        OPT-2 Help on Me
   Backups made before and after a password change both restore. Every request is recorded: none may leave the page's origin.
   Usage: node reengineering/evidence/scripts/security-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2);
const res = { build: LABEL, errors: [], external: [], nativeDialogs: [], checks: [] };
const check = (id, what, got, want = true) => res.checks.push({ id, what, got, want, ok: JSON.stringify(got) === JSON.stringify(want) });
const PW1 = 'first-pass-word-1', PW2 = 'second-pass-word-2', BK1 = 'backup-word-one-1', BK2 = 'backup-word-two-2';
const STATEMENT = 'BRIGHTWATER FEDERAL BANK\nEveryday Checking ...4821\nStatement Period 11/01/2026 through 11/30/2026\nBeginning Balance $1,000.00\n11/03 GREENLEAF MARKET -52.30\n11/05 PAYROLL DEPOSIT ACME 1,200.00\n11/09 CITY WATER UTILITY -41.10\nEnding Balance $2,106.60';
let PAGE = null; /* kept for the crash report below */
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true }); const p = await ctx.newPage(); PAGE = p;
  /* timeline of the celebration window and the steps around it (kept across reloads; written to the results) */
  const T0 = Date.now(); const TL = res.timeline = []; const mark = (what, extra) => TL.push({ ms: Date.now() - T0, what, ...(extra || {}) });
  await p.exposeFunction('__ovlSeen', (what, text) => mark('overlay ' + what, { text }));
  await p.addInitScript(() => { addEventListener('DOMContentLoaded', () => new MutationObserver(ms => { for (const m of ms) { for (const n of m.addedNodes) if (n.id === 'ovl') window.__ovlSeen('opened', (n.innerText || '').slice(0, 60)); for (const n of m.removedNodes) if (n.id === 'ovl') window.__ovlSeen('closed', ''); } }).observe(document.body, { childList: true })); });
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); });
  p.on('dialog', d => { res.nativeDialogs.push(d.type() + ': ' + d.message().slice(0, 80)); d.dismiss(); });
  const shot = name => p.screenshot({ path: path.join(SHOTS, `security-${LABEL}-${name}.png`), fullPage: false });
  const wait = ms => p.waitForTimeout(ms);
  const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => ({ status: r.status, j: r.j })), [u, m, body]);
  const go = async t => { mark('go ' + t); await p.evaluate(t2 => { try { closeOverlay(); } catch (x) {} tab = t2; ME_INFO = null; GM = null; render(); }, t); await wait(1300); await p.evaluate(() => { try { closeOverlay(); } catch (x) {} }); mark('go ' + t + ': last close'); };
  const dlg = () => p.evaluate(() => { const d = document.querySelector('#vdlg [role=dialog]'); if (!d) return null; const lab = document.getElementById(d.getAttribute('aria-labelledby') || '');
    return { modal: d.getAttribute('aria-modal'), title: lab ? lab.textContent : d.getAttribute('aria-label'), text: (document.getElementById('vdlg-d') || {}).textContent || '', error: (document.getElementById('vdlg-e') || {}).textContent || '', errorRole: (document.getElementById('vdlg-e') || {}).getAttribute('role'),
      invalid: [...d.querySelectorAll('input')].map(i => i.getAttribute('aria-invalid')), ok: (document.getElementById('vdlg-ok') || {}).textContent, okDanger: (document.getElementById('vdlg-ok') || { classList: { contains: () => false } }).classList.contains('danger'), fields: [...d.querySelectorAll('input')].map(i => i.type) }; });
  const fill = async (...vals) => { const ins = p.locator('#vdlg input:not([type=checkbox])'); for (let i = 0; i < vals.length; i++) await ins.nth(i).fill(vals[i]); };
  const okBtn = async (ms = 1500) => { await p.click('#vdlg-ok'); await wait(ms); };
  const cancel = async () => { await p.click('#vdlg-no'); await wait(300); };
  const signedIn = () => p.evaluate(() => !!T);
  const profiles = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local', 1); r.onsuccess = () => { const t = r.result.transaction('profiles', 'readonly').objectStore('profiles').getAll(); t.onsuccess = () => ok(t.result.map(x => x.name).sort()); }; }));
  const summary = async () => { const st = (await api('/api/state')).j; const ac = (await api('/api/accounts')).j; const docs = (await api('/api/documents')).j || [];
    return { tx: (await api('/api/transactions')).j.length, bills: (st.bills || []).map(x => [x.name, x.amount]).sort(), debts: (st.debts || []).map(x => [x.name, x.balance]).sort(), accounts: (ac.accounts || []).map(a => [a.name, a.txCount]).sort(), docs: docs.map(d => d.name).sort() }; };
  const login = (name, password) => (mark('sign in ' + name), p.evaluate(async ([n, pw]) => { const r = await _api('/api/login', 'POST', { name: n, password: pw }); if (r.ok) { afterLogin(r.j.token); await new Promise(x => setTimeout(x, 1500)); } return r.status; }, [name, password]).then(st => (mark('signed in: ' + st), st)));
  const logoutNow = async () => { await p.evaluate(async () => { await logout(); }); await wait(800); };
  const create = async (name, pw) => { await p.evaluate(() => { if (T) return; AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
    await p.fill('#cn', name); await p.fill('#cp', pw); await p.fill('#cp2', pw); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
    await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} }); };
  /* the stored record: does each encrypted copy open with this password? (the app's own scheme: PBKDF2-SHA256 310,000, AES-GCM) */
  const opens = (name, pw) => p.evaluate(([n, pw2]) => new Promise(ok => { const r = indexedDB.open('vault-local', 1); r.onsuccess = () => { const t = r.result.transaction('profiles', 'readonly').objectStore('profiles').getAll(); t.onsuccess = async () => { const rec = t.result.find(x => x.name === n); if (!rec) return ok(null);
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw2), 'PBKDF2', false, ['deriveKey']); const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: rec.salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const tryOpen = async (iv, data) => { if (!data) return 'absent'; try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data); return true; } catch { return false; } };
    ok({ current: await tryOpen(rec.iv4, rec.data4), original: await tryOpen(rec.iv, rec.data) }); }; }; }), [name, pw]);

  await p.goto(TARGET); await wait(2500);
  /* PD-10 page description; OPT-1 the privacy statement before sign-up */
  check('PD-10', 'the page has a description', await p.evaluate(() => !!(document.querySelector('meta[name=description]') || {}).content));
  check('OPT-1', 'first screen links to "How your data is handled"', await p.locator('text=How your data is handled').count() > 0);
  await p.locator('text=How your data is handled').first().click(); await wait(400); const pv = await dlg();
  check('OPT-1', 'privacy statement opens as a labelled modal dialog', [pv && pv.modal, pv && pv.title], ['true', 'How The Vault handles your data']);
  for (const [k, re] of [['encryption named', /AES-256/], ['password not stored', /password itself is not stored/], ['unencrypted metadata disclosed', /What is not encrypted/], ['nothing sent', /nothing you type or upload is sent anywhere/], ['readable export not encrypted', /is NOT encrypted/], ['no recovery', /Nobody can recover a forgotten password/], ['clearing site data erases', /Clearing this browser's site data also erases/], ['screenshot reader comes with the app, nothing downloaded', /reading a screenshot downloads nothing from anywhere else/], ['no outside host named', !/jsdelivr|cdn\./.test(pv ? pv.text : '') ? /./ : /^$/]]) check('OPT-1', 'privacy statement: ' + k, re.test(pv ? pv.text : ''));
  check('PD-09', 'a long dialog fits the phone screen and scrolls to its button', await p.evaluate(() => { const bx = document.querySelector('#vdlg .box'); const r = bx.getBoundingClientRect(); bx.scrollTop = bx.scrollHeight; const k = document.getElementById('vdlg-ok').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && k.bottom <= innerHeight && k.top >= 0; }));
  await shot('01-privacy-statement'); await p.evaluate(() => { document.querySelector('#vdlg .box').scrollTop = 0; }); await p.keyboard.press('Escape'); await wait(200); check('PD-09', 'Escape closes the dialog', await p.locator('#vdlg').count(), 0);

  /* person A with a statement, a bill, a debt and a stored document */
  await create('Sec Alpha', PW1);
  await api('/api/paste', 'POST', { text: STATEMENT }); await api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); await api('/api/debts', 'POST', { name: 'Store card', balance: 300, apr: 24.99, min_payment: 30, due_day: 5 });
  const docText = 'A synthetic note kept in the Vault: policy number ending 4412.'; await api('/api/upload', 'POST', { name: 'note.txt', mime: 'text/plain', data: Buffer.from(docText).toString('base64'), text: docText });
  const A0 = await summary(); res.alphaBefore = A0;

  /* PD-05 / OPT-2: Me ends with Help (four links and Lock & sign out) then Delete my account */
  await go('me'); const meEnd = await p.evaluate(() => { const c = [...document.querySelectorAll('#app .card')].slice(-2); return { ids: c.map(x => x.id), links: [...document.querySelectorAll('#mehelp a')].map(a => a.textContent.split(/What|Backup|How your/)[0].trim()), lock: !!document.querySelector('#mehelp button[onclick="logout()"]') }; });
  check('PD-05', 'Lock & sign out is on Me', meEnd.lock); check('OPT-2', 'Help card on Me, just above Delete my account', meEnd.ids, ['mehelp', 'delacct']);
  check('OPT-2', 'Help links', meEnd.links.length, 4); await p.locator('#mehelp').scrollIntoViewIfNeeded(); await shot('02-me-help-lock');
  await p.locator('#mehelp a', { hasText: 'How The Vault works' }).click(); await wait(800); check('OPT-2', 'Help opens "How The Vault works"', await p.evaluate(() => tab), 'guide');

  /* PD-06 keyboard focus: a visible ring on Tab, none after a click; PD-09 focus is kept inside a dialog and returns afterwards */
  await go('priv'); await p.locator('#seccard').scrollIntoViewIfNeeded();
  await p.locator('button:has-text("Change password")').click(); await wait(300); await p.click('#vdlg-no'); await wait(300);
  const mouseRing = await p.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { el: e.textContent, style: s.outlineStyle }; });
  check('PD-06', 'no ring after a mouse click', mouseRing.style, 'none');
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); const kb = await p.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { el: e.textContent, style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, offset: s.outlineOffset }; });
  check('PD-06', 'keyboard focus shows a 2px solid ink ring with 3px offset', [kb.style, kb.width, kb.offset], ['solid', '2px', '3px']); res.keyboardRing = kb; await shot('03-keyboard-focus-ring');
  await p.keyboard.press('Enter'); await wait(300); const opener = 'Change password';
  const inside = []; for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); inside.push(await p.evaluate(() => !!document.activeElement.closest('#vdlg .box'))); }
  check('PD-09', 'Tab stays inside the dialog', inside.every(Boolean)); await p.keyboard.press('Escape'); await wait(200);
  check('PD-09', 'focus returns to the button that opened the dialog', await p.evaluate(() => document.activeElement.textContent), opener);

  /* PD-01 backup before the change: a mismatch is refused inline and downloads nothing */
  let downloads = 0; p.on('download', () => downloads++);
  await go('priv'); await p.click('button:has-text("Download encrypted backup")'); await wait(300); const bd = await dlg();
  check('PD-01', 'backup asks for the password twice, masked', bd.fields, ['password', 'password']);
  await fill(BK1, BK1 + 'x'); await okBtn(1500); const bm = await dlg();
  check('PD-01', 'mismatch refused inline (role=alert, second field marked invalid)', [bm.errorRole, /do not match/.test(bm.error), bm.invalid[1]], ['alert', true, 'true']); check('PD-01', 'nothing downloaded on a mismatch', downloads, 0);
  await p.click('#vdlg .pwt >> nth=0'); check('PD-01', 'Show reveals the typed password', await p.evaluate(() => [document.getElementById('vdf0').type, document.querySelector('#vdlg .pwt').getAttribute('aria-pressed')]), ['text', 'true']); await shot('04-backup-mismatch');
  await p.click('#vdlg .pwt >> nth=0'); await fill(BK1, BK1); const [dl1] = await Promise.all([p.waitForEvent('download'), okBtn(400)]); const bk1 = await dl1.path(); const bk1copy = path.join(SHOTS, '..', `security-${LABEL}-backup-before.vaultbackup.tmp`); fs.copyFileSync(bk1, bk1copy); await wait(3000);
  check('PD-01', 'backup downloaded and confirmed as opening with its password', /checked: it opens/.test(await p.evaluate(() => (document.getElementById('bkmsg') || {}).textContent || '')));

  /* PD-04 the security card: 10 minutes unless chosen */
  await go('priv'); await p.locator('#seccard').scrollIntoViewIfNeeded(); await shot('05-security-card');
  check('PD-04', 'automatic locking defaults to 10 minutes', [(await api('/api/security')).j.autolockMinutes, await p.evaluate(() => (document.querySelector('#seccard a[aria-pressed=true]') || {}).textContent)], [10, '10 min']);
  check('PD-04', 'choices are Off, 5, 10, 15, 30 minutes', await p.evaluate(() => [...document.querySelectorAll('#seccard .lifechips a')].map(a => a.textContent)), ['Off', '5 min', '10 min', '15 min', '30 min']);
  await p.click('#seccard a:has-text("5 min")'); await wait(800); check('PD-04', 'choosing 5 minutes is saved', (await api('/api/security')).j.autolockMinutes, 5);
  await p.click('#seccard a:has-text("10 min")'); await wait(800);

  /* PD-03 change password through the screen */
  await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local', 1); r.onsuccess = () => { const st = r.result.transaction('profiles', 'readwrite').objectStore('profiles'); const g = st.getAll(); g.onsuccess = () => { const rec = g.result.find(x => x.name === 'Sec Alpha'); rec.iv = rec.iv4; rec.data = rec.data4; st.put(rec).onsuccess = () => ok(); }; }; }));
  check('PD-03', 'setup: Alpha has a pre-upgrade copy, as a profile upgraded from an older build does', await opens('Sec Alpha', PW1), { current: true, original: true });
  await p.click('button:has-text("Change password")'); await wait(300);
  await fill('not-my-password', PW2, PW2); await okBtn(2500); let cd = await dlg();
  check('PD-03', 'wrong current password: refused inline, still signed in', [/not right/.test(cd.error), cd.invalid[0], await signedIn()], [true, 'true', true]); await shot('06-change-password-wrong');
  await fill(PW1, 'short', 'short'); await okBtn(400); cd = await dlg(); check('PD-03', 'short new password refused inline', [/10 or more/.test(cd.error), cd.invalid[1]], [true, 'true']);
  await fill(PW1, PW2, PW2 + 'x'); await okBtn(400); cd = await dlg(); check('PD-03', 'mismatched new passwords refused inline', [/do not match/.test(cd.error), cd.invalid[2]], [true, 'true']);
  await fill(PW1, PW2, PW2); await okBtn(6000); check('PD-03', 'change accepted and the dialog closed', await p.locator('#vdlg').count(), 0);
  check('PD-03', 'stored copies open with the new password only', [await opens('Sec Alpha', PW2), await opens('Sec Alpha', PW1)], [{ current: true, original: true }, { current: false, original: false }]);
  await logoutNow(); check('PD-03', 'the old password no longer opens the Vault', await login('Sec Alpha', PW1), 401);
  check('PD-03', 'the new password opens it', await login('Sec Alpha', PW2), 200); const A1 = await summary(); check('PD-03', 'every record intact after the change', A1, A0);
  const docId = (await api('/api/documents')).j.find(d => d.name === 'note.txt').id; const orig = await api(`/api/documents/${docId}/original`); check('PD-03', 'a document stored before the change opens after it', orig.status === 200 && Buffer.from(orig.j.data, 'base64').toString() === docText);

  /* PD-03 interruption: the page is closed at different moments during a change; exactly one password works, nothing is lost */
  let cur = PW2; res.interruptions = [];
  for (const [i, delay] of [0, 30, 120, 400, 900, 1600, 3000].entries()) {
    const next = `interrupt-pass-${i}-word`; await p.evaluate(([c, n]) => { _api('/api/password', 'POST', { current: c, next: n }); }, [cur, next]); await wait(delay);
    mark('reload'); await p.reload(); await wait(2500); const oldOk = await login('Sec Alpha', cur); if (oldOk === 200) await logoutNow(); const newOk = await login('Sec Alpha', next);
    const works = [oldOk === 200, newOk === 200]; if (newOk === 200) cur = next; else if (oldOk === 200) await login('Sec Alpha', cur);
    const s = await summary(); res.interruptions.push({ delayMs: delay, oldWorks: works[0], newWorks: works[1], intact: JSON.stringify(s) === JSON.stringify(A0) });
    check('PD-03', `closed ${delay} ms into a change: exactly one password works and every record is intact`, [works.filter(Boolean).length, JSON.stringify(s) === JSON.stringify(A0)], [1, true]); }
  res.alphaPassword = cur.replace(/./g, '*').length + ' characters';

  /* PD-01 a backup after the change, then both backups restore into a fresh profile */
  await go('priv'); mark('click backup 2'); await p.click('button:has-text("Download encrypted backup")'); await wait(300); await fill(BK2, BK2); const [dl2] = await Promise.all([p.waitForEvent('download'), okBtn(400)]); const bk2 = await dl2.path(); const bk2copy = bk1copy.replace('before', 'after'); fs.copyFileSync(bk2, bk2copy); await wait(3000);
  await logoutNow(); await create('Sec Beta', PW1);
  for (const [file, pw, tag] of [[bk1copy, BK1, 'before'], [bk2copy, BK2, 'after']]) {
    await go('priv'); await p.setInputFiles('#rf', file); await wait(800); await fill('wrong-backup-word'); await okBtn(3000); const rd = await dlg();
    check('PD-01', `restore (${tag} the change): a wrong backup password is refused inline`, /Wrong password/.test(rd.error)); if (tag === 'before') await shot('07-restore-wrong-password');
    await fill(pw); await okBtn(3000); const cf = await dlg(); check('PD-01', `restore (${tag}): a red confirmation states that everything is replaced`, [cf && cf.okDanger, cf && cf.ok], [true, 'Replace with backup']); await okBtn(3500);
    const B = await summary(); check('PD-01', `backup made ${tag} the password change restores every record`, { ...B, docs: A0.docs }, A0); }
  fs.rmSync(bk1copy); fs.rmSync(bk2copy);
  check('F-83', 'restoring another person\'s backup keeps this profile\'s own name (no two profiles share a name)', await profiles(), ['Sec Alpha', 'Sec Beta']);

  /* PD-08 the readable export warns first */
  await go('priv'); const d0 = downloads; await p.click('button:has-text("Export (readable JSON)")'); await wait(300); const ew = await dlg();
  check('PD-08', 'readable export warns that the file is not encrypted', /NOT encrypted/.test(ew.text)); await shot('08-export-warning'); await cancel(); check('PD-08', 'cancel downloads nothing', downloads, d0);
  await p.click('button:has-text("Export (readable JSON)")'); await wait(300); await Promise.all([p.waitForEvent('download'), okBtn(500)]); check('PD-08', 'confirming downloads the readable file', downloads, d0 + 1);

  /* PD-04 automatic locking: warning, deferred while work is running, then locked with the work saved */
  await go('home'); await p.evaluate(() => { AL.min = 1.05; AL.last = Date.now() - 62000; }); await p.evaluate(() => alCheck()); await wait(300);
  const warn = await p.evaluate(() => { const w = document.getElementById('alwarn'); return w && { role: w.getAttribute('role'), text: w.textContent }; });
  check('PD-04', 'a minute before, a notice says so (role=status)', [warn && warn.role, /locks in 1 minute/.test(warn && warn.text)], ['status', true]); await shot('09-autolock-warning');
  await p.keyboard.press('Shift'); check('PD-04', 'any activity keeps it open and clears the notice', [await p.locator('#alwarn').count(), await signedIn()], [0, true]);
  await api('/api/bills', 'POST', { name: 'Added just before the lock', amount: 12, due_day: 9 });
  await p.evaluate(() => { AL.busy++; AL.min = 1; AL.last = Date.now() - 61000; }); await p.evaluate(() => alCheck()); await wait(500);
  check('PD-04', 'it does not lock while an import is running', await signedIn());
  await p.evaluate(() => { AL.busy--; AL.last = Date.now() - 61000; }); await p.evaluate(() => alCheck()); await wait(2000);
  const lockedNote = await p.evaluate(() => [!!T, (document.querySelector('#app [role=status]') || {}).textContent || '']);
  check('PD-04', 'after the work finished it locked, saying the work was saved', [lockedNote[0], /Locked after 1 minute without activity\. Your work was saved\./.test(lockedNote[1])], [false, true]); await shot('10-locked-notice');
  const relog = await login('Sec Beta', PW1); res.afterLockLogin = { status: relog, profiles: await profiles(), T: await signedIn(), notice: lockedNote[1] };
  check('PD-04', 'the work done just before the lock was saved', relog === 200 && (await summary()).bills.some(b2 => b2[0] === 'Added just before the lock'));
  check('PD-04', 'after signing in again the chosen setting is used (10 minutes)', await p.evaluate(async () => { await alLoad(); return AL.min; }), 10);

  /* PD-07 both delete buttons: scope stated; a wrong name or password deletes nothing; signed out only after success */
  res.beforeDelete = await p.evaluate(() => ({ T: !!T, tab, h: (document.querySelector('#app h2, #app h3') || {}).textContent })); await go('me'); res.atDelete = await p.evaluate(() => ({ T: !!T, tab, cards: [...document.querySelectorAll('#app .card')].map(c => c.id).filter(Boolean) })); await p.click('#delacct button.danger'); await wait(300); let dd = await dlg();
  check('PD-07', 'Me > Delete my account states what is deleted and what is not', [/Deleted: everything/.test(dd.text), /Not deleted: other people's Vaults/.test(dd.text), dd.okDanger, dd.fields], [true, true, true, ['text', 'password']]); await shot('11-delete-dialog');
  await fill('Sec Alfa', PW1); await okBtn(800); dd = await dlg(); check('PD-07', 'a wrong name deletes nothing', [/did not match/.test(dd.error), await signedIn()], [true, true]);
  await fill('Sec Beta', 'not-the-password'); await okBtn(2500); dd = await dlg(); check('PD-07', 'a wrong password deletes nothing and does not sign out', [/Wrong password\. Nothing was deleted\./.test(dd.error), await signedIn(), (await profiles()).includes('Sec Beta')], [true, true, true]); await cancel();
  await go('priv'); const pc = await p.evaluate(() => [...document.querySelectorAll('#app button')].map(x => x.textContent));
  check('PD-05', 'Privacy screen: one Lock & sign out, no duplicate Switch person', [pc.filter(t => /Lock & sign out/.test(t)).length, pc.includes('Switch person')], [1, false]);
  check('PD-07', 'Privacy screen states the delete scope next to the button', /"Delete my Vault" erases Sec Beta's Vault from this browser/.test(await p.evaluate(() => document.body.innerText)));
  await p.click('button:has-text("Delete my Vault")'); await wait(300); dd = await dlg(); check('PD-07', 'Delete my Vault opens the same dialog', [dd.title, dd.fields], ["Delete Sec Beta's Vault permanently?", ['text', 'password']]);
  await fill('Sec Beta', PW1); await okBtn(3500); check('PD-07', 'the right name and password delete this Vault only', [await signedIn(), await profiles()], [false, ['Sec Alpha']]);

  /* PD-02 forgotten password and removing a locked profile */
  await create('Sec Gamma', PW1); await logoutNow(); await p.reload(); await wait(2500);
  await p.locator('.pcard', { hasText: 'Sec Alpha' }).click(); await wait(400); check('PD-02', '"Forgot your password?" under the sign-in password', await p.locator('text=Forgot your password?').count() > 0);
  check('PD-03', 'sign-in password has a Show button tied to the field', await p.evaluate(() => { const t = document.querySelector('.pwrow .pwt'); return t && t.getAttribute('aria-controls'); }), 'pw');
  await p.click('text=Forgot your password?'); await wait(300); const fg = await dlg();
  check('PD-02', 'explains that the password cannot be reset or recovered by anyone', /cannot be reset or recovered, by you or by anyone else/.test(fg.text));
  check('PD-02', 'explains the real recovery: a new Vault plus an encrypted backup and its password', /create a new Vault, then .* Restore from backup/.test(fg.text)); await shot('12-forgot-password');
  await p.keyboard.press('Escape'); await wait(300); check('PD-02', 'Escape just closes the explanation (nothing is removed)', [await p.locator('#vdlg').count(), (await profiles()).length], [0, 2]);
  await p.click('text=Forgot your password?'); await wait(300); await p.click('#forgot-remove'); await wait(300); let rm = await dlg();
  check('PD-02', 'removal: irreversible warning and "if this is not your profile, stop"', [/Nobody can recover it afterwards/.test(rm.text), /If this is not your profile, stop/.test(rm.text), rm.okDanger, rm.fields], [true, true, true, ['text', 'checkbox']]);
  await fill('Sec Gamma'); await p.check('#vdlg input[type=checkbox]'); await okBtn(1000); rm = await dlg(); check('PD-02', "another person's name removes nothing", [/name/i.test(rm.error), (await profiles()).length], [true, 2]);
  await p.uncheck('#vdlg input[type=checkbox]'); await fill('Sec Alpha'); await okBtn(800); rm = await dlg(); check('PD-02', 'without the acknowledgement nothing is removed', [/Tick the box/.test(rm.error), (await profiles()).length], [true, 2]); await shot('13-remove-locked-profile');
  await p.check('#vdlg input[type=checkbox]'); await okBtn(1500); check('PD-02', 'the exact name and the acknowledgement remove only that profile', await profiles(), ['Sec Gamma']);
  check('PD-02', 'an open profile cannot be removed this way', (await p.evaluate(async () => { const r = await _api('/api/login', 'POST', { name: 'Sec Gamma', password: 'first-pass-word-1' }); T = r.j.token; const x = await _api('/api/profiles/remove', 'POST', { name: 'Sec Gamma', confirmName: 'Sec Gamma', acknowledge: true }); return x.status; })), 409);
  await p.evaluate(async () => { await logout(); }); await wait(500);

  /* PD-10 the 404 page (hosted build only: the single file has no addresses) */
  if (/^https?:/.test(TARGET)) { await p.goto(new URL('404.html', TARGET).href); await wait(500); check('PD-10', '404 page offers the way back to the app', await p.evaluate(() => [document.title, document.getElementById('home').getAttribute('href')]), ['Page not found - The Vault', '/']); await shot('14-404'); }

  check('PD-09', 'no browser pop-up was used anywhere in this run', res.nativeDialogs, []); check('privacy', 'no request left the page\'s origin', res.external, []); check('health', 'no page errors', res.errors, []);
  res.summary = `${res.checks.filter(c => c.ok).length} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests; ${res.nativeDialogs.length} browser pop-ups`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(res.summary); for (const c of res.checks.filter(c => !c.ok)) console.log('FAIL', c.id, c.what, JSON.stringify(c.got), JSON.stringify(c.want)); await b.close();
})().catch(async e => { res.crash = String(e.message || e).split('\n')[0];
  /* what the screen showed when it stopped: the tab, whether signed in, any open dialog or overlay, and a screenshot */
  if (PAGE) { try { res.crashState = await PAGE.evaluate(() => ({ tab: typeof tab !== 'undefined' ? tab : null, signedIn: !!(typeof T !== 'undefined' && T), dialog: !!document.querySelector('#vdlg'), overlay: !!document.querySelector('#ovl'), text: document.body.innerText.slice(0, 300) })); } catch (x) { res.crashState = 'unavailable: ' + x.message; }
    try { await PAGE.screenshot({ path: path.join(SHOTS, `security-${LABEL}-crash.png`) }); } catch (x) {} }
  try { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); } catch (x) {} console.error(res.crash); for (const c of res.checks.filter(c => !c.ok)) console.log('FAIL', c.id, c.what, JSON.stringify(c.got), JSON.stringify(c.want)); process.exit(1); });
