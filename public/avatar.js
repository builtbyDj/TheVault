/* The Vault - animated SVG avatars and debt-boss monsters. No images, no network: everything is drawn here. */
(function () {
  'use strict';
  const COLORS = { violet: '#8B6CFF', teal: '#2fd0b0', coral: '#ff6b9a', amber: '#ffb44d', sky: '#4aa3ff', mint: '#7ee0a1', cocoa: '#a8775a', ink: '#3b3f6b', gold: '#f5c542' };
  const BGS = { lavender: ['#efeaff', '#d9ceff'], sunset: ['#ffd3a5', '#fd6585'], ocean: ['#a1e3ff', '#3a7bd5'], forest: ['#c6f1c0', '#2f8f6b'], galaxy: ['#3b1d78', '#0b0b2b'], vault: ['#fff2b8', '#d99a1e'] };
  let uid = 0;
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const t = f < 0 ? 0 : 255, p = Math.abs(f); r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b); return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1); };

  function body(sp, c, d, id) {
    const belly = shade(c, 0.45);
    switch (sp) {
      case 'cat': return `<path d="M27 40 L31 17 L45 31 Z" fill="${c}"/><path d="M73 40 L69 17 L55 31 Z" fill="${c}"/><path d="M31 33 L33 23 L40 30Z" fill="${shade(c, 0.5)}"/><path d="M69 33 L67 23 L60 30Z" fill="${shade(c, 0.5)}"/><ellipse cx="50" cy="55" rx="27" ry="25" fill="url(#bd${id})"/><path d="M26 60 h-9 M26 64 h-8 M74 60 h9 M74 64 h8" stroke="${d}" stroke-width="1.4" stroke-linecap="round"/>`;
      case 'bot': return `<line x1="50" y1="26" x2="50" y2="15" stroke="${d}" stroke-width="2.5"/><circle class="av-led" cx="50" cy="13" r="3.5" fill="#ff5d7a"/><rect x="23" y="27" width="54" height="50" rx="14" fill="url(#bd${id})"/><rect x="18" y="45" width="6" height="14" rx="3" fill="${d}"/><rect x="76" y="45" width="6" height="14" rx="3" fill="${d}"/><rect x="31" y="35" width="38" height="30" rx="9" fill="${shade(c, -0.55)}" opacity=".85"/>`;
      case 'bear': return `<circle cx="29" cy="32" r="9" fill="${c}"/><circle cx="71" cy="32" r="9" fill="${c}"/><circle cx="29" cy="32" r="4.5" fill="${belly}"/><circle cx="71" cy="32" r="4.5" fill="${belly}"/><circle cx="50" cy="54" r="27" fill="url(#bd${id})"/><ellipse cx="50" cy="65" rx="12" ry="8.5" fill="${belly}"/><ellipse cx="50" cy="61" rx="3.5" ry="2.4" fill="${d}"/>`;
      case 'owl': return `<path d="M27 32 L30 18 L41 28 Z" fill="${d}"/><path d="M73 32 L70 18 L59 28 Z" fill="${d}"/><ellipse cx="50" cy="54" rx="26" ry="27" fill="url(#bd${id})"/><ellipse cx="50" cy="67" rx="15" ry="12" fill="${belly}"/><path d="M42 68 q2 2 4 0 M50 70 q2 2 4 0 M46 74 q2 2 4 0" stroke="${shade(c, 0.1)}" fill="none" stroke-width="1.2"/><path d="M47 58 L50 63 L53 58 Z" fill="#ffb44d"/>`;
      case 'fox': return `<path d="M25 44 L28 15 L46 33 Z" fill="${c}"/><path d="M75 44 L72 15 L54 33 Z" fill="${c}"/><path d="M29 36 L30 22 L40 31Z" fill="#fff" opacity=".7"/><path d="M71 36 L70 22 L60 31Z" fill="#fff" opacity=".7"/><path d="M50 80 C30 80 22 62 24 48 C26 36 38 30 50 30 C62 30 74 36 76 48 C78 62 70 80 50 80 Z" fill="url(#bd${id})"/><path d="M50 80 C40 80 32 71 33 63 C39 66 45 64 50 70 C55 64 61 66 67 63 C68 71 60 80 50 80Z" fill="#fff"/><ellipse cx="50" cy="68" rx="3.2" ry="2.3" fill="${d}"/>`;
      case 'ghost': return `<path d="M24 54 C24 36 36 26 50 26 C64 26 76 36 76 54 L76 80 Q70 74 64 80 Q57 74 50 80 Q43 74 36 80 Q30 74 24 80 Z" fill="url(#bd${id})" opacity=".96"/>`;
      case 'dragon': return `<path d="M20 52 C8 40 10 30 14 24 C18 34 24 38 30 42Z" fill="${shade(c, -0.2)}"/><path d="M80 52 C92 40 90 30 86 24 C82 34 76 38 70 42Z" fill="${shade(c, -0.2)}"/><path d="M35 33 L31 14 L44 29Z" fill="#ffe08a"/><path d="M65 33 L69 14 L56 29Z" fill="#ffe08a"/><ellipse cx="50" cy="55" rx="27" ry="25" fill="url(#bd${id})"/><ellipse cx="50" cy="68" rx="14" ry="9" fill="${belly}"/><circle cx="45" cy="66" r="1.5" fill="${d}"/><circle cx="55" cy="66" r="1.5" fill="${d}"/><path d="M44 30 L47 25 L50 30 L53 25 L56 30" fill="none" stroke="${shade(c, -0.25)}" stroke-width="2"/>`;
      default: return `<path class="av-wob" d="M50 26 C69 26 78 40 78 55 C78 71 67 80 50 80 C33 80 22 71 22 55 C22 40 31 26 50 26Z" fill="url(#bd${id})"/>`;
    }
  }
  function eyes(e, mood, sp) {
    const y = sp === 'bot' ? 48 : sp === 'owl' ? 46 : 51, L = 41, R = 59, ink = sp === 'bot' ? '#7ef0ff' : '#1c1b2e';
    if (sp === 'owl') { const ring = `<circle cx="${L - 1}" cy="${y}" r="8.5" fill="#fff"/><circle cx="${R + 1}" cy="${y}" r="8.5" fill="#fff"/>`; return ring + `<g class="av-blink">${e === 'sleepy' ? `<path d="M${L - 6} ${y} h11 M${R - 4} ${y} h11" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>` : `<circle cx="${L - 1}" cy="${y}" r="4" fill="${ink}"/><circle cx="${R + 1}" cy="${y}" r="4" fill="${ink}"/><circle cx="${L}" cy="${y - 1.5}" r="1.3" fill="#fff"/><circle cx="${R + 2}" cy="${y - 1.5}" r="1.3" fill="#fff"/>`}</g>`; }
    if (e === 'happy' || (mood === 'party' && e === 'round')) return `<path d="M${L - 5} ${y + 1} q5 -7 10 0 M${R - 5} ${y + 1} q5 -7 10 0" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    if (e === 'sleepy') return `<g class="av-blink"><path d="M${L - 5} ${y} q5 4 10 0 M${R - 5} ${y} q5 4 10 0" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
    if (e === 'wink') return `<g class="av-blink"><circle cx="${L}" cy="${y}" r="3.6" fill="${ink}"/><circle cx="${L + 1.2}" cy="${y - 1.3}" r="1.2" fill="#fff"/></g><path d="M${R - 5} ${y} q5 -5 10 0" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    const sparkle = e === 'sparkle' ? `<path d="M${L + 1.5} ${y - 3.5} l.8 1.6 1.6 .8 -1.6 .8 -.8 1.6 -.8 -1.6 -1.6 -.8 1.6 -.8z M${R + 1.5} ${y - 3.5} l.8 1.6 1.6 .8 -1.6 .8 -.8 1.6 -.8 -1.6 -1.6 -.8 1.6 -.8z" fill="#fff"/>` : `<circle cx="${L + 1.3}" cy="${y - 1.4}" r="1.3" fill="#fff"/><circle cx="${R + 1.3}" cy="${y - 1.4}" r="1.3" fill="#fff"/>`;
    const r = e === 'sparkle' ? 4.6 : 3.8;
    return `<g class="av-blink"><circle cx="${L}" cy="${y}" r="${r}" fill="${ink}"/><circle cx="${R}" cy="${y}" r="${r}" fill="${ink}"/>${sparkle}</g>`;
  }
  function mouth(m, mood, sp) {
    const y = sp === 'bot' ? 59 : sp === 'owl' ? 999 : sp === 'bear' || sp === 'fox' ? 72 : 62; if (y > 100) return '';
    const ink = sp === 'bot' ? '#7ef0ff' : '#1c1b2e';
    if (mood === 'worried') return `<path d="M44 ${y + 3} q6 -5 12 0" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    if (m === 'grin' || mood === 'party') return `<path d="M42 ${y - 1} q8 10 16 0 z" fill="${ink}"/><path d="M45 ${y + 2.5} q5 3 10 0" fill="#ff8fa8"/>`;
    if (m === 'o') return `<ellipse cx="50" cy="${y + 1}" rx="3.2" ry="3.8" fill="${ink}"/>`;
    if (m === 'cat') return `<path d="M43 ${y} q3.5 4 7 0 q3.5 4 7 0" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    return `<path d="M43 ${y} q7 7 14 0" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  function hat(h, c) {
    switch (h) {
      case 'cap': return `<path d="M27 35 C28 20 72 20 73 35 Z" fill="#4aa3ff"/><path d="M50 35 L86 35 Q84 40 70 39 L50 38Z" fill="#2653d4"/><circle cx="50" cy="22" r="2.5" fill="#2653d4"/>`;
      case 'beanie': return `<path d="M26 38 C26 16 74 16 74 38 Z" fill="#ff6b9a"/><rect x="24" y="34" width="52" height="8" rx="4" fill="#d9406f"/><circle cx="50" cy="15" r="5" fill="#fff"/>`;
      case 'party': return `<path d="M38 32 L50 4 L62 32 Z" fill="#ffb44d"/><circle cx="46" cy="22" r="2" fill="#ff6b9a"/><circle cx="54" cy="16" r="2" fill="#2fd0b0"/><circle cx="51" cy="27" r="2" fill="#8B6CFF"/><circle class="av-twinkle" cx="50" cy="4" r="3.5" fill="#ff6b9a"/>`;
      case 'top': return `<rect x="34" y="8" width="32" height="24" rx="3" fill="#2b2850"/><rect x="34" y="24" width="32" height="5" fill="#d9406f"/><ellipse cx="50" cy="32" rx="26" ry="5" fill="#2b2850"/>`;
      case 'wizard': return `<path d="M30 34 L54 0 L70 34 Z" fill="#4B2FD6"/><ellipse cx="50" cy="34" rx="25" ry="5" fill="#3b22b8"/><path class="av-twinkle" d="M52 16 l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z" fill="#ffe08a"/>`;
      case 'crown': return `<path d="M30 33 L32 14 L41 24 L50 10 L59 24 L68 14 L70 33 Z" fill="#f5c542" stroke="#d99a1e" stroke-width="1.5"/><circle cx="50" cy="26" r="3" fill="#ff5d7a"/><circle cx="38" cy="28" r="2" fill="#4aa3ff"/><circle cx="62" cy="28" r="2" fill="#2fd0b0"/>`;
      case 'halo': return `<ellipse class="av-halo" cx="50" cy="16" rx="18" ry="5" fill="none" stroke="#ffe08a" stroke-width="3.5"/>`;
      default: return '';
    }
  }
  function glasses(g, sp) {
    const y = sp === 'bot' ? 48 : sp === 'owl' ? 46 : 51;
    if (g === 'round') return `<g fill="none" stroke="#2b2850" stroke-width="2"><circle cx="41" cy="${y}" r="7"/><circle cx="59" cy="${y}" r="7"/><path d="M48 ${y} h4"/></g>`;
    if (g === 'shades') return `<path d="M31 ${y - 5} h16 q1 10 -8 10 q-8 0 -8 -10z M53 ${y - 5} h16 q0 10 -8 10 q-9 0 -8 -10z" fill="#1c1b2e"/><path d="M47 ${y - 4} h6" stroke="#1c1b2e" stroke-width="2"/><path d="M35 ${y - 3} l4 0" stroke="#fff" stroke-width="1.4" opacity=".7"/>`;
    if (g === 'star') { const st = (x) => `<path d="M${x} ${y - 9} l2.6 5.4 5.9 .9 -4.3 4.1 1 5.9 -5.2 -2.8 -5.2 2.8 1 -5.9 -4.3 -4.1 5.9 -.9z" fill="#ff6b9a" stroke="#d9406f" stroke-width="1"/>`; return st(41) + st(59) + `<path d="M47 ${y - 2} h6" stroke="#d9406f" stroke-width="2"/>`; }
    if (g === 'monocle') return `<circle cx="59" cy="${y}" r="7.5" fill="rgba(255,255,255,.25)" stroke="#d99a1e" stroke-width="2"/><path d="M66 ${y + 2} q4 10 -2 22" stroke="#d99a1e" fill="none" stroke-width="1.2"/>`;
    return '';
  }
  function acc(a) {
    if (a === 'bowtie') return `<path d="M50 80 L40 74 L40 86 Z M50 80 L60 74 L60 86 Z" fill="#d9406f"/><circle cx="50" cy="80" r="2.5" fill="#a62a52"/>`;
    if (a === 'scarf') return `<path d="M27 74 Q50 86 73 74 L73 81 Q50 92 27 81 Z" fill="#2fd0b0"/><path d="M60 82 L66 96 L58 96 L55 84Z" fill="#1b8f9e"/>`;
    if (a === 'chain') return `<path d="M33 76 Q50 92 67 76" fill="none" stroke="#f5c542" stroke-width="2.5" stroke-dasharray="3 1.5"/><circle cx="50" cy="86" r="4.5" fill="#f5c542" stroke="#d99a1e"/><text x="50" y="88.5" font-size="6" text-anchor="middle" fill="#8a5a00" font-weight="700">$</text>`;
    return '';
  }
  function cape(a) { return a === 'cape' ? `<path class="av-cape" d="M28 60 Q14 86 22 98 L78 98 Q86 86 72 60 Z" fill="#d9406f"/>` : ''; }
  function pet(p) {
    if (p === 'coin') return `<g class="av-pet"><circle cx="86" cy="80" r="9" fill="#f5c542" stroke="#d99a1e" stroke-width="2"/><text x="86" y="84" font-size="10" text-anchor="middle" fill="#8a5a00" font-weight="800">$</text><circle cx="83" cy="77" r="1" fill="#1c1b2e"/><circle cx="89" cy="77" r="1" fill="#1c1b2e"/></g>`;
    if (p === 'piggy') return `<g class="av-pet"><ellipse cx="85" cy="84" rx="11" ry="8.5" fill="#ff9fbf"/><path d="M79 77 l2 -5 3 4z M88 76 l3 -4 1 5z" fill="#ff7fa8"/><ellipse cx="94" cy="85" rx="3.3" ry="2.6" fill="#ff7fa8"/><circle cx="83" cy="82" r="1.1" fill="#1c1b2e"/><rect x="82" y="76" width="7" height="1.6" rx=".8" fill="#a62a52"/></g>`;
    if (p === 'babydragon') return `<g class="av-pet"><path d="M77 82 q-6 -8 -2 -12 q2 6 6 7z" fill="#2fd0b0"/><ellipse cx="86" cy="84" rx="9" ry="8" fill="#7ee0a1"/><path d="M82 77 l1 -5 3 4z M89 76 l2 -5 1 5z" fill="#ffe08a"/><circle cx="84" cy="82" r="1.2" fill="#1c1b2e"/><circle cx="89" cy="82" r="1.2" fill="#1c1b2e"/><path d="M95 84 q4 1 4 -3" stroke="#ff8a5b" stroke-width="1.6" fill="none" class="av-twinkle"/></g>`;
    return '';
  }
  function aura(a, id) {
    if (a === 'sparkle') return `<g class="av-sparkles">${[[16, 22], [84, 28], [12, 70], [88, 64], [50, 6]].map(([x, y], i) => `<path style="animation-delay:${i * .35}s" class="av-twinkle" d="M${x} ${y - 4} l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2z" fill="#fff"/>`).join('')}</g>`;
    if (a === 'flame') return `<ellipse class="av-flame" cx="50" cy="56" rx="38" ry="40" fill="url(#fl${id})"/>`;
    if (a === 'rainbow') return `<circle class="av-spin" cx="50" cy="54" r="41" fill="none" stroke="url(#rb${id})" stroke-width="5" stroke-dasharray="14 6"/>`;
    return '';
  }
  // cfg: avatar config; opts: {size, mood: happy|calm|worried|party, anim}
  function avatarSVG(cfg, opts = {}) {
    const a = Object.assign({ species: 'blob', color: 'violet', eyes: 'round', mouth: 'smile', hat: 'none', glasses: 'none', acc: 'none', pet: 'none', bg: 'lavender', aura: 'none' }, cfg || {});
    const size = opts.size || 64, mood = opts.mood || 'happy', id = ++uid; const c = COLORS[a.color] || COLORS.violet, d = shade(c, -0.45); const bg = BGS[a.bg] || BGS.lavender;
    const stars = a.bg === 'galaxy' ? [[18, 20], [80, 16], [70, 84], [26, 78], [88, 50], [12, 48]].map(([x, y], i) => `<circle class="av-twinkle" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="${i % 2 ? .9 : 1.4}" fill="#fff"/>`).join('') : a.bg === 'vault' ? `<circle cx="50" cy="50" r="40" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 4"/>` : '';
    const cheeks = mood === 'worried' ? '' : `<ellipse cx="34" cy="${a.species === 'bot' ? 58 : 60}" rx="4.5" ry="2.6" fill="#ff7fa8" opacity=".45"/><ellipse cx="66" cy="${a.species === 'bot' ? 58 : 60}" rx="4.5" ry="2.6" fill="#ff7fa8" opacity=".45"/>`;
    const sweat = mood === 'worried' ? `<path class="av-drop" d="M74 36 q4 6 0 9 q-4 -3 0 -9z" fill="#8ec5ff"/><path d="M35 41 l9 3 M65 41 l-9 3" stroke="#1c1b2e" stroke-width="2" stroke-linecap="round"/>` : '';
    const cls = ['vav', opts.anim === false ? 'still' : '', 'mood-' + mood, 'sp-' + a.species].join(' ');
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="avatar"><defs>
<radialGradient id="bg${id}" cx="30%" cy="25%" r="85%"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></radialGradient>
<radialGradient id="bd${id}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${shade(c, 0.35)}"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.15)}"/></radialGradient>
<radialGradient id="fl${id}"><stop offset=".55" stop-color="#ffb44d" stop-opacity="0"/><stop offset=".85" stop-color="#ff8a5b" stop-opacity=".55"/><stop offset="1" stop-color="#ff4d6d" stop-opacity="0"/></radialGradient>
<linearGradient id="rb${id}"><stop offset="0" stop-color="#ff6b9a"/><stop offset=".25" stop-color="#ffb44d"/><stop offset=".5" stop-color="#7ee0a1"/><stop offset=".75" stop-color="#4aa3ff"/><stop offset="1" stop-color="#8B6CFF"/></linearGradient>
<clipPath id="cl${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs>
<g clip-path="url(#cl${id})"><rect width="100" height="100" fill="url(#bg${id})"/>${stars}${aura(a.aura, id)}
<g class="av-body">${cape(a.acc)}${body(a.species, c, d, id)}${cheeks}${eyes(a.eyes, mood, a.species)}${mouth(a.mouth, mood, a.species)}${sweat}${glasses(a.glasses, a.species)}${acc(a.acc)}${hat(a.hat, c)}</g>${pet(a.pet)}</g></svg>`;
  }

  // ---- debt boss monsters: generated from the debt's name so each one looks different ----
  function bossSVG(b, size = 92) {
    const s = b.seed || 7, id = ++uid; const hue = s % 360; const c = b.defeated ? '#9a97b0' : `hsl(${hue},70%,58%)`, dk = b.defeated ? '#6f6c85' : `hsl(${hue},65%,34%)`;
    const horns = 2 + (s % 3), eyesN = 1 + (s >> 3) % 3, spikes = (s >> 5) % 2;
    let hornSvg = ''; for (let i = 0; i < horns; i++) { const x = 28 + i * (44 / Math.max(1, horns - 1)); hornSvg += `<path d="M${x - 5} 34 L${x} ${16 + (i % 2) * 5} L${x + 5} 34Z" fill="${dk}"/>`; }
    let eyeSvg = ''; const ex = eyesN === 1 ? [50] : eyesN === 2 ? [40, 60] : [36, 50, 64];
    for (const x of ex) eyeSvg += b.defeated ? `<path d="M${x - 4} 48 l8 8 M${x + 4} 48 l-8 8" stroke="#2b2850" stroke-width="2.4"/>` : `<g class="bs-eye"><circle cx="${x}" cy="52" r="6" fill="#fff"/><circle cx="${x + 1}" cy="53" r="3" fill="#1c1b2e"/></g>`;
    const angry = b.defeated ? '' : `<path d="M${ex[0] - 8} 42 l12 4 M${ex[ex.length - 1] + 8} 42 l-12 4" stroke="#1c1b2e" stroke-width="2.4" stroke-linecap="round"/>`;
    const teeth = b.defeated ? `<path d="M38 70 q12 -6 24 0" stroke="#2b2850" stroke-width="2.4" fill="none"/>` : `<path d="M36 66 Q50 80 64 66 Z" fill="#2b2850"/><path d="M40 67 l3 5 3 -5 M54 67 l3 5 3 -5" fill="#fff"/>`;
    const spk = spikes ? `<path d="M18 60 l-8 -4 8 -4z M82 60 l8 -4 -8 -4z" fill="${dk}"/>` : '';
    return `<svg class="boss ${b.defeated ? 'down' : ''} ${b.target ? 'target' : ''}" width="${size}" height="${size}" viewBox="0 0 100 100"><defs><radialGradient id="bb${id}" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="${dk}"/></radialGradient></defs>
<ellipse cx="50" cy="92" rx="26" ry="4" fill="#000" opacity=".12"/><g class="bs-body">${hornSvg}${spk}<path d="M20 58 C20 36 34 28 50 28 C66 28 80 36 80 58 C80 78 68 88 50 88 C32 88 20 78 20 58Z" fill="url(#bb${id})"/>${eyeSvg}${angry}${teeth}</g>${b.defeated ? '<text x="50" y="56" text-anchor="middle" font-size="15" font-weight="900" fill="#d9406f" transform="rotate(-14 50 56)" opacity=".9">DEFEATED</text>' : ''}</svg>`;
  }
  window.VaultArt = { avatarSVG, bossSVG, COLORS };
})();
