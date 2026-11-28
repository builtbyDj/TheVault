const test = require('node:test'); const assert = require('node:assert/strict'); const L = require('../src/learn');
const c = { debts: [{ name: 'Card', balance: 3000, apr: 29.99 }], saved: 100, emergencyMonths: 0.04, surplus: 200, util: { overall: 80 }, spending: { spendingWithin2DaysOfPayday: 70, byCategoryMonthly: { Dining: 200, Gas: 100 } } };
test('lessons are personalized with the user own numbers and ranked by relevance', () => { const l = L.lessons(c); assert.ok(l[0].relevance >= l[l.length - 1].relevance); const apr = l.find(x => x.id === 'apr'); assert.ok(apr.personal.includes('29.99%') && apr.personal.includes('$74.98')); assert.ok(l.find(x => x.id === 'utilization')); });
test('different people get different lessons', () => { const a = L.lessons({ ...c }).map(x => x.id).slice(0, 3), b = L.lessons({ debts: [], saved: 5000, emergencyMonths: 5, surplus: 400, util: null }).map(x => x.id).slice(0, 3); assert.notDeepEqual(a, b); assert.equal(L.lessons({ debts: [], saved: 0, emergencyMonths: 0, surplus: 0 }).some(x => x.id === 'apr'), false); });
test('quiz: scoring by topic, supportive, level adapts, no wrong-answer shaming copy', () => {
  const allWrong = Object.fromEntries(L.QUIZ.map(q => [q.id, (q.a + 1) % q.o.length])), allRight = Object.fromEntries(L.QUIZ.map(q => [q.id, q.a]));
  assert.equal(L.scoreQuiz(allRight).overall, 100); assert.equal(L.scoreQuiz(allRight).level, 'advanced'); const w = L.scoreQuiz(allWrong); assert.equal(w.level, 'beginner'); assert.ok(w.focus.length >= 6); assert.ok(/no wrong answers/.test(w.message)); assert.equal(L.scoreQuiz({}).overall, null);
  assert.ok(L.quizPublic().every(q => q.a === undefined)); assert.ok(L.QUIZ.every(q => q.o.length === 3 && q.a >= 0 && q.a < 3));
});
test('coach: extra $200 follows the ladder (starter fund first), uses the user numbers', () => { const r = L.coach('I have an extra $200 what should I do', c); assert.ok(r.answer.includes('$200.00')); assert.ok(r.answer.includes('Starter fund')); assert.ok(r.next); });
test('coach: extra money with starter fund done goes to high-APR debt', () => { const r = L.coach('I have an extra $300', { ...c, saved: 1500 }); assert.ok(/Extra on Card \(29.99% APR\)/.test(r.answer)); });
test('coach: broke before payday cites real numbers; retirement asks for missing inputs; unknown gives help', () => {
  assert.ok(L.coach('why am I always broke before payday', c).answer.includes('70%')); assert.ok(L.coach('am I contributing enough to retirement', { ...c, retirement: null }).answer.includes('Future tab')); assert.ok(/can't answer that one/.test(L.coach('blah', { ...c }).answer) && /which debt to pay first/.test(L.coach('blah', { ...c }).answer), 'says so instead of answering something else'); assert.ok(/tax professional|irs\.gov/.test(L.coach('can you file my taxes?', { ...c }).answer));
  assert.ok(/short \$?\$?[\d.,]+ a month/.test(L.coach('why am I always broke before payday', { ...c, surplus: -80 }).answer));
});
