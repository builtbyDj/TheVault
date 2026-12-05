/* The Vault - Product DNA corrections (owner approval 2026-12-05), traced to docs/product-dna/AUDIT-2026-12-05.md.
   Built only from the existing components: cards, 16px inputs, white and outlined pill buttons, chips, the overlay box.
   No colour, type, layout or navigation changes.
     PD-01 backup password typed twice, masked, with Show     PD-02 forgotten password: what is possible, and removing a locked profile
     PD-03 change password                                    PD-04 automatic locking (default 10 minutes)
     PD-05 Lock & sign out on Me                              PD-06 keyboard focus ring (noir.css)
     PD-07 one delete flow: scope stated, name and password   PD-08 warning before the readable export
     PD-09 the app's own dialogs instead of browser pop-ups   PD-10 404 page and page description (build)
     OPT-1 how your data is handled, before sign-up           OPT-2 Help on Me                     OPT-3 = PD-09 */
'use strict';

/* Password fields with Show / Hide (pwToggle, pwField) live in vault-ui.js: the sign-in screen can draw before this file loads. */

/* ---------- the app's own dialog (PD-09, OPT-3) ----------
   vDialog({ title, text, html, fields: [{ label, type: text|password|number|checkbox, value, placeholder, autocomplete }],
             ok, cancel, danger, onSubmit(values) -> error | { error, field } | anything else to close })
   resolves to { values, result } or null when cancelled. Escape cancels, Enter submits, Tab stays inside, focus comes back. */
let VDLG = null;
function vDialog(o) {
  if (VDLG) VDLG.finish(null);
  return new Promise(resolve => {
    const prev = document.activeElement; const fields = o.fields || [];
    const el = document.createElement('div'); el.className = 'overlay'; el.id = 'vdlg';
    const fh = fields.map((f, i) => {
      const id = 'vdf' + i; const lab = f.label ? `<label for="${id}" class="mut" style="display:block;margin-top:8px">${esc(f.label)}</label>` : '';
      if (f.type === 'checkbox') return `<label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0;font-size:14px"><input type="checkbox" id="${id}" style="width:auto;flex:none"><span>${esc(f.label)}</span></label>`;
      const at = `placeholder="${esc(f.placeholder || '')}" autocomplete="${esc(f.autocomplete || 'off')}" aria-describedby="vdlg-e"${!f.label ? ` aria-labelledby="${o.title ? 'vdlg-t' : 'vdlg-d'}"` : ''} value="${esc(f.value == null ? '' : f.value)}"`;
      return lab + (f.type === 'password' ? pwField(id, at) : `<input id="${id}" type="text"${f.type === 'number' ? ' inputmode="decimal"' : ''} ${at}>`);
    }).join('');
    el.innerHTML = `<div class="box" role="dialog" aria-modal="true" ${o.title ? 'aria-labelledby="vdlg-t"' : 'aria-label="The Vault"'} aria-describedby="vdlg-d" style="text-align:left">`
      + (o.title ? `<h3 id="vdlg-t" style="margin:0 0 6px">${esc(o.title)}</h3>` : '')
      + `<div id="vdlg-d" style="white-space:pre-line">${o.html || esc(o.text || '')}</div>${fh}<p id="vdlg-e" class="neg" role="alert" style="min-height:0;margin:8px 0 0"></p>`
      + `<div class="g2" style="margin-top:12px"><button id="vdlg-ok" class="${o.danger ? 'danger' : ''}">${esc(o.ok || 'OK')}</button>${o.cancel === false ? '' : `<button class="ghost" id="vdlg-no">${esc(o.cancel || 'Cancel')}</button>`}</div></div>`;
    const box = el.querySelector('.box'); const inputs = fields.map((f, i) => el.querySelector('#vdf' + i)); const errEl = el.querySelector('#vdlg-e'); const okB = el.querySelector('#vdlg-ok'), noB = el.querySelector('#vdlg-no');
    let busy = false;
    const vals = () => fields.map((f, i) => f.type === 'checkbox' ? inputs[i].checked : inputs[i].value);
    const finish = v => { if (!VDLG || VDLG.el !== el) return; VDLG = null; el.remove(); document.removeEventListener('keydown', key, true); if (prev && prev.focus && document.contains(prev)) prev.focus(); resolve(v); };
    const showErr = e => { const m = typeof e === 'string' ? e : e && e.error; const fi = e && typeof e === 'object' && e.field != null ? (typeof e.field === 'number' ? e.field : fields.findIndex(f => f.name === e.field)) : -1;
      inputs.forEach((x, i) => { if (x) x.setAttribute('aria-invalid', String(i === fi)); }); errEl.textContent = m || ''; if (fi >= 0 && inputs[fi]) inputs[fi].focus(); };
    const submit = async () => { if (busy) return; const v = vals(); if (!o.onSubmit) return finish({ values: v });
      busy = true; okB.disabled = true; const lbl = okB.textContent; okB.textContent = o.working || 'Working…'; showErr(''); let r;
      try { r = await o.onSubmit(v); } catch (e) { r = { error: 'Something went wrong: ' + e.message + ' Nothing was changed.' }; }
      busy = false; okB.disabled = false; okB.textContent = lbl;
      if (r && (typeof r === 'string' || r.error)) return showErr(r); finish({ values: v, result: r }); };
    const key = e => { if (!VDLG || VDLG.el !== el) return;
      if (e.key === 'Escape' && !busy) { e.preventDefault(); finish(null); return; }
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); submit(); return; }
      if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input,a[href],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } };
    okB.onclick = submit; if (noB) noB.onclick = () => { if (!busy) finish(null); };
    el.addEventListener('click', e => { if (e.target === el && !busy && !fields.length) finish(null); });
    document.addEventListener('keydown', key, true); document.body.appendChild(el); VDLG = { el, finish, busy: () => busy };
    (inputs.find(x => x && x.type !== 'checkbox') || (o.danger && noB) || okB).focus();
  });
}
/* A confirmation that erases something (Delete, Remove, Clear, Forget, Permanently) gets the red outlined button and names the action. */
const vConfirm = (text, o = {}) => { const d = /^(Delete|Remove|Clear|Forget|Permanently)\b/.exec(String(text)); return vDialog({ title: o.title, text, ok: o.ok || (d ? (d[1] === 'Permanently' ? 'Delete' : d[1]) : 'OK'), cancel: o.cancel, danger: o.danger != null ? o.danger : !!d }).then(r => !!r); };
const vPrompt = (text, def, o = {}) => vDialog({ title: o.title, text, fields: [{ value: def == null ? '' : def, type: o.type || 'text', placeholder: o.placeholder }], ok: o.ok || 'OK' }).then(r => r ? r.values[0] : null);
const vAlert = (text, o = {}) => vDialog({ title: o.title, text, ok: o.ok || 'OK', cancel: false }).then(() => undefined);

