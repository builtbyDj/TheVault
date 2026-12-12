'use strict';
/* Architectural boundaries (system corrective plan, owner approval 2026-12-07). The earlier re-engineering added the financial
   picture but left the competing paths in place, and nothing failed when a screen bypassed it. These tests make the boundary part
   of the build:

   - profile-pay-income: the typed pay and income fields (pay schedule, paycheck, monthly income, next payday) are inputs to the
     picture. Only the picture reads them for a figure; other modules may only write them or show what was typed.
   - derivations: income schedules, obligations, bill matching, cash flow and category totals are worked out only inside the
     picture and the modules it is built from. A second calculation anywhere else is a competing source of truth.
   - income-sums: summing deposits categorised as income outside those modules is a duplicated income calculation.
   - debt-presence: "no debt" is decided only by the picture (debtState), never from an empty debts table.

   Each rule has an allow-list and a ratchet (test/architecture-baseline.json): no file may use a protected path more often than
   the baseline says, and a file that uses it less must have its baseline lowered in the same change, so every step toward the
   target is recorded and no step back can pass. The target for every rule outside its allow-list is zero (Phase D gate). */
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const SRC = path.join(__dirname, '..', 'src'); const BASE = path.join(__dirname, 'architecture-baseline.json');
const RULES = {
  'profile-pay-income': { re: /\b(pay_schedule|paycheck_amount|monthly_income|next_payday)\b/g, allow: ['picture.js', 'db.js'] },
  derivations: { re: /\b(?:paySchedule|incomeProfile|monthlyCashFlow|financingTotals|categoryTotals|billRows)\s*\(|\bOBL\.detect\s*\(/g, allow: ['picture.js', 'income.js', 'engine.js', 'billmatch.js', 'obligations.js', 'integrity.js'] },
  'income-sums': { re: /category\s*===\s*'Income'/g, allow: ['picture.js', 'income.js', 'engine.js'] },
  'debt-presence': { re: /\bnoDebt\b/g, allow: ['picture.js'] }
};
/* comments and the text inside them do not count; strings do (a SQL query or a key name is an access) */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
function scan() { const out = {}; for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.js')).sort()) { const t = strip(fs.readFileSync(path.join(SRC, f), 'utf8'));
  for (const [k, r] of Object.entries(RULES)) { if (r.allow.includes(f)) continue; const n = (t.match(r.re) || []).length; if (n) (out[k] ||= {})[f] = n; } } return out; }

test('architecture: no module adds a bypass of the financial picture (ratchet against the recorded baseline)', () => {
  const now = scan(); const base = JSON.parse(fs.readFileSync(BASE, 'utf8')).counts; const worse = [], better = [];
  for (const k of Object.keys(RULES)) { const files = new Set([...Object.keys(now[k] || {}), ...Object.keys(base[k] || {})]);
    for (const f of files) { const n = (now[k] || {})[f] || 0, b = (base[k] || {})[f] || 0; if (n > b) worse.push(`${k}: ${f} uses it ${n} times (baseline ${b})`); else if (n < b) better.push(`${k}: ${f} now ${n} (baseline ${b}) - lower the baseline`); } }
  assert.deepEqual(worse, [], 'a module reads around the financial picture or recalculates a figure it owns');
  assert.deepEqual(better, [], 'the baseline must be lowered in the same change, so progress is recorded');
});

test('architecture: the allow-lists are fixed (a rule cannot be weakened by adding a module to its allow-list)', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.allow])), JSON.parse(fs.readFileSync(BASE, 'utf8')).allow);
});

test('architecture: progress toward the Phase D target is reported', t => {
  const now = scan(); const total = Object.fromEntries(Object.keys(RULES).map(k => [k, Object.values(now[k] || {}).reduce((a, b) => a + b, 0)]));
  const target = JSON.parse(fs.readFileSync(BASE, 'utf8')).target; for (const k of Object.keys(RULES)) assert.ok(total[k] >= target[k]);
  t.diagnostic(`remaining bypasses: ${JSON.stringify(total)} (target ${JSON.stringify(target)})`);
});
module.exports = { scan, RULES };
