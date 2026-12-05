/* Phase 4 screens: "Something changed?" (versioned life-change events with a before/after preview, confirm, schedule and
   undo), the Financial Life Calendar with the expensive-months forecast, and in-app reminders with their settings. The
   payday plan shows which job each paycheck comes from when there are two. */
var CHT = null, CHK = 'raise', CHIN = {}, CHPV = null, CHL = null, LCAL = null, RMD = null, LCDAYS = 90;
const p4reset = () => { CHL = LCAL = RMD = null; };
const _apiP4 = api; api = async function (p, m = 'GET', b) { const r = await _apiP4(p, m, b); if (m !== 'GET' && r.ok) p4reset(); return r; };
const p4pill = t => `<span class="pill">${esc(t)}</span>`;
const p4v = id => { const e = $('#' + id); return e ? e.value : ''; };
const p4idem = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Something changed? ---------- */
function p4field(k, l, val) {
  const S2 = S || {}; const opt = (rows, lab) => `<label class="mut" for="ch_${k}" style="display:block;margin-top:8px">${esc(l)}</label><select id="ch_${k}" aria-label="${esc(l)}"><option value="">Choose…</option>${rows.map(r => `<option value="${r.id}" ${String(val) === String(r.id) ? 'selected' : ''}>${esc(lab(r))}</option>`).join('')}</select>`;
  if (k === 'billId' || k === 'rentBillId') return opt(S2.bills || [], b => `${b.name} - ${$$(b.amount)}`);
  if (k === 'debtId') return opt((S2.debts || []).filter(d => d.balance > 0), d => `${d.name} - ${$$(d.balance)}`);
  if (k === 'frequency') return `<label class="mut" for="ch_${k}" style="display:block;margin-top:8px">${esc(l)}</label><select id="ch_${k}" aria-label="${esc(l)}">${['monthly', 'yearly', 'semiannual', 'quarterly', 'weekly', 'biweekly'].map(f => `<option ${f === val ? 'selected' : ''}>${f}</option>`).join('')}</select>`;
  if (k === 'netSource') return `<label class="mut" for="ch_${k}" style="display:block;margin-top:8px">${esc(l)}</label><select id="ch_${k}" aria-label="${esc(l)}"><option value="paystub">From my new paystub</option><option value="estimate" ${val === 'estimate' ? 'selected' : ''}>My estimate (label it as one)</option></select>`;
  if (k === 'interestMethod') return `<label class="mut" for="ch_${k}" style="display:block;margin-top:8px">${esc(l)}</label><select id="ch_${k}" aria-label="${esc(l)}"><option value="">Not sure</option><option value="monthly">monthly</option><option value="daily">daily</option></select>`;
  const type = /date|Date|Pay$/.test(k) ? 'date' : ['name'].includes(k) ? 'text' : 'number';
  return `<label class="mut" for="ch_${k}" style="display:block;margin-top:8px">${esc(l)}</label><input id="ch_${k}" aria-label="${esc(l)}" type="${type}" ${type === 'number' ? 'step="0.01"' : ''} value="${esc(val ?? '')}">`;
}
function changes() {
  if (!CHT) { _api('/api/changes/types').then(r => { CHT = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  if (!CHL) { _api('/api/changes').then(r => { CHL = r.j; if (tab === 'changes') render(); }); }
  const T = CHT[CHK]; const pv = CHPV;
  return `<div class="card"><h2 style="font-size:22px">Something changed?</h2><div class="mut">Tell The Vault about a change in your life. You see what it does to your plan first, and nothing changes until you confirm. You can undo it.</div>
      <div class="lifechips" style="margin:10px 0">${Object.entries(CHT).map(([k, v]) => `<a class="${k === CHK ? 'on' : ''}" onclick="CHK='${k}';CHPV=null;CHIN={};render()">${esc(v.label)}</a>`).join('')}</div>
      ${T.fields.map(([k, l]) => p4field(k, l + ' (needed)', CHIN[k])).join('')}${T.optional.length ? `<details style="margin-top:8px"><summary>More details</summary>${T.optional.map(([k, l]) => p4field(k, l, CHIN[k])).join('')}</details>` : ''}
      <button style="margin-top:10px" onclick="chPreview()">Show what changes</button></div>
    ${pv ? (pv.missing ? `<div class="card"><h3>I need a bit more</h3>${pv.missing.map(m => `<div class="row"><span>${esc(m)}</span></div>`).join('')}</div>` : pv.error ? `<div class="card"><div class="q">${esc(pv.error)}</div></div>` : `<div class="card"><h3>${esc(pv.label)}: what changes</h3>
      ${pv.raise && pv.raise.text ? `<div class="q">${esc(pv.raise.text)}</div>` : ''}${pv.raise && pv.raise.gapText ? `<div class="q" style="margin-top:6px">${esc(pv.raise.gapText)}</div>` : ''}
      <table class="t" style="margin-top:8px"><tr><th></th><th>Now</th><th>After</th></tr><tr><td>Free each month</td><td>${pv.before.freeMonthly == null ? '-' : $$(pv.before.freeMonthly)}</td><td>${pv.after.freeMonthly == null ? '-' : $$(pv.after.freeMonthly)}</td></tr><tr><td>Cash</td><td>${$$(pv.before.cash)}</td><td>${$$(pv.after.cash)}</td></tr><tr><td>Debt-free</td><td>${esc(pv.before.debtFree || '-')}</td><td>${esc(pv.after.debtFree || '-')}</td></tr></table>
      ${pv.affectedGoals.length ? `<h3 style="font-size:15px;margin-top:10px">Goals affected</h3>${pv.affectedGoals.map(g => `<div class="row"><span>${esc(g.name)}</span><span class="mut">${esc(g.before)} → ${esc(g.after)}</span></div>`).join('')}` : ''}
      ${pv.notes.map(n => `<div class="mut" style="margin-top:4px">· ${esc(n)}</div>`).join('')}<div class="mut" style="margin-top:6px">Also review: ${pv.reassess.map(esc).join(', ')}.</div>
      <button style="margin-top:10px" onclick="chSave()">This happened - confirm it</button></div>`) : ''}
    ${CHL && CHL.events.length ? `<div class="card"><h3>Your changes</h3><div class="mut">${esc(CHL.note)}</div>${CHL.events.map(e => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(e.label)} ${p4pill(e.status)}<div class="mut">${e.effectiveDate ? 'effective ' + esc(e.effectiveDate) : ''}${e.confirmed ? ' · confirmed ' + esc(e.confirmed.slice(0, 10)) : ''}${e.reverted ? ' · undone ' + esc(e.reverted.slice(0, 10)) : ''}${e.note ? ' · ' + esc(e.note) : ''}</div></span><span>${e.status === 'proposed' ? `<a class="chip" onclick="chDo(${e.id},'confirm')">Confirm</a><a class="chip" onclick="chDel(${e.id})">Delete</a>` : ['confirmed', 'scheduled'].includes(e.status) ? `<a class="chip" onclick="chDo(${e.id},'revert')">Undo</a>` : ''}</span></div>`).join('')}</div>` : ''}`;
}
function chInputs() { const T = CHT[CHK]; const o = {}; for (const [k] of [...T.fields, ...T.optional]) { const v = p4v('ch_' + k); if (v !== '') o[k] = /^-?\d+(\.\d+)?$/.test(v) && !/date|Date|Pay$/.test(k) ? Number(v) : v; } return o; }
async function chPreview() { CHIN = chInputs(); const r = await _api('/api/changes/preview', 'POST', { type: CHK, input: CHIN }); CHPV = r.j; render(); }
async function chSave() { const r = await api('/api/changes', 'POST', { type: CHK, input: CHIN, idemKey: p4idem() }); if (!r.ok) return toast(esc(r.j.error)); const c = await api(`/api/changes/${r.j.id}/confirm`, 'POST', {}); if (!c.ok) return toast(esc(c.j.error)); toast(esc(c.j.text || 'Done.')); CHPV = null; CHIN = {}; render(); }
async function chDo(id, act) { if (act === 'revert' && !await vConfirm('Undo this change? The values it replaced come back.')) return; const r = await api(`/api/changes/${id}/${act}`, 'POST', {}); if (!r.ok) return toast(esc(r.j.error)); if (r.j.text) toast(esc(r.j.text)); render(); }
async function chDel(id) { await api('/api/changes/' + id, 'DELETE'); render(); }

/* ---------- Financial Life Calendar ---------- */
const LCST = { paid: 'paid', overdue: 'overdue', reserved: 'reserved', reserving: 'setting aside', unconfirmed: 'not reserved yet', 'not confirmed': 'not confirmed paid', 'needs a date': 'needs a date', upcoming: 'upcoming', past: 'past' };
function lifecal() {
  if (!LCAL) { _api('/api/life-calendar?days=' + LCDAYS).then(r => { LCAL = r.j; render(); }); return '<p class="mut">Building your calendar…</p>'; }
  const groups = {}; for (const e of LCAL.entries) { const k = e.date ? e.date.slice(0, 7) : 'No date yet'; (groups[k] = groups[k] || []).push(e); } const f = LCAL.forecast;
  return `<div class="card"><h2 style="font-size:22px">Life Calendar</h2><div class="mut">${esc(LCAL.note)}</div><div class="lifechips" style="margin:10px 0">${[30, 90, 365].map(d => `<a class="${d === LCDAYS ? 'on' : ''}" onclick="LCDAYS=${d};LCAL=null;render()">${d === 365 ? '1 year' : d + ' days'}</a>`).join('')}</div><a class="chip" href="#" onclick="dlIcs();return false">Export to my calendar (.ics)</a></div>
    <div class="card"><h3>Expensive months ahead</h3><div class="mut">${esc(f.text)} A typical month: ${$$(f.typicalMonth)}.</div>${f.months.filter(m => m.expensive).map(m => `<div class="row"><span>${esc(m.label)}<div class="mut">${m.irregular.map(i => esc(i.name) + ' ' + $$(i.amount)).join(', ')}</div></span><b>+${$$(m.overTypical)}</b></div>`).join('')}</div>
    ${Object.entries(groups).map(([k, es]) => `<div class="card"><h3>${esc(k)}</h3>${es.map(e => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(e.date ? e.date.slice(5) : '')} ${esc(e.name)}<div class="mut">${esc(e.kind)}${e.recurrence ? ' · ' + esc(e.recurrence) : ''}${e.account ? ' · from ' + esc(e.account) : ''}${e.amountStatus === 'estimated' ? ' · estimated amount' : ''}${e.reservedSoFar != null ? ' · ' + $$(e.reservedSoFar) + ' set aside' : ''}</div></span><span>${e.amount ? `<b>${$$(e.amount)}</b>` : ''} ${p4pill(LCST[e.status] || e.status)}</span></div>`).join('')}</div>`).join('')}
    <div class="card"><h3>Add to the calendar</h3><div class="mut">With an amount, it is a payment and money is set aside from the paychecks before it. Without one, it is a date to remember. Dates and costs are yours - nothing is filled in.</div>
      <label class="mut" for="lc_n" style="display:block;margin-top:8px">What</label><input id="lc_n" aria-label="What"><label class="mut" for="lc_d" style="display:block;margin-top:8px">Date</label><input id="lc_d" type="date" aria-label="Date">
      <label class="mut" for="lc_a" style="display:block;margin-top:8px">Amount (blank if none)</label><input id="lc_a" type="number" step="0.01" aria-label="Amount (blank if none)">
      <label class="mut" for="lc_r" style="display:block;margin-top:8px">Repeats</label><select id="lc_r" aria-label="Repeats"><option value="once">One time</option><option value="monthly">Every month</option><option value="quarterly">Every 3 months</option><option value="yearly">Every year</option></select>
      <button style="margin-top:8px" onclick="lcAdd()">Add</button></div>`;
}
async function lcAdd() { const r = await api('/api/life-calendar', 'POST', { name: p4v('lc_n'), date: p4v('lc_d'), amount: p4v('lc_a'), recurrence: p4v('lc_r') }); if (!r.ok) return toast(esc(r.j.error)); toast(esc(r.j.text)); render(); }
function dlIcs() { dl('/api/calendar.ics', 'vault-calendar.ics', 'text/calendar'); }

/* ---------- reminders ---------- */
function remCards(list, max = 99) { return list.slice(0, max).map(r => `<div class="q" style="margin-top:8px"><b>${esc(r.title)}</b><div class="mut">${esc(r.prep)}</div><div style="margin-top:4px">${esc(r.action)}</div><div style="margin-top:6px"><a class="chip" onclick="tab='${r.link === 'calendar' ? 'lifecal' : r.link}';render()">Go</a><a class="chip" onclick="remDo('${encodeURIComponent(r.key)}','snooze')">Tomorrow</a><a class="chip" onclick="remDo('${encodeURIComponent(r.key)}','dismiss')">Done</a></div></div>`).join(''); }
function reminders() {
  if (!RMD) { _api('/api/reminders').then(r => { RMD = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const P = RMD.prefs; const tp = [['bills', 'Bills due soon'], ['annual', 'Yearly and one-time costs'], ['paydays', 'Payday check'], ['lease', 'Lease ending'], ['overdue', 'Past due']];
  return `<div class="card"><h2 style="font-size:22px">Reminders</h2><div class="mut">${esc(RMD.delivery.text)}</div>${RMD.reminders.length ? remCards(RMD.reminders) : '<div class="mut" style="margin-top:8px">Nothing needs you right now.</div>'}</div>
    <div class="card"><h3>What to remind me about</h3>${tp.map(([k, l]) => `<label class="mut" style="display:block;margin-top:6px"><input type="checkbox" style="width:auto" ${P.topics[k] ? 'checked' : ''} onchange="remPref({topics:{${k}:this.checked}})"> ${l}</label>`).join('')}
      <div class="g2"><span><label class="mut" for="rp_l">Days before a bill</label><input id="rp_l" aria-label="Days before a bill" type="number" value="${P.leadDays}" onchange="remPref({leadDays:this.value})"></span><span><label class="mut" for="rp_a">Days before a yearly cost</label><input id="rp_a" aria-label="Days before a yearly cost" type="number" value="${P.annualLeadDays}" onchange="remPref({annualLeadDays:this.value})"></span></div>
      <div class="g2"><span><label class="mut" for="rp_qs">Quiet from (hour)</label><input id="rp_qs" aria-label="Quiet from (hour)" type="number" value="${P.quietStart ?? ''}" onchange="remPref({quietStart:this.value})"></span><span><label class="mut" for="rp_qe">Quiet until (hour)</label><input id="rp_qe" aria-label="Quiet until (hour)" type="number" value="${P.quietEnd ?? ''}" onchange="remPref({quietEnd:this.value})"></span></div>
      <label class="mut" style="display:block;margin-top:6px"><input type="checkbox" style="width:auto" ${P.showAmounts ? 'checked' : ''} onchange="remPref({showAmounts:this.checked})"> Show amounts in notifications outside the app (off keeps amounts private)</label>
      <div class="note">Text, email and push: not available in this edition. ${esc(RMD.quietHours || '')}</div></div>`;
}
async function remDo(key, act) { const r = await api(`/api/reminders/${key}/${act}`, 'POST', act === 'snooze' ? { days: 1 } : {}); if (r.ok) { RMD = r.j; render(); } }
async function remPref(b) { const r = await api('/api/reminders/prefs', 'PUT', b); if (!r.ok) return toast(esc(r.j.error)); RMD = r.j; render(); }

/* ---------- home, payday and wiring ---------- */
function remHome() { if (!RMD) { _api('/api/reminders').then(r => { if (r.ok) { RMD = r.j; if (tab === 'home') render(); } }); return ''; } if (!RMD.reminders.length) return '';
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Reminders</h3><a class="chip" onclick="tab='reminders';render()">All ›</a></div>${remCards(RMD.reminders, 2)}</div>`; }
const _homeP4 = window.homeV3; window.homeV3 = function () { return remHome() + _homeP4() + `<div class="card"><div class="row" style="border:0;padding:0"><h3>Something changed?</h3><a class="chip" onclick="tab='changes';render()">Update ›</a></div><div class="mut">A raise, a new bill, a move, a lost job - update once and every plan follows.</div></div>`; };
const _paydayP4 = payday; payday = function () { let h = _paydayP4(); try { const pl = PD && (PD.plans || []).find(x => x.payDate === sel); if (pl && pl.sources) h = h.replace('</h2>', `</h2><div class="mut">This paycheck: ${pl.sources.map(esc).join(' + ')}</div>`); } catch (e) {} return h; };
SUB2.push('changes', 'lifecal', 'reminders');
window.SCREENS3 = { ...(window.SCREENS3 || {}), changes, lifecal, reminders };
const _moreP4 = moreMenu; moreMenu = function () {
  const extra = [['changes', 'Something changed?', 'Raise, job, rent, debt paid off, new loan and more'], ['lifecal', 'Life Calendar', 'Every bill, date and payday - and the expensive months'], ['reminders', 'Reminders', 'What needs you, and how you want to hear about it']];
  return _moreP4().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};
