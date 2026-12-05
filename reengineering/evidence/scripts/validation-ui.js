/* Real-world validation, pre-deployment checks in the built app (2026-12-05). Through the real screens, in one browser profile:
   1. the household's 19 PDFs plus three problem documents (a scanned PDF with no text layer, one statement holding two accounts,
      a brokerage statement the Vault does not file), all chosen at once on Add statements, filed, reviewed and confirmed
   2. every document shows a plain status: Imported, Reviewed, Unreadable, Held (several accounts), Unsupported
   3. the same PDF uploaded again is reported, never counted twice
   4. the Financial Evidence Center opens from More, shows every document and figure, prints, and downloads its report
   5. a statement removed from the Evidence Center takes its rows and card balance with it; uploading it again restores them
   6. privacy: no request leaves the page's own origin
   7. deleting the profile (both delete buttons, typed name) removes it from the browser; a new profile starts empty
   Usage: node reengineering/evidence/scripts/validation-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { autoDialogs, setAnswer } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const HH = require('../../../test/pdfcorpus/household');
const [TARGET, SHOTS, OUT, LABEL = 'single-file'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], steps: {}, checks: [] };
const EV = path.join(__dirname, '..'); const PW = 'validation-pass-1';
const near = (a, b) => a != null && b != null && Math.abs(a - b) <= 0.005;
const check = (what, got, want, ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want)) => res.checks.push({ what, got, want, ok });
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const docs = HH.household().sort((a, b) => a.name.localeCompare(b.name));
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  /* a scanned statement: the page is a picture of text, so the PDF has no text layer */
  const sp = await b.newPage(); await sp.setContent('<canvas id="c" width="1100" height="1400"></canvas><script>const x=document.getElementById("c").getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,1100,1400);x.fillStyle="#000";x.font="34px serif";["BRIGHTWATER FEDERAL BANK","Everyday Checking - scanned copy","Statement Period 12/01/2026 through 12/31/2026","12/04 GREENLEAF MARKET #114   52.30","12/11 PRONTO FUEL 2290   41.20"].forEach((t,i)=>x.fillText(t,60,90+i*60));document.body.innerHTML="<img src=\'"+document.getElementById("c").toDataURL()+"\' style=\'width:100%\'>";</script>');
  const scanned = await sp.pdf({ format: 'Letter' }); await sp.close();
  const extra = [{ name: 'scanned-checking-2026-12.pdf', buffer: scanned }, { name: 'cu-two-accounts.pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-heldout', 'cu-two-accounts.pdf')) }, { name: 'steadfast-brokerage.pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-heldout2', 'steadfast-brokerage.pdf')) }];
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true }); const p = await ctx.newPage();
  let promptAnswer = null; p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); });
  p.on('dialog', d => (d.type() === 'prompt' ? d.accept(promptAnswer || '') : d.accept())); await autoDialogs(p);
  const answer = a => setAnswer(p, a);
  const shot = async name => p.screenshot({ path: path.join(SHOTS, `validation-${LABEL}-${name}.png`), fullPage: true });
  const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const go = async (t, extraJs = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extraJs]); await p.waitForTimeout(1500); };
  const create = async name => { if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault'); await p.fill('#cn', name); await p.fill('#cp', PW); await p.fill('#cp2', PW); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} }); };
  await p.goto(TARGET); await p.waitForTimeout(2200); await create('Validation ' + LABEL);
  const today = await p.evaluate(() => new Date().toISOString().slice(0, 10)); const X = HH.expected(today); res.today = today;

  /* 1. all 22 files at once */
  await go('docs'); await p.setInputFiles('#file', [...docs.map(d => ({ name: d.name, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-household', d.name)) })), ...extra.map(e => ({ name: e.name, mimeType: 'application/pdf', buffer: e.buffer }))]);
  await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 240000 }); await p.waitForTimeout(1500); await shot('01-report');
  for (let i = 0; i < 3 && await p.locator('button:has-text("File these")').count(); i++) { await p.click('button:has-text("File these")'); await p.waitForTimeout(5000); }
  for (let i = 0; i < 10; i++) { const has = await p.evaluate(() => !!EX); if (!has) break; await p.click('button:has-text("Confirm and save")'); await p.waitForTimeout(1500); }
  await go('obligations', 'PIC=null'); await p.waitForTimeout(2000); if (await p.locator('button:has-text("Confirm these")').count()) { await p.click('button:has-text("Confirm these")'); await p.waitForTimeout(2500); }

  /* 2. plain statuses on Add statements */
  await go('docs', 'DST=null'); await p.waitForTimeout(2000); await shot('02-documents');
  const st = await api('/api/documents/status'); res.steps.statuses = st.docs.map(d => [d.name, d.plain, d.plainKey]);
  const plain = n => (st.docs.find(d => d.name === n) || {}).plainKey;
  check('22 documents stored', st.total, 22); check('scanned PDF: Unreadable', plain('scanned-checking-2026-12.pdf'), 'unreadable'); check('two-account statement: Held', plain('cu-two-accounts.pdf'), 'held'); check('brokerage statement: Unsupported', plain('steadfast-brokerage.pdf'), 'unsupported');
  check('15 statements imported', st.docs.filter(d => d.plainKey === 'imported').length, 15); check('paystubs and loan reviewed', st.docs.filter(d => d.plainKey === 'reviewed').length, 4);
  const shown = await p.evaluate(() => (document.querySelector('#docstatus') || {}).innerText || ''); check('"Unreadable" shown on screen', /Unreadable/.test(shown), true); check('"Held: several accounts" shown on screen', /Held: several accounts/.test(shown), true); check('"Unsupported" shown on screen', /Unsupported/.test(shown), true);
  check('scanned PDF says nothing was read or assumed', /nothing was assumed|No text could be read/.test(shown), true);

  /* 3. the same PDF again */
  await p.setInputFiles('#file', [{ name: 'checking-2026-10.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-household', 'checking-2026-10.pdf')) }]); await p.click('button:has-text("Upload")'); await p.waitForTimeout(6000);
  const rep = await p.evaluate(() => (document.querySelector('#upreport') || {}).innerText || ''); res.steps.duplicateReport = rep.slice(0, 400); check('same PDF again: reported as already in the Vault', /already in your Vault/i.test(rep), true);
  check('same PDF again: still 22 documents', (await api('/api/documents/status')).total, 22);
  let acc = await api('/api/accounts'); let chk = (acc.accounts || acc).find(a => a.type === 'checking'); check('checking balance unchanged', chk.balance, X.accounts.find(a => a.type === 'checking').balance); check('checking rows unchanged', chk.txCount, X.accounts.find(a => a.type === 'checking').rows);

  /* 4. the Evidence Center, from More */
  await go('me'); await p.evaluate(() => document.querySelectorAll('details.fo-group').forEach(d => { d.open = true; })); await p.locator('text=Financial Evidence Center').first().click(); await p.waitForSelector('#evidence', { timeout: 30000 }); await p.waitForTimeout(1500); await shot('03-evidence-center');
  const evTxt = await p.evaluate(() => document.body.innerText); for (const s of ['Verification status', 'Documents (22)', 'Statements by account', 'Income and pay frequency', 'Recurring bills and obligations', 'Credit cards', 'Loans', 'Transfers between your own accounts', 'Essential and discretionary spending', 'Margin, safe to spend and debt payoff', 'Financial MRI and Financial DNA', 'Missing information', 'Figures to confirm by hand', 'Assumptions']) check(`Evidence Center section: ${s}`, evTxt.includes(s), true);
  const E = await p.evaluate(() => EVD); check('report: documents uploaded', E.documentSummary.uploaded, 22); check('report: income', E.figures.find(f => f.key === 'income:total').value, X.incomeMonthly); check('report: margin', E.figures.find(f => f.key === 'margin').value, X.margin.monthly);
  check('report: unreadable, held and unsupported counted', [E.documentSummary.unreadable, E.documentSummary.held, E.documentSummary.unsupported], [1, 1, 1]);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('button:has-text("Download the report")')]); const dlp = path.join(SHOTS, `validation-${LABEL}-report.json`); await dl.saveAs(dlp); const DLJ = JSON.parse(fs.readFileSync(dlp, 'utf8')); fs.unlinkSync(dlp);
  check('downloaded report holds every document', DLJ.documents.length, 22); check('print button present', await p.locator('button:has-text("Print or save as PDF")').count(), 1);
  await p.locator('#evidence ~ .card details').first().evaluate(d => { d.open = true; }).catch(() => {}); await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); await shot('04-evidence-open');

  /* 5. remove the newest Juniper statement from the Evidence Center, then upload it again */
  const jid = E.documents.find(d => d.name === 'juniper-2026-11.pdf').id; await p.locator(`#evdoc_${jid} a.chip:has-text("Remove or replace")`).click(); await p.waitForTimeout(500); await shot('05-remove-confirm');
  await p.locator(`#evdoc_${jid} button:has-text("Remove it")`).click(); await p.waitForTimeout(3000);
  let sta = await api('/api/state'); let ju = sta.debts.find(d => d.name.startsWith('Juniper')); check('removed: Juniper back to the October statement', [ju.balance, ju.min_payment], [1914.77, 56]);
  check('removed: no longer listed', (await api('/api/documents/status')).docs.some(d => d.name === 'juniper-2026-11.pdf'), false);
  await go('docs'); await p.setInputFiles('#file', [{ name: 'juniper-2026-11.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, 'pdfcorpus-household', 'juniper-2026-11.pdf')) }]); await p.click('button:has-text("Upload")'); await p.waitForTimeout(6000);
  for (let i = 0; i < 2 && await p.locator('button:has-text("File these")').count(); i++) { await p.click('button:has-text("File these")'); await p.waitForTimeout(4000); }
  sta = await api('/api/state'); ju = sta.debts.find(d => d.name.startsWith('Juniper')); check('uploaded again: Juniper as before', [ju.balance, ju.min_payment, ju.apr], [1954.46, 57, 22.99]);

  /* 6. privacy */
  check('no request left the page\'s origin', res.external.length, 0);

  /* 7. delete this profile on Me (typed name), then a fresh profile has nothing in it */
  const name1 = await p.evaluate(() => GM && GM.me && GM.me.name); promptAnswer = name1; await answer({ text: name1, password: PW }); await go('me'); await p.locator('button:has-text("Delete my account")').first().click(); await p.waitForTimeout(3000);
  const left = await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local', 1); r.onsuccess = () => { const t = r.result.transaction('profiles', 'readonly').objectStore('profiles').getAll(); t.onsuccess = () => ok(t.result.map(x => x.name)); }; }));
  check('deleted profile is gone from this browser', left.includes(name1), false); await shot('06-after-delete');
  await p.goto(TARGET); await p.waitForTimeout(2200); await create('Fresh start ' + LABEL);
  const f = { docs: (await api('/api/documents/status')).total, accounts: ((await api('/api/accounts')).accounts || []).map(a => [a.name, a.txCount]), debts: (await api('/api/state')).debts.length, evidence: (await api('/api/evidence')).documents.length, income: (await api('/api/picture')).income.monthly ?? null };
  res.steps.fresh = f; check('fresh profile: no documents', f.docs, 0); check('fresh profile: only the empty starting account', f.accounts, [['Main account', 0]]); check('fresh profile: no debts', f.debts, 0); check('fresh profile: empty report', f.evidence, 0); check('fresh profile: no income', f.income, null);
  /* the other delete button ("Delete my Vault" on Privacy, backup & account) uses the same flow: typed name and password (PD-07) */
  await answer({ text: 'wrong name', password: PW }); await go('priv'); await p.locator('button:has-text("Delete my Vault")').first().click(); await p.waitForTimeout(1500);
  check('Delete my Vault: a wrong name deletes nothing', ((await api('/api/documents/status')) || {}).total, 0); await p.evaluate(() => { const n = document.getElementById('vdlg-no'); if (n) n.click(); });
  await answer({ text: 'Fresh start ' + LABEL, password: 'not-the-password' }); await go('priv'); await p.locator('button:has-text("Delete my Vault")').first().click(); await p.waitForTimeout(2500);
  check('Delete my Vault: a wrong password deletes nothing', ((await api('/api/documents/status')) || {}).total, 0); await p.evaluate(() => { const n = document.getElementById('vdlg-no'); if (n) n.click(); });
  await answer({ text: 'Fresh start ' + LABEL, password: PW }); await go('priv'); await p.locator('button:has-text("Delete my Vault")').first().click(); await p.waitForTimeout(3000);
  const left2 = await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local', 1); r.onsuccess = () => { const t = r.result.transaction('profiles', 'readonly').objectStore('profiles').getAll(); t.onsuccess = () => ok(t.result.map(x => x.name)); }; }));
  check('Delete everything: the profile is gone', left2.includes('Fresh start ' + LABEL), false); check('no profiles left in this browser', left2.length, 0);
  check('no page errors', res.errors.length, 0); check('no request left the page\'s origin (whole run)', res.external.length, 0);
  res.summary = `${res.checks.filter(c => c.ok).length} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(res.summary); for (const c of res.checks.filter(c => !c.ok)) console.log('FAIL', c.what, JSON.stringify(c.got), JSON.stringify(c.want)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