/* ---------- OPT-1: how your data is handled (true for this build; see the evidence report) ---------- */
function privacyText() {
  const L = !!window.VAULT_LOCAL;
  return [
    L ? '<b>Where it is kept.</b> Everything you add stays in this browser on this device. There is no Vault server and no online account: nothing you type or upload is sent anywhere.' : '<b>Where it is kept.</b> In this edition your Vault is kept by the Vault program running on this computer.',
    L ? '<b>How it is protected.</b> Each person\'s Vault is encrypted with AES-256 using a key made from their password (PBKDF2, 310,000 rounds). Stored documents are encrypted a second time inside it. The password itself is not stored anywhere.' : '<b>How it is protected.</b> Stored documents are encrypted with AES-256 using a key that only your password unlocks.',
    L ? '<b>What is not encrypted.</b> So the "Who\'s checking in?" screen can show it: each profile\'s name, avatar, level, the email if you gave one, and whether it is hidden. Also the date of your last backup.' : '',
    '<b>Not used.</b> No bank connection, no AI service, no advertising, no analytics, no tracking. Reminders are a calendar file you choose to save; the Vault sends no texts, emails or notifications.',
    L ? '<b>The website.</b> If you use the website version, GitHub Pages delivers the app files to your browser like any website. Your Vault never goes there. The text-reading program for screenshots comes with the app itself (inside the single file, or from the same website), so reading a screenshot downloads nothing from anywhere else; the picture is read on your device and is not sent.' : '',
    '<b>Backups and exports.</b> An encrypted backup needs the backup password you choose. "Export (readable JSON)" is NOT encrypted: anyone with that file can read it.',
    '<b>Forgotten passwords.</b> Nobody can recover a forgotten password or the data it protects, not even the people who made The Vault. Keep an encrypted backup.',
    L ? '<b>Deleting.</b> Deleting your account erases your Vault from this browser at once. Clearing this browser\'s site data also erases every Vault in it. Backup files you saved are not touched; delete those yourself.' : '<b>Deleting.</b> Deleting your account erases your records from this Vault at once.'
  ].filter(Boolean).map(p => `<p style="margin:0 0 8px">${p}</p>`).join('');
}
function privacyInfo() { return vDialog({ title: 'How The Vault handles your data', html: privacyText(), ok: 'Close', cancel: false }); }

