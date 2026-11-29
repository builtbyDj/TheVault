// Browser demonstration for the AI Coach review: the shipped coach answering in the app (synthetic data).
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3];
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800); await p.fill('#cn', 'Review'); await p.fill('#cp', 'review-ui-pass-1'); await p.fill('#cp2', 'review-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(3).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', d.pay], ['emergency_saved', '400']]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: Number(d.rent.slice(8, 10)) }); await api('/api/debts', 'POST', { name: 'Visa', balance: 2400, apr: 24.99, min_payment: 70, due_day: Number(d.visa.slice(8, 10)), interest_method: 'daily' }); await api('/api/debts', 'POST', { name: 'Store card', balance: 650, apr: 29.99, min_payment: 35, due_day: 22, interest_method: 'monthly' }); }, { pay: day(3), rent: day(6), visa: day(4) });
  await p.evaluate(() => { tab = 'coach'; render(); }); await p.waitForTimeout(1500);
  const ask = async q => { await p.fill('#cq2', q); await p.click('button:has-text("Send")'); await p.waitForTimeout(1800); };
  await ask("What's due this week?"); await p.evaluate(() => document.querySelectorAll('#chat details').forEach(d => d.open = true)); await p.locator('#chat').screenshot({ path: path.join(SHOTS, 'review-1-evidence.png') });
  await ask('Which card should I pay first?'); await ask('When will that card be paid off?'); await p.locator('#chat').screenshot({ path: path.join(SHOTS, 'review-2-followup.png') });
  await ask('I got a $300 a month raise and want to move to a $1,400 apartment, can I do it and still pay off my Visa by next year?'); await p.locator('#chat').screenshot({ path: path.join(SHOTS, 'review-3-complex.png') });
  await p.evaluate(() => { tab = 'consent'; p5reset(); render(); }); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(SHOTS, 'review-4-ai-off.png'), fullPage: true });
  console.log(JSON.stringify({ errors: errs })); await b.close(); })();
