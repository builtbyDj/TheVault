/* Phase 3 screens: Simulate a decision (one shared engine for moves, vehicles, careers, businesses, homes, trips and life
   events), saved scenarios (never touch real data, flagged when your numbers change), the Goal Architect, the Personal
   Financial Inbox, the transformation roadmap and the money tools (lifestyle cost, salary target, domino effect,
   opportunity cost, stress test, cost of waiting, negotiation coach). */
var SIMTYPES = null, SIMT = 'move', SIMIN = {}, SIMR = null, SCNS = null, ARCH = null, ARCHM = 12, ARCHS = false, ARCHW = null, INBX = null, INBR = null, RMAP = null, TOOLR = {}, TOOLK = 'lifestyle';
const p3reset = () => { SCNS = ARCH = INBX = RMAP = null; };
const _apiP3 = api; api = async function (p, m = 'GET', b) { const r = await _apiP3(p, m, b); if (m !== 'GET' && r.ok) p3reset(); return r; };
const p3pill = t => `<span class="pill">${esc(t)}</span>`;
const p3v = id => { const e = $('#' + id); return e ? e.value : ''; };
const p3n = id => p3v(id) === '' ? undefined : Number(p3v(id));
const p3in = (id, label, val = '', type = 'number') => `<label class="mut" for="${id}" style="display:block;margin-top:8px">${esc(label)}</label><input id="${id}" aria-label="${esc(label)}" type="${type}" ${type === 'number' ? 'step="0.01"' : ''} value="${esc(val ?? '')}">`;
const FEAS = { feasible: 'Affordable', conditional: 'Possible, with conditions', 'not feasible': 'Not yet', 'insufficient data': 'Need more numbers' };

