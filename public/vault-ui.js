/* Line icons (no emoji anywhere in the Vault). ICON(name, size) returns an inline SVG drawn in the current text color. */
window.ICON = (function () {
  const P = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    payday: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    debt: '<path d="M3 7l6 6 4-4 8 8"/><path d="M21 11v6h-6"/>',
    future: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    coach: '<path d="M4 5h16v11H9l-5 4z"/>',
    more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    sunny: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    partly: '<circle cx="8" cy="8" r="3"/><path d="M8 2.5v1M2.5 8h1M4.1 4.1l.7.7M11.9 4.1l-.7.7"/><path d="M9 20h8a3.5 3.5 0 0 0 .4-6.97A5 5 0 0 0 8 13.5 3.25 3.25 0 0 0 9 20z"/>',
    cloudy: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11 3.5 3.5 0 0 0 7 18z"/>',
    rain: '<path d="M7 15h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 8 3.5 3.5 0 0 0 7 15z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
    storm: '<path d="M7 15h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 8 3.5 3.5 0 0 0 7 15z"/><path d="M12.5 15l-2 4h3l-2 4"/>',
    fog: '<path d="M4 8h16M2 12h20M5 16h14M8 20h8"/>',
    medal: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 2.5 2 3 3 .5-2 0-4 0-6z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    inbox: '<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/>'
  };
  return (name, size = 22) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle">${P[name] || ''}</svg>`;
})();
const DOT = c => `<i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c === 'over' ? '#f4f3f0' : 'transparent'};border:1.5px solid #f4f3f0;box-sizing:border-box;margin-right:6px;vertical-align:middle"></i>`;
/* The Vault - game layer UI, profile picker, avatar studio and the screens added in v2.
   Loaded after the main inline script; shares its globals ($, esc, $$, api, S, XD, tab, render helpers). */
'use strict';
const A = window.VaultArt; const LOCAL = !!window.VAULT_LOCAL;
let GM = null, gmTimer = null, AU = { profiles: null, sel: null, mode: 'pick', step: 1, draft: null, err: '' }, STU = null, LIFE_EV = 'job_loss', LIFE_R = null, BUD = null, budMonth = null, MRI_OPEN = false;
const today = () => new Date().toISOString().slice(0, 10);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SLOT_LABEL = { species: 'Character', color: 'Color', eyes: 'Eyes', mouth: 'Mouth', hat: 'Hat', glasses: 'Glasses', acc: 'Accessory', pet: 'Pet', bg: 'Background', aura: 'Aura' };
const FREE = { species: ['blob', 'cat', 'bot', 'bear', 'pebble', 'puff', 'bean', 'bud'], color: ['terracotta', 'cream', 'cobalt', 'amber', 'sage', 'celery', 'blush', 'lavender', 'sky', 'mint', 'butter', 'coral', 'teal', 'violet', 'plum', 'cocoa', 'ink'], eyes: ['round', 'happy', 'sleepy'], mouth: ['none', 'smile', 'grin', 'o'] };
const randomAvatar = () => { const r = a => a[Math.floor(Math.random() * a.length)]; return { species: r(FREE.species), color: r(FREE.color), eyes: r(FREE.eyes), mouth: Math.random() < .6 ? 'none' : r(FREE.mouth), hat: 'none', glasses: 'none', acc: 'none', pet: 'none', bg: 'studio', aura: 'none' }; };
const av = (cfg, size, mood, anim) => A.avatarSVG(cfg, { size, mood, anim });

/* ---------------- toast, confetti, celebrations ---------------- */
function toast(html, ms = 3200) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); } t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); }
function confetti(ms = 2600) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const c = document.createElement('canvas'); c.className = 'confetti'; c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c); const x = c.getContext('2d');
  const cols = ['#ffffff', '#e4e3df', '#bdbcb8', '#8b8a87', '#f4f3f0', '#5d5c5a']; const P = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * .5, r: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)], vx: -2 + Math.random() * 4, vy: 2 + Math.random() * 4, a: Math.random() * 6, va: -.2 + Math.random() * .4 }));
  const t0 = performance.now(); (function f(t) { x.clearRect(0, 0, c.width, c.height); for (const p of P) { p.x += p.vx; p.y += p.vy; p.vy += .05; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); } if (t - t0 < ms) requestAnimationFrame(f); else c.remove(); })(t0);
}
function overlay(html) { closeOverlay(); const o = document.createElement('div'); o.className = 'overlay'; o.id = 'ovl'; o.innerHTML = `<div class="box">${html}</div>`; o.addEventListener('click', e => { if (e.target === o) closeOverlay(); }); document.body.appendChild(o); }
function closeOverlay() { const o = $('#ovl'); if (o) o.remove(); }
/* one celebration per achievement per sign-in: a repeat of the same one (or one already dismissed) is not opened again */
let CELEBRATED = '';
function celebrate(g) {
  if (!g || (!g.fresh.length && !g.levelUp)) return false;
  const sig = JSON.stringify([g.levelUp || 0, g.fresh.map(e => e.key || e.reason)]); if (sig === CELEBRATED) return false; CELEBRATED = sig;
  const lines = g.fresh.map(e => `<div class="row"><span>${esc(e.reason)}</span><b class="pos">+${e.xp} XP${e.keys ? ` · ${plural(e.keys, 'key')}` : ''}</b></div>`).join('');
  overlay(`${av(g.me.avatar, 130, 'party')}<h2 style="margin:10px 0 4px">${g.levelUp ? `Level ${g.levelUp}!` : 'Nice work!'}</h2><div class="mut">${g.levelUp ? `You're now a <b>${esc(g.level.title)}</b>. You earned a Vault Key to spend in Avatar Studio.` : 'Real progress, recorded.'}</div><div style="text-align:left;margin:12px 0">${lines}</div><button onclick="closeOverlay();api('/api/game/seen','POST').then(()=>{GM.fresh=[];GM.levelUp=null})">Keep going</button>`);
  confetti(); return true;
}
// After anything that changes data, quietly re-check XP and show what was earned.
function refreshGame(show = true) { clearTimeout(gmTimer); gmTimer = setTimeout(async () => { const before = GM ? GM.level.xp : null; const r = await api('/api/game'); if (!r.ok) return; const prev = GM; GM = r.j;
  if (show && before != null && GM.level.xp > before) { const newOnes = GM.recent.filter(e => !prev.recent.some(p => p.key === e.key)); toast(`+${GM.level.xp - before} XP${newOnes[0] ? ' · ' + esc(newOnes[0].reason) : ''}`); }
  if (show && !celebrate(GM)) paintTop(); else paintTop(); if (['me', 'studio'].includes(tab)) render(); }, 350); }
/* one request at a time: every screen drawn while the game state is loading asks for it, and each answer used to open the celebration again */
let gmLoading = null;
function loadGM() { if (gmLoading) return gmLoading; gmLoading = (async () => { try { const r = await api('/api/game'); if (r.ok) { GM = r.j; celebrate(GM); } } finally { gmLoading = null; } render(); })(); return gmLoading; }

/* ---------------- api hook: XP refresh after any change ---------------- */
const _api = api;
api = async function (p, m = 'GET', b) { const r = await _api(p, m, b); if (m !== 'GET' && r.ok && T && !/^\/api\/(game|login|signup|logout|me)\b/.test(p)) refreshGame(); return r; };

/* ---------------- profile picker / sign in / create ---------------- */
/* password fields with Show / Hide (Product DNA, accessible validation and visibility toggles) */
function pwToggle(b) {
  const i = document.getElementById(b.getAttribute('aria-controls')); if (!i) return; const show = i.type === 'password';
  i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(show)); i.focus();
}
const pwBtn = id => `<button type="button" class="ghost pwt" aria-controls="${id}" aria-pressed="false" aria-label="Show password" onclick="pwToggle(this)">Show</button>`;
function pwField(id, attrs) { return `<div class="pwrow"><input id="${id}" type="password" ${attrs || ''}>${pwBtn(id)}</div>`; }

