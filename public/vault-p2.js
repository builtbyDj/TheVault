/* Phase 2 screens: first-run assessment (recommended, skippable), Your Financial DNA, what we've learned, the interview,
   Living Financial Profile, credit, loan calculators, income center, old retirement accounts, self-employment set-aside,
   investing steps and the academy. Document readers' results are reviewed in Add a month before anything is saved. */
var DNAV = null, LRN = null, IVW = null, FACTS = null, FCAT = null, CRD = null, INCC = null, OLDA = null, ACAD = null, INVS = null, LOANR = null, SAR = null, RAISER = null, OFFR = null;
const p2reset = () => { DNAV = LRN = IVW = FACTS = CRD = INCC = OLDA = ACAD = INVS = null; };
const _apiP2 = api; api = async function (p, m = 'GET', b) { const r = await _apiP2(p, m, b); if (m !== 'GET' && r.ok) p2reset(); return r; };
const pill = t => `<span class="pill">${esc(t)}</span>`;
const go2 = k => `onclick="tab='${k}';render()"`;
const fld = (id, label, type = 'text', val = '') => `<input id="${id}" type="${type}" ${type === 'number' ? 'step="0.01"' : ''} placeholder="${esc(label)}" aria-label="${esc(label)}" value="${esc(val)}" style="margin-top:8px">`;
const v2 = id => { const e = $('#' + id); return e ? e.value : ''; };
const n2 = id => v2(id) === '' ? undefined : Number(v2(id));

