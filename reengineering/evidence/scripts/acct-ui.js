// Me: "Get reminders by email or phone" (a calendar file; nothing is sent) and "Delete my account" at the bottom.
// Two Vaults on one browser: deleting one must leave the other. A wrong name deletes nothing. Both are answered in the Vault's own dialog (name and password, PD-07).
// Usage: node reengineering/evidence/scripts/acct-ui.js <url-or-file> <shots dir> <out.json> <label>
'use strict';
const { autoDialogs, setAnswer } = require('./vdlg-auto');
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [TARGET, SHOTS, OUT, LABEL = 'hosted'] = process.argv.slice(2); const res = { build: LABEL, errors: [], external: [], checks: {} };
const shot = async (p, name) => p.screenshot({ path: path.join(SHOTS, `acct-${LABEL}-${name}.png`), fullPage: true });
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch(); const origin = /^https?:/.test(TARGET) ? new URL(TARGET).origin : 'file://';
  const ctx = await b.newContext({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', e => res.errors.push(e.message)); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob|file):/.test(u)) res.external.push(u); }); await autoDialogs(p);
  const create = async (name) => {
    if (await p.locator('text=Create a new Vault').count()) await p.click('text=Create a new Vault'); else if (await p.locator('.pcard >> text=＋').count()) await p.click('.pcard >> text=＋');
    await p.fill('#cn', name); await p.fill('#cp', 'acct-ui-pass-1'); await p.fill('#cp2', 'acct-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400);
    await p.locator('button:has-text("Create my Vault")').click(); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; try { closeOverlay(); } catch (e) {} });
  };
  const go = async (t, extra = '') => { await p.evaluate(([t2, e]) => { try { closeOverlay(); } catch (x) {} if (e) eval(e); tab = t2; render(); }, [t, extra]); await p.waitForTimeout(1500); };
  await p.goto(TARGET); await p.waitForTimeout(2200);
  await create('Keeper'); await p.evaluate(async () => { await logout(); }); await p.waitForTimeout(1200);
  await create('Delete test');
  const day = n => { const d = new Date(Date.now() + n * 864e5); return d.getDate(); };
  await p.evaluate(async (dd) => { await api('/api/bills', 'POST', { name: 'Phone', amount: 60, due_day: dd }); }, day(5));
  // 1. Me: the two new cards are the last two on the page
  await go('me', 'GM=null'); await p.waitForTimeout(1500);
  res.checks.meCards = await p.evaluate(() => { const cards = [...document.querySelectorAll('#app .card')]; return { last2: cards.slice(-2).map(c => c.id), deleteButton: !!document.querySelector('#delacct button.danger'), calText: (document.querySelector('#calrem') || {}).textContent || '' }; });
  await p.locator('#calrem').scrollIntoViewIfNeeded(); await shot(p, '01-me-bottom');
  // 2. the calendar file: alerts present, amount left out by default
  const [dlv] = await Promise.all([p.waitForEvent('download'), p.click('#calrem button:has-text("Next 3 months")')]); const fp = await dlv.path(); const ics = fs.readFileSync(fp, 'utf8');
  res.checks.ics = { name: dlv.suggestedFilename(), events: ics.split('BEGIN:VEVENT').length - 1, alarms: ics.split('BEGIN:VALARM').length - 1, phone: /SUMMARY:Phone\r\n/.test(ics), amountHidden: !/\$60/.test(ics), calName: /X-WR-CALNAME:The Vault reminders/.test(ics) };
  // 3. Reminders screen explains email/phone and shows the same card
  await go('reminders', 'RMD=null'); await p.waitForTimeout(1500); res.checks.reminders = await p.evaluate(() => ({ calCard: !!document.querySelector('#calrem'), note: (document.querySelector('.note') || {}).textContent || '' })); await shot(p, '02-reminders');
  // 4. delete: a wrong name deletes nothing
  await go('me', 'GM=null'); await p.waitForTimeout(1200); await setAnswer(p, { text: 'wrong name', password: 'acct-ui-pass-1' }); await p.click('#delacct button.danger'); await p.waitForTimeout(1500);
  res.checks.wrongName = await p.evaluate(async () => ({ stillSignedIn: !!T, name: GM && GM.me && GM.me.name, message: (document.querySelector('#vdlg-e') || {}).textContent || '' })); await p.evaluate(() => document.getElementById('vdlg-no').click());
  // 5. the right name deletes this Vault only
  await setAnswer(p, { text: 'Delete test', password: 'acct-ui-pass-1' }); await p.click('#delacct button.danger'); await p.waitForTimeout(3000); await shot(p, '03-after-delete');
  res.checks.deleted = await p.evaluate(() => ({ signedOut: !T, profiles: (AU.profiles || []).map(x => x.name), screen: (document.querySelector('#app h2, #app h3') || {}).textContent || '' }));
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 2)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
