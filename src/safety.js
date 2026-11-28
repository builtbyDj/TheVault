'use strict';
// Shared financial safety policy. Every piece of advice (coach answers, next best move, projections) goes through here.
//  1. Deficit: while your plan cannot cover bills and minimums, nothing optional (savings goals, extra debt payments,
//     investing, bigger retirement contributions, new spending) is recommended ahead of closing the gap.
//  2. Stale data: dollar amounts that come from your statements are blocked (or clearly marked as an estimate) when the
//     newest statement is old.
//  3. Insufficient data: when income is unknown, nothing claims money is "free" to use.
const STALE_DAYS = 45;
const money = n => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function policy(c) {
  const deficit = (c.flowShortfall || 0) > 0 || (c.nextCashShort || 0) > 0;
  const hasStatements = c.dataAgeDays != null;
  const stale = hasStatements && c.dataAgeDays > STALE_DAYS;
  const incomeKnown = c.incomeMonthly != null;
  const notes = [];
  if (deficit) notes.push(`Your plan is short ${money(Math.max(c.flowShortfall || 0, c.nextCashShort || 0))}${c.flowShortfall > 0 ? ' a month' : ' for your next paycheck'}. Covering that comes before anything optional.`);
  if (stale) notes.push(`Your newest statement ends ${c.lastTxDate} (${c.dataAgeDays} days ago), so numbers from your spending may be out of date.`);
  if (!incomeKnown) notes.push('I do not know your income yet, so I cannot say any money is free to use.');
  return { deficit, stale, insufficient: !incomeKnown, incomeKnown, staleDays: STALE_DAYS, notes };
}

// Which kind of advice a coach answer is, so the policy knows what to guard.
const OPTIONAL = ['windfall', 'saveorpay', 'retire', 'move', 'business', 'invest'];  // spends or commits money beyond essentials
const FROM_STATEMENTS = ['broke', 'windfall', 'saveorpay', 'move', 'business'];   // uses dollar figures derived from your statements

/** Apply the policy to a coach answer {answer, ...} of a given intent. Returns the answer to show (possibly blocked or prefixed). */
function guard(ans, intent, c) {
  const p = policy(c); let text = ans.answer; const flags = [];
  if (p.stale && intent === 'broke') return { ...ans, answer: `${p.notes.find(n => /newest statement/.test(n))} Add your latest month and I will answer with current numbers - I won't explain today's money with old statements.`, blocked: 'stale', policy: p };
  if (p.deficit && OPTIONAL.includes(intent) && !/short .* a month|can't cover|cannot cover/.test(text)) { text = `${p.notes[0]} ${text}`; flags.push('deficit'); }
  if (p.stale && FROM_STATEMENTS.includes(intent)) { text = `Estimate only: ${p.notes.find(n => /newest statement/.test(n))} ${text}`; flags.push('stale'); }
  if (p.insufficient && ['windfall', 'saveorpay'].includes(intent)) { text = `${text} (${p.notes.find(n => /income/.test(n))})`; flags.push('insufficient'); }
  return { ...ans, answer: text, guarded: flags, policy: p };
}
module.exports = { policy, guard, OPTIONAL, FROM_STATEMENTS, STALE_DAYS };
