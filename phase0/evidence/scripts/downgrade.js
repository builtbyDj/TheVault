// Rollback safety in the browser: live build (41b2d23) -> Phase 0 build -> live build again, same origin, same browser storage.
'use strict';
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs'); const F = require('./fixtures');
const [OLD, NEW, PORT] = [process.argv[2], process.argv[3], process.argv[4] || '8090']; const URL0 = `http://127.0.0.1:${PORT}/`; const out = { steps: {}, consoleErrors: [], pageErrors: [] };
let srv; const serve = async dir => { if (srv) { srv.kill(); await new Promise(r => setTimeout(r, 400)); } srv = spawn(process.execPath, [path.join(dir, 'scripts', 'serve-dist.js')], { env: { ...process.env, PORT } }); await new Promise(r => setTimeout(r, 700)); };
(async () => {
  const udd = fs.mkdtempSync('/tmp/claude-0/-home-user-TheVault/36879f81-f0bd-5e21-bc97-a0a9ef439dae/scratchpad/udd-');
  const ctx = await chromium.launchPersistentContext(udd, { serviceWorkers: 'block', viewport: { width: 400, height: 860 } });
  const page = async () => { const p = await ctx.newPage(); p.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 160)); }); p.on('pageerror', e => out.pageErrors.push(e.message.slice(0, 160))); p.on('dialog', d => d.accept()); await p.goto(URL0); await p.waitForTimeout(1800); return p; };
  const login = p => p.evaluate(async () => { const ps = (await api('/api/profiles')).j; const r = await api('/api/login', 'POST', { id: ps[0].id, password: 'downgrade-test-pass' }); if (r.ok) { T = r.j.token; } return { status: r.status, error: r.j && r.j.error }; });
  const facts = p => p.evaluate(async () => { const st = (await api('/api/state')).j; const tx = (await api('/api/transactions')).j; const b = (await api('/api/bills')).j; return { transactions: tx.length, bills: b.map(x => [x.name, x.frequency ?? '(none)']), categories: st.categoryMonthlyAvg }; });
  const slots = p => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('vault-local'); r.onsuccess = () => { const t = r.result.transaction('profiles').objectStore('profiles').getAll(); t.onsuccess = () => ok(t.result.map(x => ({ legacyBytes: x.data ? (x.data.byteLength || x.data.length) : 0, legacyHash: x.data ? Array.from(new Uint8Array(x.data.buffer || x.data).slice(0, 12)).join('.') : null, currentBytes: x.data4 ? (x.data4.byteLength || x.data4.length) : 0, schema: x.schema ?? null }))); }; }));
  // 1. live build: create a profile with a checking statement and a monthly bill
  await serve(OLD); let p = await page();
  await p.fill('#cn', 'Downgrade Test'); await p.fill('#cp', 'downgrade-test-pass'); await p.fill('#cp2', 'downgrade-test-pass'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(2).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500);
  const A = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 1000, rows: [[1, 'Payroll Deposit Acme Co', 1500], [5, 'Kroger', -100], [20, 'Capital One Mobile Pmt', -200]] });
  await p.evaluate(async text => { const pv = await api('/api/import/preview', 'POST', { name: 'a.txt', data: btoa(text), mime: 'text/plain' }); await api('/api/import/commit', 'POST', { name: 'a.txt', text, transactions: pv.j.transactions, accountId: pv.j.account.chosen || undefined, newAccount: pv.j.account.chosen ? undefined : { name: 'Checking', type: 'checking', last4: '1111' } }); await api('/api/bills', 'POST', { name: 'Rent', amount: 900, due_day: 1 }); await api('/api/logout', 'POST', {}); }, A.text);
  await p.waitForTimeout(800); out.steps.live_before = { slots: await slots(p) }; await p.close();
  // 2. Phase 0 build: sign in (upgrade), add a yearly bill and a card statement (new-format data)
  await serve(NEW); p = await page(); out.steps.phase0_login = await login(p); out.steps.phase0_after_upgrade = await facts(p);
  const CARD = `Capital One\nCredit card statement\nCard ending in 4444\nStatement closing date 10/31/2026\nPrevious balance $500.00\nNew balance $400.00\nMinimum payment due $35.00\nPayment due date 11/20/2026\nCredit limit $1,000.00\nPurchase APR 24.00%\n\n10/12/2026  Grocery Mart  $100.00\n10/20/2026  Payment Thank You  -$200.00\n`;
  out.steps.phase0_new_data = await p.evaluate(async card => { await api('/api/bills', 'POST', { name: 'Registration', amount: 240, frequency: 'yearly', due_month: 6, due_day: 15 }); const pv = await api('/api/import/preview', 'POST', { name: 'card.txt', data: btoa(card), mime: 'text/plain' }); const c = await api('/api/import/commit', 'POST', { name: 'card.txt', text: card, transactions: pv.j.transactions, newAccount: { name: 'Card', type: 'credit card', last4: '4444' } }); const ex = (await api('/api/export')).j; window.__ex = ex; await api('/api/logout', 'POST', {}); return { cardRows: c.j.added, exportMarker: ex.vault, exportVersion: ex.version }; }, CARD);
  const ex = await p.evaluate(() => window.__ex); await p.waitForTimeout(800); out.steps.phase0_slots = await slots(p); await p.close();
  // 3. back to the live build: it must see only the untouched pre-upgrade copy, and refuse the new backup
  await serve(OLD); p = await page(); out.steps.rollback_login = await login(p); out.steps.rollback_sees = await facts(p);
  out.steps.rollback_restore_new_backup = await p.evaluate(async ex => { const r = await api('/api/import', 'POST', { data: ex }); return { status: r.status, error: r.j && r.j.error }; }, ex);
  await p.evaluate(async () => { await api('/api/logout', 'POST', {}); }); await p.waitForTimeout(800); out.steps.rollback_slots = await slots(p); await p.close();
  // 4. forward again: the Phase 0 data is still there
  await serve(NEW); p = await page(); out.steps.reupgrade_login = await login(p); out.steps.reupgrade_sees = await facts(p); await p.close();
  console.log(JSON.stringify(out, null, 1)); await ctx.close(); srv.kill(); process.exit(0);
})().catch(e => { console.error(e); if (srv) srv.kill(); process.exit(1); });
