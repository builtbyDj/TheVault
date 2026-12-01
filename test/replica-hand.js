'use strict';
// The Phase 2 hand-computed baseline for the household replica (test/replica.js household()): every figure is worked out from
// the replica's own lists with plain arithmetic, never by calling the app's code. Used by test/reeng-phase2.test.js and the browser check.
const R = require('./replica'); const H = R.H; const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
const HAND = (() => {
  const pays = H.pays.map(p => p[1]); const payMean = sum(pays) / pays.length; // 7 biweekly paychecks
  const incomeMonthly = r2(payMean * 26 / 12); // frequency first: 26 paychecks a year / 12 months
  const calendarAvg = r2(sum(pays) / 3); // what the old calendar-month average gives (2, 3 and 2 paychecks in Sep, Oct, Nov)
  const power = r2(sum(H.power.map(p => p[1])) / 3);
  const obligations = { rent: 1180, car: 410.6, power, phone: 82.1, insurance: 128 }; const oblMonthly = r2(sum(Object.values(obligations)));
  const minimums = { northwind: 38, lumen: 52 }; // newest statements
  const pastDue = 40; // Lumen's newest statement: past due
  const flexByMonth = ['2026-09', '2026-10', '2026-11'].map(m => r2(sum([...H.groceries, ...H.dining, ...H.gas, ...H.deli].filter(([d]) => d.startsWith(m)).map(x => x[1])) + (H.zelle[0].startsWith(m) ? H.zelle[1] : 0)));
  const flexMonthly = r2(sum(flexByMonth) / 3);
  const margin = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - flexMonthly);
  const marginLow = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - Math.max(...flexByMonth));
  const marginHigh = r2(incomeMonthly - oblMonthly - minimums.northwind - minimums.lumen - Math.min(...flexByMonth));
  return { payMean, incomeMonthly, calendarAvg, obligations, oblMonthly, minimums, pastDue, flexByMonth, flexMonthly, margin, marginLow, marginHigh, nextPayday: '2026-12-11', savingsOut: r2(25 * 7), savingsIn: 90 };
})();
module.exports = { HAND };
