/* The Vault v4 screens: multiple accounts, per-account "Add a month", transfers, clarifying questions,
   money by account on Home, per-account payday moves, which account pays each bill. */
'use strict';
let ACC = null, QS = null, TXF = '', AM4 = null;
const acctName = id => ((ACC && ACC.accounts.find(a => a.id === id)) || {}).name || 'Unassigned';
const provPill = (p, d) => `<span class="pill ${p === 'verified' ? 'verified' : p === 'estimated' ? 'estimated' : 'missing'}">${p === 'missing' ? 'balance unknown' : esc(p) + (d ? ' ' + esc(String(d).slice(5).replace('-', '/')) : '')}</span>`;
async function loadACC() { const r = await _api('/api/accounts'); if (r.ok) ACC = r.j; return ACC; }
async function loadQS() { const r = await _api('/api/questions'); if (r.ok) QS = r.j.questions; return QS; }
// any change can raise or settle a question, so re-check after every save
const _apiV4 = api; api = async function (p, m = 'GET', b) { const r = await _apiV4(p, m, b); if (m !== 'GET' && r.ok && !/^\/api\/(game|questions)/.test(p)) { QS = null; ACC = null; } return r; };
const refresh4 = () => { ACC = null; QS = null; BUD = null; TRD = null; SUBS = null; PD = null; XD = null; IN = null; };

/* ---------------- clarifying questions ---------------- */
function qCard(q, compact) {
  return `<div class="q" id="q_${esc(q.id).replace(/[^a-z0-9]/gi, '_')}"><b>${esc(q.text)}</b><div class="mut" style="margin:4px 0">Why I'm asking: ${esc(q.why)}</div>
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${q.options.map(o => `<button class="${o.value === 'no' || o.value === 'unsure' || o.value === 'not' ? 'ghost' : ''}" style="padding:7px 11px;font-size:13px" onclick="answerQ('${esc(q.id)}','${esc(o.value)}')">${esc(o.label)}</button>`).join('')}</div>
  ${compact ? '' : `<details style="margin-top:6px"><summary class="mut" style="cursor:pointer">What I saw · what changes</summary><div class="mut">${esc(q.impact)}</div>${(q.evidence || []).slice(0, 4).map(e => `<div class="mut">• ${esc([e.date, e.month, e.description || e.name, e.amount != null ? $$(e.amount) : '', e.account_id ? acctName(e.account_id) : ''].filter(Boolean).join(' · '))}</div>`).join('')}</details>`}
  <a class="mut" style="cursor:pointer;font-size:12px" onclick="dismissQ('${esc(q.id)}')">Not now</a></div>`;
}
async function answerQ(id, v) {
  const r = await api('/api/questions/answer', 'POST', { id, value: v }); if (!r.ok) return toast(esc(r.j.error)); if (r.j.state) S = r.j.state; refresh4(); toast('Got it - updated.');
  if (r.j.go) { tab = r.j.go === 'plan' ? 'plan' : r.j.go; } render();
}
async function dismissQ(id) { await _api('/api/questions/dismiss', 'POST', { id }); QS = null; render(); }
function questionsCard() {
  if (!QS) { loadQS().then(() => { if (tab === 'home' && QS && QS.length) render(); }); return ''; }
  if (!QS.length) return '';
  return `<div class="card" style="border-left:6px solid var(--p)"><div class="row" style="border:0;padding:0"><h3>A few quick questions</h3><span class="mut">${QS.length} open</span></div><div class="mut">One tap each. Your answers make every plan more accurate - I won't guess.</div>${QS.slice(0, 3).map(q => qCard(q, true)).join('')}${QS.length > 3 ? `<button class="ghost" onclick="tab='questions';render()">See all ${QS.length} questions</button>` : ''}</div>`;
}
function questions() {
  if (!QS) { loadQS().then(render); return '<p class="mut">Checking your data…</p>'; }
  if (!ACC) loadACC().then(render);
  return `<div class="card"><h2 style="font-size:22px">Questions for you</h2><div class="mut">When something in your statements could mean more than one thing, I ask instead of guessing. The answers that improve your plan most come first.</div></div>` + (QS.length ? QS.map(q => `<div class="card" style="padding:4px 12px">${qCard(q)}</div>`).join('') : '<div class="card"><p>Nothing to ask right now. ✓</p></div>');
}

