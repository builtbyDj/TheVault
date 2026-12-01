'use strict';
// One Financial MRI (re-engineering Phase 2, RE-18). There used to be two - one in Financial DNA and one in the game
// layer - with different formulas and different answers for the same person. Now there is one, computed from the same
// context (built on the financial picture). The game layer only displays it. Each area is a ratio of your own numbers with
// its formula; an area without enough evidence is "unknown", never a guess. The overall figure is the plain average of the
// known areas, labelled as such - it is not a credit score.
const DNA = require('./dna');
const TREAT = {
  income: s => s < 60 ? 'Plan from your lowest month, and keep a buffer for the gaps.' : 'Income is steady - plan by paycheck.',
  cashflow: s => s < 60 ? 'Close the gap first: Payday shows which bills land on which check.' : 'Give the surplus a job before it is spent.',
  debt: s => s < 60 ? 'Bring card balances down and catch up any past-due payment first.' : 'Keep following your payoff order.',
  emergency: s => s < 34 ? 'Aim for a starter fund of one month of essentials.' : s < 100 ? 'Keep building toward three months.' : 'Solid. Consider the next goal.',
  spending: s => s < 60 ? 'A weekly spending limit smooths the big months.' : 'Spending is consistent.',
  savings: s => s < 60 ? 'An automatic transfer on payday makes saving the default.' : 'You save most months.',
  knowledge: s => s < 80 ? 'Read the lessons ranked for you on the Coach tab.' : 'You know your stuff.',
  goals: s => s < 60 ? 'Give each goal a date and a monthly amount that fits your plan.' : 'Your goals fit your plan.'
};
function compute(ctx) {
  const base = DNA.mri(ctx); const known = base.dims.filter(d => d.score != null);
  const scores = base.dims.map(d => ({ key: d.key, label: d.label, score: d.score == null ? null : Math.round(d.score), formula: d.formula, diagnosis: d.score == null ? `Not known yet: needs ${d.need}.` : `${d.label}: ${Math.round(d.score)} (${d.formula}).`, treatment: d.score == null ? `Add ${d.need}.` : (TREAT[d.key] || (() => ''))(d.score) }));
  const overall = known.length ? Math.round(known.reduce((s, d) => s + d.score, 0) / known.length) : null; const weakest = known.length ? [...scores.filter(x => x.score != null)].sort((a, b) => a.score - b.score)[0] : null;
  return { ...base, scores, overall, overallBasis: overall == null ? null : `the average of the ${known.length} area${known.length === 1 ? '' : 's'} with enough evidence`, grade: overall == null ? null : overall >= 80 ? 'Strong' : overall >= 60 ? 'Steady' : overall >= 40 ? 'Recovering' : 'Needs care',
    focus: weakest ? { label: weakest.label, treatment: weakest.treatment } : null, monthsCovered: ctx.coverage ? ctx.coverage.monthsCovered : null, pictureAsOf: ctx.st && ctx.st.picture ? ctx.st.picture.asOf : null,
    note: 'One MRI, from your own numbers: each area is a ratio with its formula, and an area without enough evidence is shown as unknown. The overall figure is a plain average of the known areas - not a credit score and not a judgment.' };
}
module.exports = { compute };
