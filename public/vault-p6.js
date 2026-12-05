/* Phase 6 screens: Your path (the 7 stages, reassessed monthly) with verified outcomes, the monthly review, the Decision
   Journal and life timeline (predicted and actual kept apart), and the Personal Financial Operating Manual. */
var PATHV = null, OUTV = null, REVV = null, REVM = null, JRN = null, MANV = null;
const p6reset = () => { PATHV = OUTV = REVV = JRN = MANV = null; };
const _apiP6 = api; api = async function (p, m = 'GET', b) { const r = await _apiP6(p, m, b); if (m !== 'GET' && r.ok && !/^\/api\/(coach2|x\/coach)/.test(p)) p6reset(); return r; };
const p6pill = t => `<span class="pill">${esc(t)}</span>`;
const p6chk = c => c.met === true ? 'done' : c.met === false ? 'not yet' : 'unknown';

/* ---------- Your path + outcomes ---------- */
function progress() {
  if (!PATHV || !OUTV) { Promise.all([_api('/api/path'), _api('/api/outcomes')]).then(([a, b]) => { PATHV = a.j; OUTV = b.j; render(); }); return '<p class="mut">Loading your path…</p>'; }
  const p = PATHV, v = OUTV.verified, s = OUTV.selfReported;
  return `<div class="card"><h2 style="font-size:22px">Your path</h2><div class="mut">${esc(p.note)}</div><div class="row"><span>You are at</span><b>Stage ${p.stage} of 7: ${esc(p.name)}</b></div><div class="mut">${esc(p.goal)}</div>${p.next.length ? `<div class="q" style="margin-top:8px">Next: ${p.next.map(esc).join('; ')}</div>` : ''}${p.unknown.length ? `<div class="mut" style="margin-top:6px">Unknown: ${p.unknown.map(esc).join(', ')}</div>` : ''}</div>
    <div class="card"><h3>The seven stages</h3>${p.path.map(st => `<details ${st.current ? 'open' : ''} style="margin-top:6px"><summary><b>${st.n}. ${esc(st.name)}</b> ${p6pill(st.done ? 'done' : st.current ? 'you are here' : 'ahead')}</summary><div class="mut">${esc(st.goal)}</div>${st.checks.map(c => `<div class="row"><span>${esc(c.label)}</span><span class="mut">${esc(c.value || '')} ${p6pill(p6chk(c))}</span></div>`).join('')}</details>`).join('')}
      ${p.history.length > 1 ? `<div class="mut" style="margin-top:8px">By month: ${p.history.map(h => `${esc(h.month)} stage ${h.stage}`).join(' · ')}</div>` : ''}</div>
    <div class="card"><h3>Verified progress</h3><div class="mut">${esc(OUTV.notes[0])}</div>
      <div class="row"><span>Debt paid down (statements)</span><b>${$$(v.principalReduction.amount)}</b></div>${v.principalReduction.detail.map(d => `<div class="mut">${esc(d.debt)}: ${$$(d.from)} to ${$$(d.to)} (${esc(d.between[0])} to ${esc(d.between[1])})</div>`).join('')}
      <div class="row"><span>Emergency savings (statements)</span><b>${v.emergencySavings ? (v.emergencySavings.change != null ? $$(v.emergencySavings.change) : $$(v.emergencySavings.latest)) : '-'}</b></div>
      <div class="row"><span>Bills paid on plan</span><b>${v.planCompletion ? v.planCompletion.pct + '%' : '-'}</b></div><div class="row"><span>Missed bills</span><b>${v.missedBills}</b></div>
      <div class="row"><span>Late fees</span><b>${$$(v.lateFees.total)}</b></div><div class="row"><span>Overdraft fees</span><b>${$$(v.overdraftFees.total)}</b></div>
      ${v.cashFlowStability ? `<div class="row"><span>Months with more out than in</span><b>${v.cashFlowStability.negativeMonths} of ${v.cashFlowStability.months}</b></div>` : ''}${v.forecastError ? `<div class="row"><span>Paychecks vs plan (average difference)</span><b>${$$(v.forecastError.averageMiss)}</b></div>` : ''}
      <h3 style="font-size:15px;margin-top:10px">Self-reported</h3><div class="row"><span>Debt paid down (typed balances)</span><b>${$$(s.principalReduction)}</b></div>${s.goalProgress.map(g => `<div class="row"><span>${esc(g.name)}</span><span class="mut">${$$(g.saved)} of ${$$(g.target)}${g.pct != null ? ' · ' + g.pct + '%' : ''}</span></div>`).join('')}</div>
    <div class="g2"><button class="ghost" onclick="tab='review';render()">Monthly review</button><button class="ghost" onclick="tab='journal';render()">Journal</button></div><button class="ghost" style="margin-top:8px" onclick="tab='manual';render()">My operating manual</button>`;
}