/* ---------- PD-02: forgotten password ---------- */
let FORGOT = null;
function forgotPw() {
  const L = !!window.VAULT_LOCAL; const sel = AU.profiles && AU.profiles.find(p => p.id === AU.sel); const nm = sel ? sel.name : AU.mode === 'login' ? (($('#ln') || {}).value || '').trim() : '';
  FORGOT = L && nm ? { who: sel ? { id: sel.id } : { name: nm }, nm } : null;
  return vDialog({ title: 'Forgot your password?', ok: 'Close', cancel: false, html: `<p style="margin:0 0 8px">A Vault password cannot be reset or recovered, by you or by anyone else. It is the only key to the encryption, and it is not stored anywhere.</p>`
    + `<p style="margin:0 0 6px"><b>What you can do</b></p><ol style="margin:0 0 8px 18px;padding:0"><li>Try the passwords you might have used. After 5 wrong tries, wait 5 minutes.</li>`
    + `<li>If you have an encrypted backup file (.vaultbackup) and remember its backup password: create a new Vault, then on Me open Privacy, backup &amp; account and choose Restore from backup.</li>`
    + `<li>Without the password or a backup, the data in this Vault cannot be recovered.${FORGOT ? ' You can remove the locked profile from this device so it no longer appears here.' : ''}</li></ol>`
    + (FORGOT ? `<button class="danger" id="forgot-remove" style="width:100%" onclick="forgotRemove()">Remove ${esc(nm)}'s profile from this device…</button>` : '') });
}
function forgotRemove() { const f = FORGOT; if (!f) return; if (VDLG) VDLG.finish(null); removeLocked(f.who, f.nm); }
function removeLocked(who, nm) {
  return vDialog({ title: `Remove ${nm}'s profile from this device?`, danger: true, ok: 'Remove profile permanently',
    text: `This erases ${nm}'s Vault from this browser: documents, accounts, transactions, bills, debts, goals, plans and history. Nobody can recover it afterwards.\n\nIf this is not your profile, stop: it belongs to someone else who uses this device.\n\nOther people's Vaults and any backup files are not touched.`,
    fields: [{ name: 'confirmName', label: `Type the profile's name (${nm}) to confirm`, autocomplete: 'off' }, { name: 'acknowledge', type: 'checkbox', label: `I understand that ${nm}'s data will be erased and cannot be recovered.` }],
    onSubmit: async ([typed, ack]) => { if (!typed.trim()) return { error: 'Type the profile\'s name to confirm. Nothing was removed.', field: 0 }; if (!ack) return { error: 'Tick the box to confirm you understand. Nothing was removed.', field: 1 };
      const r = await _api('/api/profiles/remove', 'POST', { ...who, confirmName: typed, acknowledge: true }); return r.ok ? r.j : { error: r.j.error, field: r.j.field === 'acknowledge' ? 1 : 0 }; }
  }).then(r => { if (!r) return; AU = { profiles: null, sel: null, mode: 'pick', step: 1, draft: null, err: '' }; render(); toast(`${esc(nm)}'s profile was removed from this device.`); });
}

/* ---------- PD-03: change password ---------- */
function changePw() {
  return vDialog({ title: 'Change password', ok: 'Change password', working: 'Re-encrypting…',
    text: 'Your Vault is encrypted again with the new password. Nothing is lost if this is interrupted: until the new password is saved, the current one keeps working.\n\nBackups you already downloaded keep their own backup password.',
    fields: [{ name: 'current', label: 'Current password', type: 'password', autocomplete: 'current-password' }, { name: 'next', label: 'New password (10+ characters)', type: 'password', autocomplete: 'new-password' }, { name: 'again', label: 'New password again', type: 'password', autocomplete: 'new-password' }],
    onSubmit: async ([cur, nxt, again]) => { if (!cur) return { error: 'Enter your current password.', field: 0 }; if (nxt.length < 10) return { error: 'The new password needs 10 or more characters.', field: 1 }; if (nxt !== again) return { error: 'The two new passwords do not match.', field: 2 }; if (nxt === cur) return { error: 'The new password must be different from the current one.', field: 1 };
      const r = await _api('/api/password', 'POST', { current: cur, next: nxt }); return r.ok ? r.j : { error: r.j.error, field: r.j.field === 'next' ? 1 : 0 }; }
  }).then(r => { if (r) toast('Password changed. Use the new password next time you unlock.', 5000); });
}

