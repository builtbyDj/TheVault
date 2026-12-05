/* The Vault v3 screens: Add a month (any bank), subscription review, categories & rules, budget alerts, trends, giving. */
'use strict';
let AM = null, SUBS = null, CATS = null, TRD = null, AM_FILTER = 'all';
const money0 = n => $$(n).replace('.00', '');

/* ---------------- Add a month ---------------- */
function addMonthCard() {
  const months = (S && S.monthsOfData) || []; const last = months[months.length - 1];
  return `<div class="card" style="display:flex;gap:12px;align-items:center"><div style="color:var(--p)">${ICON('inbox', 34)}</div><div style="flex:1"><b>Add a month</b><div class="mut">${last ? `Latest month on file: ${new Date(last + '-15').toLocaleString(undefined, { month: 'long', year: 'numeric' })}.` : 'Start with your most recent bank statement.'} Any bank: PDF, CSV, screenshot or pasted text.</div></div><button onclick="AM=null;tab='addmonth';render()">Add</button></div>`;
}
function addmonth() {
  if (!AM) AM = { step: 'pick' };
  if (AM.step === 'pick') return `<div class="card"><h2 style="font-size:22px">Add a month</h2><div class="mut">Pick your statement from <b>any bank or card</b>. I read it, show you every transaction, and save nothing until you say so. Months you already added are spotted automatically.</div>
    <div class="q" style="text-align:center;padding:22px"><input type="file" id="amf" accept=".pdf,.csv,.txt,.tsv,image/*" style="display:none" onchange="amFile(this.files[0])"><button onclick="$('#amf').click()" style="font-size:16px;padding:14px 22px">Choose a statement</button><div class="mut" style="margin-top:8px">PDF statement · CSV download ("Export transactions") · screenshot · text file</div></div>
    <details><summary class="mut" style="cursor:pointer">…or paste the statement text</summary><textarea id="amp" rows="6" placeholder="Paste the statement or CSV text here"></textarea><button class="ghost" onclick="amPaste()">Read it</button></details>
    <div id="ammsg" class="note">${esc(AM.err || '')}</div>
    <div class="note">Tip: in your bank's app or website, look for <b>Statements</b> (PDF) or <b>Download / Export transactions</b> (CSV). CSV is the most reliable.</div></div>`;
  if (AM.step === 'reading') return `<div class="card" style="text-align:center;padding:40px">${GM ? av(GM.me.avatar, 90, 'calm') : ''}<p>Reading ${esc(AM.name || 'your statement')}…</p><p class="mut">${esc(AM.status || '')}</p></div>`;
  if (AM.step === 'done') { const d = AM.done; return `<div class="card" style="text-align:center">${GM ? av(GM.me.avatar, 110, 'party') : ''}<h2>Added ${d.added} transaction${d.added === 1 ? '' : 's'}</h2><div class="mut">${d.skipped ? `${d.skipped} were already in your Vault and were skipped. ` : ''}Money in ${$$(d.moneyIn)} · money out ${$$(d.moneyOut)}</div>
    <div class="g2" style="margin-top:14px"><button onclick="tab='spend';BUD=null;TRD=null;render()">See budget & trends</button><button class="ghost" onclick="SUBS=null;tab='subs';render()">Review subscriptions</button></div><button class="ghost" style="margin-top:8px" onclick="AM=null;render()">Add another month</button></div>`; }
  return amReview();
}
async function amFile(f) {
  if (!f) return; AM = { step: 'reading', name: f.name, status: /^image\//.test(f.type) ? 'Reading the screenshot (first time can take ~15s)…' : '' }; render();
  try {
    let text = null; if (/^image\//.test(f.type) || (/\.pdf$/i.test(f.name) && window.VaultPDF) || /\.(csv|txt|tsv)$/i.test(f.name) || /^text\//.test(f.type)) text = await fileText(f);
    if (/^image\//.test(f.type) && !text) { AM = { step: 'pick', err: 'I could not find any text in that image.' }; return render(); }
    const body = { name: f.name, mime: f.type }; if (text) body.text = text; else body.data = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result.split(',')[1]); x.readAsDataURL(f); });
    await amPreview(body);
  } catch (e) { AM = { step: 'pick', err: 'Could not read that file: ' + e.message }; render(); }
}
async function amPaste() { const t = $('#amp').value; if (!t.trim()) return; AM = { step: 'reading', name: 'pasted text' }; render(); await amPreview({ name: 'pasted-statement.txt', text: t }); }
async function amPreview(body) {
  const r = await _api('/api/import/preview', 'POST', body);
  if (!r.ok) { AM = { step: 'pick', err: r.j.error }; return render(); }
  if (r.j.kind === 'extraction') { EX = r.j.extraction; exName = ''; AM = null; tab = 'docs'; toast('This looks like a card statement or paystub - review the numbers below.'); return render(); }
  if (r.j.kind === 'unknown') { AM = { step: 'pick', err: 'I could not find transactions or account details in that document. Try the CSV download from your bank, or paste the text.' }; return render(); }
  const p = r.j; AM = { step: 'review', body, p, rows: p.transactions.map(t => ({ ...t, include: !t.duplicate, remember: false, origCat: t.category })), text: body.text || p.text, name: body.name }; render();
}
function amReview() {
  const p = AM.p, rows = AM.rows; const inc = rows.filter(r => r.include); const dup = rows.filter(r => r.duplicate).length;
  const recon = p.reconciles === true ? `<span class="pill verified">✓ matches the statement's balances to the penny</span>` : p.reconciles === false ? `<span class="pill missing">doesn't match the statement's balances</span>` : `<span class="pill estimated">no balances to check against</span>`;
  const shown = rows.filter(r => AM_FILTER === 'all' || (AM_FILTER === 'new' ? !r.duplicate : AM_FILTER === 'in' ? r.amount > 0 : r.amount < 0));
  const cats = [...new Set([...(p.categories || []), ...rows.map(r => r.category)])].sort();
  const csvMap = p.format === 'csv' && p.csv ? `<details ${p.transactions.length ? '' : 'open'}><summary class="mut" style="cursor:pointer">CSV columns${p.transactions.length ? ' (change if something looks off)' : ' - pick them'}</summary><div class="g2">${[['date', 'Date'], ['desc', 'Description'], ['amount', 'Amount (one column)'], ['debit', 'Money out column'], ['credit', 'Money in column']].map(([k, l]) => `<label><span class="mut">${l}</span><select id="cm_${k}"><option value="">-</option>${p.csv.headers.map((h, i) => `<option value="${i}" ${p.csv.map && p.csv.map[k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div><label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="cm_flip" style="width:auto" ${p.csv.map && p.csv.map.flip ? 'checked' : ''}> Purchases show as positive numbers (credit-card exports) - flip them</label><button class="ghost" onclick="amRemap()">Re-read with these columns</button></details>` : '';
  return `<div class="card"><h2 style="font-size:22px">Review before saving</h2><div class="mut">${esc(AM.name)}${p.bank ? ' · ' + esc(p.bank) : ''}${p.period && p.period.start ? ` · ${p.period.start} to ${p.period.end}` : ''} · ${p.format === 'csv' ? 'CSV' : p.format === 'chime' ? 'Chime statement' : 'statement'}</div>
  <div style="margin:8px 0">${recon}</div>${(p.warnings || []).map(w => `<div class="q" style="font-size:13px">${esc(w)}</div>`).join('')}${p.skipped ? `<div class="mut">${p.skipped} rows had no readable date or amount and were left out.</div>` : ''}
  ${p.months.map(m => `<div class="row"><span><b>${new Date(m.month + '-15').toLocaleString(undefined, { month: 'long', year: 'numeric' })}</b> <span class="mut">${m.count} transactions${m.duplicates ? ` · ${m.duplicates} already in your Vault` : ''}</span></span><span class="mut">in ${money0(m.moneyIn)} · out ${money0(m.moneyOut)}</span></div>`).join('')}${csvMap}</div>
  <div class="card"><div class="row" style="border:0;padding:0"><b>${inc.length} of ${rows.length} selected</b><select style="width:auto" onchange="AM_FILTER=this.value;render()">${[['all', 'All'], ['new', 'New only'], ['out', 'Money out'], ['in', 'Money in']].map(([v, l]) => `<option value="${v}" ${AM_FILTER === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  ${dup ? `<div class="mut">${dup} look like ones you already added - they start unticked.</div>` : ''}<div class="mut">Tap an amount to flip money in / out. Change a category and tick "always" to teach me that merchant.</div>
  <div style="max-height:60vh;overflow:auto;margin-top:6px">${shown.map(r => `<div class="row" style="align-items:flex-start;${r.include ? '' : 'opacity:.45'}"><input type="checkbox" style="width:auto;margin-top:6px" ${r.include ? 'checked' : ''} onchange="AM.rows[${r.i}].include=this.checked;render()"><div style="flex:1;min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.description)}</div><div class="mut">${r.date}${r.duplicate ? ' · <b>already added</b>' : ''}${r.how === 'wording' ? ' · direction guessed' : ''}</div>
  <select style="font-size:12px;padding:3px;width:auto;max-width:170px" onchange="amCat(${r.i},this.value)">${cats.map(c => `<option ${c === r.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__new">+ New category…</option></select>${r.category !== r.origCat ? ` <label style="font-size:12px"><input type="checkbox" style="width:auto" ${r.remember ? 'checked' : ''} onchange="AM.rows[${r.i}].remember=this.checked"> always</label>` : ''}</div><b style="cursor:pointer;white-space:nowrap" class="${r.amount >= 0 ? 'pos' : ''}" onclick="AM.rows[${r.i}].amount=-AM.rows[${r.i}].amount;render()">${$$(r.amount)}</b></div>`).join('')}</div>
  <div class="g2" style="margin-top:12px"><button onclick="amCommit()" ${inc.length ? '' : 'disabled'}>Save ${inc.length} transaction${inc.length === 1 ? '' : 's'}</button><button class="ghost" onclick="AM=null;render()">Cancel</button></div></div>`;
}
async function amCat(i, v) { if (v === '__new') { v = (await vPrompt('New category name:') || '').trim().slice(0, 40); if (!v) return render(); } AM.rows[i].category = v; render(); }
async function amRemap() { const map = {}; for (const k of ['date', 'desc', 'amount', 'debit', 'credit']) { const v = $('#cm_' + k).value; map[k] = v === '' ? -1 : +v; } map.flip = $('#cm_flip').checked; const body = { ...AM.body, csvMap: map }; AM = { step: 'reading', name: AM.name }; render(); await amPreview(body); }
async function amCommit() {
  const pick = AM.rows.filter(r => r.include); const rules = []; for (const r of pick.filter(r => r.remember && r.category !== r.origCat)) { const pat = r.description.replace(/[#*0-9]+/g, ' ').replace(/\b(pos|purchase|debit|card|recurring|payment|ach|web|pmt|online|mobile|www|com|inc|llc)\b/gi, ' ').trim().split(/\s+/).filter(w => w.length >= 2).slice(0, 2).join(' '); if (pat.length >= 3) rules.push({ pattern: pat, category: r.category }); }
  const r = await api('/api/import/commit', 'POST', { name: AM.name, text: AM.text, transactions: pick.map(r => ({ date: r.date, description: r.description, amount: r.amount, category: r.category, detail: r.detail })), rules });
  if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; XD = null; BUD = null; TRD = null; SUBS = null; PD = null; IN = null; AM = { step: 'done', done: r.j }; render(); confetti(1500);
}

/* ---------------- Subscriptions ---------------- */
function subs() {
  if (!SUBS) { _api('/api/subscriptions').then(r => { SUBS = r.j; render(); }); return '<p class="mut">Finding recurring charges…</p>'; }
  const s = SUBS; const btn = (it, d, label, cls) => `<button class="${it.decision === d ? '' : 'ghost'}" style="padding:7px 10px;font-size:13px;${it.decision === d && d === 'cancel' ? 'background:var(--bad)' : it.decision === d && d === 'could' ? 'background:var(--warn)' : ''}" onclick="subSet('${it.key}','${d}')">${label}</button>`;
  return `<div class="card hero"><h3>Subscriptions</h3><div class="mut">Recurring charges I found in your statements and bills. Decide on each one - anything you mark <b>Cancel</b> stops counting in your plan, and the money gets a job on payday.</div>
  <div class="g2" style="margin-top:12px"><div class="stat"><span class="mut">Cancel saves</span><b>${$$(s.cancelMonthly)}/mo</b><span class="mut">${$$(s.cancelYearly)} a year</span></div><div class="stat"><span class="mut">Could also save</span><b>${$$(s.couldMonthly)}/mo</b><span class="mut">${$$(s.couldYearly)} a year</span></div></div></div>
  ${s.cancelMonthly > 0 ? `<div class="card"><b>Where the savings go each payday</b><div class="mut">${s.perPaycheck != null ? `${$$(s.perPaycheck)} per paycheck → <b>${esc(s.target.targetName)}</b>` : 'Set up Payday to see the per-paycheck amount.'}</div><select onchange="subTarget(this.value)">${[['emergency', 'Emergency fund'], ['debt', 'Priority debt'], ['goal', 'A savings goal']].map(([v, l]) => `<option value="${v}" ${s.target.target === v ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="note">Remember to actually cancel with the company - the Vault never contacts anyone or moves money.</div></div>` : ''}
  <div class="card">${s.items.length ? s.items.map(it => `<div class="row" style="flex-wrap:wrap"><div style="flex:1;min-width:160px"><b>${esc(it.name)}</b><div class="mut">${$$(it.monthly)}/mo · ${$$(it.monthly * 12)}/yr · ${esc(it.category)}${it.months ? ` · seen ${it.months} month${it.months === 1 ? '' : 's'}` : ' · from your bills'}${it.last ? ` · last ${it.last}` : ''}</div></div><div style="display:flex;gap:4px">${btn(it, 'keep', 'Keep')}${btn(it, 'could', 'Could cancel')}${btn(it, 'cancel', 'Cancel')}</div></div>`).join('') : '<p class="mut">No recurring charges found yet. Add a few months of statements and check back.</p>'}
  <div class="note">A charge counts as recurring when it shows up most months at a steady amount, or is in Subscriptions / Phone / Insurance. ${s.unreviewed ? `${s.unreviewed} still to review.` : 'All reviewed. ✓'}</div></div>`;
}
async function subSet(key, d) { const it = SUBS.items.find(i => i.key === key); const dec = it.decision === d ? null : d; const r = await api('/api/subscriptions', 'POST', { key, name: it.name, amount: it.monthly, decision: dec }); if (!r.ok) return toast(esc(r.j.error)); SUBS = null; PD = null; XD = null; if (dec === 'cancel') toast(`${esc(it.name)}: saves ${$$(it.monthly * 12)} a year`); const s2 = await _api('/api/subscriptions'); SUBS = s2.j; render(); }
async function subTarget(v) { await _api('/api/profile', 'POST', { key: 'sub_savings_target', value: v, provenance: 'verified', source: 'user' }); SUBS = null; PD = null; render(); }

/* ---------------- Categories & rules ---------------- */
function cats() {
  if (!CATS) { _api('/api/categories').then(r => { CATS = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const c = CATS;
  return `<div class="card"><h3>Categories</h3><div class="mut">Rename a category, or merge it into another by giving it that name. Your choice is remembered for future imports.</div>
  ${c.categories.map(x => `<div class="row"><div style="flex:1"><b>${esc(x.name)}</b> ${x.builtin ? '' : '<span class="pill estimated">yours</span>'}<div class="mut">${x.count} transactions · ${$$(x.monthlyAvg)}/mo${x.budget != null ? ` · budget ${$$(x.budget)}` : ''}${x.usedForEssentials ? ' · used for Payday essentials' : ''}</div></div><button class="ghost" onclick="catRename('${esc(x.name).replace(/'/g, "\\'")}',${x.usedForEssentials})">Rename / merge</button></div>`).join('') || '<p class="mut">No transactions yet.</p>'}
  <datalist id="catlist">${c.all.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
  <div class="card"><h3>Remembered rules</h3><div class="mut">"If the description contains ___, it's ___." Rules win over my built-in guesses and apply to past and future transactions.</div>
  ${c.rules.map(r => `<div class="row"><span>Contains <b>"${esc(r.pattern)}"</b> → ${esc(r.category)}</span><button class="ghost" onclick="delRule(${r.id})">✕</button></div>`).join('') || '<p class="mut">None yet. Tip: change a transaction\'s category on the Spending screen and choose "always".</p>'}
  <div class="q"><div class="g2"><input id="rl_p" placeholder="Description contains (e.g. KROGER)"><input id="rl_c" list="catlist" placeholder="Category"></div><button onclick="addRule()">Add rule</button></div>
  ${c.aliases.length ? `<div class="note">Renamed/merged: ${c.aliases.map(a => `${esc(a.from_cat)} → ${esc(a.to_cat)}`).join(', ')}</div>` : ''}</div>`;
}
async function catRename(from, ess) { const to = (await vPrompt(`New name for "${from}" (type an existing category to merge into it):${ess ? '\n\nNote: Payday uses Groceries and Gas to estimate essentials. After renaming, it will count as flexible spending instead.' : ''}`, from) || '').trim(); if (!to || to === from) return; const r = await api('/api/categories/rename', 'POST', { from, to }); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; CATS = null; BUD = null; TRD = null; toast(`Moved ${r.j.moved} transactions to ${esc(to)}`); render(); }
async function addRule() { const r = await api('/api/rules', 'POST', { pattern: $('#rl_p').value, category: $('#rl_c').value }); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; CATS = null; BUD = null; TRD = null; toast(`Rule saved - updated ${r.j.applied} past transactions`); render(); }
async function delRule(id) { await _api('/api/rules/' + id, 'DELETE'); CATS = null; render(); }
// Spending list: category changes can be remembered, and you can create a category.
loadTx = async function () {
  const r = await _api('/api/transactions'); const el = $('#txs'); if (!el) return; const c = await _api('/api/categories'); const all = c.ok ? c.j.all : [];
  el.innerHTML = r.j.slice(0, 80).map(t => `<div class="row"><div style="min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px">${esc(t.description)}</div><div class="mut">${t.date}</div></div><div style="text-align:right"><b class="${t.amount < 0 ? '' : 'pos'}">${$$(t.amount)}</b><br><select style="width:140px;font-size:12px;padding:3px" onchange="recat(${t.id},this.value,this)">${[...new Set([...all, t.category])].map(x => `<option ${x === t.category ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="__new">+ New category…</option></select></div></div>`).join('') || 'No transactions yet.';
};
recat = async function (id, c, sel) {
  if (c === '__new') { c = (await vPrompt('New category name:') || '').trim().slice(0, 40); if (!c) return loadTx(); }
  const row = sel && sel.closest('.row'); const desc = row ? row.querySelector('div div').textContent : 'this merchant';
  const remember = await vConfirm(`Always put "${desc.slice(0, 40)}" in ${c}? This applies to past and future transactions.`, { ok: 'Remember for all', cancel: 'Just this one' });
  const r = await api('/api/transactions/recategorize', 'POST', { id, category: c, remember }); S = r.j; BUD = null; TRD = null; CATS = null; if (remember) { toast('Rule remembered.'); loadTx(); }
};

/* ---------------- Budget alerts + trends ---------------- */
budgetCard = function () {
  if (!BUD || (budMonth && BUD.month !== budMonth)) { _api('/api/budget' + (budMonth ? '?month=' + budMonth : '')).then(r => { BUD = r.j; render(); }); return '<div class="card"><h3>Budget vs actual</h3><p class="mut">Loading…</p></div>'; }
  const b = BUD; if (!b.rows.length) return `<div class="card"><h3>Budget vs actual</h3><p class="mut">Add a month of statements and your budget appears here.</p></div>`;
  const col = l => l === 'over' ? 'var(--bad)' : l === 'warn' ? '#8b8a87' : 'var(--ok)';
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Budget vs actual</h3><select style="width:auto" onchange="budMonth=this.value;BUD=null;render()">${b.months.map(m => `<option ${m === b.month ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div class="mut">Spent ${$$(b.totalActual)} of ${$$(b.totalBudget)} planned. Tap a budget to change it. <span style="color:var(--mut)">■</span> 80%+ used · <span style="color:var(--bad)">■</span> over.</div>
  ${(b.alerts || []).length ? `<div class="q" style="background:var(--soft);color:var(--ink)">${b.alerts.map(a => `${DOT(a.level)}${esc(a.text)}`).join('<br>')}</div>` : ''}
  ${b.rows.map(r => { const pct = r.budget ? Math.min(100, r.actual / r.budget * 100) : 100; return `<div class="row"><div style="flex:1"><div>${r.level === 'warn' || r.level === 'over' ? DOT(r.level) : ''}${esc(r.category)} <span class="mut">(${esc(r.source)})</span></div><div class="bar" style="margin-top:4px"><i style="width:${pct}%;background:${col(r.level)}"></i></div></div><div style="text-align:right;min-width:120px"><b class="${r.level === 'over' ? 'neg' : ''}">${$$(r.actual)}</b> / <a style="cursor:pointer;text-decoration:underline dotted" onclick="setBudget('${esc(r.category).replace(/'/g, '')}',${r.budget})">${$$(r.budget)}</a><div class="mut">${r.level === 'over' ? $$(-r.left) + ' over' : $$(r.left) + ' left'}</div></div></div>`; }).join('')}<div class="note">${esc(b.note)} Going over isn't failure - it's information.</div></div>`;
};
function budgetAlerts() {
  if (!BUD) { _api('/api/budget').then(r => { if (r.ok && r.j.alerts && r.j.alerts.length) { BUD = r.j; if (tab === 'home') render(); } else BUD = r.j; }); return ''; }
  if (!BUD.alerts || !BUD.alerts.length) return '';
  return `<div class="card" style="border-left:2px solid var(--ink)"><b>Budget check · ${esc(BUD.month)}</b>${BUD.alerts.slice(0, 4).map(a => `<div class="mut" style="margin-top:4px">${DOT(a.level)}${esc(a.text)}</div>`).join('')}<button class="ghost" style="margin-top:8px" onclick="tab='spend';render()">Open budget</button></div>`;
}
function trendsCard() {
  if (!TRD) { _api('/api/trends?months=6').then(r => { TRD = r.j; render(); }); return '<div class="card"><h3>Month vs month</h3><p class="mut">Loading…</p></div>'; }
  const t = TRD; if (!t.months.length || t.months.length < 2) return `<div class="card"><h3>Month vs month</h3><p class="mut">Add at least two months to see trends.</p></div>`;
  const mn = m => new Date(m + '-15').toLocaleString(undefined, { month: 'short' });
  const spark = s => { const mx = Math.max(...s.map(x => x.amount), 1); return `<span style="display:inline-flex;align-items:flex-end;gap:2px;height:22px">${s.map((x, i) => `<i style="display:inline-block;width:7px;height:${Math.max(2, x.amount / mx * 22)}px;border-radius:2px;background:${i === s.length - 1 ? 'var(--p)' : '#3a3836'}" title="${mn(x.month)} ${$$(x.amount)}"></i>`).join('')}</span>`; };
  return `<div class="card"><h3>Month vs month</h3><div class="mut">${mn(t.months[0])}–${mn(t.latest)} · latest month compared with your average before it.</div>
  ${t.spikes.length ? `<div class="q" style="background:var(--soft);color:var(--ink)">${t.spikes.map(s => '' + esc(s)).join('<br>')}</div>` : '<div class="q">No spikes this month.</div>'}
  <table class="t"><tr><th>Category</th><th></th><th>${mn(t.latest)}</th><th>vs avg</th></tr>${t.rows.slice(0, 14).map(r => `<tr><td>${esc(r.category)}</td><td>${spark(r.series)}</td><td>${money0(r.last)}</td><td class="${r.spike ? 'neg' : r.drop ? 'pos' : ''}">${r.change == null ? '—' : (r.change > 0 ? '+' : '') + money0(r.change)}${r.changePct != null && Math.abs(r.changePct) >= 15 ? ` <span class="mut">(${r.changePct > 0 ? '+' : ''}${r.changePct}%)</span>` : ''}</td></tr>`).join('')}</table>
  ${t.rows.filter(r => r.drop).map(r => `<div class="mut" style="margin-top:4px">${esc(r.note)}</div>`).join('')}<div class="note">${esc(t.note)}</div></div>`;
}

/* ---------------- Giving in Pay setup ---------------- */
const _paydayV2 = payday;
payday = function () {
  const h = _paydayV2(); if (!PD || !S) return h; const P = k => (S.profile[k] || {}).value ?? '';
  const giving = `<div class="q" style="margin-top:10px"><b>Giving (optional)</b><div class="mut">A percent of every paycheck for tithe, charity or family.</div><div class="g2"><label><span class="mut">Percent of each paycheck</span><input id="gv_p" type="number" min="0" max="50" step="0.5" value="${esc(P('giving_pct'))}" placeholder="e.g. 10"></label><label><span class="mut">Call it</span><input id="gv_n" value="${esc(P('giving_name'))}" placeholder="Tithe / Charity / Family"></label></div><label><span class="mut">When</span><select id="gv_w"><option value="after" ${P('giving_when') !== 'first' ? 'selected' : ''}>After bills and minimums are covered</option><option value="first" ${P('giving_when') === 'first' ? 'selected' : ''}>First, off the top</option></select></label></div>`;
  return h.replace('<button class="ghost" onclick="savePay()">Save pay setup</button>', giving + '<button class="ghost" onclick="savePay()">Save pay setup</button>');
};
const _savePayV2 = savePay;
savePay = async function () { const g = $('#gv_p'); if (g) { const set = (k, v) => _api('/api/profile', 'POST', { key: k, value: v, provenance: 'verified', source: 'payday setup' }); await set('giving_pct', g.value === '' ? 0 : Math.max(0, Math.min(50, +g.value))); await set('giving_name', $('#gv_n').value || 'Giving'); await set('giving_when', $('#gv_w').value); } return _savePayV2(); };

window.SCREENS3 = { addmonth, subs, cats };
render();
