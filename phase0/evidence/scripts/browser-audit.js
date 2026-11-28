// Browser audit of the built app (single file from disk, or the hosted build served locally). Synthetic data only.
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const F = require('./fixtures');
const URL0 = process.argv[2] || 'file:///home/user/TheVault/dist/the-vault.html'; const SHOTS = process.argv[3];
const out = { url: URL0, steps: [], external: [], consoleErrors: [], pageErrors: [], dialogs: [] };
const step = (k, v) => { out.steps.push({ k, v }); };
const goPriv = async (p, sel) => { for (let i = 0; i < 10; i++) { await p.evaluate(() => { tab = 'priv'; render(); }); await p.waitForTimeout(900); if (await p.$(sel)) return; } throw new Error('priv screen did not load: tab=' + await p.evaluate(() => tab + ' T=' + !!T) + ' text=' + (await p.innerText('#app')).slice(0, 300)); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('request', r => { const u = r.url(); if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1|http:\/\/localhost)/.test(u)) out.external.push(u); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200)));
  let promptAnswer = null; p.on('dialog', d => { out.dialogs.push(d.type() + ': ' + d.message().slice(0, 80)); if (d.type() === 'prompt') d.accept(promptAnswer || ''); else d.accept(); });
  await p.goto(URL0); await p.waitForTimeout(1800);
  // signup through the UI, pick a pig
  await p.fill('#cn', 'Browser Audit'); await p.fill('#cp', 'browser-audit-pass'); await p.fill('#cp2', 'browser-audit-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(500);
  const pigs = await p.locator('.pigtile').count(); await p.locator('.pigtile').nth(7).click(); const chosenPig = await p.evaluate(() => AU.draft.avatar.pig);
  await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  step('signup + pig picker', { pigsShown: pigs, chosenPig });
  // import two statements through the in-page API (same engine and storage as the Add a month screen), including hostile text
  const A = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 100, rows: [[1, 'Payroll Deposit Acme Co', 1500], [2, 'Online Transfer to checking 2222', -400], [5, 'Kroger', -100], [6, '<img src=x onerror="window.__xss=1"> Shop', -9]] });
  const B = F.stmt({ bank: 'Beta Savings Bank', last4: '2222', y: 2026, m: 10, beg: 50, rows: [[2, 'Online Transfer from checking 1111', 400], [3, 'Rent Payment Landlord LLC', -300]] });
  const imp = await p.evaluate(async ([a, b2]) => {
    const one = async (text, name, extra) => { const pv = await api('/api/import/preview', 'POST', { name, data: btoa(text), mime: 'text/plain' }); const acct = pv.j.account.chosen; const rows = pv.j.transactions.map(t => ({ date: t.date, description: t.description, amount: t.amount, type: t.type, category: t.category, xfer: t.xfer })); return (await api('/api/import/commit', 'POST', { name, text, transactions: rows, accountId: acct || undefined, ...(acct ? {} : extra) })).j.added; };
    return [await one(a, 'a.txt', {}), await one(b2, 'b.txt', { newAccount: { name: 'Beta', type: 'checking', last4: '2222' } })];
  }, [A.text, B.text]);
  step('import two statements', { added: imp });
  // render every main screen; look for executed markup
  for (const t of ['home', 'spend', 'accts', 'questions', 'payday', 'debt', 'future', 'coach', 'me', 'priv']) { await p.evaluate(t => { tab = t; render(); }, t); await p.waitForTimeout(900); }
  await p.evaluate(t => { tab = 'spend'; render(); }, 'spend'); await p.waitForTimeout(1200);
  const xss = await p.evaluate(() => ({ fired: !!window.__xss, imgTags: document.querySelectorAll('img[onerror]').length, textShown: document.body.innerText.includes('<img src=x') }));
  step('hostile description rendered', xss);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'browser-spend.png') });
  // coach works with no key and no network
  const coach = await p.evaluate(async () => (await api('/api/x/coach', 'POST', { q: 'how long until I am debt-free?' })).j.answer);
  step('coach without key/network', coach.slice(0, 120));
  // what is stored on disk (IndexedDB)
  await p.evaluate(async () => { await api('/api/logout', 'POST', {}); }).catch(() => {}); await p.waitForTimeout(800);
  const idb = await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local'); r.onsuccess = () => { const t = r.result.transaction('profiles').objectStore('profiles').getAll(); t.onsuccess = () => ok(t.result.map(x => { const bytes = x.data ? new Uint8Array(x.data.buffer || x.data) : new Uint8Array(); const txt = new TextDecoder('latin1').decode(bytes); return { clearFields: Object.keys(x).filter(k => !['data', 'iv', 'salt'].includes(k)), name: x.name, hasPig: !!(x.avatar && x.avatar.pig), dataBytes: bytes.length, plaintextMerchantVisible: /Kroger|Landlord|Payroll/.test(txt), sqliteHeaderVisible: txt.startsWith('SQLite format') }; })); }; }));
  const ls = await p.evaluate(() => Object.keys(localStorage));
  step('at-rest storage', { idb, localStorageKeys: ls });
  // reload, sign back in, data and pig persist
  await p.reload(); await p.waitForTimeout(1800);
  const wrong = await p.evaluate(async () => { const ps = (await _api('/api/profiles')).j; return (await _api('/api/login', 'POST', { id: ps[0].id, password: 'wrong-password-1' })).status; });
  step('wrong password at sign-in', wrong);
  const relog = await p.evaluate(async () => { const ps = (await _api('/api/profiles')).j; const r = await _api('/api/login', 'POST', { id: ps[0].id, password: 'browser-audit-pass' }); if (r.ok) afterLogin(r.j.token); return { profiles: ps.length, ok: r.ok, pig: ps[0].avatar && ps[0].avatar.pig }; }); await p.waitForTimeout(2000);
  const txCount = await p.evaluate(async () => (await api('/api/transactions')).j.length);
  step('reload + sign in', { ...relog, transactions: txCount });
  // encrypted backup -> restore into a second profile (wrong password first)
  await goPriv(p, '#bkmsg');
  promptAnswer = 'backup-pass-12345'; const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => backup())]); const bpath = path.join(require('os').tmpdir(), 'audit.vaultbackup'); await dl.saveAs(bpath);
  const bk = JSON.parse(fs.readFileSync(bpath, 'utf8')); const bkPlain = /Kroger|Landlord/.test(fs.readFileSync(bpath, 'utf8'));
  step('backup file', { format: bk.vault, kdf: bk.kdf, merchantPlaintextInFile: bkPlain, fileNameIncludesProfileName: /browser-audit/.test(dl.suggestedFilename()) });
  await p.evaluate(async () => { await api('/api/logout', 'POST', {}); T = null; render(); }).catch(() => {}); await p.waitForTimeout(800);
  const t2 = await p.evaluate(async () => { const r = await _api('/api/signup', 'POST', { name: 'Restore Profile', password: 'restore-pass-123' }); afterLogin(r.j.token); return r.ok; }); await p.waitForTimeout(1800);
  await goPriv(p, '#rf');
  promptAnswer = 'not-the-password'; await p.setInputFiles('#rf', bpath); await p.waitForTimeout(2500); const afterWrong = await p.evaluate(async () => (await api('/api/transactions')).j.length);
  await goPriv(p, '#rf');
  promptAnswer = 'backup-pass-12345'; await p.setInputFiles('#rf', bpath); await p.waitForTimeout(3500); const afterRight = await p.evaluate(async () => (await api('/api/transactions')).j.length);
  const acc = await p.evaluate(async () => (await api('/api/accounts')).j.accounts.map(a => [a.name, a.balance]));
  step('restore', { newProfileCreated: t2, transactionsAfterWrongPassword: afterWrong, transactionsAfterRightPassword: afterRight, accounts: acc });
  out.dialogs = out.dialogs.slice(0, 12);
  console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); console.log(JSON.stringify(out, null, 1)); process.exit(1); });
