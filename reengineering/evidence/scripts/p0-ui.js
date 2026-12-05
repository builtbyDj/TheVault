// Re-engineering Phase 0 in the built app (hosted URL or file:// single-file build). Synthetic replica statements only
// (test/replica.js). 1) the original failure: checking, then a card statement with no bank name or last four, uploaded
// through the Add statements screen -> not attached, account stays checking, no false reminder; 2) Payday holds optional
// money while no bills are on file; 3) a damaged profile (as the old import left it) -> the banner, held Payday, Coach
// withheld; 4) the repair screen: preview, backup, apply, then undo. Records errors and outside requests.
// Usage: node reengineering/evidence/scripts/p0-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const R = require('../../../test/replica');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `p0-${LABEL}-${name}.png`), fullPage: true });
(async () => { const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; const S = R.caseSet();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.type() === 'prompt' ? d.accept('replica-backup-pass-1') : d.accept()); await autoDialogs(p, 'replica-backup-pass-1');
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Replica ' + LABEL); await p.fill('#cp', 'replica-ui-pass-1'); await p.fill('#cp2', 'replica-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(4).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3790'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1750.50'], ['next_payday', d]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' }); S = (await api('/api/state')).j; }, day(4));
  // 1. the original failure, through the upload screen
  await go('docs'); await p.setInputFiles('#file', [{ name: 'checking-aug.txt', mimeType: 'text/plain', buffer: Buffer.from(S.checking[0]) }]); await p.click('button:has-text("Upload")'); await p.waitForTimeout(2500);
  await p.setInputFiles('#file', [{ name: 'card-statement.txt', mimeType: 'text/plain', buffer: Buffer.from(S.cardA[0]) }]); await p.click('button:has-text("Upload")'); await p.waitForTimeout(2500);
  res.checks.uploadMessage = await p.locator('#upmsg').innerText(); await shot(p, '01-card-not-attached');
  res.checks.afterCard = await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts; const d = (await api('/api/debts')).j; const rm = (await api('/api/reminders')).j; return { types: a.map(x => x.type), debts: d.length, reminderText: JSON.stringify(rm).match(/minimum[^"]{0,60}/gi) }; });
  // 2. Payday holds optional money while no bills are on file
  await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: a.name, balance: 640 }); S = (await api('/api/state')).j; PD = null; });
  await go('payday', 'PD=null'); await p.waitForTimeout(1200); res.checks.paydayHeld = await p.evaluate(() => { const pl = PD && PD.plans.find(x => x.payDate >= new Date().toISOString().slice(0, 10)); return pl && { held: pl.held && pl.held.amount, firstAction: pl.actions[0], personal: pl.lines.filter(l => l.kind === 'personal').reduce((s, l) => s + l.amount, 0) }; });
  res.checks.paydayCard = await p.locator('#pdheld').count() === 1; await shot(p, '02-payday-held');
  // 3. a profile damaged by the old import (simulated by restoring a synthetic backup in that state, through the normal restore route)
  res.checks.damagedRestore = await p.evaluate(async ([cardA, cardB]) => { const ex = (await api('/api/export')).j; const acct = ex.accounts[0]; let id = 800000; const dId = id++;
    ex.debts.push({ id: dId, name: acct.name, balance: 323.9, apr: 18.9, min_payment: 37, due_day: 26, card_limit: 750, prov_balance: 'verified', prov_apr: 'verified', balance_date: '2026-11-21' });
    const card = t => { const lines = t.split('\n'); const g = re => { const m = t.match(re); return m ? Number(m[1].replace(/,/g, '')) : null; }; const per = t.match(/(\d+)\/(\d+)\/(\d{4}) - (\d+)\/(\d+)\/(\d{4})/); const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return { start: iso(per[3], per[1], per[2]), end: iso(per[6], per[4], per[5]), prev: g(/Previous Balance \$([\d,.]+)/), nb: g(/New Balance \$([\d,.]+)/), rows: lines.filter(l => /^\d+\/\d+  /.test(l)).map(l => { const m = l.match(/^(\d+)\/(\d+)  (.+?)  (-?)\$([\d.]+)$/); return { mo: +m[1], d: +m[2], desc: m[3], amt: (m[4] ? 1 : -1) * Number(m[5]) }; }) }; };
    for (const t of [...cardA, ...cardB]) { const c = card(t); const did = id++; ex.statements.push({ id: id++, account_id: acct.id, doc_id: did, period_start: c.start, period_end: c.end, opening: -c.prev, closing: -c.nb, reconciles: 1, format: 'card' });
      c.rows.forEach((r, k) => ex.transactions.push({ id: id++, doc_id: did, date: `${c.end.slice(0, 4)}-${String(r.mo).padStart(2, '0')}-${String(r.d).padStart(2, '0')}`, description: r.desc, type: r.amt > 0 ? 'Payment' : 'Purchase', amount: r.amt, category: 'Other', seq: k, account_id: acct.id })); }
    acct.type = 'credit card'; acct.debt_id = dId; const r = await _api('/api/import', 'POST', { data: ex }); S = (await api('/api/state')).j; IG = null; XD = null; PD = null; return r.status; }, [S.cardA, S.cardB]);
  await go('home', 'IG=null'); await p.waitForTimeout(1800); res.checks.banner = await p.locator('#igbanner').count() === 1 ? await p.locator('#igbanner').innerText() : null; await shot(p, '03-home-banner');
  res.checks.coach = await p.evaluate(async () => { const r = (await api('/api/coach2', 'POST', { q: 'How much can I spend this week?' })).j; return { validation: r.validation, answer: r.answer.slice(0, 160) }; });
  // 4. the repair screen: preview, backup, apply, undo
  await go('repair', 'RPS=null;IG=null'); await p.waitForTimeout(2000); res.checks.preview = await p.evaluate(() => RPS && RPS.items.map(it => ({ restore: it.restoreType, cards: it.cards.map(g => ({ name: g.suggestedName, statements: g.statements.length, balance: g.debt.balance })), keepsRows: it.keepsRows, replaces: it.replacesDebts.map(d => d.name) })));
  res.checks.applyDisabledBeforeBackup = await p.locator('button:has-text("Apply these fixes")').isDisabled(); await shot(p, '04-repair-preview');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.click('button:has-text("Download encrypted backup")')]); res.checks.backupDownloaded = !!dl; await p.waitForTimeout(800);
  res.checks.backupConfirmedBySystem = await p.locator('#rp_bk').isChecked(); await p.waitForTimeout(500); await p.click('button:has-text("Apply these fixes")'); await p.waitForTimeout(2500);
  res.checks.afterRepair = await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts; const d = (await api('/api/debts')).j; const ig = (await api('/api/integrity')).j; return { accounts: a.map(x => [x.type, x.name]), debts: d.map(x => [x.name, x.balance]), integrity: ig.level }; });
  await go('repair', 'RPS=null'); await p.waitForTimeout(1500); await shot(p, '05-repaired');
  await p.locator('a.chip:has-text("Undo")').first().click(); await p.waitForTimeout(2500); res.checks.afterUndo = await p.evaluate(async () => { const a = (await api('/api/accounts')).j.accounts; const d = (await api('/api/debts')).j; return { types: a.map(x => x.type), debts: d.map(x => x.name) }; });
  res.checks.homeActions = await (async () => { await go('home'); await p.waitForTimeout(1200); return p.locator('#next3 .row').count(); })();
  if (/^https?:/.test(TARGET)) { await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(2500); res.checks.offlineLoads = await p.locator('#cp, #ln, .pigtile, nav').count() > 0; await ctx.setOffline(false); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, ...res.checks }, null, 1)); await b.close(); })();
