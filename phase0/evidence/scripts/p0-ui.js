// Phase 0 browser check: new screens (approve plan, mark paid, debt interest fields, bill schedules, debit-card alias, version,
// stored-file deletion), keyboard reachability, input names and text contrast. Synthetic data only.
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const F = require('./fixtures');
const URL0 = process.argv[2], SHOTS = process.argv[3];
const out = { url: URL0, steps: {}, external: [], consoleErrors: [], pageErrors: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  p.on('request', r => { if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url())) out.external.push(r.url()); });
  p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 200)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 200)));
  p.on('dialog', d => d.accept(d.type() === 'prompt' ? '300' : undefined));
  await p.goto(URL0); await p.waitForTimeout(1800);
  await p.fill('#cn', 'Phase Zero UI'); await p.fill('#cp', 'phase-zero-ui-pass'); await p.fill('#cp2', 'phase-zero-ui-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
  await p.locator('.pigtile').nth(3).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
  const A = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 2000, rows: [[1, 'Payroll Deposit Acme Co', 1500], [5, 'Kroger', -100]] });
  const td = new Date().toISOString().slice(0, 10);
  await p.evaluate(async ([text, td]) => {
    const pv = await api('/api/import/preview', 'POST', { name: 'a.txt', data: btoa(text), mime: 'text/plain' });
    await api('/api/import/commit', 'POST', { name: 'a.txt', text, transactions: pv.j.transactions, accountId: pv.j.account.chosen || undefined, newAccount: pv.j.account.chosen ? undefined : { name: 'Checking', type: 'checking', last4: '1111' } });
    for (const [key, value] of [['pay_schedule', 'biweekly'], ['paycheck_amount', '1500'], ['next_payday', td]]) await api('/api/profile', 'POST', { key, value, provenance: 'verified' });
    await api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 28 }); await api('/api/bills', 'POST', { name: 'Car registration', amount: 240, frequency: 'yearly', due_month: 6, due_day: 15 });
    await api('/api/debts', 'POST', { name: 'Card', balance: 800, apr: 24, min_payment: 35, due_day: 20, interest_method: 'daily' });
    await api('/api/accounts', 'POST', { name: 'Debit card', type: 'debit card', last4: '9999' });
  }, [A.text, td]);
  const go = async t => { await p.evaluate(t => { tab = t; render(); }, t); await p.waitForTimeout(1300); };
  // payday: approve, then mark the first item paid
  await go('payday'); const hasApprove = await p.locator('button:has-text("Approve this plan")').count();
  if (hasApprove) { await p.locator('button:has-text("Approve this plan")').first().click(); await p.waitForTimeout(1500); }
  const approved = await p.locator('text=Your approved plan').count(); if (SHOTS) await p.locator('text=Your approved plan').first().scrollIntoViewIfNeeded().catch(() => {});
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p0-approved-plan.png') });
  const paidBtn = p.locator('button[onclick^="markAction("][onclick$="paid\')"]').first(); const nPaid = await paidBtn.count(); if (nPaid) { await paidBtn.click(); await p.waitForTimeout(1300); }
  const states = await p.evaluate(async () => { const r = await api('/api/payday'); const pl = r.j.plans.find(x => x.approval && x.approval.status === 'approved'); return pl ? pl.approval.actions.map(a => a.status) : null; });
  out.steps.approvePlan = { approveButton: hasApprove, approvedCardShown: approved > 0, markedPaid: nPaid > 0, actionStates: states };
  // sinking line for the yearly bill shows on payday as a set-aside, separate from bills due
  out.steps.sinking = await p.evaluate(async () => { const r = await api('/api/payday'); const ls = r.j.plans.flatMap(x => x.lines).filter(l => /Car registration/.test(l.name)); return { lines: ls.length, kinds: [...new Set(ls.map(l => l.kind))] }; });
  // debt form has the interest method / promotion fields; bill form has schedules
  await go('plan'); out.steps.debtForm = await p.evaluate(() => ({ interestMethod: (s => s ? [...s.options].map(o => o.value) : null)(document.querySelector('#dim')), promoType: (s => s ? [...s.options].map(o => o.value) : null)(document.querySelector('#dpt')) }));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p0-debt.png'), fullPage: false });
  out.steps.billForm = await p.evaluate(() => { const f = document.querySelector('#bf'); return f ? [...f.options].map(o => o.value) : null; });
  // accounts: debit-card alias select
  await go('accts'); out.steps.alias = await p.evaluate(() => { const s = document.querySelector('select[aria-label="Same account as"]'); return s ? [...s.options].map(o => o.textContent) : null; });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p0-accounts.png') });
  // privacy: version card, stored-file delete
  await go('docs'); await p.waitForTimeout(800); const docsBefore = await p.evaluate(() => ({ deleteOne: document.querySelectorAll('[onclick^="delDoc("]').length, deleteAll: !!document.querySelector('[onclick^="delDocs("]') }));
  if (docsBefore.deleteOne) { await p.locator('[onclick^="delDoc("]').first().click(); await p.waitForTimeout(1200); }
  const docsAfter = await p.evaluate(async () => { const r = await api('/api/documents'); return { files: r.j.length, originalsKept: r.j.filter(d => d.bytes).length, transactions: (await api('/api/transactions')).j.length }; });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p0-documents.png') });
  await go('priv'); await p.waitForTimeout(800); out.steps.privacy = await p.evaluate(() => ({ version: (document.body.innerText.match(/Build [0-9a-f]+ · \d{4}-\d{2}-\d{2}/) || [null])[0], aiKeyCard: /AI key/.test(document.body.innerText) })); out.steps.documents = { docsBefore, docsAfter };
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'p0-privacy.png'), fullPage: true });
  // keyboard + screen reader over every main screen
  const a11y = {};
  for (const t of ['home', 'spend', 'accts', 'questions', 'payday', 'plan', 'debt', 'docs', 'future', 'coach', 'me', 'priv']) {
    await go(t);
    a11y[t] = await p.evaluate(() => {
      const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const unnamedInputs = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(el => !el.getAttribute('aria-label') && !el.closest('label') && !(el.id && document.querySelector(`label[for="${el.id}"]`))).map(el => el.outerHTML.slice(0, 80));
      const unreachable = [...document.querySelectorAll('[onclick]')].filter(vis).filter(el => !['BUTTON', 'A', 'INPUT', 'SELECT', 'OPTION', 'TEXTAREA', 'LABEL'].includes(el.tagName) && el.getAttribute('tabindex') == null).map(el => el.outerHTML.slice(0, 80));
      const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
      let low = []; let n = 0;
      for (const el of document.querySelectorAll('body *')) { if (!vis(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) continue; if (el.closest('svg,button:disabled,[aria-hidden=true]')) continue; n++;
        const cs = getComputedStyle(el); const fg = cs.color; const a = (fg.match(/[\d.]+/g) || [])[3]; if (a != null && +a < 1) continue; const L1 = lum(fg), L2 = lum(bgOf(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); if (ratio < (big ? 3 : 4.5)) low.push({ text: el.textContent.trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100, fg, bg: bgOf(el) }); }
      return { textElements: n, lowContrast: low.length, lowExamples: low.slice(0, 4), unnamedInputs: unnamedInputs.length, unnamedExamples: unnamedInputs.slice(0, 3), unreachableClickables: unreachable.length, unreachableExamples: unreachable.slice(0, 3) };
    });
  }
  out.steps.a11y = a11y;
  // real keyboard: Tab to the first role=button element on Me and press Enter
  await go('me'); const kb = await p.evaluate(() => { const el = document.querySelector('[role=button][tabindex="0"]'); if (!el) return null; el.focus(); window.__clicked = false; const prev = el.onclick; el.addEventListener('click', () => { window.__clicked = true; }, { once: true }); return el.textContent.trim().slice(0, 40); });
  if (kb) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); } out.steps.keyboardEnter = { element: kb, activated: await p.evaluate(() => !!window.__clicked) };
  let tabs = 0, focusable = new Set(); await go('home'); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); const f = await p.evaluate(() => document.activeElement && document.activeElement !== document.body ? document.activeElement.outerHTML.slice(0, 60) : null); if (f) { tabs++; focusable.add(f); } }
  out.steps.tabWalk = { presses: 40, focusedSomething: tabs, distinct: focusable.size };
  console.log(JSON.stringify(out, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