/* ---------- PD-07: one delete flow (Me and Privacy, backup & account) ---------- */
async function delAcct() {
  const nm = String((GM && GM.me && GM.me.name) || '').trim(); const L = !!window.VAULT_LOCAL;
  const r = await vDialog({ title: `Delete ${nm ? nm + "'s" : 'this'} Vault permanently?`, danger: true, ok: 'Delete permanently', working: 'Deleting…',
    text: `Deleted: everything in ${nm ? nm + "'s" : 'this'} Vault${L ? ' in this browser' : ''}: documents, accounts, transactions, bills, debts, goals, plans, reports, history, avatar, level and keys. This cannot be undone.\n\nNot deleted: ${L ? 'other people\'s Vaults on this device, and ' : ''}backup files you downloaded (delete those yourself if you want them gone).`,
    fields: [...(nm ? [{ name: 'name', label: `Type your name (${nm}) to confirm`, autocomplete: 'off' }] : []), { name: 'password', label: 'Your password', type: 'password', autocomplete: 'current-password' }],
    onSubmit: async v => { const typed = nm ? v[0] : null, pw = v[nm ? 1 : 0];
      if (nm && typed.trim().toLowerCase() !== nm.toLowerCase()) return { error: 'The name did not match. Nothing was deleted.', field: 0 }; if (!pw) return { error: 'Enter your password. Nothing was deleted.', field: nm ? 1 : 0 };
      const x = await _api('/api/account', 'DELETE', { password: pw }); return x.ok ? x.j : { error: (x.j && x.j.error) || 'Your account could not be deleted. Nothing was changed.', field: nm ? 1 : 0 }; } });
  if (!r) return; await logout(); toast('Your account and everything in it were deleted from this browser.');
}

/* ---------- PD-08: the readable export says what it is ---------- */
async function expReadable() {
  const ok = await vConfirm('This file is NOT encrypted. Anyone who opens it can read every figure in your Vault: accounts, balances, transactions, debts and income.\n\nTo keep a copy safe, use Download encrypted backup instead.', { title: 'Download a readable copy?', ok: 'Download readable file' });
  if (ok) exp();
}

/* ---------- PD-04: automatic locking ----------
   Locks after the chosen minutes without a tap, click, key or scroll (10 unless you choose Off, 5, 15 or 30). A minute before,
   a notice says so; any activity keeps the Vault open. It never locks while a request or an import is running: it waits for
   it to finish. Locking saves first (the same as Lock & sign out), so saved work is never lost. */
