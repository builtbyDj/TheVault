// Financial Ripple Effect corrections (owner review 2026-11-30) in the built app: hosted URL or file:// single-file build.
// Synthetic person. A: confirm a goal contribution on Goal Architect, then see the real goal timeline in Before I Buy
// (one-time vs recurring, no fixed month). C: buy anyway, open recovery from Decisions I made (nothing retyped), see the
// context, Rebuild on Payday, approve, check the Payday plan changed by exactly the overspend, undo. B: before/after
// comparison on the agreement, Decisions I made and Your path. Checks errors, outside requests and the ledger.
// Usage: node phase6/evidence/scripts/frc-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `frc-${LABEL}-${name}.png`), fullPage: true });
(async () => { const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); p.on('dialog', d => d.accept());
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.goto(TARGET); await p.waitForTimeout(2200); if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault');
  await p.fill('#cn', 'Corrections ' + LABEL); await p.fill('#cp', 'frc-ui-pass-1'); await p.fill('#cp2', 'frc-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(9).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2600);
  await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1400); };
  const txCount = () => p.evaluate(async () => (await api('/api/export')).j.transactions.length);
  // fixture: $2,400/month take-home every two weeks, rent $1,200 due tomorrow (before payday), Visa $35 minimum, checking $1,500, Apartment $3,000 with $1,000 saved
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '2400'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1107.69'], ['next_payday', d.pay], ['emergency_saved', '1500']]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1200, due_day: d.rentDay }); await api('/api/debts', 'POST', { name: 'Visa', balance: 800, apr: 24, min_payment: 35, due_day: d.visaDay }); await api('/api/goals', 'POST', { name: 'Apartment', target: 3000, saved: 1000 });
    const a = (await api('/api/accounts')).j.accounts[0]; await api('/api/accounts/' + a.id, 'PUT', { name: 'Checking', balance: 1500 }); S = (await api('/api/state')).j; }, { pay: day(3), rentDay: Number(day(1).slice(8, 10)), visaDay: Number(day(6).slice(8, 10)) });
  const tx0 = await txCount();
  // A1. Goal Architect: the contribution is proposed (labelled) until the person confirms $400
  await go('architect', 'RXGS=null'); await p.waitForTimeout(800); const gsTxt = await p.locator('h3:has-text("Monthly contributions")').locator('..').innerText(); res.checks.proposedLabelled = /proposed contribution from Goal Architect/.test(gsTxt);
  const gid = await p.evaluate(() => RXGS.goals[0].id); await p.fill('#gs_' + gid, '400'); await p.click(`button[onclick="rxGsSet(${gid})"]`); await p.waitForTimeout(1500);
  res.checks.confirmed = await p.evaluate(async () => (await api('/api/ripple/goal-schedule')).j.goals[0]); await p.locator('h3:has-text("Monthly contributions")').scrollIntoViewIfNeeded(); await shot(p, '01-goal-contribution-confirmed');
  // A2. Before I Buy: $20 lunch vs a $15 allowance, five days a week, money that would go to the Apartment
  await go('ripple', `RXIN={amount:20,item:'Lunch',category:'Dining',method:'debit',allowance:15,goalId:${gid},recurring:true,perWeek:5,horizonMonths:5,alts:[]};RX=null`); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1800);
  await p.evaluate(() => document.querySelectorAll('#rxres details').forEach(d => d.open = true));
  res.checks.goalTimeline = await p.evaluate(() => { const g = RX.goals.selected; return { basis: g.basis, monthly: g.monthly, baseline: g.baseline.months, oneTime: [g.oneTime.reduction, g.oneTime.ifNotMadeUp.months, g.oneTime.ifNotMadeUp.delayMonths], recurring: [g.recurring.reduction, g.recurring.monthly, g.recurring.months, g.recurring.delayMonths], combined: g.combined && g.combined.months }; });
  const goalSec = await p.locator('details[data-sec="goals"]'); res.checks.goalText = (await goalSec.innerText()).slice(0, 700); await goalSec.scrollIntoViewIfNeeded(); await goalSec.screenshot({ path: path.join(SHOTS, `frc-${LABEL}-02-goal-timeline.png`) });
  // C1. a $175 concert against a $75 allowance - bought anyway (a decision, not a transaction)
  await go('ripple', "RXIN={amount:175,item:'Concert tickets',category:'Entertainment',method:'debit',allowance:75,recurring:false,perWeek:5,alts:[]};RX=null"); await p.click('button:has-text("Show me the ripple")'); await p.waitForTimeout(1600);
  await p.click('#rxres button:has-text("Buy it anyway")'); await p.waitForTimeout(1200); res.checks.txAfterDecision = (await txCount()) - tx0;
  // C2. recovery opened from the decision: planned and actual are carried, the context is shown
  await go('rdec', 'RXDEC=null'); await p.locator('a.chip:has-text("Plan recovery")').first().click(); await p.waitForTimeout(2200);
  res.checks.recoveryCarried = await p.evaluate(() => ({ planned: RXRECIN.planned, actual: RXRECIN.actual, decisionId: !!RXRECIN.decisionId, over: RXREC.over, item: RXREC.context.decision && RXREC.context.decision.item, inRecords: RXREC.context.inRecords, bills: RXREC.context.bills.map(x => [x.name, x.amount, x.covered]), debts: RXREC.context.debtPayments.map(x => [x.name, x.amount]), balances: RXREC.context.balances.map(x => [x.name, x.balance]), goals: RXREC.context.goals.map(x => [x.name, x.baseline && x.baseline.months, x.oneTime && x.oneTime.ifNotMadeUp.months]), plan: RXREC.context.plan && RXREC.context.plan.payDate, options: RXREC.options.map(o => [o.key, o.feasible]) }));
  await shot(p, '03-recovery-context');
  // C3. Rebuild on Payday: the same numbers appear there; approve; the plan changes by exactly $100; undo
  const before = await p.evaluate(async () => { const pl = (await api('/api/payday')).j.plans.find(x => x.payDate >= new Date().toISOString().slice(0, 10)); return { date: pl.payDate, personal: pl.lines.find(l => l.kind === 'personal').amount, unallocated: pl.unallocated }; });
  await p.click('button:has-text("Rebuild on Payday")'); await p.waitForTimeout(2500); res.checks.onPayday = await p.evaluate(() => tab) === 'payday'; const card = await p.locator('#rxpd').innerText(); res.checks.paydayCardCarries = { item: /Concert tickets/.test(card), over: /\$100\.00/.test(card), rent: /Rent/.test(card), visa: /Visa/.test(card), balance: /\$1,500\.00/.test(card), recalculated: /paycheck plan, recalculated/.test(card) };
  await p.locator('#rxpd').screenshot({ path: path.join(SHOTS, `frc-${LABEL}-04-payday-recovery.png`) });
  await p.click('#rxpd button:has-text("Approve this rebuilt plan")'); await p.waitForTimeout(2500);
  const after = await p.evaluate(async d => { const pl = (await api('/api/payday')).j.plans.find(x => x.payDate === d); return { personal: pl.lines.find(l => l.kind === 'personal').amount, unallocated: pl.unallocated, adjusted: !!pl.adjusted }; }, before.date);
  res.checks.rebuild = { personalBefore: before.personal, personalAfter: after.personal, cut: Math.round((before.personal - after.personal) * 100) / 100, unallocatedUp: Math.round((after.unallocated - before.unallocated) * 100) / 100, adjusted: after.adjusted };
  await shot(p, '05-payday-rebuilt'); res.checks.undoShown = await p.locator('#rxpd a.chip:has-text("Undo")').count() === 1;
  await p.click('#rxpd a.chip:has-text("Undo")'); await p.waitForTimeout(2500); res.checks.undone = await p.evaluate(async d => (await api('/api/payday')).j.plans.find(x => x.payDate === d).lines.find(l => l.kind === 'personal').amount, before.date) === before.personal;
  await p.evaluate(() => rxPdClose()); await p.waitForTimeout(600);
  // B. comparable periods. The person sets a rule on the agreement screen; then a synthetic backup is restored through the existing
  // restore route with 8 weeks of statements: $35 weekday lunches for 4 weeks before the rule, $15 for the 4 weeks since, and the rule dated 28 days ago.
  await go('ragree', 'RXAG=null'); await p.selectOption('#ra_k', 'per_time'); await p.fill('#ra_c', 'Dining'); await p.fill('#ra_a', '15'); await p.click('button:has-text("Add")'); await p.waitForTimeout(1200);
  res.checks.ruleTooEarly = await p.evaluate(() => RXAG.rules[0].comparison && RXAG.rules[0].comparison.status);
  res.checks.restore = await p.evaluate(async () => { const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10); const ex = (await api('/api/export')).j; const acct = ex.accounts[0].id; let id = 900000;
    for (let k = 56; k >= 1; k--) { const d = day(-k); const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w >= 1 && w <= 5) ex.transactions.push({ id: id++, date: d, description: 'Lunch spot', amount: k > 28 ? -35 : -15, category: 'Dining', account_id: acct, seq: id, source: 'statement' }); }
    ex.statements.push({ id: id++, account_id: acct, period_start: day(-60), period_end: day(0), bank: 'Synthetic', opening: 1500, closing: 1500 });
    for (const r of ex.rfx_rules) r.created = day(-28) + 'T12:00:00.000Z'; for (const h of ex.rfx_rule_history) h.date = day(-28);
    const r = await _api('/api/import', 'POST', { data: ex }); S = (await api('/api/state')).j; return r.status; });
  await go('ragree', 'RXAG=null'); await p.waitForTimeout(1200); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); await p.waitForTimeout(300);
  res.checks.ruleComparison = await p.evaluate(() => { const c = RXAG.rules[0].comparison; return c && { status: c.status, before: [c.before.purchasesPerWeek, c.before.avgPurchase, c.before.perWeek], after: [c.after.purchasesPerWeek, c.after.avgPurchase, c.after.perWeek], change: c.change.perWeek, observed: c.observed, attribution: c.attribution, text: c.text, causeNote: c.causeNote, confounders: c.confounders }; });
  await shot(p, '06-agreement-comparison');
  await go('progress', 'OUTV=null;PATHV=null'); await p.waitForTimeout(2200); const h3 = p.locator('h3:has-text("Purchase decisions")'); res.checks.pathComparison = await h3.count() ? (await h3.locator('..').innerText()).match(/Before and after[\s\S]{0,600}/) : null; if (await h3.count()) await h3.scrollIntoViewIfNeeded();
  res.checks.pathComparison = res.checks.pathComparison && res.checks.pathComparison[0]; await shot(p, '07-your-path-comparison');
  res.checks.homeActions = await (async () => { await go('home'); await p.waitForTimeout(1000); return p.locator('#next3 .row').count(); })();
  if (/^https?:/.test(TARGET)) { await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(2500); res.checks.offlineLoads = await p.locator('#cp, #ln, .pigtile, nav').count() > 0; await ctx.setOffline(false); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ build: LABEL, errors: res.errors, external: res.external.length, ...res.checks }, null, 1)); await b.close(); })();
