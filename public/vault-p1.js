/* Phase 1 screens: safe-to-spend and the dated forecast, Can I afford it? with a cooling-off list, recovery mode, the
   action center, your data (confidence, documents checklist, the 18 analyses, conflicts), cash entries and pending holds,
   money flow and budget export, invoices and the balance-transfer check. Every number comes from the server engines. */
var FC = null, ACTS = null, INTK = null, ANL = null, CONF = null, WL = null, RCV = null, FLOW = null, HOLDS = null, AFF = null; // var: load1 sets them by name on window
const p1reset = () => { FC = ACTS = INTK = ANL = CONF = WL = RCV = FLOW = HOLDS = null; };
const _apiP1 = api; api = async function (p, m = 'GET', b) { const r = await _apiP1(p, m, b); if (m !== 'GET' && r.ok) p1reset(); return r; };
const load1 = async (k, path) => { const r = await _api(path); if (r.ok) window[k] = r.j; return r.ok; };
const stamp = s => s && s.snapshotId ? `<div class="mut" style="font-size:11px;margin-top:6px">Data version ${esc(s.snapshotId)}</div>` : '';
const statusNote = sf => sf.status === 'blocked' ? `<div class="q" style="margin-top:8px">${sf.notes.map(esc).join(' ')}</div>` : sf.status === 'conditional' ? `<div class="mut" style="margin-top:6px">Estimate: ${sf.notes.map(esc).join(' ')}</div>` : '';