/* ---------- first run: the assessment is recommended, never forced ---------- */
function startCard() {
  if (!FACTS) { _api('/api/facts').then(r => { if (r.ok) { FACTS = r.j; if (tab === 'home') render(); } }); return ''; }
  const ob = FACTS.facts.find(f => f.key === 'onboarding'); const hasData = (S.income && S.income.months) || (S.debts || []).length || (S.bills || []).length;
  if (ob && ob.value === 'skipped') return '';
  if (!hasData) return `<div class="card" style="border-left:6px solid var(--p)"><h2 style="font-size:22px">Let's understand your money</h2><div class="mut">Upload your last three months of statements (one month works too), and I will organize them, show what I learned, ask only what I cannot find, and build your Financial DNA. Nothing is guessed, and nothing leaves this device.</div>
    <div class="row"><span>1. Add your documents</span></div><div class="row"><span>2. Review what I learned</span></div><div class="row"><span>3. A few questions about your life and goals</span></div><div class="row"><span>4. Your Financial DNA and next steps</span></div>
    <div class="g2" style="margin-top:10px"><button onclick="startAssess()">Start</button><button class="ghost" onclick="skipAssess()">Skip to payday planning</button></div></div>`;
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Your Financial DNA</h3><a class="chip" ${go2('dna')}>Open ›</a></div><div class="mut">Patterns in your records, your strengths, and what is really holding you back.</div></div>`;
}
async function startAssess() { await api('/api/onboarding', 'POST', { status: 'started' }); tab = 'addmonth'; render(); }
async function skipAssess() { await api('/api/onboarding', 'POST', { status: 'skipped' }); toast('Skipped - it is always under Me > Your Financial DNA.'); tab = 'payday'; render(); }
const _homeP2 = window.homeV3; window.homeV3 = function () { return startCard() + _homeP2(); };

/* ---------- Your Financial DNA ---------- */
function dna() {
  if (!DNAV) { _api('/api/dna').then(r => { DNAV = r.j; render(); }); return '<p class="mut">Reading your patterns…</p>'; }
  const d = DNAV; const pcard = (x, lab) => x ? `<div class="card"><div class="mut">${lab}</div><h3 style="margin-top:4px">${esc(x.shown)}</h3>${x.evidence.map(e => `<div class="mut">· ${esc(e)}</div>`).join('')}<div style="margin-top:6px">${esc(x.intervention)}</div><div class="mut" style="margin-top:4px">${esc(x.status)} · based on ${esc(x.basis)}</div>
      ${x.status === 'needs your confirmation' ? `<div class="g2" style="margin-top:8px"><button class="ghost" onclick="dnaDecide('${x.key}','confirmed')">This fits</button><button class="ghost" onclick="dnaDecide('${x.key}','disputed')">Does not fit</button></div>` : ''}</div>` : '';
  const others = d.profiles.filter(x => x !== d.primary && x !== d.secondary);
  return `<div class="card"><h2 style="font-size:22px">Your Financial DNA</h2><div class="mut">${esc(d.note)}</div><div class="row" style="margin-top:8px"><span>Confidence</span><b>${esc(d.confidence)}${d.monthsCovered ? ` · ${d.monthsCovered} month(s)` : ''}</b></div>
      <div class="g2" style="margin-top:8px"><button class="ghost" ${go2('learned')}>What I learned</button><button class="ghost" ${go2('interview')}>Answer a few questions</button></div></div>
    ${pcard(d.primary, 'PRIMARY FOCUS')}${pcard(d.secondary, 'SECONDARY FOCUS')}${others.map(x => pcard(x, x.status === 'you said this does not fit' ? 'SET ASIDE' : 'ALSO SEEN')).join('')}
    ${!d.profiles.length ? `<div class="card"><div class="mut">No clear pattern yet. More months of statements and a few answers make this more useful.</div></div>` : ''}
    ${d.strengths.length ? `<div class="card"><h3>Your strengths</h3>${d.strengths.map(s => `<div class="row"><span>${esc(s)}</span></div>`).join('')}</div>` : ''}
    <div class="card"><h3>What is holding you back</h3><div class="mut">${esc(d.rootCause.note)}</div>${d.rootCause.causes.map((c, i) => `<div class="row" style="align-items:flex-start"><span style="flex:1"><b>${i + 1}. ${esc(c.label)}</b>${c.evidence.map(e => `<div class="mut">${esc(e)}</div>`).join('')}<div>${esc(c.intervention)}</div></span><a class="chip" ${go2(c.go)}>Go</a></div>`).join('')}</div>
    <div class="card"><h3>Your Financial MRI</h3><div class="mut">${esc(d.mri.note)}</div>${d.mri.dims.map(x => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(x.label)}<div class="mut" style="font-size:12px">${esc(x.formula)}${x.status === 'unknown' ? ' · needs ' + esc(x.need) : ''}</div></span><b>${x.score == null ? 'unknown' : x.score + '/100'}</b></div>`).join('')}
      <div class="row"><span>Credit score</span><b>${d.mri.credit.score != null ? esc(d.mri.credit.score) : 'Not provided'}</b></div></div>`;
}
async function dnaDecide(key, decision) { const r = await api('/api/dna/profile', 'POST', { key, decision }); if (r.ok) DNAV = r.j; render(); }

/* ---------- Here's what we've learned ---------- */
function learned() {
  if (!LRN) { _api('/api/profile/learned').then(r => { LRN = r.j; render(); }); return '<p class="mut">Gathering what your documents show…</p>'; }
  const l = LRN; return `<div class="card"><h2 style="font-size:22px">Here's what I've learned</h2><div class="mut">Every value shows where it came from. Profile completeness ${l.completeness}% (${esc(l.formula)}).</div></div>
    <div class="card">${l.items.map(i => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(i.label)}<div class="mut">${esc(i.source || '')}${i.asOf ? ' · as of ' + esc(i.asOf) : ''}</div></span><span style="text-align:right"><b>${i.value == null ? '-' : typeof i.value === 'number' && /utilization/i.test(i.label) ? i.value + '%' : typeof i.value === 'number' && !/score/i.test(i.label) ? $$(i.value) : esc(i.value)}</b><div>${pill(i.status)}</div></span></div>`).join('')}</div>
    ${l.missingNext.length ? `<div class="card"><h3>Still needed</h3>${l.missingNext.map(m => `<div class="row"><span>${esc(m)}</span></div>`).join('')}<button style="margin-top:8px" ${go2('addmonth')}>Add documents</button></div>` : ''}`;
}

/* ---------- interview ---------- */
function interview() {
  if (!IVW) { _api('/api/interview').then(r => { IVW = r.j; render(); }); return '<p class="mut">Preparing questions…</p>'; }
  const q = IVW.questions.slice(0, 6);
  return `<div class="card"><h2 style="font-size:22px">A few questions</h2><div class="mut">${esc(IVW.note)}</div></div>${q.length ? q.map((x, i) => `<div class="card"><b>${esc(x.text)}</b>${x.evidence ? `<div class="mut">${esc(x.evidence)}</div>` : ''}
      ${x.options ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${x.options.map(o => `<button class="ghost" style="padding:6px 10px" onclick="answerIv('${x.id}', '${esc(o)}')">${esc(o)}</button>`).join('')}</div>` : ''}
      <div class="g2" style="margin-top:8px"><input id="iv${i}" placeholder="Your answer" aria-label="${esc(x.text)}"><button onclick="answerIv('${x.id}', $('#iv${i}').value)">Save</button></div></div>`).join('') : '<div class="card"><p>No open questions. Thank you.</p></div>'}`;
}
async function answerIv(id, value) { const r = await api('/api/interview', 'POST', { id, value }); if (!r.ok) return toast(esc(r.j.error)); toast('Saved to your profile.'); render(); }