/* ---------------- accounts ---------------- */
function moneyByAccount() {
  if (!ACC) { loadACC().then(() => { if (tab === 'home') render(); }); return ''; }
  const cash = ACC.accounts.filter(a => a.cash && a.active !== 0); if (cash.length < 2) return '';
  const known = cash.filter(a => a.balance != null); const total = known.reduce((s, a) => s + a.balance, 0);
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Your money</h3><b>${$$(total)}${known.length < cash.length ? '*' : ''}</b></div>${cash.map(a => `<div class="row"><span>${esc(a.name)}${a.last4 ? ` <span class="mut">••${esc(a.last4)}</span>` : ''}</span><span>${a.balance != null ? $$(a.balance) : '—'} ${provPill(a.balanceProv, a.balanceDate)}</span></div>`).join('')}${known.length < cash.length ? '<div class="note">*Only accounts with a known balance are added up.</div>' : ''}<button class="ghost" onclick="tab='accts';render()">Accounts</button></div>`;
}
function accts() {
  if (!ACC) { loadACC().then(render); return '<p class="mut">Loading…</p>'; }
  const A = ACC; const live = A.accounts.filter(a => a.active !== 0), arch = A.accounts.filter(a => a.active === 0);
  const card = a => `<div class="card"><div class="row" style="border:0;padding:0"><div><b style="font-size:17px">${esc(a.name)}</b> <span class="mut">${esc(a.type || 'checking')}${a.institution ? ' · ' + esc(a.institution) : ''}${a.last4 ? ' · ••' + esc(a.last4) : ''}</span></div><b>${a.balance != null ? $$(a.balance) : '—'}</b></div>
    <div style="margin:4px 0">${provPill(a.balanceProv, a.balanceDate)} <span class="mut">${a.source ? 'from ' + esc(a.source) : 'Enter it, or add a statement'} · ${a.txCount} transactions</span></div>
    ${a.statements.length ? `<div class="mut">${a.statements.slice(-4).map(s => `${esc(s.start || '?')}→${esc(s.end || '?')} ${s.reconciles === 1 ? '✓ matches' : s.reconciles === 0 ? '✕ off' : '· no balances'}`).join('<br>')}</div>` : ''}
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"><button class="ghost" onclick="acctEdit(${a.id},'name')">Rename</button><button class="ghost" onclick="acctEdit(${a.id},'balance')">Set balance</button><button class="ghost" onclick="acctEdit(${a.id},'last4')">Last 4</button><select style="width:auto" onchange="acctSet(${a.id},{type:this.value})">${A.types.map(t => `<option ${t === a.type ? 'selected' : ''}>${t}</option>`).join('')}</select>${a.type === 'debit card' ? `<select style="width:auto" aria-label="Same account as" onchange="acctSet(${a.id},{alias_of:+this.value||null})"><option value="">Its own account</option>${A.accounts.filter(x => x.id !== a.id && ['checking', 'savings'].includes(x.type)).map(x => `<option value="${x.id}" ${a.alias_of === x.id ? 'selected' : ''}>Same account as ${esc(x.name)}</option>`).join('')}</select>` : ''}${['credit card', 'loan'].includes(a.type) ? `<select style="width:auto" onchange="acctSet(${a.id},{debt_id:+this.value||null})"><option value="">Link to a debt…</option>${A.debts.map(d => `<option value="${d.id}" ${d.id === a.debt_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>` : ''}<button class="ghost" onclick="acctSet(${a.id},{active:${a.active === 0 ? 1 : 0}})">${a.active === 0 ? 'Restore' : 'Archive'}</button></div></div>`;
  return `<div class="card"><h2 style="font-size:22px">Your accounts</h2><div class="mut">Each statement belongs to one account. Money you move between your own accounts is not income or spending. Only the last 4 digits of an account are ever kept.</div></div>
  ${live.map(card).join('')}
  ${A.moved.length ? `<div class="card"><h3>Moved between your accounts</h3>${A.moved.slice(0, 12).map(m => `<div class="row"><span>${esc(m.month)} · ${esc(m.fromName)} → ${esc(m.toName)}</span><b>${$$(m.total)}</b></div>`).join('')}<div class="note">Not counted as income or spending.</div></div>` : ''}
  <div class="card"><h3>Add an account</h3><div class="g2"><input id="na_n" placeholder="Name (e.g. Chime checking)"><select id="na_t">${A.types.map(t => `<option>${t}</option>`).join('')}</select><input id="na_i" placeholder="Bank (optional)"><input id="na_l" placeholder="Last 4 (optional)" maxlength="4" inputmode="numeric"></div><button onclick="acctAdd()">Add account</button></div>
  ${live.length > 1 ? `<div class="card"><h3>Merge two accounts</h3><div class="mut">For when the same account was added twice. Everything moves into the second one.</div><div class="g2"><select id="mg_f">${live.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select><select id="mg_t">${live.map((a, i) => `<option value="${a.id}" ${i === 1 ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div><button class="ghost" onclick="acctMerge()">Merge</button></div>` : ''}
  ${(ACC.merges || []).length ? `<div class="card"><h3>Recent merges</h3><div class="mut">Undo puts the account and every transaction back exactly as it was.</div>${ACC.merges.map(m => `<div class="row"><span>${esc(m.from)} <span class="mut">${esc(m.created.slice(0, 10))}</span></span><button class="ghost" onclick="undoMerge(${m.id})">Undo</button></div>`).join('')}</div>` : ''}
  ${arch.length ? `<div class="card"><h3>Archived</h3>${arch.map(a => `<div class="row"><span>${esc(a.name)}</span><button class="ghost" onclick="acctSet(${a.id},{active:1})">Restore</button></div>`).join('')}</div>` : ''}`;
}
async function acctSet(id, b) { const r = await _api('/api/accounts/' + id, 'PUT', b); if (!r.ok) return toast(esc(r.j.error)); refresh4(); render(); }
async function acctEdit(id, f) { const a = ACC.accounts.find(x => x.id === id); const v = await vPrompt(f === 'name' ? 'Account name:' : f === 'balance' ? `Current balance of ${a.name} today ($):` : 'Last 4 digits only (leave empty to remove):', f === 'name' ? a.name : f === 'last4' ? (a.last4 || '') : ''); if (v == null) return; acctSet(id, { [f]: f === 'balance' ? +v : v.trim() }); }
async function acctAdd() { const r = await _api('/api/accounts', 'POST', { name: $('#na_n').value, type: $('#na_t').value, institution: $('#na_i').value, last4: $('#na_l').value }); if (!r.ok) return toast(esc(r.j.error)); refresh4(); render(); }
async function acctMerge() { const f = +$('#mg_f').value, t = +$('#mg_t').value; if (f === t) return toast('Pick two different accounts.'); const pv = await _api('/api/accounts/merge', 'POST', { from: f, to: t, preview: true }); if (!pv.ok) return toast(esc(pv.j.error)); if (!await vConfirm(`Move ${pv.j.moving + pv.j.identical} transactions from ${acctName(f)} into ${acctName(t)} and remove ${acctName(f)}? You can undo this.`)) return; let dedupe = false; if (pv.j.identical) dedupe = await vConfirm(`${pv.j.identical} transactions look identical in both accounts (same date, description and amount).\n\nAre they the same transaction imported twice, or real separate purchases?`, { ok: 'Same: keep one', cancel: 'Separate: keep both' }); const r = await _api('/api/accounts/merge', 'POST', { from: f, to: t, dedupe }); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; refresh4(); render(); toast(`Moved ${r.j.moved} transactions${r.j.removedDuplicates ? `, removed ${r.j.removedDuplicates} duplicates` : ''}. Undo is on the Accounts screen.`); }
async function undoMerge(id) { if (!await vConfirm('Put the merged account back exactly as it was?')) return; const r = await _api('/api/accounts/merge/undo', 'POST', { id }); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; refresh4(); render(); toast('Merge undone.'); }

/* ---------------- Add a month: several files, one account each ---------------- */
addmonth = function () {
  if (!AM4) AM4 = { step: 'pick', files: [] };
  if (!ACC) loadACC();
  if (AM4.step === 'pick') return `<div class="card"><h2 style="font-size:22px">Add a month</h2><div class="mut">Pick statements from <b>any bank or card</b> - you can choose several at once (for example both accounts' statements for the same month). Each file gets its own account and its own check. Nothing is saved until you say so.</div>
    <div class="q" style="text-align:center;padding:22px"><input type="file" id="amf" multiple accept=".pdf,.csv,.txt,.tsv,image/*" style="display:none" onchange="am4Files(this.files)"><button onclick="$('#amf').click()" style="font-size:16px;padding:14px 22px">Choose statement(s)</button><div class="mut" style="margin-top:8px">PDF statement · CSV download · screenshot · text file</div></div>
    <details><summary class="mut" style="cursor:pointer">…or paste a statement's text</summary><textarea id="amp" rows="6" placeholder="Paste the statement or CSV text here"></textarea><button class="ghost" onclick="am4Paste()">Read it</button></details><div class="note">${esc(AM4.err || '')}</div></div>`;
  if (AM4.step === 'reading') return `<div class="card" style="text-align:center;padding:40px">${GM ? av(GM.me.avatar, 90, 'calm') : ''}<p>Reading ${esc(AM4.status || 'your statements')}…</p></div>`;
  if (AM4.step === 'done') { const d = AM4.done; return `<div class="card" style="text-align:center">${GM ? av(GM.me.avatar, 110, 'party') : ''}<h2>Added ${d.added} transaction${d.added === 1 ? '' : 's'}</h2><div class="mut">${d.lines.map(esc).join('<br>')}</div>${d.questions ? `<div class="q" style="margin-top:10px"><b>${d.questions} quick question${d.questions === 1 ? '' : 's'}</b> about what I found (transfers, which account pays what).</div><button onclick="QS=null;tab='questions';render()">Answer them</button>` : ''}
    <div class="g2" style="margin-top:12px"><button class="ghost" onclick="tab='accts';render()">Accounts</button><button class="ghost" onclick="tab='spend';render()">Budget & trends</button></div><button class="ghost" style="margin-top:8px" onclick="AM4=null;render()">Add more</button></div>`; }
  return AM4.files.map((f, k) => am4Block(f, k)).join('') + `<div class="card"><div class="g2"><button onclick="am4Commit()" ${AM4.files.some(f => f.p && f.p.kind === 'transactions') ? '' : 'disabled'}>Save all</button><button class="ghost" onclick="AM4=null;render()">Cancel</button></div><div class="note">Each file is saved into the account you chose for it. Files without an account can't be saved yet.</div></div>`;
};
function am4Block(f, k) {
  if (f.error) return `<div class="card"><b>${esc(f.name)}</b><div class="neg">${esc(f.error)}</div></div>`;
  const p = f.p; const dt = p.docType && p.docType.type !== 'unknown' ? `<span class="pill">${esc(p.docType.label)}</span>` : '';
  if (p.kind !== 'transactions') return `<div class="card"><b>${esc(f.name)}</b> ${dt}<div class="mut">${p.kind === 'extraction' ? 'This is a card statement or paystub - review its numbers under Me → Add statements.' : p.kind === 'stored' ? `Recognized as a ${esc(p.docType.label.toLowerCase())}. Reading this kind of document arrives in Phase ${p.readerPhase}; until then type its key numbers on Plan. Nothing was guessed.` : 'I could not tell what this is and found no transactions. Nothing was guessed.'}</div></div>`;
  const ac = p.account; const recon = p.reconciles === true ? `<span class="pill verified">✓ matches the statement's balances to the penny</span>` : p.reconciles === false ? `<span class="pill missing">doesn't match the statement's balances (off by ${$$((p.ending || 0) - (p.computedEnding || 0))})</span>` : `<span class="pill estimated">no balances to check against</span>`;
  const inc = f.rows.filter(r => r.include); const cats = [...new Set([...(p.categories || []), ...f.rows.map(r => r.category)])].sort();
  const sel = f.acct; const needs = !sel || (sel === 'new' && !(f.newName || '').trim());
  return `<div class="card"><h3 style="font-size:17px">${esc(f.name)}</h3><div class="mut">${p.bank ? esc(p.bank) + ' · ' : ''}${p.period && p.period.start ? esc(p.period.start) + ' to ' + esc(p.period.end) + ' · ' : ''}${p.format === 'csv' ? 'CSV' : p.format === 'chime' ? 'Chime statement' : 'statement'}</div><div style="margin:6px 0">${recon}</div>${(p.warnings || []).map(w => `<div class="mut">${esc(w)}</div>`).join('')}
  <div class="q" style="${needs ? 'border:2px solid var(--warn)' : ''}"><b>Account</b> <span class="mut">${esc(ac.match.reason)}</span><select onchange="am4Acct(${k},this.value)"><option value="">Choose…</option>${ac.accounts.map(a => `<option value="${a.id}" ${String(sel) === String(a.id) ? 'selected' : ''}>${esc(a.name)}${a.last4 ? ' ••' + esc(a.last4) : ''}</option>`).join('')}<option value="new" ${sel === 'new' ? 'selected' : ''}>+ It's a new account</option></select>
  ${sel === 'new' ? `<div class="g2"><input placeholder="Name (e.g. Credit union checking)" value="${esc(f.newName || '')}" oninput="AM4.files[${k}].newName=this.value"><select onchange="AM4.files[${k}].newType=this.value">${ac.types.map(t => `<option ${t === (f.newType || ac.detection.type || 'checking') ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div class="mut">${ac.detection.institution ? 'Bank: ' + esc(ac.detection.institution) + ' · ' : ''}${ac.detection.last4 ? 'ending ' + esc(ac.detection.last4) : ''}</div>` : ''}${needs ? '<div class="neg" style="font-size:13px">Choose the account before saving.</div>' : ''}</div>
  ${p.duplicatesChecked ? '' : '<div class="mut">Duplicates are checked once you choose the account.</div>'}
  <details ${f.rows.length <= 12 ? 'open' : ''}><summary style="cursor:pointer"><b>${inc.length} of ${f.rows.length} selected</b> · ${f.rows.filter(r => r.duplicate).length} already added · ${f.rows.filter(r => r.xfer).length} marked transfer</summary>
  <div class="mut">Tap ⇄ to mark money moved between your own accounts. Tap an amount to flip in/out.</div><div style="max-height:55vh;overflow:auto">${f.rows.map((r, i) => `<div class="row" style="align-items:flex-start;${r.include ? '' : 'opacity:.45'}"><input type="checkbox" style="width:auto;margin-top:6px" ${r.include ? 'checked' : ''} onchange="AM4.files[${k}].rows[${i}].include=this.checked;render()"><div style="flex:1;min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.description)}</div><div class="mut">${r.date}${r.duplicate ? ' · <b>already added</b>' : ''}${r.xferHint ? ' · ' + esc(r.xferHint) : ''}</div>
    <select style="font-size:12px;padding:3px;width:auto;max-width:150px" onchange="AM4.files[${k}].rows[${i}].category=this.value">${cats.map(c => `<option ${c === r.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select> <a class="chip" style="${r.xfer ? 'background:var(--ink);color:#0b0b0b' : ''}" onclick="AM4.files[${k}].rows[${i}].xfer=!AM4.files[${k}].rows[${i}].xfer;render()">⇄ ${r.xfer ? 'transfer' : 'transfer?'}</a></div><b style="cursor:pointer;white-space:nowrap" class="${r.amount >= 0 ? 'pos' : ''}" onclick="AM4.files[${k}].rows[${i}].amount=-AM4.files[${k}].rows[${i}].amount;render()">${$$(r.amount)}</b></div>`).join('')}</div></details></div>`;
}
async function am4Read(name, body) { const r = await _api('/api/import/preview', 'POST', body); if (!r.ok) return { name, error: r.j.error }; const p = r.j; if (p.kind !== 'transactions') return { name, body, p }; return { name, body, p, acct: p.account.chosen || null, rows: p.transactions.map(t => ({ ...t, include: !t.duplicate })) }; }
async function am4Files(list) {
  const files = [...list]; if (!files.length) return; AM4 = { step: 'reading', files: [], status: files.length + ' file(s)' }; render();
  for (const f of files) { try { AM4.status = f.name; render(); let text = null; if (/^image\//.test(f.type) || (/\.pdf$/i.test(f.name) && window.VaultPDF) || /\.(csv|txt|tsv)$/i.test(f.name) || /^text\//.test(f.type)) text = await fileText(f);
    const body = { name: f.name, mime: f.type }; if (text) body.text = text; else body.data = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result.split(',')[1]); x.readAsDataURL(f); }); AM4.files.push(await am4Read(f.name, body)); } catch (e) { AM4.files.push({ name: f.name, error: 'Could not read this file: ' + e.message }); } }
  am4Conflicts(); AM4.step = 'review'; render();
}
// Two files that say different things about themselves must not land in the same account.
function am4Conflicts() {
  const fs = AM4.files.filter(f => f.p && f.p.kind === 'transactions');
  for (let i = 0; i < fs.length; i++) for (let j = 0; j < i; j++) { const a = fs[j], b = fs[i]; if (!b.acct || a.acct !== b.acct) continue; const da = a.p.account.detection, db = b.p.account.detection;
    if ((da.last4 && db.last4 && da.last4 !== db.last4) || (da.institution && db.institution && da.institution !== db.institution)) { b.acct = null; b.p.account.match = { ...b.p.account.match, reason: `this looks like a different account than ${a.name} (${[db.institution, db.last4 && 'ending ' + db.last4].filter(Boolean).join(', ')}) - which account is it?` }; } }
}
async function am4Paste() { const t = $('#amp').value; if (!t.trim()) return; AM4 = { step: 'reading', files: [], status: 'pasted text' }; render(); AM4.files.push(await am4Read('pasted statement', { name: 'pasted-statement.txt', text: t })); AM4.step = 'review'; render(); }
async function am4Acct(k, v) { const f = AM4.files[k]; f.acct = v === 'new' ? 'new' : v ? +v : null; if (f.acct && f.acct !== 'new') { const keep = f.rows; const fresh = await am4Read(f.name, { ...f.body, accountId: f.acct }); fresh.acct = f.acct; fresh.rows = fresh.rows.map((r, i) => ({ ...r, category: keep[i] ? keep[i].category : r.category, xfer: keep[i] ? keep[i].xfer : r.xfer })); AM4.files[k] = fresh; } render(); }
async function am4Commit() {
  const ready = AM4.files.filter(f => f.p && f.p.kind === 'transactions'); if (ready.some(f => !f.acct || (f.acct === 'new' && !(f.newName || '').trim()))) return toast('Choose an account for every file first.');
  let added = 0; const lines = [];
  for (const f of ready) { const pick = f.rows.filter(r => r.include); if (!pick.length) { lines.push(`${f.name}: nothing selected`); continue; }
    const det = f.p.account.detection; const body = { name: f.name, text: f.body.text || f.p.text, transactions: pick.map(r => ({ date: r.date, description: r.description, amount: r.amount, type: r.type, category: r.category, detail: r.detail, xfer: r.xfer })), csvMap: f.body.csvMap };
    if (f.acct === 'new') body.newAccount = { name: f.newName, type: f.newType || det.type || 'checking', institution: det.institution, last4: det.last4 }; else body.accountId = f.acct;
    const r = await api('/api/import/commit', 'POST', body); if (!r.ok) { lines.push(`${f.name}: ${r.j.error}`); continue; } added += r.j.added; S = r.j.state; lines.push(`${f.name} → ${r.j.added} new${r.j.skipped ? `, ${r.j.skipped} already there` : ''}`); }
  refresh4(); const q = await loadQS(); AM4 = { step: 'done', done: { added, lines, questions: (q || []).length } }; render(); confetti(1400);
};

/* ---------------- transactions: account filter, tags, transfer marker ---------------- */
loadTx = async function () {
  const el = $('#txs'); if (!el) return; if (!ACC) await loadACC(); const r = await _api('/api/transactions' + (TXF ? '?account=' + TXF : '')); const c = await _api('/api/categories'); const all = c.ok ? c.j.all : []; const multi = ACC && ACC.accounts.length > 1;
  el.innerHTML = (multi ? `<select style="margin-bottom:8px" onchange="TXF=this.value;loadTx()"><option value="">All accounts</option>${ACC.accounts.map(a => `<option value="${a.id}" ${String(a.id) === TXF ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : '') +
    (r.j.slice(0, 120).map(t => { const xf = ['auto', 'yes', 'mark'].includes(t.xfer); return `<div class="row" style="${xf ? 'background:var(--soft);border-radius:10px;padding-left:6px' : ''}"><div style="min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px">${esc(t.description)}</div><div class="mut">${t.date}${multi ? ' · ' + esc(acctName(t.account_id)) : ''}${xf ? ' · ⇄ moved between your accounts' : ''}${t.debt_id ? ' · debt payment' : ''}</div></div><div style="text-align:right"><b class="${t.amount < 0 ? '' : 'pos'}">${$$(t.amount)}</b><br>${xf ? `<a class="chip" onclick="flipX(${t.id},false)">Not a transfer</a>` : `<select style="width:140px;font-size:12px;padding:3px" onchange="recat(${t.id},this.value,this)">${[...new Set([...all, t.category])].map(x => `<option ${x === t.category ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="__new">+ New category…</option></select>${multi ? `<br><a class="chip" style="font-size:11px" onclick="flipX(${t.id},true)">⇄ transfer?</a>` : ''}`}</div></div>`; }).join('') || 'No transactions yet.');
};
async function flipX(id, v) { const r = await api('/api/transactions/xfer', 'POST', { id, value: v }); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; refresh4(); toast(v ? 'Marked as money moved between your accounts.' : 'Counted as normal income/spending again.'); loadTx(); }

/* ---------------- payday: per-account moves; deposit account + splits in Pay setup ---------------- */
const _paydayV4 = payday;
payday = function () {
  let h = _paydayV4(); if (!PD || !S) return h;
  const accts = PD.accounts || []; const dep = PD.depositAccountId;
  if (accts.length > 1) {
    let splits = []; try { splits = JSON.parse((S.profile.pay_splits || {}).value || '[]'); } catch {}
    const setup = `<div class="q" style="margin-top:10px"><b>Accounts</b><div class="mut">Where your paycheck lands, and any amount you always move after payday.</div><label><span class="mut">Paycheck lands in</span><select id="dp_acc">${accts.map(a => `<option value="${a.id}" ${a.id === dep ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>${accts.filter(a => a.id !== dep).map(a => `<label><span class="mut">Always move to ${esc(a.name)} after payday ($, optional)</span><input class="sp_amt" data-to="${a.id}" type="number" step="0.01" value="${esc((splits.find(x => +x.to === a.id) || {}).amount || '')}"></label>`).join('')}</div>`;
    h = h.replace('<button class="ghost" onclick="savePay()">Save pay setup</button>', setup + '<button class="ghost" onclick="savePay()">Save pay setup</button>');
    const pl = (PD.plans || []).find(x => x.payDate === sel); const ba = pl && pl.byAccount;
    if (ba) h += `<div class="card"><h3>By account · ${esc(pl.payDate)} paycheck</h3><div class="mut">The Vault never moves money - these are steps to do in your banking app.</div>
      ${ba.text.length ? ba.text.map(t => `<div class="q ${/short/.test(t) ? 'neg' : ''}">→ ${esc(t)}</div>`).join('') : '<div class="q">No moves needed - each account can cover its own bills.</div>'}
      ${ba.accounts.map(a => `<div style="margin-top:10px"><div class="row" style="border:0;padding:0"><b>${esc(a.name)}</b><span class="mut">starts ${$$(a.start)} ${provPill(a.startProv, a.startDate)}</span></div>${a.income ? `<div class="row"><span>Paycheck</span><b class="pos">+${$$(a.income)}</b></div>` : ''}${a.moveIn ? `<div class="row"><span>Move in</span><b class="pos">+${$$(a.moveIn)}</b></div>` : ''}${a.moveOut ? `<div class="row"><span>Move out</span><b>-${$$(a.moveOut)}</b></div>` : ''}${a.lines.map(l => `<div class="row"><span>${esc(l.name)}${l.due ? ` <span class="mut">due ${esc(l.due.slice(5))}</span>` : ''}${l.assumed ? ' <span class="pill estimated">account not set</span>' : ''}</span><span>-${$$(l.amount)}</span></div>`).join('')}<div class="row"><span><b>Left in ${esc(a.name)}</b></span><b class="${a.end < 0 ? 'neg' : ''}">${$$(a.end)}</b></div></div>`).join('')}
      <div class="row" style="margin-top:8px"><span><b>All accounts</b></span><span>start ${$$(ba.combined.start)} + pay ${$$(ba.combined.income)} − planned ${$$(ba.combined.obligations)} = <b>${$$(ba.combined.end)}</b></span></div>
      ${ba.unassigned.length ? `<div class="note">Not assigned to an account yet (I assumed your deposit account): ${ba.unassigned.map(esc).join(', ')}. Set them on Plan → Which account pays.</div>` : ''}</div>`;
  }
  h += approvalCard();
  return h;
};
// Approve a paycheck plan, then mark each item paid / partly paid / missed. The Vault never moves money.
function approvalCard() {
  const pl = (PD && PD.plans || []).find(x => x.payDate === sel); if (!pl) return '';
  const ap = pl.approval || { status: 'proposed' }; const chip = st => ({ approved: 'to do', paid: 'paid', partial: 'part paid', missed: 'missed', superseded: 'replaced' }[st] || st);
  if (ap.status !== 'approved') return `<div class="card"><h3>Approve this plan</h3><div class="mut">Approving saves this paycheck's plan as your plan. You then tick off each item as you pay it - anything missed or only partly paid is carried to your next paycheck.</div><button style="margin-top:10px" onclick="approvePlan('${pl.payDate}')">Approve this plan</button></div>`;
  return `<div class="card"><h3>Your approved plan · version ${ap.version}</h3><div class="mut">Approved ${esc(String(ap.approvedAt).slice(0, 10))}. Mark each item when it happens - a reminder is never proof it was paid.</div>
    ${ap.changedSince ? `<div class="q" style="margin-top:8px">Your numbers changed since you approved this. The plan above is a new proposal. <button class="ghost" style="margin-top:8px" onclick="approvePlan('${pl.payDate}')">Approve the new version</button></div>` : ''}
    ${ap.actions.map(x => `<div class="row" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>${esc(x.name)}</b><div class="mut">${$$(x.amount)}${x.due ? ' · due ' + esc(x.due) : ''}${x.paid > 0 && x.status !== 'paid' ? ' · paid ' + $$(x.paid) : ''}${x.note ? ' · ' + esc(x.note) : ''}</div></div>
      <div style="text-align:right"><span class="pill">${chip(x.status)}</span>${['approved', 'partial', 'missed'].includes(x.status) ? `<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;justify-content:flex-end"><button class="ghost" style="padding:6px 10px" onclick="markAction(${x.id},'paid')">Paid</button><button class="ghost" style="padding:6px 10px" onclick="markAction(${x.id},'partial')">Part</button>${x.status !== 'missed' ? `<button class="ghost" style="padding:6px 10px" onclick="markAction(${x.id},'missed')">Missed</button>` : ''}</div>` : ''}</div></div>`).join('')}</div>`;
}
async function approvePlan(date) { const r = await _api('/api/payday/approve', 'POST', { date }); if (!r.ok) return toast(esc(r.j.error)); PD = null; toast(`Plan approved (version ${r.j.version}).`); render(); }
async function markAction(id, status) {
  let amount = null; if (status === 'partial') { const v = await vPrompt('How much did you pay?'); if (v == null || v === '') return; amount = +v; }
  const r = await _api('/api/payday/action', 'POST', { id, status, amount }); if (!r.ok) return toast(esc(r.j.error)); PD = null;
  toast(status === 'missed' ? 'Marked missed - it moves to your next paycheck.' : r.j.debt ? `Saved. ${r.j.debt.name}: ${$$(r.j.debt.to)} (estimate).` : r.j.status === 'paid' ? 'Marked paid.' : 'Part payment saved - the rest carries forward once it is past due.'); render();
}
const _savePayV4 = savePay;
savePay = async function () { const d = $('#dp_acc'); if (d) { await _api('/api/profile', 'POST', { key: 'deposit_account_id', value: d.value, provenance: 'verified', source: 'payday setup' }); const sp = [...document.querySelectorAll('.sp_amt')].filter(i => +i.value > 0).map(i => ({ to: +i.dataset.to, amount: +i.value })); await _api('/api/profile', 'POST', { key: 'pay_splits', value: JSON.stringify(sp), provenance: 'verified', source: 'payday setup' }); } return _savePayV4(); };

/* ---------------- plan: which account pays each bill / debt ---------------- */
const _planV4 = planX;
planX = function () {
  let h = _planV4(); if (!ACC) { loadACC().then(() => { if (tab === 'plan') render(); }); return h; }
  const cash = ACC.accounts.filter(a => a.cash && a.active !== 0); if (cash.length < 2) return h;
  const opt = (cur) => `<option value="">Not set</option>${cash.map(a => `<option value="${a.id}" ${a.id === cur ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}`;
  return h + `<div class="card"><h3>Which account pays</h3><div class="mut">So payday can make sure the right account has the money first. Unsure? Check Questions - I suggest an account from your history.</div>
    ${S.bills.map(b => `<div class="row"><span>${esc(b.name)} <span class="mut">${$$(b.amount)}</span></span><select style="width:auto" onchange="payFrom('bills',${b.id},this.value)">${opt(b.paid_from_account_id)}</select></div>`).join('')}
    ${S.debts.map(d => `<div class="row"><span>${esc(d.name)} <span class="mut">minimum</span></span><select style="width:auto" onchange="payFrom('debts',${d.id},this.value)">${opt(d.paid_from_account_id)}</select></div>`).join('')}</div>`;
};
async function payFrom(t, id, v) { const r = await api(`/api/${t}/${id}`, 'PUT', { paid_from_account_id: v ? +v : null }); S = r.j; refresh4(); toast('Saved.'); }

/* ---------------- Home + menu ---------------- */
const _amcV4 = addMonthCard; addMonthCard = function () { return _amcV4().replace(/AM=null/g, 'AM4=null'); };
const _docsV4 = docsX; docsX = function () { return _docsV4().replace(/AM=null/g, 'AM4=null'); };
window.homeV3 = function () { return questionsCard() + moneyByAccount() + homeX(); };
const _moreMenuV4 = moreMenu;
moreMenu = function () { const h = _moreMenuV4(); const n = QS ? QS.length : 0; return h.replace('<div class="card more">', `<div class="card more"><a onclick="tab='accts';render()"><span>Accounts<div class="mut" style="font-weight:400">Your checking, savings, cards - and money moved between them</div></span><span>›</span></a><a onclick="tab='questions';render()"><span>Questions${n ? ` <span class="pill missing">${n}</span>` : ''}<div class="mut" style="font-weight:400">Things I'd rather ask than guess</div></span><span>›</span></a>`); };
SUB2.push('accts', 'questions');
window.SCREENS3 = { ...(window.SCREENS3 || {}), addmonth, accts, questions };
render();