/* ---------- Home: safe to spend + action center + recovery banner ---------- */
function safeCard() {
  if (!FC) { _api('/api/forecast?days=30').then(r => { if (r.ok) { FC = r.j; if (tab === 'home') render(); } }); return ''; }
  const sf = FC.safeToSpend;
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Safe to spend</h3><a class="chip" onclick="tab='forecast';render()">Forecast ›</a></div>
    ${sf.status === 'blocked' ? statusNote(sf) : `<div style="font-size:34px;font-weight:700;margin:4px 0">${$$(sf.amount)}</div><div class="mut">through ${esc(FC.through)} without touching a bill, minimum payment or your ${$$(FC.reserve)} cushion. Lowest point: ${esc(sf.limitedBy.event)} on ${esc(sf.limitedBy.date)}.</div>${statusNote(sf)}`}
    ${FC.firstShortage ? `<div class="q" style="margin-top:10px">${esc(FC.firstShortage.account)} runs short ${$$(FC.firstShortage.amount)} on ${esc(FC.firstShortage.date)} (${esc(FC.firstShortage.cause)}). <a onclick="tab='recovery';render()"><b>See what to do</b></a></div>` : ''}
    <div class="g2" style="margin-top:10px"><button onclick="tab='afford';render()">Can I afford it?</button><button class="ghost" onclick="tab='cash';render()">Add cash spending</button></div></div>`;
}
function actionCenter() {
  if (!ACTS) { _api('/api/actions').then(r => { if (r.ok) { ACTS = r.j; if (tab === 'home') render(); } }); return ''; }
  const a = ACTS.actions; if (!a.length) return '';
  return `<div class="card"><h3>Action center</h3><div class="mut">What needs you next, most urgent first.</div>${a.slice(0, 6).map(x => `<div class="row" role="button" tabindex="0" onclick="tab='${esc(x.go)}';render()" style="cursor:pointer;align-items:flex-start"><div style="flex:1;min-width:0"><b>${esc(x.title)}</b>${x.detail ? `<div class="mut">${esc(x.detail)}</div>` : ''}</div><span>›</span></div>`).join('')}${a.length > 6 ? `<div class="mut" style="margin-top:6px">${a.length - 6} more on the Forecast and Payday screens.</div>` : ''}</div>`;
}
const _homeP1 = window.homeV3; window.homeV3 = function () { return safeCard() + actionCenter() + (_homeP1 ? _homeP1() : homeX()); };

/* ---------- Forecast ---------- */
function forecast() {
  if (!FC) { load1('FC', '/api/forecast?days=30').then(render); return '<p class="mut">Projecting your balances…</p>'; }
  const f = FC, sf = f.safeToSpend; const byAcct = f.accounts.map(a => `<div class="row"><span>${esc(a.name)}<div class="mut">today ${$$(a.start)} · lowest ${$$(a.min.balance)} on ${esc(a.min.date)}</div></span><b>${$$(a.end)}</b></div>`).join('');
  return `<div class="card"><h2 style="font-size:22px">Next 30 days</h2><div class="mut">${esc(f.note)}</div>${statusNote(sf)}
      <div class="row" style="margin-top:8px"><span>Safe to spend now</span><b>${sf.amount == null ? '-' : $$(sf.amount)}</b></div><div class="row"><span>Lowest combined balance</span><b>${$$(f.lowest.balance)} <span class="mut">on ${esc(f.lowest.date)}</span></b></div>
      <div class="row"><span>Cash cushion to keep</span><span><input type="number" step="1" style="width:110px" aria-label="Cash cushion" value="${f.reserve}" onchange="setCushion(this.value)"></span></div>${stamp(f)}</div>
    <div class="card"><h3>By account</h3>${byAcct || '<div class="mut">Add a balance to see your accounts here.</div>'}${(f.perAccount || []).length > 1 ? `<div class="mut" style="margin-top:6px">${f.perAccount.map(a => `${esc(a.name)}: ${a.amount == null ? '-' : $$(a.amount)} safe`).join(' · ')}</div>` : ''}</div>
    <div class="card"><h3>What is coming</h3>${f.events.length ? f.events.map(e => `<div class="row"><span>${esc(e.date)} · ${esc(e.name)}<div class="mut">${esc(e.account || '')} · ${esc(e.source || '')}${e.confidence === 'scheduled' ? ' · scheduled' : e.confidence === 'confirmed' ? ' · confirmed' : ''}</div></span><b>${e.amount > 0 ? '+' : ''}${$$(e.amount)}</b></div>`).join('') : '<div class="mut">Nothing scheduled. Add your bills and pay schedule on Plan.</div>'}
      ${f.notCounted.length ? `<div class="mut" style="margin-top:8px">Not counted: ${f.notCounted.map(e => `${esc(e.name)} ${$$(e.amount)} (${esc(e.why)})`).join('; ')}</div>` : ''}</div>`;
}
async function setCushion(v) { const r = await api('/api/profile', 'POST', { key: 'cash_cushion', value: Number(v) || 0, provenance: 'verified' }); if (!r.ok) return toast(esc(r.j.error)); toast('Cushion saved.'); render(); }

/* ---------- Can I afford it? + cooling-off ---------- */
function afford() {
  if (!WL) { load1('WL', '/api/wishlist').then(render); }
  const cards = (S.debts || []).filter(d => d.card_limit != null || /card|visa|master|amex|discover/i.test(d.name));
  return `<div class="card"><h2 style="font-size:22px">Can I afford it?</h2><div class="mut">Checked against your bills, minimum payments and cushion through the next weeks - not against a monthly average.</div>
    <div class="g2" style="margin-top:8px"><input id="afa" type="number" step="0.01" placeholder="Price" aria-label="Price"><select id="afm" aria-label="How you would pay" onchange="$('#afc').style.display=this.value==='card'?'':'none';$('#afb').style.display=this.value==='bnpl'?'':'none'"><option value="cash">From my accounts</option><option value="card">On a credit card</option><option value="bnpl">Buy now, pay later</option></select></div>
    <select id="afc" style="display:none;margin-top:8px" aria-label="Which card">${cards.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>
    <div id="afb" class="g2" style="display:none;margin-top:8px"><input id="afn" type="number" placeholder="Installments (e.g. 4)" aria-label="Installments"><input id="afi" type="number" placeholder="Days apart (e.g. 14)" aria-label="Days between installments"></div>
    <button style="margin-top:10px" onclick="runAfford()">Check</button>
    ${AFF ? `<div class="q" style="margin-top:10px"><b>${AFF.verdict === 'fits' ? 'Fits' : AFF.verdict === 'not yet' ? 'Not yet' : AFF.verdict === 'risky' ? 'Risky' : 'Cannot tell yet'}</b> - ${esc(AFF.text || AFF.reason || '')}${(AFF.notes || []).length ? `<div class="mut">${AFF.notes.map(esc).join(' ')}</div>` : ''}${AFF.installments ? `<div class="mut">${AFF.installments.map(i => `${esc(i.date)} ${$$(i.amount)}`).join(' · ')}</div>` : ''}</div>` : ''}</div>
    <div class="card"><h3>Cooling-off list</h3><div class="mut">Not sure? Save it and decide after a few days. It will be re-checked against your plan.</div>
    <div class="g2" style="margin-top:8px"><input id="wln" placeholder="What is it?" aria-label="Item"><input id="wla" type="number" step="0.01" placeholder="Price" aria-label="Item price"></div><div class="g2" style="margin-top:8px"><input id="wld" type="number" placeholder="Wait days (7)" aria-label="Days to wait"><button class="ghost" onclick="addWish()">Save for later</button></div>
    ${(WL || []).map(w => `<div class="row" style="align-items:flex-start"><div style="flex:1"><b>${esc(w.name)}</b> ${$$(w.amount)}<div class="mut">${w.status === 'waiting' ? (w.ready ? 'Ready to decide' : 'Decide after ' + esc(w.decide_after)) + (w.check ? ' · ' + esc(w.check.verdict === 'fits' ? 'fits your plan today' : 'does not fit yet') : '') : esc(w.status)}</div></div>${w.status === 'waiting' ? `<div style="display:flex;gap:6px"><button class="ghost" style="padding:6px 10px" onclick="decideWish(${w.id},'bought')">Bought</button><button class="ghost" style="padding:6px 10px" onclick="decideWish(${w.id},'skipped')">Skip it</button></div>` : ''}</div>`).join('')}</div>`;
}
async function runAfford() { const m = $('#afm').value; const r = await _api('/api/afford', 'POST', { amount: +$('#afa').value, method: m, debtId: m === 'card' ? +$('#afc').value : undefined, installments: +($('#afn') || {}).value || undefined, intervalDays: +($('#afi') || {}).value || undefined }); AFF = r.ok ? r.j : { verdict: 'error', text: r.j.error }; render(); }
async function addWish() { const r = await api('/api/wishlist', 'POST', { name: $('#wln').value, amount: +$('#wla').value, waitDays: +$('#wld').value || 7 }); if (!r.ok) return toast(esc(r.j.error)); toast(`Saved. Decide after ${r.j.decideAfter}.`); render(); }
async function decideWish(id, status) { const r = await api('/api/wishlist/' + id, 'PUT', { status }); if (!r.ok) return toast(esc(r.j.error)); toast(status === 'skipped' ? `Skipped - ${$$(r.j.saved)} stays with you.` : 'Noted.'); render(); }

/* ---------- Recovery ---------- */
function recovery() {
  if (!RCV) { load1('RCV', '/api/recovery').then(render); return '<p class="mut">Checking what is due…</p>'; }
  const r = RCV, t = r.triage;
  return `<div class="card"><h2 style="font-size:22px">${r.active ? 'Recovery plan' : 'You are covered'}</h2><div class="mut">${esc(r.note)}</div>${statusNote({ status: r.gate.level, notes: r.gate.notes })}</div>
    ${r.active ? `<div class="card"><h3>Due by ${esc(r.through)} - in the order that protects you most</h3><div class="mut">You have ${$$(r.available)} in your accounts now.</div>
      ${t.covered.map(o => `<div class="row"><span>${esc(o.name)}<div class="mut">due ${esc(o.due)}</div></span><b>pay ${$$(o.pay)}</b></div>`).join('')}
      ${t.uncovered.map(o => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(o.name)} <span class="pill">short ${$$(o.short)}</span><div class="mut">due ${esc(o.due)}${o.pay > 0 ? ' · pay ' + $$(o.pay) + ' now' : ''}</div><div class="mut">${esc(o.consequence)}</div></span></div>`).join('')}</div>
    <div class="card"><h3>Steps</h3>${r.steps.map((s, i) => `<div class="row" style="align-items:flex-start"><span><b>${i + 1}.</b> ${esc(s)}</span></div>`).join('')}</div>` : ''}
    ${r.overdraft.filter(Boolean).map(o => `<div class="card"><h3>${esc(o.account)}</h3><div>${esc(o.text || 'Not overdrawn.')}</div></div>`).join('')}
    <div class="card"><h3>Start my budget again</h3><div class="mut">Set this month's category budgets from what the last 30 days really cost - no catching up on old months.</div><button class="ghost" style="margin-top:8px" onclick="restartBudget()">Restart my budget</button></div>${stamp(r)}`;
}
async function restartBudget() { if (!confirm('Replace your category budgets with the last 30 days of real spending?')) return; const r = await api('/api/recovery/restart-budget', 'POST', {}); if (!r.ok) return toast(esc(r.j.error)); toast(esc(r.j.note)); }

