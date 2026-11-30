// Visual Financial Challenge Engine in the built app (synthetic person). Checks: the trackers render with the fixture numbers,
// keyboard access to a column, a no-spend day recorded by tap, lifecycle buttons, the printable view, phone and desktop
// widths, reload while offline, backup and restore, and that no request leaves the site.
// Usage: node phase6/evidence/scripts/vfc-ui.js http://127.0.0.1:PORT/ <shots dir> <out.json>
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [URL0, SHOTS, OUT] = process.argv.slice(2); const res = { errors: [], external: [], checks: {} };
(async () => { const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const origin = new URL(URL0).origin;
  p.on('pageerror', e => res.errors.push(e.message)); p.on('dialog', d => d.accept(d.type() === 'prompt' ? '25' : undefined)); p.on('request', r => { if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url())) res.external.push(r.url()); });
  await p.goto(URL0); await p.waitForTimeout(1800); await p.fill('#cn', 'Challenge demo'); await p.fill('#cp', 'vfc-ui-pass-1'); await p.fill('#cp2', 'vfc-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(4).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '2400'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1107.69'], ['next_payday', d.pay], ['emergency_saved', '1730']]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); for (const [name, target, saved] of [['Car insurance', 600, 240], ['Dog care', 300, 180], ['Vacation', 1500, 450], ['Christmas', 800, 160], ['Car repairs', 500, 350]]) await api('/api/goals', 'POST', { name, target, saved });
    await api('/api/debts', 'POST', { name: 'Visa', balance: 500, apr: 24.99, min_payment: 25, due_day: 20, interest_method: 'monthly' }); await api('/api/game'); const dd = (await api('/api/debts')).j[0]; await api('/api/debts/' + dd.id, 'PUT', { balance: 185 }); await api('/api/game');
    await api('/api/vfc/settings', 'POST', { emergencyTarget: 1000 }); S = (await api('/api/state')).j; }, { pay: day(3) });
  // a no-spend challenge and a card challenge, created in the screen's own form
  await p.evaluate(() => { tab = 'challenges'; VSUB = 'overview'; render(); }); await p.waitForTimeout(1500);
  await p.click('button:has-text("Start a challenge")'); await p.selectOption('#vn_t', 'nospend15'); await p.waitForTimeout(300); await p.click('#vcnew button:has-text("Preview")'); await p.waitForTimeout(600); res.checks.previewShown = await p.locator('#vcnew .q').count() > 0;
  await p.click('#vcnew button:has-text("Approve and start")'); await p.waitForTimeout(1200);
  await p.locator('.vc-day:not(.future)').first().click(); await p.waitForTimeout(1200); res.checks.dayRecorded = await p.locator('.vc-day.kept.self').count();
  await p.click('button:has-text("Start a challenge")'); await p.selectOption('#vn_t', 'cardzero'); await p.waitForTimeout(300); await p.click('#vcnew button:has-text("Approve and start")'); await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(SHOTS, 'vfc-overview-phone.png'), fullPage: true });
  await p.locator('a.chip:has-text("Pause")').first().click(); await p.waitForTimeout(900); res.checks.paused = await p.locator('.pill:has-text("paused")').count(); await p.locator('a.chip:has-text("Resume")').first().click(); await p.waitForTimeout(900);
  // sinking columns, keyboard
  await p.evaluate(() => { VSUB = 'sinking'; VSEL = null; render(); }); await p.waitForTimeout(1500);
  res.checks.sinkingTotals = await p.evaluate(() => [...document.querySelectorAll('.card .row')].filter(r => /Total target|Set aside|Remaining/.test(r.textContent)).map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  await p.locator('.vc-col').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500); res.checks.keyboardOpensColumn = await p.locator('.vc-col[aria-expanded="true"]').count() === 1; res.checks.columnLabels = await p.$$eval('.vc-col', els => els.map(e => e.getAttribute('aria-label')));
  await p.screenshot({ path: path.join(SHOTS, 'vfc-sinking-phone.png'), fullPage: true });
  await p.evaluate(() => { VSUB = 'debt'; render(); }); await p.waitForTimeout(1500); res.checks.debtGridLabel = await p.$$eval('[role=img]', els => els.map(e => e.getAttribute('aria-label')).filter(x => /Visa/.test(x))); await p.screenshot({ path: path.join(SHOTS, 'vfc-debt-phone.png'), fullPage: true });
  // milestones: 500 -> 185 reached 25% and 50% (typed, so self-reported); borrowing back up to 300 keeps them and lowers current progress
  await p.evaluate(async () => { const dd = (await api('/api/debts')).j[0]; await api('/api/debts/' + dd.id, 'PUT', { balance: 300 }); S = (await api('/api/state')).j; VDEBT = null; render(); }); await p.waitForTimeout(1500);
  res.checks.milestonesAfterBorrowing = await p.evaluate(() => VDEBT && VDEBT.debts[0].milestones.map(m => m.threshold + ':' + m.basis + ':' + m.status)); res.checks.bestSoFarShown = await p.locator('text=Best so far').count() > 0; res.checks.belowBestNote = await p.locator('text=The balance has gone up since then').count() > 0;
  await p.screenshot({ path: path.join(SHOTS, 'vfc-debt-milestones-phone.png'), fullPage: true });
  await p.locator('a.chip:has-text("Fix a wrong balance")').first().click(); await p.waitForTimeout(1500); res.checks.afterCorrection = await p.evaluate(() => VDEBT && VDEBT.debts[0].milestones.map(m => m.threshold + ':' + m.status));
  await p.locator('a.chip:has-text("That was a correction")').first().click(); await p.waitForTimeout(1500); res.checks.afterWithdraw = await p.evaluate(() => VDEBT && VDEBT.debts[0].milestones.map(m => m.threshold + ':' + m.status));
  await p.evaluate(() => { tab = 'progress'; OUTV = null; PATHV = null; render(); }); await p.waitForTimeout(2500); res.checks.pathShowsChallengeResults = await p.locator('h3:has-text("Challenges: results")').count() === 1;
  res.checks.pathLabels = await p.evaluate(() => (OUTV.challenges || []).map(o => o.title + ' | ' + o.adherence.state + ' | ' + o.improvement + ' | ' + o.confidence));
  const ch = await p.$('h3:has-text("Challenges: results")'); if (ch) { await ch.evaluate(e => e.scrollIntoView()); await p.screenshot({ path: path.join(SHOTS, 'vfc-path-results-phone.png'), fullPage: true }); }
  await p.evaluate(() => { tab = 'challenges'; render(); });
  await p.evaluate(() => { VSUB = 'emergency'; render(); }); await p.waitForTimeout(1500); res.checks.jarLabel = await p.$eval('[role=img][aria-label^="Emergency"]', e => e.getAttribute('aria-label')); await p.screenshot({ path: path.join(SHOTS, 'vfc-emergency-phone.png'), fullPage: true });
  await p.evaluate(() => { VSUB = 'mastery'; render(); }); await p.waitForTimeout(1500); await p.locator('details.no-print summary').nth(2).click(); await p.locator('details.no-print[open] a.chip').first().click(); await p.waitForTimeout(1200);
  res.checks.masteryAfterScenario = await p.$$eval('.vc-seg[role=img]', els => els.map(e => e.getAttribute('aria-label'))[2]); await p.screenshot({ path: path.join(SHOTS, 'vfc-mastery-phone.png'), fullPage: true });
  // print view (monochrome) and desktop width
  await p.evaluate(() => { VSUB = 'sinking'; render(); }); await p.waitForTimeout(1200); await p.emulateMedia({ media: 'print' }); await p.screenshot({ path: path.join(SHOTS, 'vfc-sinking-print.png'), fullPage: true }); res.checks.printHidesNav = await p.evaluate(() => [...document.querySelectorAll('.no-print')].every(e => getComputedStyle(e).display === 'none')); await p.emulateMedia({ media: 'screen' });
  await p.setViewportSize({ width: 1280, height: 900 }); await p.evaluate(() => { VSUB = 'debt'; render(); }); await p.waitForTimeout(1200); res.checks.noHorizontalScroll = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); await p.screenshot({ path: path.join(SHOTS, 'vfc-debt-desktop.png'), fullPage: true });
  // backup and restore round trip
  const before = await p.evaluate(async () => (await api('/api/vfc')).j.active.map(c => c.template + ':' + c.status).sort().join(','));
  res.checks.restore = await p.evaluate(async () => { const ex = (await api('/api/export')).j; const r = await api('/api/import', 'POST', { data: ex }); return r.status; }); const after = await p.evaluate(async () => (await api('/api/vfc')).j.active.map(c => c.template + ':' + c.status).sort().join(','));
  res.checks.restoreKeepsChallenges = before === after && before.length > 0; res.checks.before = before;
  // offline reload
  await p.setViewportSize({ width: 390, height: 860 }); await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(2500); res.checks.offlineLoads = await p.locator('#cp, #ln, .pigtile, nav').count() > 0; await ctx.setOffline(false);
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ errors: res.errors.length, external: res.external.length, ...res.checks }, null, 1)); await b.close(); })();