const AL = { min: 10, last: Date.now(), warned: false, inflight: 0, busy: 0, loadedFor: null };
{ const of = window.fetch; window.fetch = async function (input, init) { const u = String(typeof input === 'string' ? input : input && input.url || ''); const track = /\/api\//.test(u) && !/\/api\/logout/.test(u); if (track) AL.inflight++; try { return await of.apply(this, arguments); } finally { if (track) AL.inflight--; } }; }
for (const fn of ['upload', 'reReadStored', 'pasteIt']) if (typeof window[fn] === 'function') { const f0 = window[fn]; window[fn] = async function () { AL.busy++; try { return await f0.apply(this, arguments); } finally { AL.busy--; AL.last = Date.now(); } }; }
function alActivity() { AL.last = Date.now(); if (AL.warned) { AL.warned = false; const w = $('#alwarn'); if (w) w.remove(); } }
/* PD-06: a link that acts as a button (role="button", e.g. the auto-lock chips) is pressed with Enter or Space, as a real button is */
document.addEventListener('keydown', e => { const t = e.target; if (!t || !t.getAttribute || t.getAttribute('role') !== 'button' || /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } });
['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, alActivity, { capture: true, passive: true }));
async function alLoad() { AL.loadedFor = T; const r = await _api('/api/security').catch(() => null); if (r && r.ok && T === AL.loadedFor) AL.min = r.j.autolockMinutes; }
async function alCheck() {
  if (!T || !S) return; if (AL.loadedFor !== T) { AL.last = Date.now(); return alLoad(); } if (!AL.min) return;
  const idle = Date.now() - AL.last, lim = AL.min * 60000;
  if (idle >= lim) { if (AL.inflight || AL.busy || (VDLG && VDLG.busy())) return; return alLock(); }
  if (idle >= lim - 60000 && !AL.warned) { AL.warned = true; const w = document.createElement('div'); w.id = 'alwarn'; w.className = 'toast on'; w.setAttribute('role', 'status'); w.textContent = 'For your privacy, the Vault locks in 1 minute. Tap anywhere to keep it open.'; document.body.appendChild(w); }
}
async function alLock() { const m = AL.min; if (VDLG) VDLG.finish(null); try { closeOverlay(); } catch (e) {} const w = $('#alwarn'); if (w) w.remove(); AL.warned = false; AL.loadedFor = null;
  await logout(); AU.notice = `Locked after ${m} minute${m === 1 ? '' : 's'} without activity. Your work was saved.`; render(); }
setInterval(alCheck, 10000); document.addEventListener('visibilitychange', () => { if (!document.hidden) alCheck(); });
async function setAutolock(v) { const r = await _api('/api/security', 'PUT', { autolockMinutes: v }); if (!r.ok) return toast(esc(r.j.error)); AL.min = v; AL.last = Date.now(); render(); toast(v ? `The Vault now locks after ${v} minutes without activity.` : 'Automatic locking is off. Lock & sign out when you step away.', 4000); }
function securityCard() {
  const ch = [[0, 'Off'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min']];
  return `<div class="card" id="seccard"><h3>Account security</h3><div class="mut">Automatic locking: after this long without activity the Vault locks and asks for your password. Your work is saved first.</div>`
    + `<div class="lifechips" role="group" aria-label="Automatic locking" style="margin:8px 0">${ch.map(([v, l]) => `<a role="button" tabindex="0" aria-pressed="${AL.min === v}" class="${AL.min === v ? 'on' : ''}" onclick="setAutolock(${v})">${l}</a>`).join('')}</div>`
    + `<div class="mut" style="margin-top:10px">Password: change it if someone may have seen it. Your Vault is encrypted again with the new one.</div><button class="ghost" style="margin-top:8px" onclick="changePw()">Change password</button></div>`;
}

/* ---------- PD-05 Lock & sign out and OPT-2 Help, at the bottom of Me ---------- */
function helpCard() {
  return `<div class="card more" id="mehelp"><h3>Help</h3>`
    + `<a onclick="tab='guide';render()"><span>How The Vault works<div class="mut" style="font-weight:400">What each screen does and where numbers come from</div></span><span>›</span></a>`
    + `<a onclick="privacyInfo()"><span>How your data is handled<div class="mut" style="font-weight:400">What is stored, where, and what is never sent</div></span><span>›</span></a>`
    + `<a onclick="tab='priv';render()"><span>Privacy, backup &amp; account<div class="mut" style="font-weight:400">Backup, restore, change password, automatic locking</div></span><span>›</span></a>`
    + `<a onclick="forgotHelp()"><span>Passwords and recovery<div class="mut" style="font-weight:400">What to do if a password is forgotten</div></span><span>›</span></a>`
    + `<button class="ghost" style="width:100%;margin-top:10px" onclick="logout()">Lock &amp; sign out</button></div>`;
}
function forgotHelp() { return vDialog({ title: 'Passwords and recovery', html: `<p style="margin:0 0 8px">Your password is the only key to your Vault's encryption and is not stored anywhere, so it cannot be reset or recovered by anyone.</p><p style="margin:0 0 8px">Protect yourself now: download an encrypted backup (Privacy, backup &amp; account) and keep its backup password somewhere safe. With a backup, a forgotten password costs you nothing: create a new Vault and restore the backup into it.</p><p style="margin:0">You can change your password at any time on Privacy, backup &amp; account.</p>`, ok: 'Close', cancel: false }); }
{ const _meSEC = me; me = function () { const h = _meSEC(); if (!GM) return h; const at = h.indexOf('<div class="card" id="delacct">'); return at < 0 ? h + helpCard() : h.slice(0, at) + helpCard() + h.slice(at); }; }
{ const _privSEC = privX; privX = function () { const h = _privSEC(); if (!ME_INFO) return h; if (AL.loadedFor !== T) alLoad().then(() => { if (tab === 'priv') render(); }); return securityCard() + h; }; window.SCREENS3 = { ...(window.SCREENS3 || {}), priv: privX }; }
