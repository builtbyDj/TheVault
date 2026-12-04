'use strict';
// The first look (re-engineering Phase 3, F-36, ARC-7): one guided path from documents to a plan, built on the financial
// picture. Seven steps - upload, understand, confirm, position, what needs attention first, patterns, plan by paycheck -
// each with what is done, what is left and where to go. Priorities are ranked from the person's own records: what can do
// harm first (records that contradict themselves, money owed now, unconfirmed obligations), then patterns, then gaps.
// Nothing here is new advice: it orders what the picture, the integrity checks and Payday already say.
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Number(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function priorities(pc) {
  const out = []; const add = (rank, key, title, why, go) => out.push({ rank, key, title, why, go });
  for (const i of pc.integrity.issues.filter(i => i.level === 'critical')) add(1, 'integrity:' + i.code, 'Fix your records first', i.text, 'repair');
  const od = pc.behaviour.find(b => b.key === 'overdraft'); const neg = pc.accounts.filter(a => ['checking', 'wallet', 'savings', 'cash'].includes(a.type) && a.balance != null && a.balance < 0);
  for (const a of neg) add(2, 'overdrawn:' + a.id, `Bring ${a.name} back above zero`, `It was ${money(a.balance)} on ${a.balanceDate || 'the last statement'}. The bank takes it from the next deposit, before anything else.`, 'payday');
  if (pc.obligations.proposals.length) add(2, 'obligations', `Confirm ${pc.obligations.proposals.length} regular payment${pc.obligations.proposals.length === 1 ? '' : 's'}`, `Your statements show ${pc.obligations.proposals.slice(0, 3).map(p => p.name).join(', ')}${pc.obligations.proposals.length > 3 ? ' and more' : ''} every month. Until they are confirmed, nothing is offered as free to spend.`, 'obligations');
  for (const m of pc.transfers.mentioned) add(3, 'mentioned:' + m.key, `Is the ${m.type} account${m.last4 ? ' ending ' + m.last4 : ''} yours?`, m.note, 'obligations');
  if (pc.margin.monthly != null && !pc.margin.held && pc.margin.monthly < 0) add(2, 'shortfall', 'Close a monthly gap', `Bills, minimums and day-to-day spending come to ${money(-pc.margin.monthly)} more than your take-home each month.`, 'payday');
  const bor = pc.behaviour.find(b => b.key === 'borrowing'); if (bor && bor.pattern === 'repeating') add(3, 'borrowing', 'Break the advance cycle in steps', bor.text, 'payday');
  if (od && od.pattern === 'repeating') add(3, 'overdraft', 'Keep the low point above zero', od.text, 'payday');
  for (const d of pc.debts.filter(d => d.balance == null)) add(4, 'debt:' + d.id, `Add what is owed on ${d.name}`, 'Its payment is in your plan, but the balance is unknown, so payoff dates are not shown.', 'debtX');
  for (const i of pc.integrity.issues.filter(i => i.code === 'STALE_DATA')) add(4, 'stale', "Enter today's balances", i.text, 'accts');
  const sv = pc.behaviour.find(b => b.key === 'savings'); if (sv && sv.pattern === 'round trips') add(5, 'savings', 'Save an amount that can stay', sv.text, 'payday');
  return out.sort((a, b) => a.rank - b.rank).slice(0, 5);
}

function steps({ pc, docs, docsWithRows, plans, docsUnread = 0 }) {
  const cash = pc.accounts.filter(a => ['checking', 'wallet', 'savings', 'cash'].includes(a.type)); const pr = priorities(pc);
  const S = [
    { key: 'upload', label: 'Add your documents', done: docs > 0 && !docsUnread, detail: docs ? `${docs} document${docs === 1 ? '' : 's'} added; ${docsWithRows} read into accounts${docsUnread ? `; ${docsUnread} not read yet. Open Add statements to see why and read them again` : ''}` : 'Statements from every account you use: checking, wallets, cards (three months is best, one works).', go: 'docs' },
    { key: 'understand', label: 'What I found', done: pc.accounts.length > 0 && docsWithRows > 0, detail: pc.accounts.length ? pc.accounts.map(a => `${a.name} (${a.type})`).join(', ') : 'Nothing filed yet.', go: 'accts' },
    { key: 'confirm', label: 'Confirm in one pass', done: docsWithRows > 0 && !pc.obligations.proposals.length && !pc.transfers.mentioned.length, detail: pc.obligations.proposals.length || pc.transfers.mentioned.length ? `${pc.obligations.proposals.length} regular payment${pc.obligations.proposals.length === 1 ? '' : 's'} and ${pc.transfers.mentioned.length} account${pc.transfers.mentioned.length === 1 ? '' : 's'} to confirm` : 'Nothing waiting.', go: 'obligations' },
    { key: 'position', label: 'Where you stand', done: cash.some(a => a.balance != null) && !pc.integrity.issues.some(i => i.code === 'STALE_DATA'), detail: cash.length ? cash.map(a => `${a.name} ${a.balance == null ? 'unknown' : money(a.balance)}${a.balanceDate ? ' (' + a.balanceDate + ')' : ''}`).join('; ') : 'No cash account yet.', go: 'obligations' },
    { key: 'priorities', label: 'What needs attention first', done: docsWithRows > 0 && !pr.some(p => p.rank <= 2), detail: pr.length ? pr.map(p => p.title).join('; ') : 'Nothing urgent in your records.', go: 'journey' },
    { key: 'patterns', label: 'Patterns in your money', done: docsWithRows > 0 && pc.monthsCovered.length >= 1, detail: pc.behaviour.filter(b => b.status === 'seen').map(b => b.label).join(', ') || (pc.monthsCovered.length ? 'No overdraft, borrowing or savings round trips seen.' : 'Needs a month of statements.'), go: 'dna' },
    { key: 'plan', label: 'Your plan, paycheck by paycheck', done: !!(plans && plans.length), detail: plans && plans.length ? `Next payday ${plans[0].payDate}: ${money(plans[0].income)} - ${plans[0].status === 'shortfall' ? 'short of covering bills and minimums' : 'bills and minimums first'}` : 'Needs your pay schedule (found from paychecks in your statements, or entered).', go: 'payday' }];
  const next = S.find(s => !s.done) || null;
  return { steps: S, next: next ? next.key : null, doneCount: S.filter(s => s.done).length, priorities: pr, patterns: pc.behaviour, monthsCovered: pc.monthsCovered, note: 'Built from your documents and what you confirmed. Nothing is guessed: what is unknown is shown as unknown.' };
}
module.exports = { steps, priorities };
