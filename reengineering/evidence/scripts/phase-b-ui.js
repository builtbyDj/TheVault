/* Phase B gate in the built app (system corrective plan, 2026-12). Real PDFs go through the real upload screen and the
   production PDF reader:
   - a wallet printed newest first (its type is open: it waits, and the person chooses "wallet") with day-first dates and no opening balance, a bank statement with its balances in a summary
     table, and a card statement that prints only a closing date and the days in the billing cycle are read and filed;
   - two statements of one card whose issuer is printed two ways ("WILLOWCREST BANK", "WILLOWCREST CARD SERVICES") are offered as
     one group only with a "These statements are the same account" box. Left unticked, they are not filed and no account is
     made; they wait, and the Documents screen says how many rows are waiting. Ticked, they file into one card account;
   - the Documents screen's headline is the same record the API gives: stored, filed, waiting, not read.
   All documents are synthetic (test/system/layouts.js). Usage: node phase-b-ui.js <url-or-file> <shots dir> <out.json> <label> */
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: [] };
const check = (what, got, want = true) => res.checks.push({ what, got, want, ok: JSON.stringify(got) === JSON.stringify(want) });
const ROOT = path.join(__dirname, '..', '..', '..'); const Lw = require(path.join(ROOT, 'test', 'system', 'layouts.js')); const V = require(path.join(ROOT, 'test', 'pdfcorpus', 'variants.js')); const H = require(path.join(ROOT, 'test', 'pdfcorpus', 'corpus.js')).helpers;
const VDIR = path.join(ROOT, 'reengineering', 'evidence', 'pdfcorpus-variants');
/* the same card one cycle later, its issuer printed another way */
function nextCard() { const T = Lw.cardTruth(); const sh = d => { const x = new Date(Date.parse(d + 'T00:00:00Z') + 30 * 864e5); return x.toISOString().slice(0, 10); };
  const T2 = { ...T, start: '2026-11-20', end: '2026-12-19', previous: T.newBalance, rows: T.rows.map(r => [sh(r[0]), r[1], r[2]]) }; T2.newBalance = Lw.r2(T2.previous + T2.rows.reduce((s, r) => s + r[2], 0));
  return Lw.CARD.sameLine(T2).replace('WILLOWCREST BANK', 'WILLOWCREST CARD SERVICES'); }
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const pp = await b.newPage(); await pp.setContent(H.html(V.draw(nextCard()))); const nextPdf = await pp.pdf({ preferCSSPageSize: true, printBackground: true }); await pp.close();
  const files = [['variant-wallet-newestFirstDayFirst.pdf'], ['variant-bank-summaryTable.pdf'], ['variant-card-creditMarkCycle.pdf']].map(([n]) => ({ name: n, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(VDIR, n)) }))
    .concat([{ name: 'variant-card-next-cycle.pdf', mimeType: 'application/pdf', buffer: nextPdf }]);
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const UW = require('./upload-wait')(p, res);
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); });
  const wait = ms => p.waitForTimeout(ms); const api = (u, m = 'GET', body) => p.evaluate(([u2, m2, b2]) => _api(u2, m2, b2).then(r => r.j), [u, m, body]);
  await p.goto(TARGET); await wait(2500); await p.evaluate(() => { AU.mode = 'create'; AU.step = 1; AU.err = ''; AU.draft = null; render(); }); await wait(300);
  await p.fill('#cn', 'Phase B ' + LABEL); await p.fill('#cp', 'phase-b-pass-12345'); await p.fill('#cp2', 'phase-b-pass-12345'); await p.click('text=Next: make your avatar'); await wait(400); await p.locator('button:has-text("Create my Vault")').click(); await wait(2500);
  await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); tab = 'docs'; render(); }); await wait(800);
  await p.setInputFiles('#file', files); await UW.uploadAndWait('four PDFs', files.map(f => f.name));
  res.lines = await p.evaluate(() => UPR.lines.map(l => ({ name: l.name, status: l.status, what: l.what, note: l.note })));
  const plan = await p.evaluate(() => UPR.plan); res.plan = plan && plan.groups.map(g => ({ kind: g.kind, files: g.files.map(f => f.name), period: g.files.map(f => f.period), reconciles: g.files.map(f => f.reconciles), last4: g.last4, needsConfirmation: g.needsConfirmation || null }));
  const cardG = plan.groups.find(g => g.files.some(f => /card-next/.test(f.name)));
  check('the two card statements are offered as one group', cardG && cardG.files.length, 2);
  check('that group asks the person to confirm it is one account', !!(cardG && cardG.needsConfirmation), true);
  check('the box "These statements are the same account" is on screen', await p.locator('text=These statements are the same account').count(), 1);
  check('every statement reconciles with its printed period', plan.groups.flatMap(g => g.files).map(f => [f.name, !!f.reconciles, !!(f.period && f.period[0] && f.period[1])]).every(x => x[1] && x[2]), true);
  const walG = plan.groups.find(g => g.files.some(f => /wallet/.test(f.name)));
  check('the wallet is not filed at upload: it waits for the person', (res.lines.find(l => /wallet/.test(l.name)) || {}).status, 'needs your confirmation');
  check('its type is open, and the screen offers the type', [!!(walG && walG.typeOpen), await p.locator(`#ut_${walG && walG.key}`).count()], [true, 1]);
  if (walG) await p.selectOption(`#ut_${walG.key}`, 'wallet');
  check('the card that prints only a closing date has its full period', (plan.groups.flatMap(g => g.files).find(f => /creditMarkCycle/.test(f.name)) || {}).period, ['2026-10-21', '2026-11-19']);
  await p.locator('text=These statements are the same account').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(SHOTS, `phase-b-${LABEL}-01-confirm.png`) });
  /* 1. file without ticking the box */
  await UW.fileThese('unticked'); const r1 = await p.evaluate(() => UPR.results.map(x => ({ name: x.name, status: x.status, added: x.added })));
  res.firstFiling = r1;
  check('unticked: the card statements are not filed', r1.filter(x => /card/.test(x.name)).map(x => x.status), ['not filed', 'not filed']);
  check('the bank statement, whose type it prints, files into the untouched starting account at upload', (res.lines.find(l => /bank-/.test(l.name)) || {}).status, 'filed');
  check('unticked: the wallet is filed', r1.filter(x => /wallet/.test(x.name)).map(x => x.status), ['filed']);
  { let ac = await api('/api/accounts'); ac = ac.accounts || ac; check('the wallet is filed as the wallet the person chose', ac.filter(a => a.type === 'wallet' && a.txCount === 8).length, 1); }
  let accts = await api('/api/accounts'); accts = accts.accounts || accts; check('unticked: no card account was made', (accts || []).filter(a => a.last4 === '2288').length, 0);
  await p.evaluate(() => { DST = null; tab = 'docs'; render(); }); await p.waitForSelector('#docstatus', { timeout: 30000 }); const st1 = await api('/api/documents/status'); const head1 = await p.evaluate(() => document.querySelector('#docstatus').innerText);
  res.statusAfterUnticked = { headline: st1.summary.headline, rowsWaiting: st1.summary.rowsWaiting };
  check('Documents headline: 4 stored, 2 filed, 2 waiting', st1.summary.headline, '4 stored: 2 filed, 2 read and waiting for you, 0 not read.');
  check('the screen shows the same headline and the rows waiting', head1.includes(st1.summary.headline) && st1.summary.rowsWaiting > 0 && head1.includes(`${st1.summary.rowsWaiting} rows were read from the waiting documents`), true);
  await p.locator('#docstatus').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(SHOTS, `phase-b-${LABEL}-02-waiting.png`) });
  /* 2. read the waiting ones again, tick the box, file */
  await UW.uploadVia('read the stored files', () => p.click('#docstatus button:has-text("Read the")'), null);
  await p.locator('text=These statements are the same account').click(); await UW.fileThese('ticked');
  const r2 = await p.evaluate(() => UPR.results.map(x => ({ name: x.name, status: x.status, added: x.added }))); res.secondFiling = r2;
  check('ticked: both card statements are filed', r2.map(x => x.status), ['filed', 'filed']);
  accts = await api('/api/accounts'); accts = accts.accounts || accts; check('ticked: one card account holds them', (accts || []).filter(a => a.last4 === '2288').length, 1);
  await p.evaluate(() => { DST = null; tab = 'docs'; render(); }); await p.waitForSelector('#docstatus', { timeout: 30000 }); const st2 = await api('/api/documents/status'); const head2 = await p.evaluate(() => document.querySelector('#docstatus').innerText);
  res.statusAfterTicked = { headline: st2.summary.headline, rowsWaiting: st2.summary.rowsWaiting };
  check('Documents headline: all four filed', [st2.summary.headline, head2.includes(st2.summary.headline)], ['4 stored: 4 filed, 0 read and waiting for you, 0 not read.', true]);
  await p.locator('#docstatus').scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(SHOTS, `phase-b-${LABEL}-03-filed.png`) });
  res.passed = res.checks.filter(c => c.ok).length; res.failed = res.checks.filter(c => !c.ok).map(c => c.what);
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await b.close();
  console.log(`${res.passed} of ${res.checks.length} checks passed; ${res.errors.length} page errors; ${res.external.length} outside requests${res.failed.length ? '; FAIL ' + res.failed.join(' | ') : ''}`);
  process.exit(res.failed.length || res.errors.length || res.external.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