function auth() {
  if (!AU.profiles) { _api('/api/profiles').then(r => { AU.profiles = r.ok ? r.j : []; if (!r.ok) AU.err = r.j.error || 'Could not open your Vault in this browser.'; if (!AU.profiles.length && AU.mode === 'pick') { AU.mode = 'create'; _api('/api/profiles/any').then(a => { if (a.ok && a.j.any && AU.mode === 'create' && AU.step === 1 && !(AU.draft && AU.draft.name) && !(($('#cn') || {}).value)) { AU.mode = 'login'; render(); } }).catch(() => {}); } render(); }).catch(e => { AU.profiles = []; AU.mode = 'create'; AU.err = 'Could not start: ' + e.message; render(); }); return '<p class="mut" style="margin-top:40px;text-align:center">Opening your Vault…</p>'; }
  const brand = `<div style="text-align:center;margin:26px 0 14px"><h1 style="font-size:34px">The Vault</h1><div class="mut">Your money, your plan, your progress. No bank login - nothing here can move money.</div></div>`;
  const err = (AU.notice ? `<p class="mut" role="status" style="text-align:center">${esc(AU.notice)}</p>` : '') + (AU.err ? `<p class="neg" role="alert" style="text-align:center">${esc(AU.err)}</p>` : '');
  const privLink = `<a style="cursor:pointer;text-decoration:underline" onclick="privacyInfo()">How your data is handled</a>`, forgot = `<p class="note" style="margin:8px 0 0"><a style="cursor:pointer;text-decoration:underline" onclick="forgotPw()">Forgot your password?</a></p>`;
  if (AU.mode === 'create') return brand + createFlow() + (AU.step === 1 ? `<p class="note" style="text-align:center">Already have a Vault? <a style="cursor:pointer;text-decoration:underline" onclick="AU.mode='login';AU.err='';render()">Log in</a> · ${privLink}</p>` : '') + err;
  if (AU.mode === 'login') return brand + `<div class="card"><h3>Log in</h3><div class="mut">Use the name and password you chose when you made your Vault in this browser.</div><input id="ln" aria-label="Your name" placeholder="Your name" autocomplete="username" value="${esc(AU.loginName || '')}">${pwField('pw', `aria-label="Password" placeholder="Password" autocomplete="current-password" onkeydown="if(event.key==='Enter')signIn()"`)}<button onclick="signIn()" style="width:100%">Log in</button>${forgot}<button class="ghost" style="width:100%;margin-top:8px" onclick="AU.mode='create';AU.step=1;AU.err='';render()">Create a new Vault instead</button></div><p class="note" style="text-align:center">${AU.profiles && AU.profiles.length ? `<a style="cursor:pointer;text-decoration:underline" onclick="AU.mode='pick';AU.err='';render()">Choose from the profiles on this device</a> · ` : ''}<a style="cursor:pointer;text-decoration:underline" onclick="AU.mode='email';AU.err='';render()">Sign in with email</a> · ${privLink}</p>` + err;
  if (AU.mode === 'email') return brand + `<div class="card"><h3>Sign in with email</h3><input id="em" aria-label="Email" placeholder="Email" autocomplete="username">${pwField('pw', `aria-label="Password" placeholder="Password" autocomplete="current-password" onkeydown="if(event.key==='Enter')signIn()"`)}<button onclick="signIn()">Sign in</button> <button class="ghost" onclick="AU.mode='pick';AU.err='';render()">Back</button></div>` + err;
  const sel = AU.profiles.find(p => p.id === AU.sel);
  return brand + `<h2 style="text-align:center;font-size:22px;margin-bottom:12px">Who's checking in?</h2><div class="pgrid">${AU.profiles.map(p => `<div class="pcard ${p.id === AU.sel ? 'sel' : ''}" onclick="AU.sel=${p.id};AU.err='';render();setTimeout(()=>{const e=$('#pw');if(e)e.focus()},50)">${av(p.avatar, 84, 'happy')}<b>${esc(p.name)}</b><div class="mut">Level ${p.level}</div></div>`).join('')}<div class="pcard add" onclick="AU.mode='create';AU.step=1;AU.err='';render()"><span style="font-size:34px">＋</span>Add person</div></div>
  ${sel ? `<div class="card" style="margin-top:14px"><label class="mut" for="pw">Password for ${esc(sel.name)}</label>${pwField('pw', `autocomplete="current-password" onkeydown="if(event.key==='Enter')signIn()"`)}<button onclick="signIn()" style="width:100%">Unlock my Vault</button>${forgot}</div>` : ''}${err}
  <p class="note" style="text-align:center"><a style="cursor:pointer;text-decoration:underline" onclick="AU.mode='login';AU.err='';render()">Log in with your name</a> · <a style="cursor:pointer;text-decoration:underline" onclick="AU.mode='email';AU.err='';render()">Sign in with email instead</a> · Each person's data is locked with their own password.${LOCAL ? ' Everything is stored encrypted in this browser only.' : ''} ${privLink}</p>`;
}
function createFlow() {
  const d = AU.draft || (AU.draft = { name: '', avatar: randomAvatar() });
  if (AU.step === 1) return `<div class="card"><h3>Create your Vault</h3><div class="mut">Just a first name is fine. The password encrypts your data - it can't be recovered, so pick one you'll remember (10+ characters).</div>
  <input id="cn" aria-label="Your name" placeholder="Your name" value="${esc(d.name)}" maxlength="40">${pwField('cp', 'aria-label="Password, 10 or more characters" placeholder="Password (10+ characters)" autocomplete="new-password"')}${pwField('cp2', 'aria-label="Password again" placeholder="Type it again" autocomplete="new-password"')}
  <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:6px 0"><input type="checkbox" id="chid" style="width:auto"> Hide me from the "Who's checking in?" screen</label>
  <div class="g2"><button onclick="createNext()">Next: make your avatar</button><button class="ghost" onclick="AU.mode='pick';AU.err='';AU.draft=null;render()" ${AU.profiles && AU.profiles.length ? '' : 'disabled'}>Back</button></div></div>`;
  return `<div class="card studio"><h3>Make your avatar</h3><div class="mut">This is you in the Vault. It reacts to your money weather and grows as you level up - unlock hats, pets and more by saving and paying down debt.</div>
  <div class="prev">${av(d.avatar, 150, 'party')}</div>
  ${['species', 'color', 'eyes', 'mouth'].map(s => `<div class="mut">${SLOT_LABEL[s]}</div><div class="mini-sel">${FREE[s].map(id => `<a class="${d.avatar[s] === id ? 'on' : ''}" onclick="AU.draft.avatar.${s}='${id}';render()">${av({ ...d.avatar, [s]: id }, 52, 'happy', false)}</a>`).join('')}</div>`).join('')}
  <div class="g2" style="margin-top:12px"><button onclick="createGo()">Create my Vault</button><button class="ghost" onclick="AU.draft.avatar=randomAvatar();render()">Surprise me</button></div><p class="note"><a style="cursor:pointer" onclick="AU.step=1;render()">‹ Back</a></p></div>`;
}
function createNext() { const n = $('#cn').value.trim(), p = $('#cp').value, p2 = $('#cp2').value; if (!n) { AU.err = 'Enter your name.'; return render(); } if (p.length < 10) { AU.err = 'Password needs 10+ characters.'; return render(); } if (p !== p2) { AU.err = 'The two passwords do not match.'; return render(); } const nk = s => s.trim().replace(/\s+/g, ' ').toLowerCase(); if ((AU.profiles || []).some(x => nk(x.name) === nk(n))) { AU.err = `Someone on this device already uses the name "${n}". Add a last initial or a nickname so you can tell the profiles apart.`; return render(); } AU.draft.name = n; AU.draft.pw = p; AU.draft.hidden = $('#chid').checked; AU.err = ''; AU.step = 2; render(); }
async function createGo() { const d = AU.draft; AU.err = ''; $('#app').innerHTML = `<div style="text-align:center;margin-top:80px">${av(d.avatar, 120, 'party')}<p class="mut">Building your Vault…</p></div>`; const r = await _api('/api/signup', 'POST', { name: d.name, password: d.pw, avatar: d.avatar, hidden: d.hidden }); if (!r.ok) { AU.err = r.j.error; AU.step = 1; return render(); } afterLogin(r.j.token); }
async function signIn() { const pw = ($('#pw') || {}).value || ''; const b = AU.mode === 'email' ? { email: $('#em').value, password: pw } : AU.mode === 'login' ? { name: (AU.loginName = ($('#ln') || {}).value || ''), password: pw } : { id: AU.sel, password: pw }; if (!pw) return; const btn = document.querySelector('#app button[onclick="signIn()"]'); if (btn) btn.textContent = 'Unlocking…'; const r = await _api('/api/login', 'POST', b); if (!r.ok) { AU.err = r.j.error; return render(); } afterLogin(r.j.token); }
function afterLogin(tok) { CELEBRATED = ''; T = tok; if (!LOCAL) localStorage.setItem('vt', T); AU = { profiles: null, sel: null, mode: 'pick', step: 1, draft: null, err: '' }; S = null; XD = null; GM = null; tab = 'home'; render(); }
function doAuth() { signIn(); }
async function logout() { await _api('/api/logout', 'POST'); T = ''; localStorage.removeItem('vt'); S = null; XD = null; GM = null; PD = null; DP = null; IN = null; tab = 'home'; render(); }

