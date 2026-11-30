'use strict';
// Feature overload (owner, 2026-11-29): Home ranks every next step and shows three; the menu places every existing item in
// exactly one need-based group; groups and suggested tools follow the person's situation. Browser check:
// phase6/evidence/scripts/focus-ui.js (out/focus-ui.json).
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ctx = { window: {}, SUB2: [], moreMenu: () => '', me: () => '', console }; ctx.window.homeV3 = () => ''; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'vault-p7.js'), 'utf8'), ctx);
const MENU = ['Before I Buy', 'My financial agreement', 'Decisions I made', 'The Vault Challenges', 'How The Vault works', 'Your path', 'Monthly review', 'Decision Journal', 'My operating manual', 'Your Financial Memory', 'AI and your data', 'Something changed?', 'Life Calendar', 'Reminders', 'Simulate a decision', 'Goal Architect', 'Your roadmap', 'Financial inbox', 'Money tools', 'Your Financial DNA', 'What I\'ve learned', 'A few questions', 'Your living profile', 'Credit', 'Loan math', 'Income center', 'Start investing', 'Old retirement accounts', 'Learn', 'Your financial assessment', 'Forecast & safe to spend', 'Can I afford it?', 'Recovery plan', 'Cash & pending', 'Where my paycheck goes', 'Invoices', 'Balance transfer check', 'Accounts', 'Questions', 'Add a month', 'Subscriptions', 'Categories & rules', 'Spending & budget', 'Plan & numbers', 'Insights', 'Add statements', 'Privacy, backup & account'];
const items = MENU.map(l => ({ label: l + 'Some description', html: `<a>${l}</a>` }));
const sit = o => ({ hasData: true, debts: 0, short: false, goals: 0, questions: 0, skipped: false, ...o });

test('every menu item is kept and placed in exactly one group by need', () => {
  for (const s of [sit({ hasData: false }), sit({ short: true, debts: 2 }), sit({ goals: 1 })]) {
    const g = ctx.foGroupMenu(items, s); const placed = g.flatMap(x => x.items.map(i => i.label));
    assert.equal(placed.length, MENU.length); assert.equal(new Set(placed).size, MENU.length); assert.ok(!g.some(x => x.k === 'other'), 'no item left ungrouped');
  }
  const u = ctx.foGroupMenu([...items, { label: 'A brand new tool', html: '<a>x</a>' }], sit({})); assert.equal(u.find(x => x.k === 'other').items.length, 1, 'a future tool is never dropped');
});
test('groups and suggested tools follow the situation', () => {
  const open = s => Array.from(ctx.foGroupMenu(items, s).filter(g => g.open).map(g => g.k));
  assert.deepEqual(open(sit({ hasData: false })), ['update']);
  assert.ok(open(sit({ short: true, debts: 1 })).includes('short') && open(sit({ short: true, debts: 1 })).includes('debt') && !open(sit({ short: true })).includes('decide'), 'short on money: recovery first, no big-decision tools');
  assert.deepEqual(Array.from(ctx.foForYou(sit({ hasData: false })).map(t => t.k).slice(0, 3)), ['addmonth', 'plan', 'payday']);
  assert.equal(ctx.foForYou(sit({ short: true })).map(t => t.k)[0], 'recovery');
  assert.ok(ctx.foForYou(sit({ goals: 2 })).some(t => t.k === 'architect'));
  assert.equal(ctx.foForYou(sit({ dna: ['impulsive'] }))[0].k, 'afford', 'a confirmed DNA pattern brings its tool forward');
});
test('next steps: most urgent first, duplicates dropped; Home takes three, nothing is lost', () => {
  const d = { situation: sit({}), actions: [{ rank: 2, title: 'Rent $1,200.00 due 2026-12-01', go: 'payday' }, { rank: 0, title: 'Checking runs short on 2026-12-01', go: 'recovery' }, { rank: 4, title: 'Pending: Store', go: 'cash' }],
    questions: 2, nextMove: { id: 'attack_debt', title: 'Pay extra on Visa', what: 'x' }, reminders: [{ title: 'Rent $1,200.00 due 2026-12-01', link: 'calendar' }, { title: 'Car insurance renews', link: 'lifecal' }], budgetAlerts: [{ level: 'over', category: 'Dining', text: 'Dining over' }, { level: 'warn', category: 'Gas', text: 'g' }] };
  const all = ctx.foActions(d); assert.equal(all[0].title, 'Checking runs short on 2026-12-01'); assert.equal(all.filter(a => /^Rent/.test(a.title)).length, 1, 'a reminder for the same bill is not repeated');
  assert.deepEqual(Array.from(all.map(a => a.title)), ['Checking runs short on 2026-12-01', 'Rent $1,200.00 due 2026-12-01', 'Pay extra on Visa', 'Answer 2 quick questions', 'Car insurance renews', 'Over budget: Dining', 'Pending: Store']);
  assert.equal(all.find(a => a.title === 'Pay extra on Visa').go, 'debt');
  const fresh = ctx.foActions({ ...d, situation: sit({ hasData: false }), actions: [], questions: 0, nextMove: null, reminders: [], budgetAlerts: [] }); assert.equal(fresh[0].fn, 'startAssess()', 'a new person starts with their statements');
});
