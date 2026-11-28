// Property/adversarial checks on the payday and debt engines with random inputs (seeded, reproducible).
'use strict';
const REPO = process.env.VAULT_REPO || '/home/user/TheVault'; const PD = require(REPO + '/src/payday'), DB = require(REPO + '/src/debt'), AP = require(REPO + '/src/accountplan');
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const pick = a => a[Math.floor(rnd() * a.length)];
const money = (lo, hi) => Math.round((lo + rnd() * (hi - lo)) * 100) / 100; const fails = {}; const bad = (k, ex) => { (fails[k] ||= []).length < 3 && fails[k].push(ex); fails[k + '#'] = (fails[k + '#'] || 0) + 1; };
const N = 3000; let plansChecked = 0, simsChecked = 0;
for (let i = 0; i < N; i++) {
  const freq = pick(['weekly', 'biweekly', 'semi-monthly', 'monthly']); const income = pick([0, money(1, 300), money(300, 4000), 0.01]);
  const bills = Array.from({ length: Math.floor(rnd() * 5) }, (_, k) => ({ name: 'B' + k, amount: pick([0, money(1, 2000), 0.01]), dueDay: pick([1, 15, 28, 29, 30, 31, null]) }));
  const debts = Array.from({ length: Math.floor(rnd() * 4) }, (_, k) => ({ name: 'D' + k, balance: pick([0, money(1, 20000)]), apr: pick([0, money(0, 36), null]), minPayment: pick([money(1, 300), 0]), dueDay: pick([5, 20, 31]) }));
  const anchor = pick(['2026-01-31', '2027-02-28', '2028-02-29', '2026-12-31', '2026-06-15']);
  const r = PD.generatePlans({ frequency: freq, anchor, expected: income, count: 6, bills, debts, essentials: [{ name: 'Groceries', monthly: pick([0, money(50, 900)]) }], emergency: { saved: pick([0, 500]), target: 1000 }, goals: [{ name: 'G', target: 500, saved: pick([0, 600]) }], giving: pick([null, { pct: 10, first: rnd() < 0.5 }]) });
  for (const p of r.plans) { plansChecked++;
    const nums = [p.income, p.allocated, p.unallocated, ...p.lines.map(l => l.amount)];
    if (nums.some(n => !Number.isFinite(n))) bad('NaN/Infinity in a plan', { freq, income, p: p.payDate });
    if (p.lines.some(l => l.amount < -0.0049)) bad('negative allocation', { freq, income });
    if (Math.abs(p.allocated + p.unallocated - p.income) > 0.011) bad('allocated + unallocated != income', { income, allocated: p.allocated, un: p.unallocated });
    if (p.allocated > p.income + 0.011) bad('allocates more than the paycheck', { income, allocated: p.allocated });
    if (p.unfunded.length && p.lines.some(l => ['emergency', 'extra_debt', 'goal', 'personal'].includes(l.kind) && l.amount > 0)) bad('optional money planned while essentials unfunded', { income });
    const keys = p.lines.map(l => l.key); if (new Set(keys).size !== keys.length) bad('duplicate line key in one plan', { keys });
    // per-account split adds up
    const accts = [{ id: 1, name: 'A', balance: pick([null, -50, 0, money(0, 3000)]) }, { id: 2, name: 'B', balance: pick([null, money(0, 500)]) }];
    const pa = AP.perAccount(p, { accounts: accts, lineAccount: l => pick([1, 2, null]), deposit: 1, useStart: true });
    if (Math.abs(pa.accounts.reduce((s, a) => s + a.obligations, 0) - pa.combined.obligations) > 0.011) bad('per-account obligations do not sum', {});
    if (pa.accounts.some(a => a.end < -0.011 && a.moveOut > 0)) bad('move leaves source account negative', { pa: pa.accounts });
    if (accts[0].balance === -50 && pa.accounts[0].start === 0) bad('overdrawn balance treated as $0 start (clamped)', { balance: -50 });
  }
  const sim = DB.simulate(debts, money(0, 800), pick(['avalanche', 'snowball', 'hybrid', 'cashflow']), { startYM: '2026-11' }); simsChecked++;
  const sn = [sim.totalInterest, sim.totalPaid, sim.months].filter(x => x != null); if (sn.some(n => !Number.isFinite(n))) bad('NaN in debt simulation', { debts });
  if (sim.feasible && !sim.empty && sim.debtFreeDate == null) bad('feasible plan without a date', {});
  if (sim.stalled && sim.debtFreeDate) bad('stalled plan shows a debt-free date', {});
  if (sim.feasible && !sim.empty) { const principal = sim.principal; if (Math.abs(sim.totalPaid - (principal + sim.totalInterest + sim.totalFees)) > 0.05 * Math.max(1, sim.months)) bad('paid != principal + interest + fees', { paid: sim.totalPaid, principal, i: sim.totalInterest, f: sim.totalFees, debts }); }
}
console.log(JSON.stringify({ iterations: N, plansChecked, simsChecked, failures: Object.fromEntries(Object.entries(fails).filter(([k]) => k.endsWith('#'))), examples: Object.fromEntries(Object.entries(fails).filter(([k]) => !k.endsWith('#'))) }, null, 1));
