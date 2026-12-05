/* Phase 5 screens: the one coach (answers show where each number came from, the six perspectives for big-picture
   questions, follow-up questions, and "save to memory" proposals), Financial Memory, and AI and data consent. The
   Council asks the same coach; while AI is off it shows the calculators' perspectives. */
var MEMV = null, CONS = null, DISC = null;
const p5reset = () => { MEMV = CONS = null; };
const _apiP5 = api; api = async function (p, m = 'GET', b) { const r = await _apiP5(p, m, b); if (m !== 'GET' && r.ok && !/^\/api\/(coach2|x\/coach)/.test(p)) p5reset(); return r; };
const p5pill = t => `<span class="pill">${esc(t)}</span>`;

/* ---------- coach ---------- */
function p5bubble(m) {
  if (m.me) return `<div class="bubble me">${esc(m.t)}</div>`; const r = m.r || {};
  const readH = r.read && (r.read.amounts.length || r.read.debts.length || r.read.goals.length || r.read.horizon) ? `<details style="margin-top:6px"><summary class="mut" style="font-size:12px">How I read your question</summary><div class="mut" style="font-size:12px">${r.read.amounts.map(a => `${esc('$' + Number(a.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}${a.per ? ' a ' + esc(a.per) : ''} = ${esc(a.means)}`).join('<br>')}${r.read.debts.length ? '<br>Debt: ' + r.read.debts.map(esc).join(', ') : ''}${r.read.goals.length ? '<br>Goal: ' + r.read.goals.map(esc).join(', ') : ''}${r.read.horizon ? '<br>When: ' + esc(r.read.horizon) : ''}<br>If I read it wrong, say "no, I meant ..."</div></details>` : '';
  const asm = r.assumptions && r.assumptions.length && r.source !== 'clarifying question' ? `<details style="margin-top:6px"><summary class="mut" style="font-size:12px">Assumptions</summary><div class="mut" style="font-size:12px">${r.assumptions.map(esc).join('<br>')}</div></details>` : '';
  const from = r.resolved && r.resolvedFrom ? `<div class="mut" style="font-size:12px;margin-bottom:4px">"${esc(r.resolved)}" - from your earlier question: ${esc(r.resolvedFrom)}</div>` : r.continued ? `<div class="mut" style="font-size:12px;margin-bottom:4px">Continuing: ${esc(r.continued)}</div>` : '';
  return `<div class="bubble ai">${from}${esc(m.t)}${readH}${asm}${r.options && r.options.length ? `<div style="margin-top:6px">${r.options.map(o => `<a class="chip" onclick="askCoach('${esc(o).replace(/'/g, "\\'")}')">${esc(o)}</a>`).join('')}</div>` : ''}
    ${r.perspectives ? `<div style="margin-top:8px">${r.perspectives.map(p => `<div class="row" style="align-items:flex-start"><b style="min-width:92px">${esc(p.name)}</b><span style="flex:1">${esc(p.view)}</span></div>`).join('')}</div>` : ''}
    ${r.proposal ? `<div style="margin-top:6px"><button class="ghost" onclick='memSave(${JSON.stringify(JSON.stringify(r.proposal)).replace(/'/g, '&#39;')})'>Save to my memory</button></div>` : ''}
    ${r.link ? `<div style="margin-top:6px"><a class="chip" onclick="tab='${esc(r.link)}';render()">Open ›</a></div>` : ''}
    ${r.evidence && r.evidence.length ? `<details style="margin-top:6px"><summary class="mut" style="font-size:12px">Where this came from</summary><div class="mut" style="font-size:12px">${r.evidence.map(e => esc(e.tool) + ' · data ' + esc(String(e.id).split('@')[1] || '')).join('<br>')}${r.unknowns && r.unknowns.length ? '<br>Unknown: ' + r.unknowns.map(esc).join(', ') : ''}${r.validation === 'passed' ? '<br>Every figure checked against the calculators.' : ''}</div></details>` : ''}
    ${r.withheld ? `<div class="mut" style="font-size:12px;margin-top:4px">Withheld: ${esc(r.withheld.problems.map(x => x.kind).join(', '))}.</div>` : ''}
    ${r.model && r.model.withheld ? `<div class="mut" style="font-size:12px;margin-top:4px">${esc(r.model.note)}</div>` : ''}</div>`;
}
const _coachTabP5 = coachTab; coachTab = function () {
  let h = _coachTabP5(); const a = h.indexOf('<div class="card" id="chat">'); const endMark = 'Send</button></div></div>'; const b = h.indexOf(endMark, a); if (a < 0 || b < 0) return h;
  const chips = ['What\'s due this week?', 'How am I doing?', 'Can I afford $60?', 'How does safe to spend work?', 'What do you need from me?'].map(q => `<span class="chip" onclick="askCoach('${q.replace(/'/g, "\\'")}')">${esc(q)}</span>`).join('');
  const chat = `<div class="card" id="chat"><div style="margin-bottom:8px">${chips}</div>${CH.map(p5bubble).join('') || '<p class="mut">Try a suggestion, or type your own question. Follow-ups like "that card" work.</p>'}<div class="g2" style="grid-template-columns:1fr auto"><input id="cq2" aria-label="Ask the coach" placeholder="Ask me anything about your money…" onkeydown="if(event.key==='Enter')askCoach()"><button onclick="askCoach()">Send</button></div><div class="mut" style="font-size:12px;margin-top:6px">The coach explains and proposes. It never moves money. <a onclick="tab='memory';render()">Your memory</a> · <a onclick="tab='consent';render()">AI and data</a></div></div>`;
  return h.slice(0, a) + chat + h.slice(b + endMark.length);
};
askCoach = async function (q) { const inp = $('#cq2'); q = q || (inp ? inp.value : ''); if (!String(q).trim()) return; CH.push({ me: 1, t: q }); render(); const r = await api('/api/coach2', 'POST', { q });
  CH.push({ t: r.ok ? r.j.answer : (r.j && r.j.error) || 'Something went wrong.', r: r.ok ? r.j : null }); render(); const c = $('#chat'); if (c) c.scrollIntoView({ block: 'end' }); };
