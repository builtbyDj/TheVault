/* Re-engineering Phase 2 (RE-14..RE-18): the money picture and the one confirmation pass for what the statements show -
   regular payments that are not in the plan yet, and accounts that appear only in transfer descriptions. Nothing is added
   until the person confirms. Black and white, labelled inputs, no emojis. Loaded after vault-re.js. */
var PIC = null, OBOV = {};
function picLoad() { _api('/api/picture').then(r => { PIC = r.ok ? r.j : { error: (r.j && r.j.error) || 'failed' }; render(); }); }
function picLeft(M) { if (M.held) return 'held'; if (M.monthly == null) return 'unknown'; if (M.low != null && M.high != null && M.low !== M.high) return `${reMoney(M.low)} to ${reMoney(M.high)}`; return reMoney(M.monthly); }
function obligations() {
  if (!PIC) { picLoad(); return '<p class="mut">Building your picture…</p>'; }
  if (PIC.error) return `<div class="card"><div class="mut">${esc(PIC.error)}</div></div>`;
  const P = PIC, I = P.income, O = P.obligations, M = P.margin; const cash = P.accounts.filter(a => ['checking', 'savings', 'wallet', 'cash'].includes(a.type));
  const pos = `<div class="card" id="picture"><h2 style="font-size:22px">Your money picture</h2><div class="mut">Rebuilt from your statements and what you confirmed, every time you open it. Months covered: ${P.monthsCovered.length ? P.monthsCovered.map(esc).join(', ') : 'none yet'}.</div>
    ${cash.map(a => `<div class="row"><span>${esc(a.name)} <span class="mut" style="font-size:12px">${esc(a.type)}${a.balanceDate ? ', as of ' + esc(a.balanceDate) : ''}</span></span><b>${a.balance == null ? 'unknown' : reMoney(a.balance)}</b></div>`).join('')}
    <div class="row"><span>Take-home a month<div class="mut" style="font-size:12px">${esc(I.basis || I.source)}</div></span><b>${reMoney(I.monthly)}</b></div>
    ${I.nextPayday ? `<div class="row"><span>Next payday<div class="mut" style="font-size:12px">from when your pay has been landing${I.weekday ? ' (' + esc(I.weekday) + 's)' : ''}</div></span><b>${esc(I.nextPayday)}</b></div>` : ''}
    <div class="row"><span>Bills and minimums a month</span><b>${O.monthly == null ? 'unknown' : reMoney(O.monthly)}</b></div>
    <div class="row"><span>Day-to-day spending a month<div class="mut" style="font-size:12px">${esc(P.spending.basis)}</div></span><b>${reMoney(P.spending.flexibleMonthly)}</b></div>
    <div class="row"><span><b>Left each month</b><div class="mut" style="font-size:12px">${esc(M.basis)}</div></span><b id="picleft">${picLeft(M)}</b></div>
    ${M.held ? `<div class="q">Held until this is answered: ${P.integrity.issues.filter(i => i.level !== 'info').map(i => esc(i.text)).join(' ')}</div>` : ''}</div>`;
  const props = O.proposals.length ? `<div class="card" id="oblreview"><h3>Regular payments your statements show</h3><div class="mut">These repeat every month but are not in your plan yet. Nothing is added until you confirm. Untick anything that is not a regular obligation.</div>
    ${O.proposals.map(p => { const k = esc(p.key); const o = OBOV[p.key] || {}; const on = o.on !== false; return `<div class="q" style="margin-top:8px"><label style="display:block"><input type="checkbox" style="width:auto" ${on ? 'checked' : ''} onchange="(OBOV['${k}']=OBOV['${k}']||{}).on=this.checked"> <b>${esc(p.name)}</b> ${p.kind === 'loan' ? '<span class="pill">loan payment</span>' : ''}${p.frequency && p.frequency !== 'monthly' ? ` <span class="pill">${esc({ quarterly: 'every 3 months', semiannual: 'every 6 months', yearly: 'once a year' }[p.frequency] || p.frequency)}</span>` : ''}</label>
      <div class="mut" style="font-size:12px">${esc(p.why)}${p.note ? '. ' + esc(p.note) : ''}</div>
      <div class="g2"><div><label class="mut" for="ob_a_${k}">Amount${p.amountBand === 'varies' ? ' (average)' : ''}</label><input id="ob_a_${k}" type="number" step="0.01" value="${o.amount ?? p.amount}" onchange="(OBOV['${k}']=OBOV['${k}']||{}).amount=this.value"></div>
      <div><label class="mut" for="ob_d_${k}">Due day</label><input id="ob_d_${k}" type="number" min="1" max="31" value="${o.dueDay ?? p.dueDay}" onchange="(OBOV['${k}']=OBOV['${k}']||{}).dueDay=this.value"></div></div>
      ${p.kind === 'loan' ? '' : `<div class="g2"><div><label class="mut" for="ob_f_${k}">How often</label><select id="ob_f_${k}" onchange="(OBOV['${k}']=OBOV['${k}']||{}).frequency=this.value;render()">${[['monthly', 'Every month'], ['quarterly', 'Every 3 months'], ['semiannual', 'Every 6 months'], ['yearly', 'Once a year']].map(([v, l]) => `<option value="${v}" ${(o.frequency || p.frequency || 'monthly') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${(o.frequency || p.frequency || 'monthly') === 'monthly' ? '' : `<div><label class="mut" for="ob_m_${k}">Next due month</label><select id="ob_m_${k}" onchange="(OBOV['${k}']=OBOV['${k}']||{}).dueMonth=this.value">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((mn, i) => `<option value="${i + 1}" ${Number(o.dueMonth ?? p.dueMonth) === i + 1 ? 'selected' : ''}>${mn}</option>`).join('')}</select></div>`}</div>`}</div>`; }).join('')}
    <button style="margin-top:8px" onclick="obConfirm()">Confirm these</button></div>`
    : `<div class="card"><h3>Regular payments</h3><div class="mut">${O.state === 'on file' ? 'Your bills are on file. Nothing new in your statements.' : O.state === 'you confirmed none' ? 'You confirmed you have no recurring bills.' : 'No bills on file yet, and none found in your statements.'}</div></div>`;
  const ment = P.transfers.mentioned.length ? `<div class="card" id="mentioned"><h3>Accounts that appear only in your transfers</h3>${P.transfers.mentioned.map(m => `<div class="q" style="margin-top:6px">${esc(m.note)}<div><a class="chip" onclick="obAddMentioned('${esc(m.key)}')">This is mine - add it</a></div></div>`).join('')}</div>` : '';
  const qs = P.questions.filter(q => !/^obl:|^mentioned:/.test(q.id));
  const qcard = qs.length ? `<div class="card"><h3>Still to answer</h3>${qs.map(q => `<div class="q" style="margin-top:6px">${esc(q.text)}</div>`).join('')}</div>` : '';
  return pos + props + ment + qcard;
}
async function obConfirm() {
  const confirm = [], dismiss = [];
  for (const p of PIC.obligations.proposals) { const o = OBOV[p.key] || {}; if (o.on === false) dismiss.push(p.key); else confirm.push({ key: p.key, amount: o.amount != null ? Number(o.amount) : undefined, dueDay: o.dueDay != null ? Number(o.dueDay) : undefined, frequency: o.frequency || undefined, dueMonth: o.dueMonth != null ? Number(o.dueMonth) : undefined }); }
  const r = await api('/api/obligations/confirm', 'POST', { confirm, dismiss }); if (!r.ok) return toast(esc(r.j.error));
  OBOV = {}; PIC = null; IG = null; if (typeof PD !== 'undefined') PD = null; toast(`${confirm.length} added to your plan${dismiss.length ? `, ${dismiss.length} set aside` : ''}.`); render();
}
async function obAddMentioned(key) {
  if (!confirm('Add this account as yours? Its transfers then count as moving your own money. Its balance stays unknown until you enter it.')) return;
  const r = await api('/api/reconcile/mentioned', 'POST', { key, confirm: true }); if (!r.ok) return toast(esc(r.j.error));
  PIC = null; if (typeof ACC !== 'undefined') ACC = null; toast('Added: ' + esc(r.j.name)); render();
}
{ const s3 = window.SCREENS3 || {}; window.SCREENS3 = { ...s3, obligations }; }
SUB2.push('obligations');
/* after an upload is filed, the report links to the rebuilt picture */
{ const _rep2 = reUploadReport; reUploadReport = function () { const h = _rep2(); if (!h || !UPR || (!UPR.results && UPR.pending.length)) return h; PIC = null; return h + `<div class="card"><a class="chip" id="topicture" onclick="tab='obligations';PIC=null;render()">See your money picture and confirm what your statements show</a></div>`; }; }
/* INV-1 (re-engineering Phase 3): documents whose values were read (card terms, paystubs, loans) are reviewed one after another.
   In the original upload screen each new proposal replaced the last and the per-file messages vanished, so files disappeared. */
function exNext() { EXQ.shift(); EX = EXQ[0] || null; render(); }
{ const _exCard = exCard; exCard = function () { const h = _exCard(); if (!h || !EXQ.length) return h; const k = EXQ.indexOf(EX); const head = `<div class="mut" id="exqueue" style="margin:0 0 6px">Document ${k < 0 ? 1 : k + 1} of ${EXQ.length}${EX && EX._file ? ': ' + esc(EX._file) : ''}</div>`;
  return h.replace('onclick="EX=null;render()"', 'onclick="exNext()"').replace(/(<div class="card"[^>]*>)/, '$1' + head); }; }
{ const _applyEx = applyEx; applyEx = async function () { const rest = EXQ.slice(EXQ.indexOf(EX) + 1); await _applyEx(); if (!EX && rest.length) { EXQ = rest; EX = rest[0]; tab = 'docs'; render(); } else if (!EX) EXQ = []; }; }
/* ---------- the first look (Phase 3, F-36): seven steps from documents to a plan ---------- */
var JNY = null;
function jnyLoad() { _api('/api/journey').then(r => { JNY = r.ok ? r.j : { error: (r.j && r.j.error) || 'failed' }; render(); }); }
function journey() {
  if (!JNY) { jnyLoad(); return '<p class="mut">Looking at your records…</p>'; } if (JNY.error) return `<div class="card"><div class="mut">${esc(JNY.error)}</div></div>`;
  const J = JNY; const stepRow = (s, i) => `<div class="row" style="align-items:flex-start"><span style="flex:1"><b>${i + 1}. ${esc(s.label)}</b> ${s.done ? '<span class="pill">done</span>' : s.key === J.next ? '<span class="pill">next</span>' : ''}<div class="mut" style="font-size:12px">${esc(s.detail)}</div></span>${s.key === 'priorities' ? '' : `<a class="chip" onclick="jnyGo('${esc(s.go)}')">${s.done ? 'View' : 'Go'}</a>`}</div>`;
  const pri = J.priorities.length ? `<div class="card" id="jpri"><h3>What needs attention first</h3>${J.priorities.map((p, i) => `<div class="q" style="margin-top:6px"><b>${i + 1}. ${esc(p.title)}</b><div class="mut" style="font-size:12px">${esc(p.why)}</div><a class="chip" onclick="jnyGo('${esc(p.go)}')">Go</a></div>`).join('')}</div>` : '';
  const seen = J.patterns.filter(b => b.status === 'seen'); const pat = J.monthsCovered.length ? `<div class="card" id="jpat"><h3>Patterns in your money</h3>${seen.length ? seen.map(b => `<div class="q" style="margin-top:6px"><b>${esc(b.label)}</b><div style="font-size:13px">${esc(b.text)}</div><div class="mut" style="font-size:12px">${esc(b.note || '')}</div></div>`).join('') : '<div class="mut">No overdraft use, short-term borrowing or savings round trips in your statements.</div>'}<a class="chip" onclick="jnyGo('dna')">Your Financial DNA</a></div>` : '';
  return `<div class="card" id="journey"><h2 style="font-size:22px">Your first look</h2><div class="mut">${esc(J.note)} ${J.doneCount} of ${J.steps.length} steps done.</div>${J.steps.map(stepRow).join('')}</div>` + pri + pat;
}
function jnyGo(t) { JNY = null; if (typeof PIC !== 'undefined') PIC = null; if (t === 'payday' && typeof PD !== 'undefined') PD = null; tab = t; render(); }
{ const s3 = window.SCREENS3 || {}; window.SCREENS3 = { ...s3, journey }; }
SUB2.push('journey');
/* Start opens the first look (all documents at once, then the picture), not the one-month flow; Home shows the next step until it is done */
startAssess = async function () { await api('/api/onboarding', 'POST', { status: 'started' }); JNY = null; tab = 'journey'; render(); };
{ const _sc = startCard; startCard = function () { const h = _sc(); if (!JNY) { if (tab === 'home') _api('/api/journey').then(r => { if (r.ok) { JNY = r.j; if (tab === 'home') render(); } }); return h; }
  if (!JNY.next || JNY.error || JNY.doneCount === 0) return h; const st = JNY.steps.find(s => s.key === JNY.next);
  return `<div class="card" id="jhome"><div class="row" style="border:0;padding:0"><h3>Your first look: ${JNY.doneCount} of ${JNY.steps.length} done</h3><a class="chip" onclick="jnyGo('journey')">Continue ›</a></div><div class="mut">Next: ${esc(st.label)}. ${esc(st.detail)}</div></div>` + h; }; }
/* after documents are filed, the upload report offers the first look */
{ const _rep3 = reUploadReport; reUploadReport = function () { const h = _rep3(); if (!h || !UPR || (!UPR.results && UPR.pending.length)) return h; JNY = null; return h + `<div class="card"><a class="chip" id="tojourney" onclick="jnyGo('journey')">Continue your first look</a></div>`; }; }
/* Home: the start card (no data yet) or "continue your first look" (until its steps are done), above the rest */
{ const _homePIC = window.homeV3; if (_homePIC) window.homeV3 = function () { const h = _homePIC(); let c = ''; try { c = startCard(); } catch (e) { c = ''; } if (!c) return h; const at = h.indexOf('<div class="card"'); return at < 0 ? c + h : h.slice(0, at) + c + h.slice(at); }; }
