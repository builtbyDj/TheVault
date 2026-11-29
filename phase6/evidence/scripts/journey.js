// FLI-13.21 full browser journey in one profile: intake (a statement through Add a month) -> review and save -> simulation ->
// goal -> payday plan approved -> reminder -> paycheck confirmed -> a raise confirmed -> updated projection, path, review,
// journal and manual. Synthetic data only. Usage: node journey.js <url> [screenshots dir]
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const SAMPLE = require('../../../src/sample');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-journey-')); const now = new Date(); const mon = SAMPLE.twoAccounts(now.getUTCFullYear(), now.getUTCMonth() === 0 ? 12 : now.getUTCMonth());
  fs.writeFileSync(path.join(tmp, 'statement.txt'), mon.a);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Journey UI'); await p.fill('#cp', 'journey-ui-pass-1'); await p.fill('#cp2', 'journey-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(2).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; window.confetti = () => {}; });
  const go = async t => { await p.evaluate(t => { [window.p1reset, window.p2reset, window.p3reset, window.p4reset, window.p5reset, window.p6reset].forEach(f => { try { f && f(); } catch (e) {} }); tab = t; render(); }, t); await p.waitForTimeout(1600); };
  const txt = () => p.evaluate(() => document.body.innerText); const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  // 1-2 intake and review
  await go('addmonth'); await p.setInputFiles('#amf', [path.join(tmp, 'statement.txt')]); await p.waitForTimeout(3500); let t = await txt();
  out.steps.intakeReview = /matches the statement's balances to the penny/.test(t); await shot('j1-review');
  await p.click('button:has-text("Save all")'); await p.waitForTimeout(2500); out.steps.saved = await p.evaluate(async () => (await api('/api/transactions')).j.length > 5);
  // pay setup and bills, as a person would type them on Plan
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', d.pay]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: Number(d.rent.slice(8, 10)) }); await api('/api/bills', 'POST', { name: 'Other bills', amount: 1600, due_day: 25 }); }, { pay: day(0), rent: day(2) });
  // 3 simulation
  await go('sim'); await p.fill('#sm_currentRent', '1230'); await p.fill('#sm_newRent', '1370'); await p.click('button:has-text("Simulate")'); await p.waitForTimeout(1500); out.steps.simulation = /Free each month/.test(await txt()); await shot('j2-sim');
  // 4 goal
  await go('architect'); await p.fill('#aw_n0', 'Emergency fund'); await p.fill('#aw_t0', '1200'); await p.click('button:has-text("Plan these over 12 months")'); await p.waitForTimeout(1200); await p.click('button:has-text("Add these as my goals")'); await p.waitForTimeout(1500);
  out.steps.goal = await p.evaluate(async () => (await api('/api/goals')).j.some(g => g.name === 'Emergency fund'));
  // 5 payday plan approved
  await go('payday'); await p.waitForTimeout(1200); const ap = p.locator('button:has-text("Approve this plan")').first(); if (await ap.count()) { await ap.click(); await p.waitForTimeout(1800); }
  out.steps.planApproved = /Approved \d{4}-\d{2}-\d{2}/.test(await txt()); await shot('j3-payday');
  // 6 reminder
  await go('home'); t = await txt(); out.steps.reminder = /Rent due in 2 days/.test(t) || /Payday today/.test(t);
  // 7 confirmation: the paycheck that arrived
  out.steps.paycheckConfirmed = await p.evaluate(async d => { const r = await api('/api/payday/start', 'POST', { actual: 1476.92 }); return r.ok; }, day(0));
  // 8 a raise, then the updated projection everywhere
  const before = await p.evaluate(async () => (await api('/api/roadmap')).j.freeMonthly);
  await go('changes'); await p.fill('#ch_newPaycheck', '1800'); await p.fill('#ch_effectiveDate', day(0)); await p.click('button:has-text("Show what changes")'); await p.waitForTimeout(1500); await p.click('button:has-text("This happened - confirm it")'); await p.waitForTimeout(2000);
  const after = await p.evaluate(async () => (await api('/api/roadmap')).j.freeMonthly); out.steps.updatedProjection = { before, after, moved: after > before };
  await go('roadmap'); out.steps.roadmapShows = (await txt()).includes(after.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  await go('progress'); out.steps.path = /Stage \d of 7/.test(await txt());
  await go('journal'); out.steps.journal = /Raise or promotion/.test(await txt());
  await go('manual'); out.steps.manual = /My Personal Financial Operating Manual/.test(await txt()); await shot('j4-manual');
  console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); console.log(JSON.stringify(out, null, 1)); process.exit(1); });
