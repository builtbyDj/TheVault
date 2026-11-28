/* Pig avatars: when the pig images are installed (public/pigs.js), choosing an avatar means picking one pig.
   Only the picker changes - every other screen stays the same and simply shows the chosen pig. */
'use strict';
(function () {
  const P = window.VAULT_PIGS; if (!P || !P.list || !P.list.length) return;
  const css = document.createElement('style');
  css.textContent = '.piggrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:10px;margin-top:10px}.pigtile{background:#000;border:1px solid #2c2c33;border-radius:16px;padding:4px;cursor:pointer;aspect-ratio:1;display:flex;align-items:center;justify-content:center}.pigtile img{width:100%;height:100%;object-fit:contain;border-radius:12px}.pigtile.on{box-shadow:0 0 0 3px var(--p);border-color:var(--p)}';
  document.head.appendChild(css);
  const grid = (current, onpick) => `<div class="piggrid">${P.list.map(id => `<div class="pigtile ${id === current ? 'on' : ''}" onclick="${onpick}('${id}')" title="${id}"><img src="${P.urls[id]}" alt="pig avatar" loading="lazy"></div>`).join('')}</div>`;
  const pick = () => P.list[Math.floor(Math.random() * P.list.length)];
  window.randomPigAvatar = () => ({ ...randomAvatar(), pig: pick() });
  // sign-up, step 2: pick a pig
  const _create = createFlow;
  createFlow = function () {
    if (AU.step === 1 || !AU.draft) return _create();
    const d = AU.draft; if (!d.avatar.pig || d.avatar.pig === 'none') d.avatar.pig = pick();
    return `<div class="card studio"><h3>Pick your avatar</h3><div class="mut">This is you in the Vault. Tap the one you like.</div><div class="prev">${av(d.avatar, 150, 'party')}</div>${grid(d.avatar.pig, 'pickPigCreate')}
      <div class="g2" style="margin-top:12px"><button onclick="createGo()">Create my Vault</button><button class="ghost" onclick="AU.draft.avatar=randomPigAvatar();render()">🎲 Surprise me</button></div><p class="note"><a style="cursor:pointer" onclick="AU.step=1;render()">‹ Back</a></p></div>`;
  };
  window.pickPigCreate = id => { AU.draft.avatar.pig = id; render(); };
  // Avatar Studio: same card, same buttons - the choices are the pigs
  studio = function () {
    if (!GM) { loadGM(); return '<p class="mut">Loading…</p>'; }
    if (!STU) STU = { cfg: { ...GM.me.avatar, pig: VaultArt.pigFor(GM.me.avatar) }, slot: 'pig' };
    const dirty = JSON.stringify(STU.cfg) !== JSON.stringify({ ...GM.me.avatar, pig: VaultArt.pigFor(GM.me.avatar) }) || GM.me.avatar.pig !== STU.cfg.pig;
    return `<div class="card studio"><div class="row" style="border:0;padding:0"><h3>🎨 Avatar Studio</h3><span class="stats"><span>🔑 ${GM.keys.balance}</span></span></div><div class="prev">${av(STU.cfg, 170, 'party')}</div>${grid(STU.cfg.pig, 'pickPigStudio')}
      <div class="g2" style="margin-top:14px"><button onclick="saveAvatar()" ${dirty ? '' : 'disabled style="opacity:.5"'}>Save my look</button><button class="ghost" onclick="STU=null;tab='me';render()">Done</button></div></div>`;
  };
  window.pickPigStudio = id => { STU.cfg.pig = id; render(); };
  render();
})();
