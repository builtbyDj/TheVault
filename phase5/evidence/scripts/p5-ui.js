// Phase 5 browser check: the one coach with evidence, perspectives, follow-ups and memory proposals; Financial Memory;
// AI and data consent; the Council showing the calculators' perspectives while AI is off. Synthetic data only.
'use strict';
const { chromium } = require('playwright'); const path = require('path');
const URL0 = process.argv[2], SHOTS = process.argv[3]; const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase Five UI'); await p.fill('#cp', 'phase-five-ui-pass'); await p.fill('#cp2', 'phase-five-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(8).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const go = async t => { await p.evaluate(t => { p1reset && p1reset(); p2reset && p2reset(); p3reset && p3reset(); p4reset && p4reset(); p5reset && p5reset(); tab = t; render(); }, t); await p.waitForTimeout(1500); };
  const txt = () => p.evaluate(() => document.body.innerText);
  const day = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await p.evaluate(async d => { for (const [key, value] of [['monthly_income', '3200'], ['pay_schedule', 'biweekly'], ['paycheck_amount', '1476.92'], ['next_payday', d.pay]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 1230, due_day: 1 }); await api('/api/bills', 'POST', { name: 'Other bills', amount: 1600, due_day: 10 });
    await api('/api/debts', 'POST', { name: 'Visa', balance: 900, apr: 24, min_payment: 35, due_day: Number(d.soon.slice(8, 10)), interest_method: 'monthly' }); await api('/api/debts', 'POST', { name: 'Store card', balance: 400, apr: 29, min_payment: 25, due_day: 20, interest_method: 'monthly' }); }, { pay: day(3), soon: day(4) });
  const askIt = async q => { await p.fill('#cq2', q); await p.click('button:has-text("Send")'); await p.waitForTimeout(1800); };
  await go('coach'); await askIt("What's due this week?"); let t = await txt(); out.steps.calendarAnswer = /Due in the next 14 days/.test(t) && /Visa minimum/.test(t);
  out.steps.evidence = await p.evaluate(() => [...document.querySelectorAll('#chat details summary')].some(s => /Where this came from/.test(s.textContent)));
  await askIt('How am I doing?'); t = await txt(); out.steps.perspectives = ['Cash flow', 'Debt', 'Safety net', 'Goals', 'Protection', 'Next step'].filter(x => t.includes(x)).length;
  await askIt('Which card should I pay first?'); await askIt('How is that card calculated?'); out.steps.followUp = await p.evaluate(() => { const last = CH[CH.length - 1]; return !!(last.r && last.r.resolved === 'Store card'); });
  await askIt('Remember that I will pay an extra $50 to Visa every payday'); await p.click('button:has-text("Save to my memory")'); await p.waitForTimeout(1200);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p5-coach.png'), fullPage: true });
  await go('memory'); t = await txt(); out.steps.memory = /Commitments/.test(t) && /extra \$50 to Visa/.test(t);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p5-memory.png'), fullPage: true });
  await go('consent'); t = await txt(); out.steps.consent = { off: /switched off in this version/.test(t), never: /Never: account numbers/.test(t) };
  await p.locator('input[type=checkbox]').first().check(); await p.waitForTimeout(1200); await go('consent'); out.steps.consentLogged = /allowed/.test(await txt());
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p5-consent.png'), fullPage: true });
  await go('council'); await p.fill('#cq', 'I got a raise'); await p.click('button:has-text("Ask")'); await p.waitForTimeout(2000); t = await txt(); out.steps.council = /switched off/.test(t) && /Cash flow/.test(t);
  await go('me'); out.steps.menu = await p.evaluate(() => ['Your Financial Memory', 'AI and your data'].filter(x => document.body.innerText.includes(x)).length);
  const a11y = {};
  for (const s of ['coach', 'memory', 'consent', 'council']) { await go(s); a11y[s] = await p.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const unnamed = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label')).length;
    const unreach = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL', 'SUMMARY'].includes(el.tagName) && el.getAttribute('tabindex') == null).length;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
    let low = 0; for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || el.closest('svg,[aria-hidden=true]')) continue; const cs = getComputedStyle(el); const a = (cs.color.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(cs.color), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low++; }
    return { unnamed, unreach, low }; }); }
  out.steps.a11y = a11y; console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