/* ---------- Simulate a decision ---------- */
function simResult(r) {
  if (!r) return '';
  if (r.feasibility === 'insufficient data' || r.error) return `<div class="card"><h3>${esc(FEAS['insufficient data'])}</h3><div class="mut">${esc(r.text || r.error)}</div>${(r.missing || []).map(m => `<div class="row"><span>${esc(m)}</span></div>`).join('')}</div>`;
  const tr = (a, b, c) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`;
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>${esc(r.label)}</h3>${p3pill(FEAS[r.feasibility])}</div><div style="margin-top:4px">${esc(r.text)}</div><div class="mut" style="margin-top:4px">${esc(r.earliestText)}</div>
    <table class="t" style="margin-top:8px"><tr><th></th><th>Now</th><th>With this</th></tr>${tr('Free each month', $$(r.monthly.before), `<span class="${r.monthly.after < 0 ? 'neg' : ''}">${$$(r.monthly.after)}</span>`)}${tr('Free each paycheck', $$(r.perPaycheck.before), $$(r.perPaycheck.after))}${tr('Change per year', '', $$(r.yearlyChange))}</table>
    ${r.oneTimeItems.length ? `<h3 style="font-size:15px;margin-top:10px">One-time costs: ${$$(r.oneTimeTotal)}</h3>${r.oneTimeItems.map(x => `<div class="row"><span>${esc(x.name)}</span><b>${$$(x.amount)}</b></div>`).join('')}` : ''}
    ${r.monthlyItems.length ? `<h3 style="font-size:15px;margin-top:10px">Monthly changes</h3>${r.monthlyItems.map(x => `<div class="row"><span>${esc(x.name)}</span><b>${$$(x.amount)}</b></div>`).join('')}` : ''}
    ${r.savingNeeded ? `<div class="row"><span>Savings needed first</span><b>${$$(r.savingNeeded)}</b></div>` : ''}${r.requiredIncomeMonthly ? `<div class="row"><span>Take-home needed per month</span><b>${$$(r.requiredIncomeMonthly)}</b></div>` : ''}
    ${r.extra && r.extra.payment ? `<div class="row"><span>New payment</span><b>${$$(r.extra.payment)}</b></div>${r.extra.totalInterest != null ? `<div class="row"><span>Total interest</span><b>${$$(r.extra.totalInterest)}</b></div>` : ''}${r.extra.totalCost ? `<div class="row"><span>Total cost of the loan</span><b>${$$(r.extra.totalCost)}</b></div>` : ''}${r.extra.explain ? `<div class="mut">${esc(r.extra.explain)}</div>` : ''}` : ''}
    <h3 style="font-size:15px;margin-top:10px">When could you start?</h3><table class="t"><tr><th>Start</th><th>Cushion holds?</th><th>Lowest cash</th></tr>${r.compare.map(c => `<tr><td>${esc(c.start)}</td><td>${c.keepsCushion ? 'Yes' : 'No' + (c.firstShort ? ' (' + esc(c.firstShort) + ')' : '')}</td><td>${$$(c.lowestCash)}</td></tr>`).join('')}</table>
    <h3 style="font-size:15px;margin-top:10px">Cash over time</h3><div class="mut">${r.startsFor ? "With this, starting " + esc(r.startsFor) + " (the earliest sustainable start)." : "With this, starting now."}</div><table class="t"><tr><th></th><th>No change</th><th>With this</th></tr>${r.horizons.map(h => tr(esc(h.month), $$(h.baseline), $$(h.withDecision))).join('')}</table>
    <div class="mut" style="margin-top:6px">In 12 months - conservative ${$$(r.outlooks.conservative)} · expected ${$$(r.outlooks.expected)} · optimistic ${$$(r.outlooks.optimistic)}. ${esc(r.outlooks.note)}</div>
    ${r.debtImpact ? `<div class="q" style="margin-top:8px">${esc(r.debtImpact.text)}</div>` : ''}
    ${r.risks.length ? `<h3 style="font-size:15px;margin-top:10px">Risks</h3>${r.risks.map(x => `<div class="mut">· ${esc(x)}</div>`).join('')}` : ''}
    <h3 style="font-size:15px;margin-top:10px">Step by step</h3>${(r.steps.length ? r.steps : ['Nothing has to change first.']).map((s, i) => `<div class="q">${i + 1}. ${esc(s)}</div>`).join('')}
    <div class="note">${r.assumptions.map(esc).join(' ')}${r.baselineSnapshot ? ' Data version ' + esc(r.baselineSnapshot) + '.' : ''}</div>
    <div class="g2" style="margin-top:8px"><button onclick="simSave()">Save this scenario</button><button class="ghost" onclick="tab='architect';render()">See my goals</button></div></div>`;
}
function sim() {
  if (!SIMTYPES) { _api('/api/sim/types').then(r => { SIMTYPES = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  if (!SCNS) { _api('/api/scenarios').then(r => { SCNS = r.j; if (tab === 'sim') render(); }); }
  const T = SIMTYPES[SIMT];
  return `<div class="card"><h2 style="font-size:22px">Run it through The Vault first</h2><div class="mut">See what a decision does to your money before you make it. Nothing here changes your real balances or bills.</div>
      <div class="lifechips" style="margin:10px 0">${Object.entries(SIMTYPES).map(([k, v]) => `<a class="${k === SIMT ? 'on' : ''}" onclick="SIMT='${k}';SIMR=null;render()">${esc(v.label)}</a>`).join('')}</div>
      ${T.fields.map(([k, l]) => p3in('sm_' + k, l + ' (needed)', SIMIN[k])).join('')}
      <details style="margin-top:8px" ${T.optional.some(([k]) => SIMIN[k] != null) ? 'open' : ''}><summary>More costs and details (leave blank if none)</summary>${T.optional.map(([k, l]) => p3in('sm_' + k, l, SIMIN[k])).join('')}${p3in('sm_customStart', 'Also compare starting in this many months', SIMIN.customStart)}</details>
      <button style="margin-top:10px" onclick="simRun()">Simulate</button></div>${simResult(SIMR)}
    ${SCNS && SCNS.scenarios.length ? `<div class="card"><h3>Saved scenarios</h3><div class="mut">${esc(SCNS.note)}</div>${SCNS.scenarios.map(s => `<div class="q" style="margin-top:8px"><div class="row" style="border:0;padding:0"><b>${esc(s.name)}</b>${p3pill(s.status === 'approved' ? 'approved' : s.stale ? 'numbers changed' : FEAS[s.result.feasibility] || s.result.feasibility)}</div>
      ${s.staleText ? `<div class="mut">${esc(s.staleText)}${s.changed && s.changed.monthlyAfter[0] != null ? ` Free each month after: ${$$(s.changed.monthlyAfter[0])} then, ${$$(s.changed.monthlyAfter[1])} now.` : ''}</div>` : ''}<div class="mut">${esc(s.result.text || '')}</div>
      <div class="g2" style="margin-top:6px">${s.status !== 'approved' ? (s.stale ? `<button class="ghost" onclick="scnDo(${s.id},'refresh')">Use current numbers</button>` : `<button class="ghost" onclick="scnDo(${s.id},'approve')">Make it my plan</button>`) : '<span></span>'}<button class="ghost" onclick="scnOpen(${s.id})">Open</button></div><a class="chip" style="margin-top:6px" onclick="scnDel(${s.id})">Delete</a></div>`).join('')}</div>` : ''}`;
}
function simInputs() { const T = SIMTYPES[SIMT]; const o = {}; for (const [k] of [...T.fields, ...T.optional, ['customStart']]) { const v = p3v('sm_' + k); if (v !== '') o[k] = Number(v); } return o; }
async function simRun() { SIMIN = simInputs(); const r = await _api('/api/sim/preview', 'POST', { type: SIMT, inputs: SIMIN }); SIMR = r.j; render(); }
async function simSave() { const name = await vPrompt('Name this scenario', SIMTYPES[SIMT].label); if (name == null) return; const r = await api('/api/scenarios', 'POST', { type: SIMT, name, inputs: SIMIN }); if (!r.ok) return toast(esc(r.j.error)); toast('Saved. It never changes your real numbers.'); render(); }
async function scnDo(id, act) { const r = await api(`/api/scenarios/${id}/${act}`, 'POST', {}); if (r.status === 409) { toast('Your numbers changed - review the new result first.'); SCNS = null; return render(); } if (!r.ok) return toast(esc(r.j.error)); if (r.j.text) toast(esc(r.j.text)); render(); }
async function scnDel(id) { if (!await vConfirm('Delete this scenario?')) return; await api('/api/scenarios/' + id, 'DELETE'); render(); }
function scnOpen(id) { const s = SCNS.scenarios.find(x => x.id === id); if (!s) return; SIMT = s.type; SIMIN = s.inputs; SIMR = s.result; render(); }

/* ---------- Goal Architect ---------- */
function architect() {
  if (!ARCH) { _api(`/api/architect?months=${ARCHM}${ARCHS ? '&straight=1' : ''}`).then(r => { ARCH = r.j; render(); }); return '<p class="mut">Planning…</p>'; }
  const a = ARCH; const tbl = p => `<table class="t" style="margin-top:8px"><tr><th>Goal</th><th>Needs / mo</th><th>Gets / mo</th><th>Per paycheck</th></tr>${p.goals.map(g => `<tr><td>${esc(g.name)}<div class="mut" style="font-size:12px">${esc(g.status)}${g.kind === 'debt' ? ' · paid through your debt plan' : ''}</div></td><td>${g.neededMonthly == null ? '-' : $$(g.neededMonthly)}</td><td>${$$(g.funded)}</td><td>${$$(g.perPaycheck)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td><b>${$$(p.totalNeededMonthly)}</b></td><td><b>${$$(p.allocated)}</b></td><td></td></tr></table>`;
  return `<div class="card"><h2 style="font-size:22px">Goal Architect</h2><div class="mut">One plan for all of your goals: each dollar is given one job, after bills, minimums and your cushion.</div>
      <div class="lifechips" style="margin:10px 0">${[6, 12, 24, 36].map(m => `<a class="${m === ARCHM ? 'on' : ''}" onclick="ARCHM=${m};ARCH=null;render()">${m} months</a>`).join('')}<a onclick="(async()=>{const m=await vPrompt('How many months?', ARCHM);if(m&&Number(m)>0){ARCHM=Number(m);ARCH=null;render()}})()">Custom</a></div>
      <label class="mut"><input type="checkbox" ${ARCHS ? 'checked' : ''} onchange="ARCHS=this.checked;ARCH=null;render()" style="width:auto"> Straight-line view (no interest)</label>
      ${a.needs ? `<div class="q" style="margin-top:8px">${esc(a.text)}</div>` : `${a.goals.length ? tbl(a) : '<div class="mut" style="margin-top:8px">No goals yet - add them on Plan, or try the what-if below.</div>'}<div class="q" style="margin-top:8px">${esc(a.text)}</div>${a.warnings.map(w => `<div class="mut">· ${esc(w)}</div>`).join('')}<div class="note">${esc(a.note)} Free money: ${$$(a.surplusMonthly)} a month (${esc(a.freeMoneyFrom)}).</div>`}</div>
    <div class="card"><h3>What if I wanted…</h3><div class="mut">List goals and amounts to see what they need together. Nothing is saved unless you add them.</div>
      ${[0, 1, 2, 3, 4].map(i => `<div class="g2"><input id="aw_n${i}" aria-label="Goal ${i + 1} name" placeholder="Goal ${i + 1}" value="${esc((ARCHW && ARCHW.input[i] && ARCHW.input[i].name) || '')}"><input id="aw_t${i}" type="number" aria-label="Goal ${i + 1} amount" placeholder="Amount" value="${esc((ARCHW && ARCHW.input[i] && ARCHW.input[i].target) || '')}"></div>`).join('')}
      <button style="margin-top:8px" onclick="archWhatIf()">Plan these over ${ARCHM} months</button>${ARCHW && ARCHW.r ? (ARCHW.r.goals ? tbl(ARCHW.r) + `<div class="q" style="margin-top:8px">${esc(ARCHW.r.text)}</div><div class="note">${esc(ARCHW.r.note)}</div><button class="ghost" style="margin-top:8px" onclick="archApply()">Add these as my goals</button>` : `<div class="q">${esc(ARCHW.r.text || ARCHW.r.error)}</div>`) : ''}</div>
    <div class="g2"><button class="ghost" onclick="tab='roadmap';render()">My roadmap</button><button class="ghost" onclick="tab='mtools';render()">Money tools</button></div>`;
}
async function archWhatIf() { const input = [0, 1, 2, 3, 4].map(i => ({ name: p3v('aw_n' + i), target: p3n('aw_t' + i), months: ARCHM, priority: i + 1 })).filter(g => g.name && g.target > 0); if (!input.length) return toast('Add a goal and an amount.');
  const r = await _api('/api/architect', 'POST', { months: ARCHM, goals: input }); ARCHW = { input, r: r.j }; render(); }
async function archApply() { const r = await api('/api/architect/apply', 'POST', { goals: ARCHW.input }); if (!r.ok) return toast(esc(r.j.error)); toast(`Added: ${r.j.added.join(', ') || 'none'}${r.j.skipped.length ? '. ' + r.j.skipped.join('; ') : ''}`); ARCHW = null; render(); }

/* ---------- transformation roadmap ---------- */
function roadmap() {
  if (!RMAP) { _api('/api/roadmap').then(r => { RMAP = r.j; render(); }); return '<p class="mut">Building your roadmap…</p>'; }
  if (RMAP.needs) return `<div class="card"><h2 style="font-size:22px">Your roadmap</h2><div class="mut">I need: ${RMAP.needs.map(esc).join(', ')}.</div></div>`;
  return `<div class="card"><h2 style="font-size:22px">Your roadmap</h2><div class="mut">${esc(RMAP.note)}</div><div class="row"><span>Free each month today</span><b>${$$(RMAP.freeMonthly)}</b></div></div>
    ${RMAP.plans.map(p => `<div class="card"><h3>In ${esc(p.horizon)}</h3><div class="row"><span>Cash if nothing changes</span><b>${$$(p.cashAt)}</b></div>${p.debtFree ? `<div class="row"><span>Debt-free (all free money to debt)</span><b>${esc(p.debtFree)}</b></div>` : ''}
      ${p.possibleNow.length ? `<div class="mut" style="margin-top:6px">Possible on current numbers: ${p.possibleNow.map(esc).join(', ')}</div>` : ''}${p.delayed.length ? `<div class="mut">Needs more: ${p.delayed.map(d => esc(d.name) + (d.gapMonthly ? ' (' + $$(d.gapMonthly) + ' a month short)' : '')).join(', ')}</div>` : ''}<div class="q" style="margin-top:6px">${esc(p.mustChange)}</div></div>`).join('')}`;
}

/* ---------- Personal Financial Inbox ---------- */
const INBK = [['', 'Let The Vault decide'], ['rental_listing', 'Rental listing'], ['vehicle_listing', 'Vehicle listing'], ['job_offer', 'Job offer'], ['loan_offer', 'Loan offer'], ['bill', 'Bill'], ['purchase_idea', 'Purchase idea']];
function inbox() {
  if (!INBX) { _api('/api/inbox').then(r => { INBX = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const r = INBR;
  return `<div class="card"><h2 style="font-size:22px">Financial inbox</h2><div class="mut">Paste a listing, an offer, a bill or an idea. I find the numbers, show where each came from, and send it to the right review. Text is never acted on, and links are not opened.</div>
      <label class="mut" for="ib_k" style="display:block;margin-top:8px">What is it?</label><select id="ib_k" aria-label="What is it?">${INBK.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <label class="mut" for="ib_f" style="display:block;margin-top:8px">Upload a screenshot, PDF or text file (read on this device)</label><input id="ib_f" aria-label="Upload a screenshot, PDF or text file" type="file" accept="image/*,.pdf,.txt" onchange="inbFile(this)"><label class="mut" for="ib_t" style="display:block;margin-top:8px">Paste the details</label><textarea id="ib_t" aria-label="Paste the details" rows="6" style="width:100%"></textarea>
      <label class="mut"><input id="ib_keep" type="checkbox" checked style="width:auto"> Keep the original text (on this device only)</label><button style="margin-top:8px" onclick="inbAdd()">Read it</button>
      ${r ? `<div class="q" style="margin-top:10px"><b>${esc(r.label)}</b><div>${esc(r.text)}</div>${Object.entries(r.fields || {}).map(([k, f]) => `<div class="row"><span>${esc(k)}<div class="mut" style="font-size:12px">found: "${esc(f.evidence)}"</div></span><b>${esc(f.value)}</b></div>`).join('')}${(r.missing || []).length ? `<div class="mut">Not found: ${r.missing.map(esc).join(', ')}</div>` : ''}${r.note ? `<div class="mut">${esc(r.note)}</div>` : ''}${r.flags && r.flags.length ? `<div class="mut">Ignored instruction-like text: ${r.flags.map(f => '"' + esc(f) + '"').join(', ')}</div>` : ''}
        ${inbRoute(r)}</div>` : ''}</div>
    <div class="card"><h3>Your inbox</h3><div class="mut">${esc(INBX.privacy)}</div>${INBX.items.map(i => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(i.title)} ${p3pill(i.status)}<div class="mut">${esc(i.label)} · ${esc(String(i.created).slice(0, 10))}${i.original == null ? ' · original not kept' : ''}</div></span><span>${i.original != null ? `<a class="chip" onclick="inbDrop(${i.id})">Drop original</a>` : ''}<a class="chip" onclick="inbDel(${i.id})">Delete</a></span></div>`).join('') || '<div class="mut">Nothing yet.</div>'}</div>`;
}
function inbRoute(r) { const rt = r.route || ''; if (rt.startsWith('sim:')) return `<button style="margin-top:8px" onclick="inbToSim()">Simulate this</button>`; if (rt.startsWith('loans')) return `<button style="margin-top:8px" onclick="tab='loans';render()">Compare in Loan math</button>`;
  if (rt === 'bills') return `<button style="margin-top:8px" onclick="tab='plan';render()">Add it on Plan</button>`; if (rt === 'afford') return `<div class="g2" style="margin-top:8px"><button onclick="tab='afford';render()">Can I afford it?</button><button class="ghost" onclick="inbToSim()">Domino effect</button></div>`;
  if (rt === 'import' || rt === 'reader' || rt === 'extract') return `<button style="margin-top:8px" onclick="tab='addmonth';render()">Open Add a month</button>`; return ''; }
function inbToSim() { const r = INBR; if (!r) return; if (r.route === 'afford') { TOOLK = 'domino'; TOOLR = {}; tab = 'mtools'; window._p3price = r.fields.price ? r.fields.price.value : ''; return render(); }
  SIMT = r.route.slice(4); SIMIN = {}; for (const [k, f] of Object.entries(r.fields || {})) if (typeof f.value === 'number') SIMIN[k] = f.value; if (SIMT === 'career' && r.fields.offerGross) toast('Enter the take-home you would get - salary is gross, and I do not guess taxes.'); SIMR = null; tab = 'sim'; render(); }
async function inbAdd() { const text = p3v('ib_t'); if (!text.trim()) return toast('Paste something first.'); const r = await api('/api/inbox', 'POST', { text, kind: p3v('ib_k') || undefined, keepOriginal: $('#ib_keep').checked }); if (!r.ok) return toast(esc(r.j.error)); INBR = r.j; render(); }
async function inbFile(el) { const f = el.files && el.files[0]; if (!f) return; let t = null; try { t = await fileText(f); } catch (e) { t = null; }
  if (!t || !t.trim()) return toast('I could not read that file here. Type the key numbers (price, rent, terms) into the box instead.'); $('#ib_t').value = t.slice(0, 50000); toast('Read it - check the text, then press Read it.'); }
async function inbDrop(id) { await api('/api/inbox/' + id, 'PUT', { keepOriginal: false }); render(); }
async function inbDel(id) { if (!await vConfirm('Delete this item?')) return; await api('/api/inbox/' + id, 'DELETE'); render(); }

/* ---------- money tools ---------- */
const TOOLS = [['lifestyle', 'Cost of my lifestyle'], ['salary', 'Salary target'], ['domino', 'Domino effect'], ['opportunity', 'Opportunity cost'], ['stress', 'Stress test'], ['waiting', 'Cost of waiting'], ['negotiate', 'Negotiation coach']];
function mtools() {
  const r = TOOLR[TOOLK]; const k = TOOLK; const body = k === 'lifestyle' ? p3in('mt_e', 'Everyday spending per month (blank = your average)') + p3in('mt_x', 'Extras you want per month') + p3in('mt_g', 'Goal saving per month') + p3in('mt_s', 'Share of take-home to save (%)')
    : k === 'salary' ? p3in('mt_need', 'Take-home needed per month', r && r.netMonthlyNeeded) + p3in('mt_tax', 'Your effective tax + deduction rate % (1 - net / gross from a paystub)')
    : k === 'domino' || k === 'opportunity' ? p3in('mt_p', 'Price', window._p3price || '')
    : k === 'stress' ? p3in('mt_li', 'Months without income') + p3in('mt_ri', 'Income meanwhile per month') + p3in('mt_rp', 'Unexpected repair') + p3in('mt_cr', 'Costs higher by (%)')
    : k === 'waiting' ? p3in('mt_m', 'Amount per month') + p3in('mt_mo', 'Over how many months') + `<label class="mut" for="mt_d" style="display:block;margin-top:8px">Or pay extra on a debt</label><select id="mt_d" aria-label="Or pay extra on a debt"><option value="">Savings, not a debt</option>${(S.debts || []).filter(d => d.balance > 0).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>`
    : `<label class="mut" for="mt_t" style="display:block;margin-top:8px">Topic</label><select id="mt_t" aria-label="Topic">${[['salary', 'Salary or offer'], ['rent', 'Rent renewal'], ['insurance', 'Insurance'], ['apr', 'Card APR'], ['billing', 'A bill (phone, internet)']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
  const out = !r ? '' : r.error ? `<div class="q">${esc(r.error)}</div>` : k === 'negotiate' ? `<div class="q" style="margin-top:8px"><b>Goal: ${esc(r.goal)}</b>${r.script.map(s => `<div style="margin-top:4px">"${esc(s)}"</div>`).join('')}${(r.phone || []).map(s => `<div style="margin-top:4px">"${esc(s)}"</div>`).join('')}${r.tradeoffs.map(t => `<div class="mut">· ${esc(t)}</div>`).join('')}<div class="note">${esc(r.note)}</div></div>`
    : `<div class="q" style="margin-top:8px">${esc(r.text || '')}${r.effects ? r.effects.map(e => `<div class="row"><span>${esc(e.name)}</span><span class="mut">${esc(e.before)} → ${esc(e.after)}</span></div>`).join('') : ''}${r.delays ? r.delays.map(d => `<div class="row"><span>Wait ${d.delay} months</span><b>${d.costs != null ? $$(d.costs) + ' more interest' : $$(d.shortAtTarget) + ' less' + (d.catchUpMonthly ? ', or ' + $$(d.catchUpMonthly) + '/mo' : '')}</b></div>`).join('') : ''}${r.basis ? `<div class="note">${esc(r.basis)}</div>` : ''}</div>`;
  return `<div class="card"><h2 style="font-size:22px">Money tools</h2><div class="lifechips" style="margin:10px 0">${TOOLS.map(([t, l]) => `<a class="${t === TOOLK ? 'on' : ''}" onclick="TOOLK='${t}';render()">${l}</a>`).join('')}</div>${body}<button style="margin-top:10px" onclick="toolRun()">Show me</button>${out}</div>`;
}
async function toolRun() { const k = TOOLK; const b = k === 'lifestyle' ? { essentials: p3n('mt_e'), desiredExtras: p3n('mt_x'), goalsMonthly: p3n('mt_g'), savingsPct: p3n('mt_s') } : k === 'salary' ? { netMonthlyNeeded: p3n('mt_need'), effectiveTaxPct: p3n('mt_tax') } : k === 'domino' || k === 'opportunity' ? { price: p3n('mt_p') }
  : k === 'stress' ? { lostIncomeMonths: p3n('mt_li'), replacementIncome: p3n('mt_ri'), repair: p3n('mt_rp'), costRisePct: p3n('mt_cr') } : k === 'waiting' ? { monthly: p3n('mt_m'), months: p3n('mt_mo'), debtId: p3v('mt_d') || undefined } : { topic: p3v('mt_t') };
  const r = await _api('/api/concepts/' + k, 'POST', b); TOOLR[k] = r.j; if (k === 'lifestyle' && r.ok) TOOLR.salary = { netMonthlyNeeded: r.j.netMonthlyNeeded }; render(); }

/* ---------- wiring ---------- */
const p3Home = () => `<div class="card"><div class="row" style="border:0;padding:0"><h3>Thinking about a big decision?</h3><a class="chip" onclick="tab='sim';render()">Simulate ›</a></div><div class="mut">A move, a car, a new job, a trip - see what it does to your money first.</div></div>`;
const _homeP3 = window.homeV3; window.homeV3 = function () { return _homeP3() + p3Home(); };
SUB2.push('sim', 'architect', 'roadmap', 'inbox', 'mtools');
window.SCREENS3 = { ...(window.SCREENS3 || {}), sim, architect, roadmap, inbox, mtools };
const _moreP3 = moreMenu; moreMenu = function () {
  const extra = [['sim', 'Simulate a decision', 'Move, car, job, business, home, trip, life events'], ['architect', 'Goal Architect', 'All your goals in one funded plan'], ['roadmap', 'Your roadmap', '6 months, 1 year, 2 years'], ['inbox', 'Financial inbox', 'Listings, offers, bills and ideas'], ['mtools', 'Money tools', 'Lifestyle cost, salary target, domino effect, stress test and more']];
  return _moreP3().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};
