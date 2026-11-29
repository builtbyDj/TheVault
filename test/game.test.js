const test = require('node:test'); const assert = require('node:assert/strict');
const G = require('../src/game'); const CSV = require('../src/csv');

test('levels: XP curve and titles', () => {
  assert.equal(G.levelInfo(0).level, 1); assert.equal(G.levelInfo(99).level, 1); assert.equal(G.levelInfo(100).level, 2); assert.equal(G.levelInfo(250).level, 3);
  assert.equal(G.levelInfo(0).title, 'Spark'); assert.equal(G.levelInfo(G.xpAtLevel(10)).title, 'Vault Keeper'); assert.ok(G.levelInfo(120).pct >= 0 && G.levelInfo(120).pct <= 100);
});
test('iso weeks', () => { assert.equal(G.isoWeek('2026-11-27'), '2026-W48'); assert.equal(G.isoWeek('2027-01-01'), '2026-W53'); assert.equal(G.mondayOf('2026-11-29'), '2026-11-23'); });
test('streak: shields protect one missed week, current week never breaks it', () => {
  const weeks = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26' /* 4 weeks -> 1 shield */, /* miss 11-02 */ '2026-11-09', '2026-11-16'];
  const s = G.streak(weeks, '2026-11-25'); // this week (11-23) not active yet
  assert.equal(s.current, 6); assert.equal(s.shieldsUsed, 1); assert.equal(s.activeThisWeek, false);
  const broken = G.streak(['2026-10-05', '2026-10-19'], '2026-10-21'); assert.equal(broken.current, 1); assert.equal(broken.best, 1);
  assert.equal(G.streak([], '2026-10-21').current, 0);
});
test('avatar: free items allowed, locked/unowned rejected, default is valid', () => {
  const d = G.defaultAvatar('Jordan'); assert.equal(G.validateAvatar(d, [], {}).ok, true);
  assert.equal(G.validateAvatar({ ...d, hat: 'crown' }, [], {}).ok, false);
  assert.equal(G.validateAvatar({ ...d, hat: 'crown' }, [], { boss: true }).ok, true, 'crown is free once a boss is defeated');
  assert.equal(G.validateAvatar({ ...d, hat: 'top' }, [], {}).ok, false); assert.equal(G.validateAvatar({ ...d, hat: 'top' }, ['hat:top'], {}).ok, true);
  assert.equal(G.validateAvatar({ ...d, species: 'unicorn' }, [], {}).ok, false);
});
test('shop: cannot buy locked, owned, free, or unaffordable items', () => {
  assert.equal(G.buy('hat', 'top', [], {}, 5).ok, true); assert.equal(G.buy('hat', 'top', [], {}, 2).ok, false);
  assert.equal(G.buy('species', 'dragon', [], {}, 99).ok, false); assert.equal(G.buy('species', 'dragon', [], { level10: true }, 99).ok, true);
  assert.equal(G.buy('hat', 'top', ['hat:top'], {}, 9).ok, false); assert.equal(G.buy('hat', 'none', [], {}, 9).ok, false);
});
test('derived awards never reward borrowing; paydown awards are per $100', () => {
  const a = G.derivedAwards({ onboarding: [{ key: 'x', label: 'X', done: true }], debtRows: [{ id: 1, name: 'Card', apr: 20 }], achievements: [], bosses: [{ id: 1, name: 'Card', defeated: false }], goals: [], debtPaidDown: 250, savingsGrowth: -500 });
  assert.ok(a.some(x => x.key === 'apr:1')); assert.equal(a.filter(x => x.key.startsWith('paydown:')).length, 2); assert.equal(a.filter(x => x.key.startsWith('saved:')).length, 0);
  assert.ok(!a.some(x => x.key.startsWith('boss:')));
});
test('bosses: HP from peak balance, attack = monthly interest, defeat at zero', () => {
  const b = G.bosses({ debtRows: [{ id: 1, name: 'Card A', balance: 3000, apr: 29.99, card_limit: 5000, closing_day: 20 }, { id: 2, name: 'Loan', balance: 0, apr: 8 }, { id: 3, name: 'Mystery', balance: 400, apr: null }], peaks: [{ debt_id: 1, peak: 4000 }, { debt_id: 2, peak: 900 }], order: ['Card A', 'Mystery'], today: '2026-11-27' });
  const a = b.find(x => x.id === 1); assert.equal(a.maxHp, 4000); assert.equal(a.hpPct, 75); assert.equal(a.damage, 1000); assert.equal(a.attack, 74.97); assert.equal(a.kind, 'Dragon'); assert.equal(a.target, true);
  assert.equal(b.find(x => x.id === 2).defeated, true); assert.equal(b[b.length - 1].id, 2, 'defeated bosses sort last');
  assert.equal(b.find(x => x.id === 3).kind, 'Mystery'); assert.ok(b.find(x => x.id === 3).tips[0].includes('APR')); assert.ok(!a.tips.some(t => t.includes('interest every month')), 'attack already shows interest');
});
test('weather: shortfall -> storm, covered -> sunny with daily allowance, no plan -> fog', () => {
  const plan = (d, status, personal) => ({ payDate: d, status, unfunded: status === 'shortfall' ? [{ short: 120 }] : [], lines: [{ kind: 'personal', amount: personal }] });
  const s = G.weather({ today: '2026-11-20', plans: [plan('2026-11-15', 'shortfall', 0), plan('2026-11-29', 'ok', 80)], deadlines: [] }); assert.equal(s.sky, 'storm'); assert.ok(s.headline.includes('$120.00'));
  const ok = G.weather({ today: '2026-11-20', plans: [plan('2026-11-15', 'ok', 90), plan('2026-11-29', 'ok', 80)], deadlines: [{ name: 'Phone', date: '2026-11-25', daysAway: 5, amount: 85 }] });
  assert.equal(ok.sky, 'sunny'); assert.equal(ok.daysToPay, 9); assert.equal(ok.perDay, 10); assert.equal(ok.detail.length, 1); assert.equal(ok.forecast.length, 2);
  assert.equal(G.weather({ today: '2026-11-20', plans: [], surplus: null }).sky, 'fog');
  assert.equal(G.weather({ today: '2026-11-20', plans: [plan('2026-11-15', 'ok', 90)], checking: -40, deadlines: [] }).sky, 'storm');
});
test('MRI: null when unknown (never guessed), scores bounded, weakest area is the focus', () => {
  const empty = G.mri({}); assert.equal(empty.overall, null); assert.ok(empty.scores.every(x => x.score === null));
  const m = G.mri({ incomeMonthly: 3000, surplus: -300, debtMin: 600, essentials: 2000, saved: 500, utilization: 85, quiz: 70, dataConfidence: 50 });
  assert.ok(m.scores.every(x => x.score >= 0 && x.score <= 100)); assert.equal(m.scores.find(x => x.key === 'cashflow').score, 25); assert.ok(['Credit use', 'Safety net'].includes(m.focus.label));
});
test('life simulator: job loss runway, baby shortfall and prep months, raise frees money', () => {
  const base = { incomeMonthly: 3000, surplus: 200, saved: 1500, essentials: 2400 };
  const j = G.lifeSim('job_loss', { months: 2, replacement: 1000 }, base); assert.equal(j.cashNeeded, 3600); assert.equal(j.shortBy, 2100); assert.equal(j.prepMonths, 11); assert.equal(j.ready, false);
  const r = G.lifeSim('raise', { monthly: 300 }, base); assert.equal(r.after.surplus, 500); assert.equal(r.ready, true);
  // R-01 repair (Phase 3): there are no default amounts any more. Previously baby with {} used 1100/3000/2 months and an invented
  // 60% income loss, and a bad medical input fell back to $2,500. Now missing or bad inputs come back as questions.
  const b0 = G.lifeSim('baby', {}, base); assert.ok(b0.missing.length === 3 && b0.error);
  const b1 = G.lifeSim('baby', { monthly: 1100, oneTime: 3000, incomeLossMonths: 2 }, base); assert.ok(b1.missing.includes('Your take-home per month during leave'), 'leave income is asked, not assumed');
  const b = G.lifeSim('baby', { monthly: 1100, oneTime: 3000, incomeLossMonths: 2, leaveIncome: 1200 }, base); assert.ok(b.after.surplus < 0); assert.ok(b.steps.length >= 2); assert.equal(b.cashNeeded, 3000 + (1800 - 200 + 1100) * 2);
  assert.ok(G.lifeSim('nope', {}, base).error);
  assert.deepEqual(G.lifeSim('medical', { oneTime: 'abc' }, base).missing, ['Bill amount'], 'bad input is asked again, never replaced by a default');
  for (const k of Object.keys(G.LIFE)) assert.equal(G.LIFE[k].defaults, undefined, k + ' has no defaults');
});
test('quests reflect real gaps and complete from events', () => {
  const q = G.quests({ week: '2026-W48', today: '2026-11-27', debtRows: [{ id: 1, name: 'Card', apr: null }], plans: [], bills: [], events: ['lesson:apr'], quizTaken: false, goals: [] });
  assert.ok(q.length <= 6); assert.equal(q[0].id, 'apr'); assert.ok(q.find(x => x.id === 'lesson').done); assert.ok(q.every(x => x.key.startsWith('quest:2026-W48:')));
});
test('capsules open on their condition only', () => {
  assert.equal(G.capsuleState({ id: 1, unlock_when: 'date', unlock_date: '2027-01-01', message: 'hi' }, { today: '2026-11-27' }).message, null);
  assert.equal(G.capsuleState({ id: 1, unlock_when: 'date', unlock_date: '2026-11-01', message: 'hi' }, { today: '2026-11-27' }).message, 'hi');
  assert.equal(G.capsuleState({ id: 2, unlock_when: 'debt_free', message: 'x' }, { totalDebt: 0, hadDebt: false }).ready, false, 'no debt ever entered is not "debt-free"');
  assert.equal(G.capsuleState({ id: 3, unlock_when: 'goal:7', message: 'x' }, { goalsDone: [7] }).ready, true);
});
test('CSV import: single amount, debit/credit columns, quoted commas, bad rows skipped', () => {
  const a = CSV.parseCsv('Date,Description,Amount\n2026-10-01,"Kroger, Main St",-45.10\n10/02/2026,Payroll ACME,1200.00\nnot a date,x,1\n');
  assert.equal(a.transactions.length, 2); assert.equal(a.skipped, 1); assert.equal(a.transactions[0].description, 'Kroger, Main St'); assert.equal(a.transactions[1].date, '2026-10-02'); assert.equal(a.transactions[1].type, 'Deposit');
  const b = CSV.parseCsv('Posting Date,Payee,Debit,Credit\n10/03/26,Netflix,15.49,\n10/04/26,Refund,,20.00'); assert.deepEqual(b.transactions.map(t => t.amount), [-15.49, 20]);
  assert.equal(CSV.looksLikeCsv('Date,Description,Amount\n2026-10-01,x,1'), true); assert.equal(CSV.looksLikeCsv('hello world'), false);
  assert.equal(CSV.toNum('($12.50)'), -12.5); assert.equal(CSV.parseCsv('Foo,Bar\n1,2').error.length > 0, true);
});
test('weather before the first planned paycheck warns about a short one', () => {
  const w = G.weather({ today: '2026-11-27', plans: [{ payDate: '2026-12-01', status: 'shortfall', unfunded: [{ short: 75 }], lines: [] }], deadlines: [] });
  assert.equal(w.sky, 'rain'); assert.ok(w.headline.includes('$75.00'));
});