/* ---------- monthly review ---------- */
function review() {
  if (!REVV) { _api('/api/review' + (REVM ? '?month=' + REVM : '')).then(r => { REVV = r.j; render(); }); return '<p class="mut">Reviewing the month…</p>'; }
  const r = REVV; const mm = r.month; const shift = k => { const [y, m] = mm.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
  const list = (h, a) => a.length ? `<h3 style="font-size:15px;margin-top:10px">${h}</h3>${a.map(x => `<div class="mut">· ${esc(x)}</div>`).join('')}` : '';
  return `<div class="card"><div class="row" style="border:0;padding:0"><a class="chip" onclick="REVM='${shift(-1)}';REVV=null;render()">‹ ${shift(-1)}</a><h2 style="font-size:20px">${esc(mm)}</h2><a class="chip" onclick="REVM='${shift(1)}';REVV=null;render()">${shift(1)} ›</a></div><div style="margin-top:6px">${esc(r.text)}</div>
      <div class="row"><span>Income</span><b>${$$(r.current.income)}</b></div><div class="row"><span>Spending</span><b>${$$(r.current.spending)}</b></div><div class="row"><span>Net</span><b>${$$(r.current.net)}</b></div>
      ${list('Better', r.better)}${list('Harder', r.worse)}${list('Watch', r.relapse)}${list('Since you started', r.sinceStart)}${list('Your strengths', r.strengths)}
      ${r.stage ? `<div class="q" style="margin-top:10px">Stage ${r.stage.now}: ${esc(r.stage.name)}${r.stage.moved ? ` - moved ${r.stage.moved} from stage ${r.stage.before}` : ''}</div>` : ''}${r.nextStep ? `<div class="mut" style="margin-top:6px">Next: ${esc(r.nextStep)}</div>` : ''}</div>`;
}

/* ---------- Decision Journal + timeline ---------- */
const JK = { 'life change': 'Life change', 'decision (simulated)': 'Decision', journal: 'Journal', decision: 'Decision', commitment: 'Commitment', milestone: 'Milestone' };
function journal() {
  if (!JRN) { _api('/api/journal').then(r => { JRN = r.j; render(); }); return '<p class="mut">Loading your timeline…</p>'; }
  const pv = o => o ? Object.entries(o).filter(([k]) => k !== 'measuredOn').map(([k, v]) => `${esc(k.replace(/([A-Z])/g, ' $1').toLowerCase())} ${typeof v === 'number' ? $$(v) : esc(v)}`).join(' · ') : '';
  return `<div class="card"><h2 style="font-size:22px">Decision Journal</h2><div class="mut">${esc(JRN.note)}</div>
      <label class="mut" for="jr_t" style="display:block;margin-top:8px">A decision to remember</label><input id="jr_t" aria-label="A decision to remember" placeholder="e.g. Took the job with the longer commute">
      <label class="mut" for="jr_d" style="display:block;margin-top:8px">Look back on</label><input id="jr_d" type="date" aria-label="Look back on"><button style="margin-top:8px" onclick="jrAdd()">Add</button></div>
    <div class="card"><h3>Your timeline</h3>${JRN.timeline.map(i => `<div class="q" style="margin-top:8px"><div class="row" style="border:0;padding:0"><b>${esc(i.title)}</b>${p6pill(JK[i.kind] || i.kind)}</div><div class="mut">${esc(i.date || '')}${i.note ? ' · ' + esc(i.note) : ''}</div>
      ${i.predicted ? `<div class="mut">Predicted: ${pv(i.predicted)}</div>` : ''}${i.actual ? `<div class="mut">Actual (measured ${esc(i.actual.measuredOn)}): ${pv(i.actual)}</div>` : ''}
      ${i.ref ? `<a class="chip" onclick="jrLink('${i.ref.kind}',${i.ref.id},'${esc(i.title).replace(/'/g, '&#39;')}')">Track how it turns out</a>` : ''}${i.kind === 'journal' && i.status !== 'reviewed' ? `<a class="chip" onclick="jrReview(${i.id})">Look back now</a>` : ''}${i.kind === 'journal' ? `<a class="chip" onclick="jrDel(${i.id})">Delete</a>` : ''}</div>`).join('') || '<div class="mut">Nothing yet - decisions, life changes and milestones appear here.</div>'}</div>`;
}
async function jrAdd() { const r = await api('/api/journal', 'POST', { title: $('#jr_t').value, reviewOn: $('#jr_d').value }); if (!r.ok) return toast(esc(r.j.error)); toast('Added. Look back on ' + r.j.reviewOn + '.'); render(); }
async function jrLink(kind, id, title) { const r = await api('/api/journal', 'POST', { title, ref: { kind, id } }); if (!r.ok) return toast(esc(r.j.error)); toast('Added to your journal with what was predicted.'); render(); }
async function jrReview(id) { const note = await vPrompt('How did it turn out? (optional)', ''); const r = await api(`/api/journal/${id}/review`, 'POST', { note }); if (!r.ok) return toast(esc(r.j.error)); render(); }
async function jrDel(id) { if (!await vConfirm('Delete this journal entry?')) return; await api('/api/journal/' + id, 'DELETE'); render(); }

/* ---------- Operating Manual ---------- */
function manual() {
  if (!MANV) { _api('/api/manual').then(r => { MANV = r.j; render(); }); return '<p class="mut">Writing your manual…</p>'; }
  return `<div class="card"><h2 style="font-size:22px">My Personal Financial Operating Manual</h2><div class="mut">Made ${esc(MANV.generated)} from your own records. It changes when your numbers do.</div><button class="ghost" style="margin-top:8px" onclick="manDl()">Download as text</button></div>
    ${MANV.sections.map(s => `<div class="card"><h3>${esc(s.title)}</h3>${s.lines.map(l => `<div class="row" style="align-items:flex-start"><span>${esc(l)}</span></div>`).join('')}</div>`).join('')}`;
}
function manDl() { const blob = new Blob([MANV.markdown], { type: 'text/markdown' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-operating-manual.md'; a.click(); }

/* ---------- home and wiring ---------- */
function pathHome() { if (!PATHV) { _api('/api/path').then(r => { if (r.ok) { PATHV = r.j; if (tab === 'home') render(); } }); return ''; }
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Stage ${PATHV.stage} of 7: ${esc(PATHV.name)}</h3><a class="chip" onclick="tab='progress';render()">Your path ›</a></div><div class="mut">${esc(PATHV.next[0] ? 'Next: ' + PATHV.next[0] : PATHV.goal)}</div></div>`; }
const _homeP6 = window.homeV3; window.homeV3 = function () { return _homeP6() + pathHome(); };
SUB2.push('progress', 'review', 'journal', 'manual');
window.SCREENS3 = { ...(window.SCREENS3 || {}), progress, review, journal, manual };
const _moreP6 = moreMenu; moreMenu = function () {
  const extra = [['progress', 'Your path', 'The 7 stages and your verified progress'], ['review', 'Monthly review', 'What got better, what got harder'], ['journal', 'Decision Journal', 'Your decisions and life changes - predicted and actual'], ['manual', 'My operating manual', 'Your numbers, routines, rules and plan on one page']];
  return _moreP6().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};

/* ---------- in-app guide (add-on §14): what each part does and where it is ---------- */
const GUIDE = [
  ['Start here', [['Add a month', 'addmonth', 'Upload any bank\'s PDF, CSV, screenshot or pasted text. You review every line before anything is saved.'], ['Plan', 'plan', 'Your take-home pay, bills, debts and goals - the numbers everything else uses.'], ['A few questions', 'interview', 'Only what your documents cannot tell me. Skip anything.']]],
  ['Every payday', [['Payday', 'payday', 'Each paycheck pays what is due before the next one: past-due items, bills, essentials, minimums, then savings and your allowance. Approve it, then tick items off.'], ['Safe to spend', 'forecast', 'What you can spend now without missing anything in the next 30 days, after your cushion.'], ['Can I afford it?', 'afford', 'Cash, card or buy-now-pay-later - checked against your dated bills.'], ['Reminders', 'reminders', 'Bills due soon, yearly costs, payday checks. In the app only in this edition.']]],
  ['Debt and credit', [['Debt', 'debt', 'Your payoff order and debt-free date, with each lender\'s interest method.'], ['Loan math', 'loans', 'Payoff schedules, refinancing, car equity, BNPL and payday-loan true cost.'], ['Credit', 'credit', 'Utilization, which card first, and score history from real sources. No score is ever predicted.']]],
  ['Big decisions', [['Simulate a decision', 'sim', 'A move, a car, a job, a business, a home, a trip or a life event - laid over your numbers with the earliest date that keeps your cushion. Nothing real changes.'], ['Goal Architect', 'architect', 'All your goals in one funded plan, per paycheck.'], ['Something changed?', 'changes', 'A raise, a new bill, a move, a lost job: see the effect, confirm, undo if needed.'], ['Financial inbox', 'inbox', 'Paste a listing, offer or bill; I find the numbers and send it to the right place.'], ['Money tools', 'mtools', 'Cost of your lifestyle, salary target, domino effect, stress test, cost of waiting, negotiation scripts.']]],
  ['Understand yourself', [['Your Financial DNA', 'dna', 'Patterns with the records behind them, your strengths, and the real root cause.'], ['Life Calendar', 'lifecal', 'Every bill, date and payday, and the expensive months ahead.'], ['Learn', 'academy', 'Short lessons with official sources and quick reviews.']]],
  ['Over time', [['Your path', 'progress', 'The 7 stages, checked monthly, and your verified progress.'], ['Monthly review', 'review', 'What got better, what got harder, and what to watch.'], ['Decision Journal', 'journal', 'Your decisions and life changes - what was predicted and what actually happened.'], ['My operating manual', 'manual', 'Your numbers, routines, rules and plan on one page.']]],
  ['Coach and privacy', [['Coach', 'coach', 'Ask in plain words. Every answer shows where its numbers came from. It proposes; it never moves money.'], ['Your Financial Memory', 'memory', 'What you asked the coach to remember. Edit or delete anything.'], ['AI and your data', 'consent', 'AI is off. Nothing leaves this device. Consent is recorded if that ever changes.']]],
];
function guide() {
  return `<div class="card"><h2 style="font-size:22px">How The Vault works</h2><div class="mut">The Vault - Financial Intelligence for the Life You Want. Every number comes from your own records; nothing is invented, nothing is sent anywhere, and nothing changes without your approval. The Vault never connects to your bank and never moves money.</div></div>
    ${GUIDE.map(([h, items]) => `<div class="card"><h3>${esc(h)}</h3>${items.map(([l, k, d]) => `<div class="row" style="align-items:flex-start"><span style="flex:1"><b>${esc(l)}</b><div class="mut">${esc(d)}</div></span><a class="chip" onclick="tab='${k}';render()">Open</a></div>`).join('')}</div>`).join('')}`;
}
SUB2.push('guide'); window.SCREENS3 = { ...window.SCREENS3, guide };
const _moreP6g = moreMenu; moreMenu = function () { return _moreP6g().replace('<div class="card more">', '<div class="card more"><a onclick="tab=\'guide\';render()"><span>How The Vault works<div class="mut" style="font-weight:400">Every part, what it does and where it is</div></span><span>›</span></a>'); };

/* ---------- Subscriptions: yearly renewals and trials that turned into charges (audit D13) ---------- */
const _subsP6 = window.SCREENS3.subs; window.SCREENS3 = { ...window.SCREENS3, subs: function () { const h = _subsP6(); const sb = S && S.subscriptions; if (!sb || (!(sb.yearly || []).length && !(sb.trials || []).length)) return h;
  return h + `<div class="card"><h3>Also found</h3>${(sb.yearly || []).map(y => `<div class="row"><span>${esc(y.name)}<div class="mut">Yearly - last ${esc(y.last)}, next about ${esc(y.nextAbout)}</div></span><b>${$$(y.amount)}</b></div>`).join('')}${(sb.trials || []).map(t => `<div class="row"><span>${esc(t.name)}<div class="mut">A ${$$(t.trialCharge)} trial became ${$$(t.then)} on ${esc(t.on)}</div></span><b>${$$(t.then)}</b></div>`).join('')}<div class="mut" style="margin-top:6px">Add a yearly one on the Life Calendar so it is set aside before it renews.</div></div>`; } };