/* ---------------- top bar ---------------- */
function topbar() {
  if (!GM) return '<div class="topbar" style="height:52px"></div>';
  const g = GM; return `<div class="topbar" id="topbar" onclick="tab='me';render()">${av(g.me.avatar, 46, g.weather.mood)}<div class="who"><b>${esc(g.me.name)} <span class="mut" style="font-weight:500">· ${esc(g.level.title)}</span></b><div class="xpline"><i style="width:${g.level.pct}%"></i></div></div><div class="stats"><span title="Level">Lv ${g.level.level}</span><span title="Vault Keys">Keys ${g.keys.balance}</span><span title="Weekly streak">Streak ${g.streak.current}</span><span title="${esc(g.weather.label)}">${ICON(g.weather.icon, 16)}</span></div></div>`;
}
function paintTop() { const t = $('#topbar'); if (t && GM) t.outerHTML = topbar(); }

/* ---------------- HOME additions: weather + quests ---------------- */
function weatherCard() {
  if (!GM) return ''; const w = GM.weather, hour = new Date().getHours(); const hi = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const daily = GM.recent.some(e => e.key === 'daily:' + GM.today);
  return `<div class="card"><div class="wx"><div class="sky">${ICON(w.icon, 46)}</div><div style="flex:1"><div class="mut">${hi}, ${esc(GM.me.name)} · Money weather: <b>${esc(w.label)}</b></div><div style="font-weight:600;margin-top:2px">${esc(w.headline)}</div></div></div>
  ${w.detail.length ? `<div class="q">${w.detail.map(esc).join('<br>')}</div>` : ''}<div class="mut" style="margin-top:6px">${esc(w.tip)}</div>
  ${w.forecast.length ? `<div class="fc">${w.forecast.map(f => `<span>${ICON(f.icon, 14)} ${f.date.slice(5)} paycheck · ${f.label}</span>`).join('')}</div>` : ''}
  ${w.pressure != null ? `<div class="mut" style="margin-top:8px">Money pressure</div><div class="gauge"><i style="left:${w.pressure}%"></i></div>` : ''}
  ${daily ? '<div class="note">✓ Daily check done. See you tomorrow.</div>' : `<button class="ghost" style="margin-top:6px" onclick="dailyCheck()">Got it ✓ <span class="mut">+10 XP</span></button>`}</div>`;
}
async function dailyCheck() { const r = await _api('/api/game/daily', 'POST'); if (r.j.awarded) toast('+10 XP · Daily money check'); refreshGame(false); setTimeout(render, 500); }
function questList(qs, compact) {
  return qs.map(q => `<div class="quest ${q.done ? 'done' : ''}"><span class="ck">${q.done ? '✓' : ''}</span><div style="flex:1"><div class="qt"><b>${esc(q.title)}</b></div>${compact ? '' : `<div class="mut">${esc(q.detail)}</div>`}</div><span class="rew">+${q.xp} XP${q.keys ? ` · ${plural(q.keys, 'key')}` : ''}</span>${q.done ? '' : `<button class="ghost" onclick="goQuest('${q.id}','${q.tab}')">Go</button>`}</div>`).join('');
}
function goQuest(id, t) { if (id === 'checkin') { tab = 'me'; render(); setTimeout(() => { const e = $('#checkin'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }, 80); return; } if (id === 'capsule') { tab = 'me'; render(); setTimeout(() => { const e = $('#capsules'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }, 80); return; } tab = t === 'avatar' ? 'studio' : t === 'quest' ? 'me' : t; render(); }
const _home = home;
function homeX() {
  if (!GM) { loadGM(); }
  const open = GM ? GM.quests.filter(q => !q.done) : [];
  const qcard = GM ? `<div class="card"><div class="row" style="border:0;padding:0"><h3>This week's quests</h3><span class="mut">${GM.quests.filter(q => q.done).length}/${GM.quests.length} done</span></div>${questList(open.slice(0, 3), true) || '<p class="mut">All quests done this week.</p>'}<button class="ghost" style="margin-top:6px" onclick="tab='me';render()">See all & your avatar</button></div>` : '';
  const sample = S && S.profile && S.profile.sample_data ? `<div class="card" style="border:2px dashed var(--warn)"><b>You're exploring sample data.</b> <span class="mut">Nothing here is real. When you're ready, clear it and add your own.</span><br><button class="ghost" style="margin-top:8px" onclick="clearSample()">Clear sample data</button></div>` : '';
  return sample + (window.addMonthCard ? addMonthCard() : '') + weatherCard() + (window.budgetAlerts ? budgetAlerts() : '') + qcard + _home();
}

/* ---------------- ME hub ---------------- */
function me() {
  if (!GM) { loadGM(); return '<p class="mut">Loading…</p>'; }
  const g = GM; let h = `<div class="hero2">${av(g.me.avatar, 140, g.weather.mood)}<h2 style="margin-top:8px">${esc(g.me.name)}</h2><div class="mut">Level ${g.level.level} · ${esc(g.level.title)} · ${g.level.intoLevel}/${g.level.levelSize} XP to level ${g.level.level + 1}</div><div class="xpline" style="margin:8px auto 0;max-width:280px"><i style="width:${g.level.pct}%"></i></div>
  <div class="stats"><span>${plural(g.keys.balance, 'key')}</span><span>${plural(g.streak.current, 'week')} streak</span><span>${plural(g.streak.shields, 'shield')}</span></div><div class="g2" style="margin-top:12px"><button class="ghost" onclick="tab='studio';STU=null;render()">Avatar Studio</button><button style="background:rgba(255,255,255,.2)" onclick="tab='life';render()">Life simulator</button></div></div>`;
  h += `<div class="card"><h3>Weekly quests</h3><div class="mut">Picked from your real situation. Finish them any time this week - they check themselves off.</div>${questList(g.quests)}</div>`;
  h += `<div class="card" id="checkin"><h3>Weekly check-in</h3><div class="mut">${esc(g.streak.message)} Missing a week never costs you anything${g.streak.shields ? ` - and you have ${plural(g.streak.shields, 'shield')} that protect your streak automatically` : ''}.</div>
  ${g.recent.some(e => e.key === 'checkin:' + g.week) ? '<div class="q">✓ Checked in this week.</div>' : `<div class="lifechips" style="margin:8px 0">${['Calm', 'Okay', 'Tight', 'Stressed', 'Proud'].map((m, i) => `<a onclick="this.parentNode.querySelectorAll('a').forEach(x=>x.classList.remove('on'));this.classList.add('on');window._mood='${m}'">${m}</a>`).join('')}</div><textarea id="ckn" rows="2" placeholder="One thing that went well with money this week (optional)"></textarea><button onclick="checkIn()">Check in · +40 XP</button>`}</div>`;
  const bossDown = g.bosses.filter(b => b.defeated);
  const tro = [...(XD ? XD.achievements : []).map(a => ({ icon: ICON(a.earned ? 'medal' : 'lock', 26), label: a.label, on: a.earned, basis: a.basis })), ...bossDown.map(b => ({ icon: ICON('medal', 26), label: 'Defeated ' + b.name, on: true })), { icon: ICON(g.streak.best >= 4 ? 'flame' : 'lock', 26), label: '4-week streak', on: g.streak.best >= 4 }, { icon: ICON(g.level.level >= 5 ? 'star' : 'lock', 26), label: 'Reach level 5', on: g.level.level >= 5 }];
  h += `<div class="card"><h3>Trophy shelf</h3><div class="badges">${tro.map(t => `<div class="trophy ${t.on ? '' : 'lock'}" style="${t.on ? '' : 'opacity:.45'}"><b>${t.icon}</b>${esc(t.label)}${t.on && t.basis === 'self-reported' ? '<div class="mut" style="font-size:10px;margin-top:2px">from numbers you entered</div>' : ''}</div>`).join('')}</div></div>`; if (!XD) loadXD();
  h += capsuleCard();
  const rc = g.recap.thisMonth, lm = g.recap.lastMonth; const mname = ym => new Date(ym + '-15').toLocaleString(undefined, { month: 'long' });
  h += `<div class="card"><h3>Your month in the Vault · ${mname(rc.month)}</h3><div class="wrap"><div><b>${rc.xp}</b>XP earned</div><div><b>${rc.actions}</b>money moves</div><div><b>${rc.paychecks}</b>paychecks planned</div><div><b>${rc.lessons}</b>lessons read</div><div><b>$${rc.debtHundreds * 100}</b>debt knocked out*</div><div><b>${rc.bossesDefeated}</b>bosses defeated</div></div>${lm.xp ? `<div class="note">Last month (${mname(lm.month)}): ${lm.xp} XP, ${lm.actions} money moves.</div>` : ''}<div class="note">*Counted in $100 steps as balances drop.</div></div>`;
  h += `<div class="card"><h3>Recent XP</h3>${g.recent.slice(0, 10).map(e => `<div class="row"><span>${esc(e.reason)}<div class="mut">${e.ts.slice(0, 10)}</div></span><b class="pos">+${e.xp}${e.keys ? ` · ${plural(e.keys, 'key')}` : ''}</b></div>`).join('') || '<p class="mut">Nothing yet.</p>'}<div class="note">XP comes only from saving, paying down debt, learning, planning and consistency - never from spending or borrowing.</div></div>`;
  return h + moreMenu();
}
async function checkIn() { const r = await _api('/api/game/checkin', 'POST', { note: (window._mood || '') + ' ' + (($('#ckn') || {}).value || '') }); if (r.j.awarded) toast('+40 XP · Weekly check-in'); refreshGame(false); }
function moreMenu() {
  const items = [['addmonth', 'Add a month', 'Any bank: PDF, CSV, screenshot or pasted text. Review before saving'], ['subs', 'Subscriptions', 'Keep, could cancel, or cancel - and where the savings go'], ['cats', 'Categories & rules', 'Rename, merge, and teach the app your merchants'], ['spend', 'Spending & budget', 'Where your money goes, budget vs actual, trends'], ['plan', 'Plan & numbers', 'Bills, debts, goals, your income'], ['insights', 'Insights', 'Pivot check, side income, invoices, negotiation, letters'], ['docs', 'Add statements', 'PDF, CSV, screenshots, or try sample data'], ['priv', 'Privacy, backup & account', 'Backup, restore, AI key, switch person']];
  return `<div class="card more">${items.map(([k, l, sub]) => `<a onclick="tab='${k}';render()"><span>${l}<div class="mut" style="font-weight:400">${sub}</div></span><span>›</span></a>`).join('')}</div>`;
}
function more() { return me(); }

/* ---------------- time capsules ---------------- */
function capsuleCard() {
  const cs = GM.capsules; const goals = (S && S.goals) || [];
  return `<div class="card" id="capsules"><h3>Notes to future you</h3><div class="mut">Seal a message. It opens on a date - or when you hit a milestone.</div>
  ${cs.map(c => `<div class="capsule ${c.ready ? 'ready' : ''}"><div class="row" style="border:0;padding:0"><b>${c.ready ? (c.opened ? 'Opened' : 'Ready to open!') : 'Sealed'}</b><span class="mut">written ${c.created}</span></div><div class="mut">${esc(c.why)}</div>${c.ready ? (c.opened ? `<p style="white-space:pre-wrap">${esc(c.message)}</p>` : `<button onclick="openCap(${c.id})">Open it</button>`) : ''} <a class="mut" style="cursor:pointer;float:right" onclick="delCap(${c.id})">delete</a></div>`).join('')}
  <div class="q"><textarea id="cap_m" rows="3" placeholder="Dear future me…"></textarea><select id="cap_w" onchange="$('#cap_d').style.display=this.value==='date'?'block':'none'"><option value="date">Open on a date</option><option value="starter_fund">When I've saved $1,000</option><option value="debt_free">When I'm debt-free</option>${goals.map(g => `<option value="goal:${g.id}">When "${esc(g.name)}" is full</option>`).join('')}</select><input id="cap_d" type="date" value="${new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10)}"><button onclick="saveCap()">Seal it · +40 XP</button></div></div>`;
}
async function saveCap() { const r = await api('/api/capsules', 'POST', { message: $('#cap_m').value, unlock_when: $('#cap_w').value, unlock_date: $('#cap_d').value }); if (!r.ok) return toast(esc(r.j.error)); }
async function openCap(id) { const r = await _api(`/api/capsules/${id}/open`, 'POST'); if (!r.ok) return toast(esc(r.j.error)); overlay(`<h2>A note from past you</h2><p style="white-space:pre-wrap;text-align:left">${esc(r.j.message)}</p><button onclick="closeOverlay()">Close</button>`); confetti(1800); refreshGame(false); }
async function delCap(id) { if (!await vConfirm('Delete this note?')) return; await _api('/api/capsules/' + id, 'DELETE'); refreshGame(false); }

/* ---------------- avatar studio ---------------- */
function studio() {
  if (!GM) { loadGM(); return '<p class="mut">Loading…</p>'; }
  if (!STU) STU = { cfg: { ...GM.me.avatar }, slot: 'species' }; const g = GM, cat = g.catalog[STU.slot];
  const dirty = JSON.stringify(STU.cfg) !== JSON.stringify(g.me.avatar);
  return `<div class="card studio"><div class="row" style="border:0;padding:0"><h3>Avatar Studio</h3><span class="stats"><span>Keys ${g.keys.balance}</span></span></div><div class="prev">${av(STU.cfg, 170, 'party')}</div>
  <div class="slots">${Object.keys(g.catalog).map(s => `<a class="${s === STU.slot ? 'on' : ''}" onclick="STU.slot='${s}';render()">${SLOT_LABEL[s]}</a>`).join('')}</div>
  <div class="items">${cat.map(it => { const on = STU.cfg[STU.slot] === it.id; const pre = { ...STU.cfg, [STU.slot]: it.id };
    return `<div class="item ${on ? 'on' : ''} ${it.locked ? 'lock' : ''}" onclick="pickItem('${it.slot}','${it.id}')">${av(pre, 62, 'happy', false)}${esc(it.name)}<span class="tag">${it.owned ? (on ? 'Wearing' : 'Owned') : it.locked ? 'Locked' : `${plural(it.cost, 'key')}`}</span>${it.locked ? `<span class="lock-note">${esc(it.reqLabel)}</span>` : ''}</div>`; }).join('')}</div>
  <div class="g2" style="margin-top:14px"><button onclick="saveAvatar()" ${dirty ? '' : 'disabled style="opacity:.5"'}>Save my look</button><button class="ghost" onclick="STU=null;tab='me';render()">Done</button></div>
  <div class="note">Earn Vault Keys by leveling up, finishing quests, hitting savings and payoff milestones, and defeating debt bosses. Some items unlock only through real progress.</div></div>`;
}
async function pickItem(slot, id) {
  const it = GM.catalog[slot].find(i => i.id === id); if (!it) return;
  if (it.locked) return toast('Locked: ' + esc(it.reqLabel));
  if (!it.owned) { if (GM.keys.balance < it.cost) return toast(`You need ${plural(it.cost - GM.keys.balance, 'more key')}`); if (!await vConfirm(`Unlock ${it.name} for ${it.cost} Vault Key${it.cost === 1 ? '' : 's'}?`)) return; const r = await _api('/api/game/buy', 'POST', { slot, id }); if (!r.ok) return toast(esc(r.j.error)); toast(`Unlocked ${esc(it.name)}!`); const g = await _api('/api/game'); GM = g.j; }
  STU.cfg[slot] = id; render();
}
async function saveAvatar() { const r = await _api('/api/me', 'PUT', { avatar: STU.cfg }); if (!r.ok) return toast(esc(r.j.error)); GM.me.avatar = r.j.avatar; toast('Looking good!'); refreshGame(); render(); }

/* ---------------- DEBT additions: boss battles + balance transfer ---------------- */
const _debt = debt;
function bossSection() {
  if (!GM) return ''; const bs = GM.bosses; if (!bs.length) return `<div class="card"><h3>Debt boss battles</h3><p class="mut">Each debt becomes a boss. Its health is your balance; its attack is the interest it charges you each month. Add a debt on the Plan tab to meet your first one.</p></div>`;
  const live = bs.filter(b => !b.defeated), totalHp = live.reduce((s, b) => s + b.hp, 0), totalAtk = live.reduce((s, b) => s + (b.attack || 0), 0);
  return `<div class="card"><h3>Debt boss battles</h3><div class="mut">Health = balance. Attack = interest it charges you every month. Every payment is damage. ${live.length ? `Bosses left: <b>${live.length}</b> · total HP <b>${$$(totalHp)}</b> · they hit you for <b>${$$(totalAtk)}/mo</b>.` : 'All bosses defeated!'}</div>
  <div class="bosses" style="margin-top:10px">${bs.map(b => `<div class="bosscard ${b.target ? 'tgt' : ''}" id="boss${b.id}">${A.bossSVG(b, 84)}<div style="flex:1;min-width:0"><div class="row" style="border:0;padding:0"><b>${esc(b.name)}</b><span class="pill ${b.defeated ? 'verified' : b.target ? 'missing' : 'estimated'}">${b.defeated ? 'defeated ' + (b.defeatedOn || '') : b.target ? 'current target' : b.kind}</span></div>
  ${b.defeated ? `<div class="mut">You dealt ${$$(b.damage)} damage. It's gone for good.</div>` : `<div class="hp"><i style="width:${b.hpPct}%"></i></div><div class="mut">HP ${$$(b.hp)} / ${$$(b.maxHp)}${b.apr != null ? ` · ${b.apr}% APR` : ''}${b.attack != null ? ` · attacks for ${$$(b.attack)}/mo` : ''}${b.payoffDate ? ` · falls ${esc(b.payoffDate)}` : ''}</div>${b.tips.map(t => `<div class="mut">• ${esc(t)}</div>`).join('')}
  <div style="margin-top:6px"><button class="ghost" onclick="hitBoss(${b.id},${b.hp})">Record a payment</button> <button class="ghost" onclick="slayBoss(${b.id},'${esc(b.name).replace(/'/g, '')}')">I paid it off</button></div>`}</div></div>`).join('')}</div><div class="note">You still pay at your lender - the Vault never moves money. Recording a payment lowers the balance here (marked estimated until your next statement).</div></div>`;
}
async function hitBoss(id, hp) {
  const v = await vPrompt('How much did you pay? ($)'); const amt = Number(v); if (!(amt > 0)) return;
  const nb = Math.max(0, Math.round((hp - amt) * 100) / 100); const r = await _api('/api/debts/' + id, 'PUT', { balance: nb, prov_balance: 'estimated' }); if (!r.ok) return toast(esc(r.j.error)); S = r.j;
  const card = $('#boss' + id); if (card) { const s = card.querySelector('.boss'); if (s) s.classList.add('hit'); const d = document.createElement('div'); d.className = 'dmg'; d.textContent = '-' + $$(amt); card.appendChild(d); const bar = card.querySelector('.hp i'); if (bar) { const bb = GM.bosses.find(x => x.id === id); bar.style.width = (bb && bb.maxHp ? nb / bb.maxHp * 100 : 0) + '%'; } }
  DP = null; setTimeout(async () => { const g = await _api('/api/game'); GM = g.j; if (!celebrate(GM)) toast(`${$$(amt)} damage!`); render(); }, 1100);
}
async function slayBoss(id, name) { if (!await vConfirm(`Mark ${name} as paid off (balance $0)?`)) return; const r = await _api('/api/debts/' + id, 'PUT', { balance: 0, prov_balance: 'verified' }); S = r.j; DP = null; const g = await _api('/api/game'); GM = g.j; render(); celebrate(GM) || confetti(); }
function btCard() {
  return `<div class="card"><h3>Balance transfer check</h3><div class="mut">Is moving a balance to a 0% card worth the fee? Enter the offer's terms.</div><div class="g2">${[['bt_b', 'Balance to move $', ''], ['bt_a', 'Current APR %', ''], ['bt_p', 'You can pay $/month', ''], ['bt_f', 'Transfer fee %', 3], ['bt_pa', 'Promo APR %', 0], ['bt_m', 'Promo months', 12], ['bt_r', 'APR after promo %', 25]].map(([id, l, v]) => `<label><span class="mut">${l}</span><input id="${id}" type="number" step="0.01" value="${v}"></label>`).join('')}</div><button class="ghost" onclick="runBT()">Compare</button><div id="bt_o"></div></div>`;
}
async function runBT() {
  const n = k => $('#' + k).value === '' ? null : +$('#' + k).value; const r = await _api('/api/debt/balance-transfer', 'POST', { balance: n('bt_b'), currentApr: n('bt_a'), monthlyPayment: n('bt_p'), feePct: n('bt_f'), promoApr: n('bt_pa'), promoMonths: n('bt_m'), apr: n('bt_r') }); const j = r.j;
  $('#bt_o').innerHTML = j.error ? `<div class="q neg">${esc(j.error)}</div>` : `<div class="q">${Object.entries(j).filter(([k, v]) => ['string', 'number', 'boolean'].includes(typeof v)).map(([k, v]) => `<div class="row"><span>${esc(k.replace(/([A-Z])/g, ' $1').toLowerCase())}</span><b>${typeof v === 'number' && !/month/i.test(k) ? $$(v) : esc(String(v))}</b></div>`).join('')}</div>`;
}
function debtX() { if (!GM) loadGM(); return bossSection() + _debt() + btCard(); }

/* ---------------- FUTURE additions: MRI + life simulator ---------------- */
const _future = future;
function radar(scores) {
  const W = 260, cx = 130, cy = 120, R = 86; const n = scores.length; const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  let g = ''; for (const lv of [.25, .5, .75, 1]) g += `<polygon points="${scores.map((_, i) => pt(i, lv).join(',')).join(' ')}" fill="none" stroke="#d9d3f5"/>`;
  const poly = scores.map((s, i) => pt(i, (s.score ?? 0) / 100).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 ${W} 250" style="width:100%;max-width:340px;display:block;margin:auto">${g}<polygon points="${poly}" fill="rgba(244,243,240,.12)" stroke="#f4f3f0" stroke-width="2.5"/>${scores.map((s, i) => { const [x, y] = pt(i, 1.2); return `<text x="${x}" y="${y}" text-anchor="middle">${esc(s.label)}${s.score == null ? ' ?' : ' ' + s.score}</text>`; }).join('')}</svg>`;
}
function mriCard() {
  if (!GM) return ''; const m = GM.mri;
  return `<div class="card"><h3>Financial MRI</h3><div class="mut">Six scans of your money health. "?" means I don't have the numbers yet - I won't guess.</div>${radar(m.scores)}
  ${m.overall != null ? `<div style="text-align:center"><span class="big" style="font-size:34px">${m.overall}</span><span class="mut"> / 100 · ${esc(m.grade)}</span></div>` : ''}${m.focus ? `<div class="q"><b>Focus on: ${esc(m.focus.label)}.</b> ${esc(m.focus.treatment)}</div>` : ''}
  <button class="ghost" onclick="MRI_OPEN=!MRI_OPEN;render()">${MRI_OPEN ? 'Hide details' : 'See each scan'}</button>${MRI_OPEN ? m.scores.map(s => `<div class="row"><div style="flex:1"><b>${esc(s.label)}</b> ${s.score == null ? '<span class="pill missing">no data</span>' : `<span class="pill ${s.score >= 70 ? 'verified' : s.score >= 40 ? 'estimated' : 'missing'}">${s.score}</span>`}<div class="mut">${esc(s.diagnosis)}</div><div>→ ${esc(s.treatment)}</div></div></div>`).join('') : ''}<div class="note">${esc(m.note)}</div></div>`;
}
function lifeCard(full) {
  if (!GM) return ''; const evs = GM.lifeEvents, e = evs[LIFE_EV]; const r = LIFE_R && LIFE_R.event === LIFE_EV ? LIFE_R : null;
  return `<div class="card"><h3>Life simulator</h3><div class="mut">What would this do to my money? Pick a life event, adjust the numbers, and see if you're ready.</div><div class="lifechips" style="margin:10px 0">${Object.entries(evs).map(([k, v]) => `<a class="${k === LIFE_EV ? 'on' : ''}" onclick="LIFE_EV='${k}';render()">${esc(v.label)}</a>`).join('')}</div>
  ${[...e.fields, ...(e.optional || [])].map(([k, l]) => `<label class="mut" for="lf_${k}">${esc(l)}</label><input type="number" id="lf_${k}" value="${esc((r && r.inputs && r.inputs[k]) ?? '')}">`).join('')}<button onclick="runLife()">Simulate</button><div class="note">Every amount is yours - nothing is filled in. For the full picture (dates, per paycheck, three outlooks), use Simulate a decision.</div>
  ${r && !r.missing ? `<div class="q" style="margin-top:10px"><div class="row" style="border:0"><b>${esc(r.label)}</b><span class="pill ${r.ready ? 'verified' : r.readiness >= 40 ? 'estimated' : 'missing'}">readiness ${r.readiness}/100</span></div>
  <table class="t"><tr><th></th><th>Now</th><th>After</th></tr><tr><td>Monthly left over</td><td>${$$(r.before.surplus)}</td><td class="${r.after.surplus < 0 ? 'neg' : ''}">${$$(r.after.surplus)}</td></tr><tr><td>Savings</td><td>${$$(r.before.saved)}</td><td class="${r.after.saved < 0 ? 'neg' : ''}">${$$(r.after.saved)}</td></tr>${r.before.emergencyMonths != null ? `<tr><td>Months covered</td><td>${r.before.emergencyMonths}</td><td>${r.after.emergencyMonths}</td></tr>` : ''}</table>
  ${r.cashNeeded ? `<div class="mut" style="margin-top:6px">Cash needed to get through it: <b>${$$(r.cashNeeded)}</b>${r.runwayMonths != null ? ` · savings would last about ${r.runwayMonths} months after` : ''}</div>` : ''}<h3 style="font-size:15px;margin-top:10px">Your game plan</h3>${r.steps.map(s => `<div class="q">${esc(s)}</div>`).join('')}<div class="note">${r.assumptions.map(esc).join(' ')}</div></div>` : ''}</div>`;
}
async function runLife() { const e = GM.lifeEvents[LIFE_EV]; const params = Object.fromEntries(e.fields.map(([k]) => [k, $('#lf_' + k).value])); const r = await api('/api/game/life', 'POST', { event: LIFE_EV, params }); if (!r.ok) return toast(esc(r.j.error)); LIFE_R = r.j; render(); }
function futureX() { if (!GM) loadGM(); return mriCard() + _future() + lifeCard(); }
function life() { if (!GM) { loadGM(); return '<p class="mut">Loading…</p>'; } return lifeCard(true); }

/* ---------------- SPENDING additions: budget vs actual ---------------- */
const _spend = spend;
function budgetCard() {
  if (!BUD || (budMonth && BUD.month !== budMonth)) { api('/api/budget' + (budMonth ? '?month=' + budMonth : '')).then(r => { BUD = r.j; render(); }); return '<div class="card"><h3>Budget vs actual</h3><p class="mut">Loading…</p></div>'; }
  const b = BUD; if (!b.rows.length) return `<div class="card"><h3>Budget vs actual</h3><p class="mut">Add a statement or CSV and your monthly budget appears here.</p></div>`;
  return `<div class="card"><div class="row" style="border:0;padding:0"><h3>Budget vs actual</h3><select style="width:auto" onchange="budMonth=this.value;BUD=null;render()">${b.months.map(m => `<option ${m === b.month ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div class="mut">Spent ${$$(b.totalActual)} of ${$$(b.totalBudget)} planned. Tap a number to set your own budget.</div>
  ${b.rows.map(r => { const pct = r.budget ? Math.min(100, r.actual / r.budget * 100) : 100; const over = r.actual > r.budget + .005; return `<div class="row"><div style="flex:1"><div>${esc(r.category)} <span class="mut">(${esc(r.source)})</span></div><div class="bar" style="margin-top:4px"><i style="width:${pct}%;background:${over ? 'var(--bad)' : r.pct > 85 ? 'var(--warn)' : 'var(--ok)'}"></i></div></div><div style="text-align:right;min-width:120px"><b class="${over ? 'neg' : ''}">${$$(r.actual)}</b> / <a style="cursor:pointer;text-decoration:underline dotted" onclick="setBudget('${esc(r.category).replace(/'/g, '')}',${r.budget})">${$$(r.budget)}</a><div class="mut">${over ? $$(-r.left) + ' over' : $$(r.left) + ' left'}</div></div></div>`; }).join('')}<div class="note">${esc(b.note)} Going over isn't failure - it's information.</div></div>`;
}
async function setBudget(cat, cur) { const v = await vPrompt(`Monthly budget for ${cat} ($):`, cur); if (v == null || v === '') return; const r = await api('/api/budgets', 'POST', { category: cat, amount: +v }); if (!r.ok) return toast(esc(r.j.error)); BUD = null; render(); }
function unresolvedCard() { const u = S && S.unresolved; if (!u || !u.count) return ''; return `<div class="card"><b>Waiting for your answer</b><div class="mut" style="margin-top:4px">${u.count} item${u.count === 1 ? '' : 's'} (${$$(u.out)} out${u.in ? `, ${$$(u.in)} in` : ''}) look like money moving between your own accounts. They are not counted as spending or income until you say what they are.${S.spendingBounds && S.spendingBounds.unresolvedMonthly > 0 ? ` Spending per month: ${$$(S.spendingBounds.confirmedMonthly)} confirmed, up to ${$$(S.spendingBounds.upperMonthly)} if they all turn out to be spending.` : ''}</div><button class="ghost" style="margin-top:10px" onclick="tab='questions';render()">Answer now</button></div>`; }
function spendX() { return unresolvedCard() + (window.trendsCard ? '' : '') + budgetCard() + (window.trendsCard ? trendsCard() : '') + _spend(); }

/* ---------------- PLAN / INSIGHTS additions ---------------- */
const _plan = plan, _insights = insights;
function planX() {
  const s = S; const pk = (s.profile.payroll_keywords || {}).value || '';
  return _plan() + `<div class="card"><h3>Update a debt balance</h3><div class="mut">From your latest statement - this keeps payoff dates and boss health accurate.</div><select id="ub_d">${s.debts.map(d => `<option value="${d.id}">${esc(d.name)} (${$$(d.balance)})</option>`).join('')}</select><input id="ub_v" type="number" step="0.01" placeholder="New balance $"><button class="ghost" onclick="updBal()">Save balance</button></div>
  <div class="card"><h3>How your paycheck shows up</h3><div class="mut">If your pay deposit isn't labeled "payroll", type your employer's name as it appears on your statement (comma-separate several). Deposits matching it count as income.</div><input id="pk" value="${esc(pk)}" placeholder="e.g. Acme Corp"><button class="ghost" onclick="savePK()">Save</button></div>`;
}
async function updBal() { const id = $('#ub_d').value, v = $('#ub_v').value; if (!id || v === '') return; const r = await api('/api/debts/' + id, 'PUT', { balance: +v, prov_balance: 'verified' }); S = r.j; DP = null; render(); }
async function savePK() { const r = await api('/api/profile', 'POST', { key: 'payroll_keywords', value: $('#pk').value, provenance: 'verified', source: 'user' }); S = r.j; IN = null; render(); toast('Saved - deposits re-checked.'); }
function insightsX() {
  return _insights() + `<div class="card"><h3>Invoices (side income)</h3><div id="inv_l" class="mut">Loading…</div><div class="q"><input id="iv_c" placeholder="Client"><div class="g2"><input id="iv_a" type="number" placeholder="Amount $"><input id="iv_d" type="date" title="Due date"></div><button onclick="addInv()">Add invoice</button></div></div>`;
}
async function loadInv() { const r = await _api('/api/invoices'); const el = $('#inv_l'); if (!el) return; el.innerHTML = r.j.map(i => `<div class="row"><span>${esc(i.client)} <span class="mut">due ${esc(i.due || '-')}</span></span><span><b>${$$(i.amount)}</b> ${i.paid ? '<span class="pill verified">paid</span>' : `<button class="ghost" onclick="paidInv(${i.id})">Mark paid</button>`} <button class="ghost" onclick="delInv(${i.id})">✕</button></span></div>`).join('') || 'No invoices yet.'; }
async function addInv() { await api('/api/invoices', 'POST', { client: $('#iv_c').value || 'Client', amount: +$('#iv_a').value || 0, due: $('#iv_d').value || null, paid: 0 }); IN = null; render(); }
async function paidInv(id) { await api('/api/invoices/' + id, 'PUT', { paid: 1 }); IN = null; render(); }
async function delInv(id) { await api('/api/invoices/' + id, 'DELETE'); IN = null; render(); }

/* ---------------- COACH: lessons you can mark read ---------------- */
lessonsHtml = function () {
  if (!LN) { _api('/api/x/learn').then(r => { LN = r.j; const e = $('#lessons'); if (e) e.innerHTML = lessonsHtml(); }); return 'Loading…'; }
  const read = new Set(GM ? GM.lessonsRead : []);
  return LN.lessons.slice(0, 8).map(l => `<div class="q"><b>${esc(l.term)}</b> ${read.has(l.id) ? '<span class="pill verified">read</span>' : ''}<br>${esc(l.plain)}<br><span class="mut">${esc(l.why)}</span>${l.personal ? `<br><b>For you:</b> ${esc(l.personal)}` : ''}${read.has(l.id) ? '' : `<br><button class="ghost" style="margin-top:6px" onclick="readLesson('${l.id}',this)">I read this · +25 XP</button>`}</div>`).join('');
};
async function readLesson(id, btn) { const r = await _api('/api/game/lesson', 'POST', { id }); if (r.j.awarded) { toast('+25 XP · Lesson read'); btn.outerHTML = '<span class="pill verified">read</span>'; } refreshGame(false); }
function coachX() { if (!GM) loadGM(); return coachTab(); }

/* ---------------- DOCUMENTS: PDF, CSV, screenshots, sample data ---------------- */
const _docs = docs;
function docsX() {
  return `<div class="card" style="display:flex;gap:12px;align-items:center"><div style="color:var(--p)">${ICON('inbox', 30)}</div><div style="flex:1"><b>Easiest way: Add a month</b><div class="mut">Any bank's PDF, CSV or screenshot. You review every transaction before it's saved.</div></div><button onclick="AM=null;tab='addmonth';render()">Open</button></div><div class="card"><h3>Try it with sample data</h3><div class="mut">Not ready to add your own statements? Load four months of made-up data (a sample person with a car loan, two cards and rent) and click around. Clear it any time.</div><button class="ghost" onclick="loadSample()">Load sample data</button></div>` +
    _docs().replace('accept=".pdf,.txt,.csv"', 'accept=".pdf,.txt,.csv,image/*"').replace('Bank statements (Chime format), credit-card statements and paystubs are read; anything else is stored encrypted only. PDF or text.', 'Chime statements, any bank\'s CSV export, credit-card statements, paystubs and screenshots of them. PDF, CSV, text or image.').replace('Parsed on the server', LOCAL ? 'Read right here on your device (nothing is uploaded anywhere)' : 'Read on your computer');
}
async function fileText(f) {
  if (/\.(csv|txt)$/i.test(f.name) || /^text\//.test(f.type)) return await f.text();
  if (/^image\//.test(f.type)) { toast('Reading the screenshot… (first time takes ~10s)', 12000); return await ocr(f); }
  if ((/\.pdf$/i.test(f.name) || f.type === 'application/pdf') && window.VaultPDF) return await window.VaultPDF(f);
  return null;
}
/* F-87: the screenshot reader never comes from another site. The single file carries it inside (base64 blocks that are not run
   until a screenshot is read); the website and the server edition serve their own copy from ocr/. */
const ocrBytes = id => { const el = document.getElementById(id); if (!el) throw new Error('The text reader is missing from this copy.'); const s = atob(el.textContent.trim()); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function ocr(f) {
  try {
    const inl = !!window.VAULT_OCR_INLINE; const base = inl ? null : new URL(window.VAULT_OCR || 'ocr/', document.baseURI).href;
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = inl ? URL.createObjectURL(new Blob([ocrBytes('vocr-main')], { type: 'text/javascript' })) : base + 'tesseract.min.js'; s.onload = ok; s.onerror = () => no(new Error('Could not load the text reader.')); document.head.appendChild(s); });
    let opts;
    if (inl) { if (!window.__vocrWorker) { /* one worker script: the reading engine (so it is not fetched), the English data answered from memory (the library makes langPath
           absolute, so the marker is matched anywhere in the address), then the worker */
        const eng = document.getElementById('vocr-eng'); if (!eng) throw new Error('The text reader is missing from this copy.');
        const prelude = `self.__VOCR_ENG=${JSON.stringify(eng.textContent.trim())};(function(){var f=self.fetch;self.fetch=function(u,o){if(String(u).indexOf('/vault-ocr-eng/eng.traineddata')>=0){var s=atob(self.__VOCR_ENG),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return Promise.resolve(new Response(b))}return f.apply(self,arguments)}})();`;
        window.__vocrWorker = URL.createObjectURL(new Blob([ocrBytes('vocr-core'), '\n;', prelude, '\n;', ocrBytes('vocr-worker')], { type: 'text/javascript' })); }
      opts = { workerPath: window.__vocrWorker, workerBlobURL: false, langPath: 'vault-ocr-eng', cacheMethod: 'none' };
    } else opts = { workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, '') };
    const r = await window.Tesseract.recognize(f, 'eng', opts); return r.data.text;
  } catch (e) { toast('Could not read the image here: ' + esc(e.message) + ' Type the numbers on the Plan tab instead.', 6000); return ''; }
}
upload = async function () {
  const files = [...$('#file').files]; const out = []; EX = null;
  for (const f of files) {
    let text = null; try { text = await fileText(f); } catch (e) { text = null; }
    if (/^image\//.test(f.type) && !text) { out.push(`${esc(f.name)}: no text found.`); continue; }
    const b64 = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result.split(',')[1]); x.readAsDataURL(f); });
    const r = await api('/api/upload', 'POST', { name: f.name, mime: f.type, data: b64, text: text || undefined });
    if (r.ok && r.j.extraction && r.j.extraction.type !== 'unknown') { EX = r.j.extraction; exName = ''; }
    out.push(`${esc(f.name)}: ${r.ok ? `${r.j.found} found, ${r.j.added} new${r.j.format === 'csv' ? ` (CSV${r.j.skipped ? `, ${r.j.skipped} rows skipped` : ''}) - <span class="mut">${esc(r.j.note || '')}</span>` : r.j.reconciles ? ' · <b class="pos">reconciled to statement total</b>' : r.j.found ? ' · <b class="neg">did NOT reconcile - check it</b>' : ''}${r.j.warning ? ' ' + esc(r.j.warning) : ''}` : esc(r.j.error)}`);
    if (r.ok && r.j.state) S = r.j.state;
  }
  XD = null; BUD = null; const m = $('#upmsg'); if (m) m.innerHTML = out.join('<br>'); if (EX) return render(); loadDocs();
};
pasteIt = async function () { const r = await api('/api/paste', 'POST', { text: $('#paste').value }); $('#upmsg').innerHTML = r.ok ? `${r.j.found} found, ${r.j.added} new, ${r.j.format === 'csv' ? 'CSV (no totals to check against)' : r.j.reconciles ? 'reconciled' : 'did NOT reconcile'}` : esc(r.j.error); if (r.ok && r.j.state) S = r.j.state; XD = null; BUD = null; loadDocs(); };
async function loadSample() { if (!await vConfirm('Load four months of SAMPLE data into this profile? You can clear it later.')) return; const r = await api('/api/demo', 'POST'); if (!r.ok) return toast(esc(r.j.error)); S = r.j.state; XD = null; PD = null; DP = null; IN = null; BUD = null; tab = 'home'; render(); toast('Sample data loaded. Explore!'); }
async function clearSample() { if (!await vConfirm('Remove the sample data? Your avatar, level and keys stay.')) return; const r = await api('/api/demo', 'DELETE'); S = r.j.state; XD = null; PD = null; DP = null; IN = null; BUD = null; GM = null; render(); }

/* ---------------- PRIVACY: account, AI key, encrypted backup ---------------- */
let ME_INFO = null;
function privX() {
  if (!ME_INFO) { _api('/api/me').then(r => { ME_INFO = r.j; render(); }); return '<p class="mut">Loading…</p>'; }
  const m = ME_INFO;
  return `<div class="card"><h3>Your profile</h3><div class="mut">Name</div><input id="pn" value="${esc(m.name || '')}" maxlength="40"><label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:6px 0"><input type="checkbox" id="phid" style="width:auto" ${m.hidden ? 'checked' : ''}> Hide me from the "Who's checking in?" screen</label><button class="ghost" onclick="saveMe()">Save</button></div>
  <div class="card"><h3>Backup &amp; move your data</h3><div class="mut">${LOCAL ? '<b>Important:</b> your Vault lives only in this browser. If you clear browser data or lose this phone, it is gone. Download a backup now and then (it is encrypted with a password you choose).' : 'Download an encrypted backup you can restore here, on another computer, or in the browser version.'}</div>
  <div class="g2"><button onclick="backup()">Download encrypted backup</button><button class="ghost" onclick="$('#rf').click()">Restore from backup</button></div><input type="file" id="rf" accept=".vaultbackup,.json" style="display:none" onchange="restore(this.files[0])"><div id="bkmsg" class="note"></div></div>
  ${LOCAL && !window.VAULT_STANDALONE && location.protocol !== 'file:' ? `<div class="card"><h3>The whole app in one file</h3><div class="mut">Download The Vault as a single HTML file. Double-click it on any computer to open it - no server, no install, works offline (screenshot reading needs internet the first time). It contains the app only, none of your data; each copy keeps its own encrypted data in that browser. Move data with the backup file above.</div><a class="btn" style="display:inline-block;margin-top:8px;text-decoration:none" href="the-vault.html" download="the-vault.html">Download the-vault.html</a></div>` : ''}
  ${window.VAULT_VERSION ? `<div class="card"><h3>Version</h3><div class="mut">Build ${esc(VAULT_VERSION.commit)} · ${esc(VAULT_VERSION.built)}</div></div>` : ''}
  <div class="card"><h3>Your data</h3><p class="mut">No bank connection. ${LOCAL ? 'Everything is encrypted in this browser with a key only your password unlocks.' : 'Documents are encrypted with AES-256-GCM using a key only your password unlocks.'} You can export or erase everything.</p>
  <p class="mut">"Export (readable JSON)" is not encrypted. "Delete my Vault" erases ${esc(m.name || 'this')}${m.name ? "'s" : ''} Vault${LOCAL ? ' from this browser' : ''}: documents, accounts, transactions, bills, debts, goals, plans, reports and history. ${LOCAL ? "Other people's Vaults and backup files" : 'Backup files'} you downloaded are not touched.</p>
  <div class="g2"><button class="ghost" onclick="expReadable()">Export (readable JSON)</button><button class="danger" onclick="delAcct()">Delete my Vault…</button></div></div><div class="card"><h3>Activity log</h3><div id="aud" class="mut">Loading…</div></div><div class="card"><button class="ghost" style="width:100%" onclick="logout()">Lock &amp; sign out</button><div class="note">To switch to another person, lock and choose their profile.</div></div>`;
}
async function saveMe() { const r = await _api('/api/me', 'PUT', { name: $('#pn').value, hidden: $('#phid').checked }); if (!r.ok) return toast(esc(r.j.error)); ME_INFO = null; GM = null; toast('Saved.'); render(); }
async function saveKey(remove) { const r = await _api('/api/me', 'PUT', { aiKey: remove ? '' : $('#aik').value }); if (!r.ok) return toast(esc(r.j.error)); ME_INFO = null; toast(remove ? 'Key removed.' : 'Key saved.'); render(); }
const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }, b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function bkKey(pw, salt) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function bkSeal(pw, obj) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const pt = new TextEncoder().encode(JSON.stringify(obj));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await bkKey(pw, salt), pt));
  /* PD-01: open the file again with the typed password before offering it, so a backup that cannot be restored is never saved */
  const back = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await bkKey(pw, salt), ct)); if (back.length !== pt.length || back.some((x, i) => x !== pt[i])) throw new Error('The backup did not open again with its password.');
  return JSON.stringify({ vault: 'backup', v: 1, kdf: 'PBKDF2-SHA256-310000', salt: b64e(salt), iv: b64e(iv), data: b64e(ct) }); }
async function backup() {
  const r0 = await vDialog({ title: 'Download encrypted backup', ok: 'Encrypt and download', working: 'Encrypting…',
    text: 'Choose a backup password (10+ characters). You need it to restore this file; nobody can open the backup without it. Your Vault password is fine to use.',
    fields: [{ label: 'Backup password', type: 'password', autocomplete: 'new-password' }, { label: 'Backup password again', type: 'password', autocomplete: 'new-password' }],
    onSubmit: async ([pw, again]) => { if (pw.length < 10) return { error: 'Use 10 or more characters.', field: 0 }; if (pw !== again) return { error: 'The two passwords do not match. Nothing was downloaded.', field: 1 };
      const r = await _api('/api/export'); if (!r.ok) return { error: (r.j && r.j.error) || 'The backup could not be made. Nothing was downloaded.' }; return { file: await bkSeal(pw, r.j) }; } });
  if (!r0) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r0.result.file], { type: 'application/octet-stream' })); a.download = `vault-backup-${today()}.vaultbackup`; a.click();
  const m = $('#bkmsg'); if (m) m.textContent = 'Backup downloaded and checked: it opens with the password you chose. Keep the file and its password somewhere safe.'; localStorage.setItem('vault_last_backup', today());
}
async function restore(f) {
  const inp = $('#rf'); if (inp) inp.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch { return vAlert('That file is not a Vault backup. Nothing was changed.'); }
  let data = j;
  if (j.vault === 'backup') { const r = await vDialog({ title: 'Restore from backup', ok: 'Open backup', working: 'Opening…', text: `Enter the password that was chosen when ${f.name} was made.`, fields: [{ label: 'Backup password', type: 'password', autocomplete: 'off' }],
      onSubmit: async ([pw]) => { if (!pw) return { error: 'Enter the backup password.', field: 0 }; try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(j.iv) }, await bkKey(pw, b64d(j.salt)), b64d(j.data)); return { data: JSON.parse(new TextDecoder().decode(pt)) }; } catch { return { error: 'Wrong password, or the file is damaged. Nothing was changed.', field: 0 }; } } });
    if (!r) return; data = r.result.data; }
  if (!await vConfirm('Everything now in this profile is replaced by the backup. Your Vault password stays the same.\n\nIf you might want what is here now, cancel and download a backup of it first.', { title: 'Replace this profile with the backup?', ok: 'Replace with backup', danger: true })) return;
  const r = await _api('/api/import', 'POST', { data }); if (!r.ok) return vAlert(r.j.error || 'The backup could not be restored. Nothing was changed.'); S = r.j.state; XD = null; GM = null; PD = null; DP = null; IN = null; BUD = null; ME_INFO = null; tab = 'home'; render(); toast(`Restored ${r.j.transactions} transactions.`);
}

/* ---------------- navigation ---------------- */
const TABS2 = [['home', 'home', 'Home'], ['payday', 'payday', 'Payday'], ['debt', 'debt', 'Debt'], ['future', 'future', 'Future'], ['coach', 'coach', 'Coach'], ['me', null, 'Me']];
const SUB2 = ['spend', 'plan', 'insights', 'docs', 'council', 'priv', 'studio', 'life', 'addmonth', 'subs', 'cats'];
render = function () {
  const n = $('#nav'); if (!T) { n.style.display = 'none'; $('#app').innerHTML = auth(); return; }
  if (!S) { $('#app').innerHTML = '<p class="mut" style="text-align:center;margin-top:60px">Unlocking…</p>'; load(); return; }
  n.style.display = 'flex'; n.innerHTML = TABS2.map(([k, ic, l]) => `<a class="${tab === k || (k === 'me' && SUB2.includes(tab)) ? 'on' : ''}" onclick="tab='${k}';window.scrollTo(0,0);render()"><span class="ic">${ic ? ICON(ic, 22) : (GM ? av(GM.me.avatar, 22, GM.weather.mood, false).replace('class="vav', 'style="display:inline-block;vertical-align:middle" class="vav') : ICON('me', 22))}</span>${l}</a>`).join('');
  const screens = { ...(window.SCREENS3 || {}), home: window.homeV3 || homeX, payday, debt: debtX, future: futureX, coach: coachX, me, more: me, insights: insightsX, spend: spendX, plan: planX, docs: docsX, council, priv: privX, studio, life };
  const back = SUB2.includes(tab) ? `<a class="chip" onclick="tab='me';render()">‹ Me</a>` : '';
  $('#app').innerHTML = (['me', 'studio'].includes(tab) ? '' : topbar()) + back + (screens[tab] || homeX)();
  if (tab === 'spend') loadTx(); if (tab === 'docs') loadDocs(); if (tab === 'priv') loadAud(); if (tab === 'insights') loadInv();
  if (!GM && T && S) loadGM();
};
// Auto-lock: in the browser version the decrypted data is dropped after 15 minutes in the background.
if (LOCAL) { let hiddenAt = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (T && hiddenAt && Date.now() - hiddenAt > 15 * 60e3) { window.VaultLocal && window.VaultLocal.lock(); T = ''; S = null; GM = null; render(); } }); }
render();

/* Keyboard and screen reader: every input gets a name (its placeholder, title, or the text next to it), and anything clickable that is
   not a real button can be reached with Tab and used with Enter or Space. */
(function () {
  const short = t => { t = (t || '').replace(/\s+/g, ' ').trim(); return t && t.length <= 60 ? t : null; };
  const near = el => {
    const prev = el.previousElementSibling; if (prev && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(prev.tagName)) { const t = short(prev.textContent); if (t) return t; }
    const box = el.closest('.row,.q,.card'); const h = box && box.querySelector('b,h3,label,span'); if (h && !h.contains(el)) { const t = short(h.textContent); if (t) return t; }
    return null;
  };
  const fix = () => {
    for (const el of document.querySelectorAll('input:not([type=hidden]):not([aria-label]),select:not([aria-label]),textarea:not([aria-label])')) {
      if (el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`))) continue;
      const lab = el.getAttribute('placeholder') || el.getAttribute('title') || near(el) || (el.tagName === 'SELECT' ? 'Choose an option' : el.type === 'date' ? 'Date' : el.type === 'file' ? 'Choose a file' : null);
      if (lab) el.setAttribute('aria-label', lab);
    }
    for (const el of document.querySelectorAll('[onclick]:not(button):not(a[href]):not(input):not(select):not(option):not(textarea):not(label)')) { if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0'); if (!el.hasAttribute('role')) el.setAttribute('role', 'button'); }
  };
  document.addEventListener('keydown', e => { const el = e.target; if ((e.key === 'Enter' || e.key === ' ') && el && el.getAttribute && el.getAttribute('role') === 'button' && el.hasAttribute('onclick') && el.tagName !== 'BUTTON') { e.preventDefault(); el.click(); } });
  let queued = false; const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fix(); }); };
  const start = () => { fix(); new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