async function memSave(js) { const p = JSON.parse(js); const r = await api('/api/memory', 'POST', p); if (!r.ok) return toast(esc(r.j.error)); toast(`Saved to your memory as a ${r.j.layer}.`); }

/* ---------- Council: the same coach, six perspectives ---------- */
ask = async function () { const el = $('#ca'); el.style.display = 'block'; el.textContent = 'Thinking…'; const r = await api('/api/council', 'POST', { question: $('#cq').value });
  if (r.j.configured === false && r.j.deterministic) { const d = r.j.deterministic; el.innerHTML = `<div class="mut">${esc(r.j.message)}</div><div style="margin-top:8px">${esc(d.answer)}</div>${(d.perspectives || []).map(p => `<div class="row" style="align-items:flex-start"><b style="min-width:92px">${esc(p.name)}</b><span style="flex:1">${esc(p.view)}</span></div>`).join('')}`; }
  else el.textContent = r.j.configured === false ? r.j.message : r.j.answer; };

/* ---------- Financial Memory ---------- */
const LAYL = { fact: 'Facts', commitment: 'Commitments', preference: 'Preferences', decision: 'Decisions', context: 'Context' };
function memory() {
  if (!MEMV) { _api('/api/memory').then(r => { MEMV = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  return `<div class="card"><h2 style="font-size:22px">Your Financial Memory</h2><div class="mut">${esc(MEMV.note)}</div>
      <label class="mut" for="mm_t" style="display:block;margin-top:8px">Something to remember</label><input id="mm_t" aria-label="Something to remember" placeholder="e.g. I will put $50 toward my card every payday">
      <label class="mut" for="mm_l" style="display:block;margin-top:8px">Kind</label><select id="mm_l" aria-label="Kind">${MEMV.layers.map(l => `<option value="${l}">${LAYL[l]}</option>`).join('')}</select><button style="margin-top:8px" onclick="memAdd()">Save</button></div>
    ${MEMV.layers.map(l => { const items = MEMV.items.filter(i => i.layer === l); return items.length ? `<div class="card"><h3>${LAYL[l]}</h3>${items.map(i => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(i.text)}<div class="mut">${esc(String(i.created).slice(0, 10))} · ${esc(i.source || '')} · ${esc(i.status || 'confirmed by you')} · confidence: ${esc(i.confidence || 'stated by you')}</div></span><a class="chip" onclick="memEdit(${i.id})">Edit</a><a class="chip" onclick="memDel(${i.id})">Delete</a></div>`).join('')}</div>` : ''; }).join('')}
    <div class="card"><h3>Conversation</h3><div class="mut">The coach keeps your last 50 questions so follow-ups like "that card" work. Clear them any time.</div><button class="ghost" style="margin-top:8px" onclick="memClearChat()">Clear conversation history</button></div>`;
}
async function memAdd() { const r = await api('/api/memory', 'POST', { text: $('#mm_t').value, layer: $('#mm_l').value }); if (!r.ok) return toast(esc(r.j.error)); render(); }
async function memEdit(id) { const it = MEMV.items.find(i => i.id === id); const t = await vPrompt('Edit', it ? it.text : ''); if (t == null) return; await api('/api/memory/' + id, 'PUT', { text: t }); render(); }
async function memDel(id) { if (!await vConfirm('Delete this from your memory?')) return; await api('/api/memory/' + id, 'DELETE'); render(); }
async function memClearChat() { if (!await vConfirm('Clear the conversation history?')) return; await api('/api/coach/history', 'DELETE'); CH = []; toast('Cleared.'); }

/* ---------- AI and data consent ---------- */
function consent() {
  if (!CONS) { Promise.all([_api('/api/consent'), _api('/api/ai/disclosure')]).then(([a, b]) => { CONS = a.j; DISC = b.j; render(); }); return '<p class="mut">Loading…</p>'; }
  return `<div class="card"><h2 style="font-size:22px">AI and your data</h2><div class="mut">${esc(CONS.note)}</div>${CONS.features.map(f => `<div class="row" style="align-items:flex-start"><span style="flex:1">${esc(f.about)}<div class="mut">${f.ts ? (f.granted ? 'Allowed ' : 'Not allowed since ') + esc(f.ts.slice(0, 10)) : 'Never asked'}</div></span><label class="mut"><input type="checkbox" style="width:auto" ${f.granted ? 'checked' : ''} onchange="consentSet('${f.feature}',this.checked)"> Allow</label></div>`).join('')}</div>
    <div class="card"><h3>What would leave this device</h3><div class="mut">${DISC.enabled ? '' : 'Nothing leaves this device in this version. If AI is turned on later:'}</div>${DISC.sends.map(s => `<div class="row"><span>Sends: ${esc(s)}</span></div>`).join('')}${DISC.neverSends.map(s => `<div class="row"><span>Never: ${esc(s)}</span></div>`).join('')}<div class="mut" style="margin-top:6px">${esc(DISC.validation)} ${esc(DISC.fallback)}</div></div>
    <div class="card"><h3>Consent history</h3><div class="mut">What, when and scope - never the text you sent.</div>${CONS.history.map(h => `<div class="row"><span>${esc(h.feature)} · ${esc(h.scope || '')}</span><span class="mut">${h.granted ? 'allowed' : 'withdrawn'} ${esc(String(h.ts).slice(0, 10))}</span></div>`).join('') || '<div class="mut">None yet.</div>'}</div>`;
}
async function consentSet(feature, granted) { await api('/api/consent', 'POST', { feature, granted, scope: 'this profile' }); render(); }

SUB2.push('memory', 'consent');
window.SCREENS3 = { ...(window.SCREENS3 || {}), memory, consent };
const _moreP5 = moreMenu; moreMenu = function () {
  const extra = [['memory', 'Your Financial Memory', 'Commitments, decisions and preferences you asked me to keep'], ['consent', 'AI and your data', 'What could leave this device, and your consent']];
  return _moreP5().replace('<div class="card more">', '<div class="card more">' + extra.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join(''));
};
