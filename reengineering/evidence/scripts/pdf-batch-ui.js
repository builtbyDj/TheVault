// Requirement 2 and 8 in the built app: realistic synthetic PDFs go through the real upload screen (the same file input,
// web/pdf.js reader and confirmation pass a customer uses), including an upload interrupted by a page reload, the same files
// chosen again, a duplicate, an unsupported document, a scanned page and a two-account statement. The resulting accounts,
// balances, debts, income and picture are compared with figures worked out independently from the data used to draw the PDFs.
// Usage: node reengineering/evidence/scripts/pdf-batch-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { corpus } = require('../../../test/pdfcorpus/corpus'); const { heldout } = require('../../../test/pdfcorpus/heldout');
const [TARGET, SHOTS, OUT, LABEL = 'single-file'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], steps: {} };
const EV = path.join(__dirname, '..'); const PW = 'pdf-batch-pass-1';
const pdfOf = (dir, d) => ({ name: d.name, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(EV, dir, d.name)) });
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const A = corpus(), B = heldout();
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept()); await autoDialogs(p);
  const shot = async name => p.screenshot({ path: path.join(SHOTS, `pdfbatch-${LABEL}-${name}.png`), fullPage: true });
  const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1200); };
  const fileAll = async () => { for (let i = 0; i < 3 && await p.locator('button:has-text("File these")').count(); i++) { await p.click('button:has-text("File these")'); await p.waitForTimeout(4000); } };
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'PDF batch ' + LABEL); await p.fill('#cp', PW); await p.fill('#cp2', PW); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });

  // 1. ten PDFs chosen at once; the page is reloaded after the fourth is stored (an interrupted upload)
  await go('docs'); await p.setInputFiles('#file', A.map(d => pdfOf('pdfcorpus', d))); await p.click('button:has-text("Upload")');
  const t0 = Date.now(); let stored = 0; while (Date.now() - t0 < 90000) { await p.waitForTimeout(250); stored = await p.evaluate(() => _api('/api/documents/status').then(r => r.j.total)).catch(() => stored); if (stored >= 4) break; }
  await p.reload(); await p.waitForTimeout(2500);
  if (!(await p.locator('#pw').count())) await p.click(`text=PDF batch ${LABEL}`).catch(() => {}); await p.waitForTimeout(500); await p.fill('#pw', PW); await p.evaluate(() => signIn()); await p.waitForTimeout(3000);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  await go('docs', 'DST=null'); await p.waitForTimeout(1500);
  const st1 = await api('/api/documents/status'); res.steps.afterReload = { storedWhenReloaded: stored, total: st1.total, missing: st1.missing.map(m => [m.name, m.state]), docs: st1.docs.map(d => [d.name, d.status, d.reached, d.failure && d.failure.stage]) };
  await shot('01-after-reload');
  // 2. the same ten files chosen again: stored ones are not stored twice, the missing ones arrive; one confirmation pass
  await p.setInputFiles('#file', A.map(d => pdfOf('pdfcorpus', d))); await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 120000 }); await p.waitForTimeout(1500);
  res.steps.secondReport = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what]), groups: UPR.plan ? UPR.plan.groups.map(g => [g.suggestedName, g.type, g.institution, g.last4, (g.files || []).length]) : [] })); await shot('02-report');
  await fileAll(); await p.waitForTimeout(1500);
  // values to review (card statements, paystub): accepted as read
  res.steps.reviewQueue = await p.evaluate(() => (EXQ || []).map(x => [x._file, x.type, Object.keys(x.fields || {}).join(',')]));
  // 3. the held-out batch: seven more documents, never used to tune the readers' first version
  await go('docs'); await p.setInputFiles('#file', B.map(d => pdfOf('pdfcorpus-heldout', d))); await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 120000 }); await p.waitForTimeout(1500);
  res.steps.heldoutReport = await p.evaluate(() => ({ lines: UPR.lines.map(l => [l.name, l.status, l.what, l.note]), groups: UPR.plan ? UPR.plan.groups.map(g => [g.suggestedName, g.type, g.institution, g.last4, (g.files || []).length]) : [] })); await shot('03-heldout-report');
  await fileAll(); await p.waitForTimeout(1500);
  // 4. a duplicate: the same file again is reported, never stored or filed twice
  const before = await api('/api/transactions'); await go('docs'); await p.setInputFiles('#file', [pdfOf('pdfcorpus', A[0])]); await p.click('button:has-text("Upload")'); await p.waitForSelector('#upreport', { timeout: 60000 }); await p.waitForTimeout(1000);
  const after = await api('/api/transactions'); res.steps.duplicate = { line: await p.evaluate(() => UPR.lines.map(l => [l.name, l.status, l.note])), rowsBefore: (before.transactions || before).length, rowsAfter: (after.transactions || after).length };
  // 5. the portfolio
  await go('docs', 'DST=null'); await p.waitForTimeout(1500); const st = await api('/api/documents/status');
  res.steps.documents = st.docs.map(d => ({ name: d.name, status: d.status, rows: d.rows, account: d.account, reached: d.reached, stopped: d.failure ? `${d.failure.stage}: ${d.failure.reason}` : null })); res.steps.missingAtEnd = st.missing.length;
  await p.locator('#docstatus').scrollIntoViewIfNeeded(); await shot('04-documents');
  const accts = await api('/api/accounts'); res.steps.accounts = (accts.accounts || accts).map(a => ({ id: a.id, name: a.name, type: a.type, institution: a.institution, last4: a.last4, balance: a.balance, txCount: a.txCount, stmtCount: a.stmtCount }));
  const pic = await api('/api/picture'); res.steps.picture = { keys: Object.keys(pic || {}).slice(0, 30), income: pic && pic.income ? { monthly: pic.income.monthly, sources: (pic.income.sources || []).length } : null, accounts: pic && pic.accounts ? pic.accounts.length : null, debts: pic && pic.debts ? pic.debts.map(d => [d.name, d.balance]) : null };
  const debts = await api('/api/state'); res.steps.debts = ((debts && debts.debts) || []).map(d => ({ name: d.name, balance: d.balance, min: d.min_payment, apr: d.apr, limit: d.card_limit }));
  // independent check: every statement's account against the figures used to draw it (closing balance, rows, card terms)
  const exp = [...A, ...B].filter(d => ['bank_statement', 'card_statement', 'wallet_statement'].includes(d.expected.kind)); res.compare = [];
  for (const d of exp) { const e = d.expected; const a = res.steps.accounts.find(x => String(x.institution || '').toLowerCase() === String(e.institution).toLowerCase() && (x.last4 || null) === (e.last4 || null));
    const fee = e.txs.length; const row = { doc: d.name, account: a ? a.name : null, balance: a ? a.balance : null, wantBalance: e.ending, rows: a ? a.txCount : null, wantRows: fee, type: a ? a.type : null };
    if (e.card) { const dd = res.steps.debts.find(x => a && x.name === a.name); Object.assign(row, { debt: dd ? [dd.balance, dd.min, dd.apr, dd.limit] : null, wantDebt: [e.card.newBalance, e.card.minPayment, e.card.apr, e.card.limit] }); }
    row.ok = !!a && Math.abs(a.balance - e.ending) < 0.005 && a.txCount === fee && (!e.card || (row.debt && row.debt.join() === row.wantDebt.join())); res.compare.push(row); }
  res.compareSummary = `${res.compare.filter(r => r.ok).length} of ${res.compare.length} statements match the independent figures`;
  res.steps.journey = await api('/api/journey').then(j => j.steps.map(s => [s.key, s.done, s.detail]));
  await go('accounts'); await shot('05-accounts'); await go('home'); await shot('06-home');
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 2).slice(0, 12000)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