/* ---------- Your data: confidence, documents, analyses, conflicts ---------- */
function intake() {
  if (!INTK) { load1('INTK', '/api/intake/status').then(render); return '<p class="mut">Checking your data…</p>'; }
  if (!ANL) load1('ANL', '/api/intake/analyses').then(() => { if (tab === 'intake') render(); }); if (!CONF) load1('CONF', '/api/conflicts').then(() => { if (tab === 'intake') render(); });
  const s = INTK; const lab = { received: 'received', partial: 'partly', needed: 'still needed', optional: 'optional' };
  return `<div class="card"><h2 style="font-size:22px">Your financial assessment</h2><div class="mut">${esc(s.note)}</div>
      <div class="row" style="margin-top:8px"><span>Confidence</span><b>${esc(s.level)}</b></div><div class="row"><span>Months covered</span><b>${s.monthsCovered}</b></div><div class="row"><span>Profile completeness</span><b>${s.completeness}%</b></div><div class="mut" style="font-size:12px">${esc(s.completenessFormula)}</div>
      <button style="margin-top:10px" onclick="tab='addmonth';render()">Add documents</button></div>
    <div class="card"><h3>Recommended documents</h3>${s.checklist.map(c => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(c.label)}<div class="mut">${esc(c.detail)}</div></span><span class="pill">${lab[c.status] || esc(c.status)}</span></div>`).join('')}</div>
    ${CONF && CONF.length ? `<div class="card" style="border-left:6px solid var(--p)"><h3>Documents that disagree</h3>${CONF.map(c => `<div class="q" style="margin-top:8px">${esc(c.text)}<div class="g2" style="margin-top:8px"><button class="ghost" onclick="resolveC(${c.id},'document')">Use the document</button><button class="ghost" onclick="resolveC(${c.id},'keep')">Keep mine</button></div></div>`).join('')}</div>` : ''}
    <div class="card"><h3>What your records show</h3><div class="mut">${ANL ? esc(ANL.note) : 'Reading your transactions…'}</div>${ANL ? ANL.analyses.map(a => `<div class="row" style="align-items:flex-start"><span style="flex:1"><b>${esc(a.label)}</b><div class="mut">${esc(a.text)}</div></span></div>`).join('') : ''}</div>`;
}
async function resolveC(id, use) { const r = await api('/api/conflicts/' + id, 'POST', { use }); if (!r.ok) return toast(esc(r.j.error)); toast('Updated.'); render(); }

/* ---------- Cash entries and pending holds ---------- */
function cash() {
  if (!HOLDS) { load1('HOLDS', '/api/holds').then(render); }
  if (!ACC) loadACC().then(render); const accts = ACC ? ACC.accounts.filter(a => a.cash && a.active !== 0) : [];
  return `<div class="card"><h2 style="font-size:22px">Add cash spending or income</h2><div class="mut">For money that will not show on a statement yet. When it does, the statement row replaces this one - it is never counted twice.</div>
    <div class="g2" style="margin-top:8px"><input id="mtd" type="date" value="${new Date().toISOString().slice(0, 10)}" aria-label="Date"><select id="mta" aria-label="Account">${accts.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></div>
    <div class="g2" style="margin-top:8px"><input id="mtn" placeholder="What was it?" aria-label="Description"><input id="mtv" type="number" step="0.01" placeholder="Amount (negative = spent)" aria-label="Amount"></div><button style="margin-top:8px" onclick="addManual()">Save</button></div>
    <div class="card"><h3>Pending charges</h3><div class="mut">Pending rows from a CSV count against your cash until they post.</div>${(HOLDS || []).length ? HOLDS.map(h => `<div class="row"><span>${esc(h.description)}<div class="mut">${esc(h.account || '')} · ${esc(h.date)}</div></span><span><b>${$$(h.amount)}</b> <a class="chip" onclick="dropHold(${h.id})">Remove</a></span></div>`).join('') : '<div class="mut">None.</div>'}</div>`;
}
async function addManual() { const r = await api('/api/transactions/manual', 'POST', { date: $('#mtd').value, accountId: +$('#mta').value, description: $('#mtn').value, amount: +$('#mtv').value }); if (!r.ok) return toast(esc(r.j.error)); toast(esc(r.j.note)); render(); }
async function dropHold(id) { await api('/api/holds/' + id, 'DELETE'); render(); }

/* ---------- Money flow + budget export ---------- */
function flow() {
  if (!FLOW) { load1('FLOW', '/api/moneyflow').then(render); return '<p class="mut">Following your paycheck…</p>'; }
  const f = FLOW; if (!f.payDate) return `<div class="card"><h3>Where your paycheck goes</h3><div class="mut">${(f.missing || ['Set up your pay schedule on Plan.']).map(esc).join(' ')}</div></div>`;
  const bars = f.groups.map(g => `<div title="${esc(g.name)}" style="height:22px;width:${Math.max(1, g.pct)}%;background:var(--ink);opacity:${0.25 + 0.75 * (g.pct / 100)};border-right:1px solid var(--bg)"></div>`).join('');
  return `<div class="card"><h2 style="font-size:22px">Where your ${esc(f.payDate)} paycheck goes</h2><div class="mut">${$$(f.income)} take-home${f.status === 'shortfall' ? ' - this paycheck is short; see Payday.' : ''}</div>
    <div style="display:flex;margin:12px 0;border-radius:8px;overflow:hidden" aria-hidden="true">${bars}</div>
    ${f.groups.map(g => `<div class="row"><span>${esc(g.name)}</span><b>${$$(g.amount)} <span class="mut">${g.pct}%</span></b></div>`).join('')}</div>
    <div class="card"><h3>Export</h3><div class="mut">Your next six paychecks line by line, plus a set-aside sheet for each yearly or one-time bill, as a spreadsheet file.</div><button class="ghost" style="margin-top:8px" onclick="exportBudget()">Download budget (CSV)</button></div>`;
}
async function exportBudget() { const r = await _api('/api/export/budget'); if (!r.ok) return toast(esc(r.j.error)); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.j.csv], { type: 'text/csv' })); a.download = r.j.filename; document.body.appendChild(a); a.click(); a.remove(); toast('Budget downloaded.'); }

/* ---------- Invoices and balance-transfer check (screens for existing engines) ---------- */
let INV = null, BT = null;
function invoices() {
  if (!INV) { _api('/api/invoices').then(r => { INV = r.ok ? r.j : []; render(); }); return '<p class="mut">Loading…</p>'; }
  const open = INV.filter(i => !i.paid);
  return `<div class="card"><h2 style="font-size:22px">Invoices</h2><div class="mut">Money clients owe you. Unpaid invoices are never counted as cash until you mark them paid.</div>
    <div class="g2" style="margin-top:8px"><input id="ivc" placeholder="Client" aria-label="Client"><input id="iva" type="number" step="0.01" placeholder="Amount" aria-label="Invoice amount"></div><div class="g2" style="margin-top:8px"><input id="ivd" type="date" aria-label="Due date"><button onclick="addInv()">Add invoice</button></div></div>
    <div class="card"><h3>Open ${open.length ? '(' + $$(open.reduce((s, i) => s + i.amount, 0)) + ')' : ''}</h3>${INV.length ? INV.map(i => `<div class="row"><span>${esc(i.client)}<div class="mut">due ${esc(i.due || '-')}${i.paid ? ' · paid' : ''}</div></span><span><b>${$$(i.amount)}</b> ${i.paid ? '' : `<a class="chip" onclick="paidInv(${i.id})">Mark paid</a>`}</span></div>`).join('') : '<div class="mut">No invoices yet.</div>'}</div>`;
}
async function addInv() { const r = await api('/api/invoices', 'POST', { client: $('#ivc').value, amount: +$('#iva').value, due: $('#ivd').value || null }); if (!r.ok) return toast(esc(r.j.error)); INV = null; render(); }
async function paidInv(id) { const r = await api('/api/invoices/' + id, 'PUT', { paid: 1 }); if (!r.ok) return toast(esc(r.j.error)); INV = null; render(); }
function btScreen() {
  return `<div class="card"><h2 style="font-size:22px">Balance transfer check</h2><div class="mut">Compares keeping a card balance with moving it to an offer. Every term comes from the offer itself - nothing is assumed, including the rate after the promotion.</div>
    ${[['btb', 'Balance to move'], ['btc', 'Current APR %'], ['btp', 'Monthly payment you can make'], ['btf', 'Transfer fee %'], ['btr', 'Promo APR %'], ['btm', 'Promo months'], ['bta', 'APR after the promotion %']].map(([id, l]) => `<input id="${id}" type="number" step="0.01" placeholder="${l}" aria-label="${l}" style="margin-top:8px">`).join('')}
    <button style="margin-top:10px" onclick="runBT()">Compare</button>${BT ? `<div class="q" style="margin-top:10px">${esc(BT.error || BT.note || (BT.worthIt ? 'The transfer saves money on these terms.' : 'The transfer does not save money on these terms.'))}${BT.savings != null ? ` Estimated difference: ${$$(BT.savings)}.` : ''}${BT.missing ? `<div class="mut">Missing: ${BT.missing.map(esc).join(', ')}</div>` : ''}</div>` : ''}</div>`;
}
async function runBT() { const v = id => $('#' + id).value === '' ? undefined : +$('#' + id).value; const r = await _api('/api/debt/balance-transfer', 'POST', { balance: v('btb'), currentApr: v('btc'), monthlyPayment: v('btp'), feePct: v('btf'), promoApr: v('btr'), promoMonths: v('btm'), apr: v('bta') }); BT = r.j; render(); }

/* ---------- wiring: screens, Me menu, Add a month knows document types ---------- */
SUB2.push('forecast', 'afford', 'recovery', 'intake', 'cash', 'flow', 'invoices', 'bt');
window.SCREENS3 = { ...(window.SCREENS3 || {}), forecast, afford, recovery, intake, cash, flow, invoices, bt: btScreen };
const _moreP1 = moreMenu; moreMenu = function () {
  const extra = [['intake', 'Your financial assessment', 'How complete your data is, what is still needed, and what your records show'], ['forecast', 'Forecast & safe to spend', 'Your balances day by day for the next 30 days'], ['afford', 'Can I afford it?', 'Cash, card or buy-now-pay-later - plus a cooling-off list'], ['recovery', 'Recovery plan', 'When money is short: what to pay first and what to say'], ['cash', 'Cash & pending', 'Add cash spending; see pending charges'], ['flow', 'Where my paycheck goes', 'Money flow and budget export'], ['invoices', 'Invoices', 'What clients owe you'], ['bt', 'Balance transfer check', 'Compare an offer with every term']];
  return _moreP1().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};