/* ---------- Living Financial Profile ---------- */
function profile() {
  if (!FACTS) { _api('/api/facts').then(r => { FACTS = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  if (!FCAT) { _api('/api/facts/catalog').then(r => { FCAT = r.j; render(); }); }
  const by = {}; for (const f of FACTS.facts.filter(f => !['dna', 'onboarding'].includes(f.area))) (by[f.area] = by[f.area] || []).push(f);
  return `<div class="card"><h2 style="font-size:22px">Your living profile</h2><div class="mut">${esc(FACTS.note)} Everything here is optional and yours to correct, delete or export.</div>
      <select id="pfk" aria-label="What to add" style="margin-top:8px">${(FCAT || []).map(c => `<option value="${esc(c.key)}">${esc(c.label)} - ${esc(c.use)}</option>`).join('')}</select>${fld('pfv', 'Your answer')}<select id="pfkind" aria-label="Kind" style="margin-top:8px"><option value="">Kind: suggested</option><option value="confirmed">A fact</option><option value="estimate">An estimate</option><option value="preference">A preference</option><option value="intention">A plan or intention</option></select>
      <button style="margin-top:8px" onclick="addFact()">Save</button></div>
    ${Object.entries(by).map(([area, fs]) => `<div class="card"><h3>${esc(area[0].toUpperCase() + area.slice(1))}</h3>${fs.map(f => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(f.label || f.key)}<div><b>${esc(f.value)}</b></div><div class="mut">${pill(f.kind)} ${esc(f.source || '')}${f.last_confirmed ? ' · confirmed ' + esc(f.last_confirmed) : ''}</div></span><a class="chip" onclick="delFact(${f.id})">Delete</a></div>`).join('')}</div>`).join('')}`;
}
async function addFact() { const r = await api('/api/facts', 'POST', { key: v2('pfk'), value: v2('pfv'), kind: v2('pfkind') || undefined }); if (!r.ok) return toast(esc(r.j.error)); toast('Saved.'); render(); }
async function delFact(id) { if (!await vConfirm('Delete this from your profile?')) return; await api('/api/facts/' + id, 'DELETE'); render(); }

/* ---------- credit ---------- */
function credit() {
  if (!CRD) { _api('/api/credit').then(r => { CRD = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const c = CRD, u = c.utilization;
  return `<div class="card"><h2 style="font-size:22px">Credit</h2><div class="mut">${esc(c.history.promise)}</div></div>
    <div class="card"><h3>Score history</h3><div>${esc(c.history.text)}</div>${c.history.scores.map(s => `<div class="row"><span>${esc(s.date)} · ${esc([s.bureau, s.model].filter(Boolean).join(' ') || 'source not given')}</span><b>${s.score}</b></div>`).join('')}
      <div class="g2">${fld('csc', 'Score', 'number')}${fld('csd', 'Date', 'date')}</div><div class="g2">${fld('csb', 'Bureau (Experian, Equifax, TransUnion)')}${fld('csm', 'Model (FICO 8, VantageScore 3.0)')}</div><button style="margin-top:8px" onclick="addScore()">Add score</button></div>
    <div class="card"><h3>Utilization</h3><div>${esc(u.text)}</div>${u.per.map(p => `<div class="row"><span>${esc(p.name)}<div class="mut">${$$(p.balance)} of ${$$(p.limit)}${p.toTarget ? ' · pay ' + $$(p.toTarget) + ' to reach ' + u.target + '%' : ''}</div></span><b>${p.utilization}%</b></div>`).join('')}${u.missingLimits.length ? `<div class="mut">Limits missing: ${u.missingLimits.map(esc).join(', ')}</div>` : ''}</div>
    ${c.sequence.utilizationFirst.length || c.sequence.interestFirst.length ? `<div class="card"><h3>Which card first</h3><div class="mut">${esc(c.sequence.note)}</div><div style="margin-top:6px"><b>Fastest utilization relief:</b> ${c.sequence.utilizationFirst.map(x => esc(x.name)).join(' → ') || '-'}</div><div><b>Least interest:</b> ${c.sequence.interestFirst.map(x => esc(x.name)).join(' → ') || '-'}</div>${c.timing.map(t => `<div class="mut" style="margin-top:4px">${esc(t.text)}</div>`).join('')}</div>` : ''}
    <div class="card"><h3>What else matters</h3>${c.factors.map(f => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(f.label)} ${pill(f.status)}<div class="mut">${esc(f.detail)}</div><div class="mut" style="font-size:12px">${esc(f.info)}</div></span></div>`).join('')}
      <div class="g2">${fld('cfl', 'Late payments', 'number')}${fld('cfc', 'Collections', 'number')}</div><div class="g2">${fld('cfi', 'Hard inquiries (12 months)', 'number')}${fld('cfa', 'Oldest account (months)', 'number')}</div><button class="ghost" style="margin-top:8px" onclick="saveFactors()">Save from my report</button></div>
    <div class="card"><h3>Your steps</h3>${c.steps.map((s, i) => `<div class="row"><span>${i + 1}. ${esc(s)}</span></div>`).join('')}</div>`;
}
async function addScore() { const r = await api('/api/credit/scores', 'POST', { score: n2('csc'), date: v2('csd'), bureau: v2('csb') || null, model: v2('csm') || null }); if (!r.ok) return toast(esc(r.j.error)); CRD = r.j; render(); }
async function saveFactors() { const r = await api('/api/credit/factors', 'PUT', { late_payments: v2('cfl'), collections: v2('cfc'), inquiries_12m: v2('cfi'), oldest_account_months: v2('cfa') }); if (!r.ok) return toast(esc(r.j.error)); CRD = r.j; render(); }

/* ---------- loan calculators ---------- */
let LTAB = 'amortize';
function loans() {
  const forms = { amortize: [['la_p', 'Balance'], ['la_r', 'APR %'], ['la_n', 'Months (or leave empty and enter a payment)'], ['la_pay', 'Monthly payment'], ['la_x', 'Extra each month']], refinance: [['lr_b', 'Current balance'], ['lr_r', 'Current APR %'], ['lr_p', 'Current monthly payment'], ['lr_or', 'Offer APR %'], ['lr_om', 'Offer term (months)'], ['lr_f', 'Offer fees $']], car: [['lc_po', 'Loan payoff amount (dated quote)'], ['lc_v', 'Trade-in value (quote or estimate)'], ['lc_np', 'New car price'], ['lc_t', 'Taxes and fees'], ['lc_d', 'Down payment'], ['lc_r', 'Loan APR %'], ['lc_m', 'Loan term (months)']], payday: [['lp_a', 'Amount borrowed'], ['lp_f', 'Fee'], ['lp_d', 'Days']], bnpl: [['lb_p', 'Price'], ['lb_n', 'Installments'], ['lb_f', 'Fees'], ['lb_l', 'Late fee'], ['lb_m', 'Missed payments']] };
  const names = { amortize: 'Payoff schedule', refinance: 'Refinance / consolidate', car: 'Car equity', payday: 'Payday loan cost', bnpl: 'Buy now, pay later' };
  const r = LOANR;
  return `<div class="card"><h2 style="font-size:22px">Loan math</h2><div class="mut">Uses the terms you enter. Nothing is assumed - if something is missing, I ask. An offer is never an approval.</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${Object.keys(forms).map(k => `<button class="${LTAB === k ? '' : 'ghost'}" style="padding:6px 10px" onclick="LTAB='${k}';LOANR=null;render()">${names[k]}</button>`).join('')}</div>
      ${forms[LTAB].map(([id, l]) => fld(id, l, 'number')).join('')}${LTAB === 'amortize' ? `<select id="la_mth" aria-label="How interest is charged" style="margin-top:8px"><option value="monthly">Interest charged monthly</option><option value="daily">Interest charged daily</option></select>` : ''}
      <button style="margin-top:10px" onclick="runLoan()">Calculate</button>
      ${r ? `<div class="q" style="margin-top:10px">${esc(r.error || r.text || r.explain || (r.months ? `Paid off in ${r.months} months (${esc(r.payoffMonth)}), ${$$(r.totalInterest)} interest, ${$$(r.totalPaid)} in total.` : r.neverPaysOff ? r.text : ''))}${r.explain && r.text ? `<div>${esc(r.explain)}</div>` : ''}${r.payment ? `<div class="mut">Payment ${$$(r.payment)} · interest ${$$(r.totalInterest)}</div>` : ''}${r.breakEvenMonth ? `<div class="mut">Break-even month ${r.breakEvenMonth}</div>` : ''}${r.note ? `<div class="mut">${esc(r.note)}</div>` : ''}</div>` : ''}</div>
    <div class="card"><h3>Student loans</h3><div class="mut"><b>Federal:</b> ${STULN ? STULN.federal.map(esc).join(' ') : ''}</div><div class="mut" style="margin-top:6px"><b>Private:</b> ${STULN ? STULN.private.map(esc).join(' ') : ''}</div></div>`;
}
var STULN = null; _api('/api/loans/student').then(r => { if (r && r.ok) STULN = r.j; }).catch(() => {});
async function runLoan() {
  const b = LTAB === 'amortize' ? { principal: n2('la_p'), apr: n2('la_r'), months: n2('la_n'), payment: n2('la_pay'), extra: n2('la_x'), method: v2('la_mth') } : LTAB === 'refinance' ? { current: { balance: n2('lr_b'), apr: n2('lr_r'), payment: n2('lr_p') }, offer: { apr: n2('lr_or'), months: n2('lr_om'), fees: n2('lr_f') || 0 } } : LTAB === 'car' ? { payoff: n2('lc_po'), value: n2('lc_v'), newPrice: n2('lc_np'), taxesFees: n2('lc_t') || 0, down: n2('lc_d') || 0, apr: n2('lc_r'), months: n2('lc_m') } : LTAB === 'payday' ? { amount: n2('lp_a'), fee: n2('lp_f'), days: n2('lp_d') } : { price: n2('lb_p'), installments: n2('lb_n') || 4, fees: n2('lb_f') || 0, lateFee: n2('lb_l') || 0, missed: n2('lb_m') || 0 };
  const r = await _api('/api/loans/' + LTAB, 'POST', b); LOANR = r.j; render();
}

/* ---------- income center ---------- */
function income() {
  if (!INCC) { _api('/api/income').then(r => { INCC = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const c = INCC;
  return `<div class="card"><h2 style="font-size:22px">Income center</h2><div class="row"><span>Monthly take-home</span><b>${c.monthlyTakeHome ? $$(c.monthlyTakeHome) : '-'}</b></div><div class="row"><span>Pay schedule</span><b>${esc(c.paySchedule || 'not set')}${c.paycheck ? ' · ' + $$(c.paycheck) : ''}</b></div>${c.income && c.income.text ? `<div class="mut">${esc(c.income.text)}</div>` : ''}
      ${c.byMonth.length ? c.byMonth.map(r => `<div class="row"><span>${esc(r.m)}</span><b>${$$(r.s)}</b></div>`).join('') : ''}<div class="mut" style="margin-top:6px">${esc(c.smoothing.text)}</div></div>
    <div class="card"><h3>Compare a job offer</h3><div class="g2">${fld('of_c', 'Current annual gross', 'number')}${fld('of_o', 'Offer annual gross', 'number')}</div><div class="g2">${fld('of_cn', 'Current take-home / month (optional)', 'number')}${fld('of_on', 'Offer take-home / month (optional)', 'number')}</div><button style="margin-top:8px" onclick="runOffer()">Compare</button>${OFFR ? `<div class="q" style="margin-top:8px">${esc(OFFR.error || OFFR.text)}</div>` : ''}</div>
    <div class="card"><h3>Got a raise?</h3><div class="mut">Split the extra take-home on purpose - including some for you.</div><div class="g2">${fld('rs_x', 'Extra take-home per month', 'number')}${fld('rs_l', 'Keep for lifestyle % (20)', 'number')}</div><button style="margin-top:8px" onclick="runRaise()">Propose a split</button>${RAISER ? (RAISER.plan ? `<div class="q" style="margin-top:8px">${RAISER.plan.map(x => `<div>${esc(x.name)}: <b>${$$(x.amount)}</b>${x.why ? ` <span class="mut">${esc(x.why)}</span>` : ''}</div>`).join('')}<div class="mut">${esc(RAISER.note)}</div></div>` : `<div class="q">${esc(RAISER.error)}</div>`) : ''}</div>
    <div class="card"><h3>Behaviour experiments</h3><div class="mut">Try one change for a few weeks and see if the numbers move.</div><div class="g2">${fld('ex_n', 'The change (e.g. cook 3 nights a week)')}<select id="ex_m" aria-label="What to measure" style="margin-top:8px"><option value="convenience">Delivery & dining per month</option><option value="fees">Fees per month</option><option value="payday">Spending in first 3 days after payday</option></select></div>${fld('ex_e', 'End date', 'date')}<button class="ghost" style="margin-top:8px" onclick="addExp()">Start</button>
      ${c.experiments.map(e => `<div class="row"><span>${esc(e.name)}<div class="mut">${esc(e.metric)} · until ${esc(e.end)} · ${esc(e.status)}${e.note ? ' · ' + esc(e.note) : ''}</div></span>${e.status === 'running' ? `<a class="chip" onclick="endExp(${e.id})">Check result</a>` : ''}</div>`).join('')}</div>
    <div class="g2"><button class="ghost" ${go2('setaside')}>Side income tax set-aside</button><button class="ghost" ${go2('insights')}>Invoices</button></div>`;
}
async function runOffer() { const r = await _api('/api/income/offer', 'POST', { currentGross: n2('of_c'), offerGross: n2('of_o'), currentNetMonthly: n2('of_cn'), offerNetMonthly: n2('of_on') }); OFFR = r.j; render(); }
async function runRaise() { const r = await _api('/api/income/raise', 'POST', { extraMonthly: n2('rs_x'), lifestylePct: n2('rs_l') }); RAISER = r.j; render(); }
async function addExp() { const r = await api('/api/experiments', 'POST', { name: v2('ex_n'), metric: v2('ex_m'), end: v2('ex_e') }); if (!r.ok) return toast(esc(r.j.error)); toast('Started.'); render(); }
async function endExp(id) { const r = await api('/api/experiments/' + id, 'PUT', {}); if (r.ok) toast(esc(r.j.note)); render(); }

/* ---------- old retirement accounts, set-aside, investing steps ---------- */
function old401k() {
  if (!OLDA) { _api('/api/old-accounts').then(r => { OLDA = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  return `<div class="card"><h2 style="font-size:22px">Retirement money from old jobs</h2><div class="mut">${esc(OLDA.note)}</div>${OLDA.checklist.map((s, i) => `<div class="row"><span>${i + 1}. ${esc(s)}</span></div>`).join('')}</div>
    <div class="card"><h3>Your search</h3>${OLDA.accounts.map(a => `<div class="row"><span>${esc(a.employer)}<div class="mut">${esc(a.status)}${a.balance != null ? ' · ' + $$(a.balance) : ''}</div></span><select aria-label="Status for ${esc(a.employer)}" style="width:auto" onchange="oaSet(${a.id},this.value)">${['searching', 'found', 'left in plan', 'moved to new plan', 'rolled to IRA'].map(s => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`).join('') || '<div class="mut">Add each former employer.</div>'}
      ${fld('oa_e', 'Former employer')}<button style="margin-top:8px" onclick="oaAdd()">Add</button></div>`;
}
async function oaAdd() { const r = await api('/api/old-accounts', 'POST', { employer: v2('oa_e') }); if (!r.ok) return toast(esc(r.j.error)); render(); }
async function oaSet(id, status) { await api('/api/old-accounts/' + id, 'PUT', { status }); render(); }
function setaside() {
  return `<div class="card"><h2 style="font-size:22px">Side income: tax set-aside</h2><div class="mut">Self-employment tax is built in (IRS Schedule SE). Your income-tax rates are yours to enter - I do not assume them. Find your federal bracket on irs.gov and your state rate on your state tax agency's site.</div>
    ${fld('sa_p', 'Profit after business costs (this year so far)', 'number')}<div class="g2">${fld('sa_f', 'Federal bracket %', 'number')}${fld('sa_s', 'State income-tax rate % (0 if none)', 'number')}</div><button style="margin-top:8px" onclick="runSA()">Calculate</button>
    ${SAR ? `<div class="q" style="margin-top:8px">${esc(SAR.error || SAR.text)}${SAR.source ? `<div class="mut">${esc(SAR.source)}</div>` : ''}</div>` : ''}</div>`;
}
async function runSA() { const r = await _api('/api/setaside', 'POST', { netProfit: n2('sa_p'), federalPct: v2('sa_f'), statePct: v2('sa_s') }); SAR = r.j; render(); }
function invest() {
  if (!INVS) { _api('/api/invest').then(r => { INVS = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  return `<div class="card"><h2 style="font-size:22px">When and how to start investing</h2><div class="mut">${esc(INVS.note)}</div>${INVS.steps.map((s, i) => `<div class="row" style="align-items:flex-start"><span style="flex:1">${i + 1}. ${esc(s.step)}${s.detail ? `<div class="mut">${esc(s.detail)}</div>` : ''}</span>${pill(s.done ? 'done' : s.step === INVS.next ? 'next' : 'later')}</div>`).join('')}<button class="ghost" style="margin-top:8px" ${go2('academy')}>Learn the basics</button></div>`;
}

/* ---------- academy ---------- */
let OPENL = null;
function academy() {
  if (!ACAD) { _api('/api/academy').then(r => { ACAD = r.j; render(); }); return '<p class="mut">Loading lessons…</p>'; }
  const due = ACAD.lessons.filter(l => l.due);
  return `<div class="card"><h2 style="font-size:22px">Learn as you grow</h2><div class="mut">${esc(ACAD.note)}</div>${ACAD.knowledge != null ? `<div class="row"><span>Knowledge check</span><b>${Math.round(ACAD.knowledge)}%</b></div>` : ''}${due.length ? `<div class="q" style="margin-top:8px">${due.length} quick review${due.length === 1 ? '' : 's'} due.</div>` : ''}</div>
    ${ACAD.lessons.map(l => `<div class="card"><div class="row" role="button" tabindex="0" style="border:0;padding:0;cursor:pointer" onclick="OPENL=OPENL==='${l.id}'?null:'${l.id}';render()"><b>${esc(l.title)}</b><span>${l.due ? pill('review due') : l.progress ? pill('read') : ''}</span></div>
      ${OPENL === l.id ? `<div style="margin-top:6px">${esc(l.plain)}</div><div class="mut" style="margin-top:4px">${esc(l.why)}</div><div class="q" style="margin-top:8px"><b>Quick check:</b> ${esc(l.check.q)}<details style="margin-top:6px"><summary>Show answer</summary>${esc(l.check.a)}<div class="g2" style="margin-top:6px"><button class="ghost" onclick="lessonDo('${l.id}','review',true)">I knew it</button><button class="ghost" onclick="lessonDo('${l.id}','review',false)">Not yet</button></div></details></div>
        <div class="mut" style="margin-top:6px">Check current rules: ${l.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(', ')} · written ${esc(l.written)}</div>${!l.progress ? `<button class="ghost" style="margin-top:8px" onclick="lessonDo('${l.id}','read')">Mark as read</button>` : ''}` : ''}</div>`).join('')}`;
}
async function lessonDo(id, action, correct) { const r = await api('/api/academy', 'POST', { id, action, correct }); if (r.ok && r.j.nextReview) toast('Next review ' + r.j.nextReview); render(); }

/* ---------- Add a month: review what a document reader found before anything is saved ---------- */
const _am4BlockP2 = am4Block; am4Block = function (f, k) {
  if (!f.p || f.p.kind !== 'reader') return _am4BlockP2(f, k);
  const rd = f.p.reader; const lab = f.p.docType ? f.p.docType.label : rd.type;
  return `<div class="card"><b>${esc(f.name)}</b> ${pill(lab)}<div class="mut">${esc(rd.note)}</div>${Object.entries(rd.fields).map(([key, x]) => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(x.label)}<div class="mut" style="font-size:12px">found: "${esc(x.evidence)}"</div></span><input style="width:140px" aria-label="${esc(x.label)}" data-rk="${k}" data-key="${esc(key)}" value="${esc(x.value)}"></div>`).join('')}
    ${rd.missing.length ? `<div class="mut" style="margin-top:6px">Not in this document: ${rd.missing.map(esc).join(', ')} - you can type them on Plan.</div>` : ''}<button style="margin-top:8px" onclick="applyReader(${k})" ${f.applied ? 'disabled' : ''}>${f.applied ? 'Saved' : 'Confirm and save'}</button></div>`;
};
async function applyReader(k) { const f = AM4.files[k]; const fields = {}; document.querySelectorAll(`[data-rk="${k}"]`).forEach(i => { fields[i.dataset.key] = i.value; });
  const r = await api('/api/readers/apply', 'POST', { type: f.p.reader.type, fields }); if (!r.ok) return toast(esc(r.j.error)); f.applied = true; if (r.j.state) S = r.j.state;
  toast(`Saved: ${r.j.saved.join(', ') || 'nothing new'}${r.j.conflicts.length ? '. Needs your choice: ' + r.j.conflicts.join(', ') : ''}`); render(); }

/* ---------- wiring ---------- */
SUB2.push('dna', 'learned', 'interview', 'profile', 'credit', 'loans', 'income', 'old401k', 'setaside', 'invest', 'academy');
window.SCREENS3 = { ...(window.SCREENS3 || {}), dna, learned, interview, profile, credit, loans, income, old401k, setaside, invest, academy };
const _moreP2 = moreMenu; moreMenu = function () {
  const extra = [['dna', 'Your Financial DNA', 'Patterns, strengths, what holds you back, your MRI'], ['learned', "What I've learned", 'Every value with where it came from'], ['interview', 'A few questions', 'Only what your documents cannot tell me'], ['profile', 'Your living profile', 'Life, work, home, goals - yours to edit'], ['credit', 'Credit', 'Utilization, which card first, score history'], ['loans', 'Loan math', 'Payoff, refinance, car equity, BNPL, payday loans'], ['income', 'Income center', 'Pay, job offers, raises, experiments'], ['invest', 'Start investing', 'When and how - steps, not picks'], ['old401k', 'Old retirement accounts', 'Find 401(k)s from past jobs'], ['academy', 'Learn', 'Short lessons with quick checks']];
  return _moreP2().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};
