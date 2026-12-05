// Browser test of the multiple-accounts flow in the SINGLE-FILE app opened from disk (file://).
// Run: npm run build:web && npm run test:e2e   (needs Playwright + Chromium installed; not part of `npm test`).
// Fails on any console error or page error. Uses made-up statements only.
const { autoDialogs } = require('../reengineering/evidence/scripts/vdlg-auto');
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
let chromium; try { ({ chromium } = require('playwright')); } catch { console.error('Playwright is not installed - skipping the browser test.'); process.exit(2); }
const SAMPLE = require('../src/sample');
const file = path.join(__dirname, '..', 'dist', 'the-vault.html'); if (!fs.existsSync(file)) { console.error('Build first: npm run build:web'); process.exit(1); }
const shots = process.env.E2E_SHOTS || null;
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-e2e-')); const mar = SAMPLE.twoAccounts(2026, 3);
  fs.writeFileSync(path.join(tmp, 'chime-march.txt'), mar.a); fs.writeFileSync(path.join(tmp, 'creditunion-march.txt'), mar.b);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 400, height: 860 } }); const errors = [];
  p.on('pageerror', e => errors.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept()); await autoDialogs(p); const step = []; const ok = (c, msg) => { if (!c) throw new Error('FAILED: ' + msg); step.push('✓ ' + msg); };
  const go = async t => { await p.evaluate(t => { tab = t; render(); }, t); await p.waitForTimeout(900); }; const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  await p.goto('file://' + file); await p.waitForTimeout(1500);
  await p.fill('#cn', 'Riley'); await p.fill('#cp', 'riley-pass-1234'); await p.fill('#cp2', 'riley-pass-1234'); await p.click('text=Next: make your avatar'); await p.click('text=Create my Vault'); await p.waitForTimeout(1800);
  await p.evaluate(() => { window.celebrate = () => false; window.confetti = () => {}; }); ok(await p.$('#topbar'), 'profile created');
  // both accounts' statements in one upload
  await go('addmonth'); await p.setInputFiles('#amf', [path.join(tmp, 'chime-march.txt'), path.join(tmp, 'creditunion-march.txt')]); await p.waitForTimeout(3500);
  let t = await p.innerText('#app'); ok((t.match(/matches the statement's balances to the penny/g) || []).length === 2, 'each file reconciles on its own'); ok(/Choose the account before saving/.test(t), 'the second (new) account is not guessed');
  await shot('e2e-1-review');
  const sels = await p.$$('#app select'); const acctSel = []; for (const s of sels) if ((await s.innerText()).includes("It's a new account")) acctSel.push(s);
  await acctSel[1].selectOption('new'); await p.waitForTimeout(400); await p.fill('input[placeholder^="Name (e.g. Credit union"]', 'Credit union checking');
  await p.click('button:has-text("Save all")'); await p.waitForTimeout(2500); t = await p.innerText('#app'); ok(/Added 19 transactions/.test(t), 'both statements saved (11 + 8)'); await shot('e2e-2-done');
  // a bill, then the questions
  await p.evaluate(async () => { await api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 3 }); }); await p.waitForTimeout(500);
  await go('questions'); await p.waitForTimeout(1500); t = await p.innerText('#app'); ok(/Is this you moving your own money\?/.test(t), 'a transfer question is asked'); ok(/Which account pays Rent/.test(t), 'which-account-pays question is asked'); await shot('e2e-3-questions');
  const xq = p.locator('.q', { hasText: 'Is this you moving your own money?' }).first(); await xq.locator('button', { hasText: 'Yes, my own money' }).click(); await p.waitForTimeout(1800);
  const bq = p.locator('.q', { hasText: 'Which account pays Rent' }).first(); await bq.locator('button', { hasText: '(suggested)' }).click(); await p.waitForTimeout(1800);
  const dq = p.locator('.q', { hasText: 'paycheck land' }).first(); if (await dq.count()) { await dq.locator('button').first().click(); await p.waitForTimeout(1500); }
  const bills = await p.evaluate(async () => (await api('/api/bills')).j); ok(bills[0].paid_from_account_id != null, 'bill paying account set from the suggestion');
  // payday per account
  await go('payday'); await p.waitForTimeout(1500); await p.selectOption('#ps_sch', 'semi-monthly'); await p.fill('#ps_amt', '1500'); await p.fill('#ps_next', new Date().toISOString().slice(0, 8) + '01'); await p.fill('#ps_days', '1,16');
  await p.click('text=Save pay setup'); await p.waitForTimeout(2500); t = await p.innerText('#app'); ok(/By account/.test(t), 'payday shows the per-account view'); ok(/All accounts/.test(t), 'combined totals shown');
  const plans = await p.evaluate(async () => (await api('/api/payday')).j.plans); ok(plans.every(pl => !pl.byAccount || Math.abs(pl.byAccount.accounts.reduce((s, a) => s + a.obligations, 0) - pl.byAccount.combined.obligations) < 0.01), 'per-account totals add up to the combined totals');
  ok(plans.some(pl => pl.byAccount && pl.byAccount.moves.some(m => /Credit union/.test(m.toName))), 'a move to the account that pays rent is planned'); await shot('e2e-4-payday');
  await go('accts'); t = await p.innerText('#app'); ok(/Moved between your accounts/.test(t), 'moved-between-accounts summary shown'); await shot('e2e-5-accounts');
  await go('spend'); await p.waitForTimeout(1500); t = await p.innerText('#app'); ok(/All accounts/.test(t), 'transaction list has an account filter');
  await b.close(); console.log(step.join('\n'));
  if (errors.length) { console.error('Console/page errors:\n' + errors.join('\n')); process.exit(1); } console.log('No console or page errors.');
})().catch(e => { console.error(e.message); process.exit(1); });
