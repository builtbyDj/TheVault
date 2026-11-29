// Browser demonstration of the repaired coach: the ten acceptance questions asked in the built app (synthetic person,
// same numbers as test/coach-fixture.js). Writes screenshots and a JSON transcript with every answer and its checks.
// Usage: node phase5/evidence/scripts/coach-repair-ui.js http://127.0.0.1:PORT/ phase5/evidence/screenshots phase5/evidence/out/coach-repair-ui.json
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const URL0 = process.argv[2], SHOTS = process.argv[3], OUT = process.argv[4];
const QS = [
  ['1', 'I got a $300 monthly raise and want to move into a $1,400 apartment. Can I still pay off my Visa by next year?'],
  ['2', 'If I spend $35 on lunch five days a week instead of my $15 a day budget, what happens to my moving goal in five months?'],
  ['3', 'If I use SpotMe today, what happens to my next paycheck and bills?'], ['3b', '$100'],
  ['4', 'If I buy a $200 jacket with Afterpay, which future obligations are affected?'],
  ['5', 'When will this specific credit card be paid off?'], ['5b', 'Visa'],
  ['6', 'Should I build emergency savings instead of making extra debt payments?'],
  ['7', 'I overspent this week. How do I recover without missing bills?'],
  ['8', 'Based on my confirmed Financial DNA, which habit should I work on first?'],
  ['9', 'My salary is going from $54,000 to $75,000. What does that change?'],
  ['10', 'Which goals can I realistically accomplish in six months?'],
];
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800); await p.fill('#cn', 'Repair demo'); await p.fill('#cp', 'repair-ui-pass-1'); await p.fill('#cp2', 'repair-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(5).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '2400'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1107.69'], ['next_payday', d.pay]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    for (const [name, amount, due_day] of [['Rent', 1200, 1], ['Phone', 60, 9], ['Car insurance', 140, 14]]) await api('/api/bills', 'POST', { name, amount, due_day });
    for (const [name, balance, apr, min_payment, due_day] of [['Visa', 9000, 24.99, 270, 22], ['Store card', 400, 29, 25, 26]]) await api('/api/debts', 'POST', { name, balance, apr, min_payment, due_day, interest_method: 'monthly' });
    await api('/api/goals', 'POST', { name: 'Emergency fund', target: 3600, saved: 0, target_date: d.year }); await api('/api/goals', 'POST', { name: 'Moving fund', target: 1200, saved: 0 });
    const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 1500 });
    await api('/api/facts', 'POST', { area: 'habits', key: 'avoid_reviewing', value: 'sometimes', kind: 'confirmed' }); await api('/api/dna/profile', 'POST', { key: 'avoider', decision: 'confirmed' }); }, { pay: day(3), year: day(365) });
  await p.evaluate(() => { tab = 'coach'; render(); }); await p.waitForTimeout(1500);
  const log = [];
  for (const [id, q] of QS) { const r = await p.evaluate(async q => (await api('/api/coach2', 'POST', { q })).j, q); log.push({ id, q, source: r.source, intent: r.intent, answer: r.answer, read: r.read, assumptions: r.assumptions, validation: r.validation, withheld: r.withheld, resolved: r.resolved, continued: r.continued, options: r.options });
    await p.evaluate(({ q, r }) => { CH.push({ me: 1, t: q }); CH.push({ t: r.answer, r }); render(); document.querySelectorAll('#chat details').forEach(d => d.open = true); }, { q, r }); await p.waitForTimeout(400);
    if (!/b$/.test(id) && !['3', '5'].includes(id)) { await p.locator('#chat .bubble.ai').last().screenshot({ path: path.join(SHOTS, `repair-${id.padStart(2, '0')}.png`) }); }
    if (['3b', '5b'].includes(id)) { await p.locator('#chat .bubble').nth(-3).screenshot({ path: path.join(SHOTS, `repair-${id.replace('b', '').padStart(2, '0')}-ask.png`) }); await p.locator('#chat .bubble.ai').last().screenshot({ path: path.join(SHOTS, `repair-${id.replace('b', '').padStart(2, '0')}.png`) }); } }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ errors: errs, transcript: log }, null, 2));
  console.log(JSON.stringify({ errors: errs, answered: log.length, withheld: log.filter(x => x.withheld).length, validated: log.filter(x => x.validation === 'passed').length }));
  await b.close(); })();
