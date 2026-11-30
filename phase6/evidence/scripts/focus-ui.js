// Feature overload check in the built app: Home shows at most three actions; the former Home is one tap away; the menu
// keeps every item, grouped by need, with groups opened for the person's situation. Two synthetic people: brand new, and
// one with sample data. Usage: node phase6/evidence/scripts/focus-ui.js http://127.0.0.1:PORT/ <shots dir> <out.json>
'use strict';
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [URL0, SHOTS, OUT] = process.argv.slice(2);
const MENU_BEFORE = 47; // 43 items in the flat menu before the focus change (counted without vault-p7.js) + The Vault Challenges + Before I Buy, My financial agreement, Decisions I made (added 2026-11-30)
(async () => { const b = await chromium.launch(); const res = { errors: [] };
  async function person(name, sample) {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 }); const p = await ctx.newPage(); p.on('pageerror', e => res.errors.push(name + ': ' + e.message)); p.on('dialog', d => d.accept());
    await p.goto(URL0); await p.waitForTimeout(1800); await p.fill('#cn', name); await p.fill('#cp', 'focus-ui-pass-1'); await p.fill('#cp2', 'focus-ui-pass-1'); await p.click('text=Next: make your avatar'); await p.waitForTimeout(400); await p.locator('.pigtile').nth(2).click(); await p.click('text=Create my Vault'); await p.waitForTimeout(2500); await p.evaluate(() => { window.celebrate = () => false; });
    if (sample) { await p.evaluate(async () => { await api('/api/demo', 'POST'); S = (await api('/api/state')).j; }); }
    await p.evaluate(() => { tab = 'home'; render(); }); await p.waitForTimeout(3500); await p.evaluate(() => render()); await p.waitForTimeout(800);
    const home = await p.evaluate(() => ({ next3: document.querySelectorAll('#next3 .row').length, seeAll: (document.querySelector('#next3 button') || {}).textContent || null,
      quests: document.querySelectorAll('#app .quest, main .quest').length, reminderCards: [...document.querySelectorAll('h3')].filter(h => /^Reminders$|quick questions|This week's quests|Action center/.test(h.textContent)).length,
      cards: [...document.querySelectorAll('.card h3, .card h2')].map(h => h.textContent.trim()).slice(0, 12) }));
    await p.screenshot({ path: path.join(SHOTS, `focus-home-${sample ? 'sample' : 'new'}.png`), fullPage: true });
    await p.evaluate(() => { tab = 'todo'; render(); }); await p.waitForTimeout(600); const todo = await p.evaluate(() => document.querySelectorAll('.row[role=button]').length);
    await p.evaluate(() => { tab = 'dashboard'; render(); }); await p.waitForTimeout(2500); const dash = await p.evaluate(() => ({ command: /financial command center/i.test(document.body.textContent), quests: /This week's quests/.test(document.body.textContent) }));
    await p.evaluate(() => { tab = 'me'; render(); }); await p.waitForTimeout(1500);
    const menu = await p.evaluate(() => ({ groups: [...document.querySelectorAll('details.fo-group')].map(d => ({ k: d.dataset.group, open: d.open, n: d.querySelectorAll(':scope > a').length })), items: [...document.querySelectorAll('details.fo-group > a')].map(a => a.getAttribute('onclick') + '|' + a.textContent.replace(/\s+/g, ' ').trim().slice(0, 30)), forYou: [...document.querySelectorAll('.card h3')].filter(h => h.textContent === 'For you now').length ? [...document.querySelectorAll('.card h3')].find(h => h.textContent === 'For you now').parentNode.querySelectorAll('.lifechips a').length : 0 }));
    const el = await p.$('details.fo-group'); if (el) await el.evaluate(e => e.scrollIntoView()); await p.screenshot({ path: path.join(SHOTS, `focus-menu-${sample ? 'sample' : 'new'}.png`), fullPage: true });
    await ctx.close(); return { home, todo, dash, menu: { groups: menu.groups, count: menu.items.length, unique: new Set(menu.items).size, forYou: menu.forYou } };
  }
  res.newUser = await person('Focus new', false); res.sampleUser = await person('Focus sample', true);
  res.checks = { homeAtMost3: [res.newUser, res.sampleUser].every(x => x.home.next3 <= 3 && x.home.quests === 0 && x.home.reminderCards === 0),
    nothingRemovedFromMenu: [res.newUser, res.sampleUser].every(x => x.menu.count === MENU_BEFORE && x.menu.unique === MENU_BEFORE), dashboardKeepsOldHome: [res.newUser, res.sampleUser].every(x => x.dash.command && x.dash.quests), errors: res.errors.length };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res.checks), JSON.stringify(res.newUser.menu.groups), JSON.stringify(res.sampleUser.menu.groups)); await b.close(); })();
