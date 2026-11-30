// Financial Ripple Effect - the mandatory journey in the built app, run against a URL (hosted build) or a file:// path
// (single-file build). Synthetic person. From Home: preview a lunch, set a personal rule, compare options, see the rule,
// buy anyway, reconcile the purchase, preview and approve a recovery, review the recurring projection and see the evidence
// on Your path. Then the same with missing and wrongly classified data. Checks the ledger changes only through the existing
// manual-entry workflow, Home keeps three actions, offline reload, and that nothing leaves the device.
// Usage: node phase6/evidence/scripts/fre-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `fre-${LABEL}-${name}.png`), fullPage: true });
(async () => { const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://'; let ctx, p; const promptAnswer = '24';
  async function fresh() { ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); p = await ctx.newPage(); p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept(d.type() === 'prompt' ? promptAnswer : undefined)); }
  await fresh();
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  async function signup(name) { await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault'); await p.fill('#cn', name); await p.fill('#cp', 'fre-ui-pass-1'); await p.fill('#cp2', 'fre-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(6).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600); await p.evaluate(() => { window.celebrate = () => false; closeOverlay(); }); }
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { closeOverlay(); if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1300); };
  const txCount = () => p.evaluate(async () => (await api('/api/export')).j.transactions.length);
  await signup('Ripple ' + LABEL);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '2400'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1107.69'], ['next_payday', d.pay], ['emergency_saved', '1500']]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1200, due_day: d.rentDay }); await api('/api/goals', 'POST', { name: 'Apartment', target: 3000, saved: 1000, target_date: d.goalDate }); await api('/api/budgets', 'POST', { category: 'Dining', amount: 300 }); await api('/api/budgets', 'POST', { category: 'Shopping', amount: 150 });
    const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 1500 }); S = (await api('/api/state')).j; }, { pay: day(3), rentDay: Number(day(10).slice(8, 10)), goalDate: day(152) });
  // 1. my financial agreement - set a rule through the screen
  await go('ragree'); await p.selectOption('#ra_k', 'per_time'); await p.fill('#ra_c', 'Dining'); await p.fill('#ra_a', '15'); await p.click('button:has-text("Add")'); await p.waitForTimeout(900); res.checks.ruleSaved = await p.locator('text=Dining up to $15.00 each').count() === 1; await shot(p, '01-agreement');
  // 2. from Home: quick entry
  await go('home'); await p.waitForTimeout(1200); res.checks.homeActions = await p.locator('#next3 .row').count(); res.checks.homeQuickEntry = await p.locator('#rxhome').count() === 1; const tx0 = await txCount();
  await p.fill('#rxh_a', '35'); await p.fill('#rxh_i', 'Lunch'); await p.click('#rxhome button'); await p.waitForTimeout(900);
  await p.click('a[role=radio]:has-text("Debit or cash")'); await p.waitForTimeout(300); await p.fill('#rx_cat', 'Dining'); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1600);
  const full = await p.$eval('#rxres', e => e.innerText); res.checks.quick = full.slice(0, 600); res.checks.ruleShownAtDecision = /Your agreement/.test(full) && /Dining up to \$15.00 each/.test(full); await shot(p, '02-quick-purchase');
  // 3. recurring lunch + apartment + alternatives
  await p.click('#rxform details summary'); await p.check('#rx_rec'); await p.waitForTimeout(400); await p.fill('#rx_pw', '5'); await p.fill('#rx_hm', '5'); await p.selectOption('#rx_goal', { label: 'Apartment' });
  await p.click('a.chip:has-text("Add an option")'); await p.waitForTimeout(300); await p.fill('#rx_ac0', '15'); await p.click('a.chip:has-text("Add an option")'); await p.waitForTimeout(300); await p.fill('#rx_an1', 'Packed lunch'); await p.fill('#rx_ac1', '5');
  await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1600); await p.evaluate(() => document.querySelectorAll('#rxres details').forEach(d => d.open = true));
  res.checks.recurring = await p.evaluate(() => RX.pattern && [RX.pattern.weekly.spend, RX.pattern.weekly.excess, RX.pattern.averageMonth.excess, RX.pattern.annual.excess, RX.pattern.horizon.excess]);
  res.checks.apartment = await p.evaluate(() => RX.goals && RX.goals.selected && { baseline: RX.goals.selected.baseline, oneTime: RX.goals.selected.oneTime, recurring: RX.goals.selected.recurring, beyond: RX.goals.selected.shortfallBeyondContribution || null });
  res.checks.alternatives = await p.evaluate(() => RX.alternatives && RX.alternatives.options.map(o => [o.name, o.cost, o.weekly, o.averageMonth, o.keepsVsFirst]));
  await shot(p, '03-recurring-apartment-alternatives');
  // 4. ways to pay, pay-later with explicit terms
  await p.click('a.chip:has-text("Compare ways to pay")'); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('#rxres details').forEach(d => d.open = true)); res.checks.methods = await p.evaluate(() => RX.methods && RX.methods.options.map(o => o.method)); await shot(p, '04-payment-methods');
  await p.click('a[role=radio]:has-text("Pay later")'); await p.waitForTimeout(400); await p.fill('#rx_amt', '120'); await p.fill('#rx_item', 'Headphones'); await p.fill('#rx_cat', 'Electronics'); await p.uncheck('#rx_rec'); await p.waitForTimeout(300); await p.fill('#rx_bn', '4'); await p.fill('#rx_bi', '14'); await p.fill('#rx_bf', day(0));
  await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1600); await p.evaluate(() => document.querySelectorAll('#rxres details').forEach(d => d.open = true)); res.checks.bnpl = await p.evaluate(() => RX.bnpl && RX.bnpl.installments.map(i => [i.date, i.amount, i.near.length])); await shot(p, '05-pay-later');
  // 5. back to the lunch: buy it anyway (a decision, not a transaction)
  await p.click('a[role=radio]:has-text("Debit or cash")'); await p.waitForTimeout(300); await p.fill('#rx_amt', '35'); await p.fill('#rx_item', 'Lunch'); await p.fill('#rx_cat', 'Dining'); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1500);
  await p.click('#rxres button:has-text("Buy it anyway")'); await p.waitForTimeout(1200); res.checks.txAfterPreviewsAndDecision = (await txCount()) - tx0;
  // 6. decision memory: add the purchase through the existing manual-entry workflow, matched once
  await go('rdec'); await p.locator('a.chip:has-text("Add it as spent now")').first().click(); await p.waitForTimeout(1800); res.checks.txAfterReconcile = (await txCount()) - tx0;
  res.checks.decision = await p.evaluate(async () => { const d = (await api('/api/ripple/decisions')).j.decisions[0]; return { status: d.status, reconciled: d.reconciled, actual: d.actual_amount, predicted: d.amount, overrode: d.overrode }; }); await go('rdec', 'RXDEC=null'); await shot(p, '06-decision-memory');
  // 7. recovery: $175 vs $75, approve the flexible-budget option, see it listed with undo
  await go('rrec', 'RXRECIN=null;RXREC=null'); await p.fill('#rr_p', '75'); await p.fill('#rr_a', '175'); await p.click('button:has-text("Show my options")'); await p.waitForTimeout(1300);
  res.checks.recoveryOptions = await p.evaluate(() => RXREC.options.map(o => [o.key, o.feasible, o.perWeek || o.amount || null])); await shot(p, '07-recovery-options');
  await p.locator('button:has-text("Approve this change")').first().click(); await p.waitForTimeout(1500); await go('rrec'); res.checks.planChangeUndoable = await p.locator('a.chip:has-text("Undo")').count() === 1; await shot(p, '08-recovery-applied');
  // 8. outcomes on Your path (existing screen)
  await go('progress', 'OUTV=null;PATHV=null'); await p.waitForTimeout(1800); res.checks.pathShowsDecisions = await p.locator('h3:has-text("Purchase decisions")').count() === 1; const h3 = await p.$('h3:has-text("Purchase decisions")'); if (h3) await h3.evaluate(e => e.scrollIntoView()); await shot(p, '09-outcomes');
  res.checks.homeActionsAfter = await (async () => { await go('home'); await p.waitForTimeout(1000); return p.locator('#next3 .row').count(); })();
  // 9. missing data: a second person with no balance - consequences withheld
  await ctx.close(); await fresh(); await signup('Ripple missing ' + LABEL);
  await p.evaluate(async d => { for (const [key, value] of [['pay_schedule', 'biweekly'], ['paycheck_amount', '1107.69'], ['next_payday', d]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' }); S = (await api('/api/state')).j; }, day(3));
  await go('ripple', "RXIN={amount:40,item:'Dinner',category:'Dining',method:'debit',recurring:false,perWeek:5,alts:[]};RX=null"); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1500);
  res.checks.missingData = await p.evaluate(() => ({ gate: RX.gate.level, ripple: !!RX.ripple, safe: RX.single.overSafe, withheld: !!RX.withheld })); await shot(p, '10-missing-data');
  // wrongly classified: a "Chime" debt invented from a positive Chime checking account
  await p.evaluate(async d => { const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Chime Checking', balance: 400 }); await api('/api/debts', 'POST', { name: 'Chime', balance: 400, min_payment: 400, due_day: d }); S = (await api('/api/state')).j; }, Number(day(2).slice(8, 10)));
  await go('ripple'); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1500); res.checks.misclassified = await p.evaluate(() => ({ gate: RX.gate.level, quarantined: RX.gate.quarantined.map(q => q.name), newShortage: RX.ripple ? RX.ripple.firstShortage.newShortage : null })); await shot(p, '11-misclassified-held-back');
  // offline reload
  if (/^https?:/.test(TARGET)) { await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(2500); res.checks.offlineLoads = await p.locator('#cp, #ln, .pigtile, nav').count() > 0; await ctx.setOffline(false); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, ...res.checks }, null, 1)); await b.close(); })();
