/* The Vault - soft clay avatars and debt-boss monsters. Original characters, drawn as SVG with lighting filters
   (each body part is shaded as its own soft lump). No images, no network. */
(function () {
  'use strict';
  const COLORS = { violet: '#8F7BE0', teal: '#7FC7B4', coral: '#E8826F', amber: '#F4B36B', sky: '#86B6E3', mint: '#A9D8B8', cocoa: '#9A6A50', ink: '#3E4157', gold: '#E2B23C',
    terracotta: '#C8714E', cream: '#ECE6DC', cobalt: '#2443C9', sage: '#A9BC97', celery: '#C4CF8E', blush: '#E9A9A4', lavender: '#BBA9DD', butter: '#F1D27C', plum: '#8C5A86' };
  const BGS = { studio: ['#fbfaf8', '#e7e5e1'], lavender: ['#f6f3ff', '#e2dafb'], sunset: ['#fff1e3', '#f7c7b4'], ocean: ['#eef7ff', '#c4def5'], forest: ['#f1f7ec', '#cfe2c3'], galaxy: ['#433076', '#15122e'], vault: ['#fff7d9', '#ecc66a'] };
  let uid = 0;
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const t = f < 0 ? 0 : 255, p = Math.abs(f); r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b); return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1); };
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

  // Clay material: a blurred silhouette becomes a height map, lit from the top-left; optional fine grain on big renders.
  const clayFilter = (id, blur, scale, grain) => `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/>${grain ? `<feTurbulence type="fractalNoise" baseFrequency="2.4" numOctaves="1" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .012 0" result="na"/><feComposite in="b" in2="na" operator="arithmetic" k2="1" k3="1" result="h"/>` : ''}
<feDiffuseLighting in="${grain ? 'h' : 'b'}" surfaceScale="${scale}" diffuseConstant="1" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="48"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1=".7" k2=".46" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in"/></filter>`;

  // ---- characters: parts use fill tokens B (body), L (lighter), D (darker), A (accent); filter 'b' big or 's' small ----
  // anchors: cx, top (where a hat sits), ey (eye height), ed (half eye distance), my (mouth), ny (neck for accessories), w (head width for hats)
  const FEET = (y = 88, dx = 10, rx = 8) => [['s', `<ellipse cx="${50 - dx}" cy="${y}" rx="${rx}" ry="5.5" fill="B"/>`], ['s', `<ellipse cx="${50 + dx}" cy="${y}" rx="${rx}" ry="5.5" fill="B"/>`]];
  const ARMS = (y = 62, dx = 27, ang = 18) => [['s', `<ellipse cx="${50 - dx}" cy="${y}" rx="6" ry="11" transform="rotate(${ang} ${50 - dx} ${y})" fill="B"/>`], ['s', `<ellipse cx="${50 + dx}" cy="${y}" rx="6" ry="11" transform="rotate(${-ang} ${50 + dx} ${y})" fill="B"/>`]];
  const SPECIES = {
    blob: { a: { cx: 50, top: 25, ey: 50, ed: 7, my: 57, ny: 70, w: 1 }, parts: () => [...FEET(), ...ARMS(), ['b', '<path d="M50 22 C70 22 78 42 78 60 C78 78 66 87 50 87 C34 87 22 78 22 60 C22 42 30 22 50 22Z" fill="B"/>']] },
    cat: { a: { cx: 50, top: 31, ey: 53, ed: 8, my: 59, ny: 72, w: 1 }, parts: () => [['s', '<path d="M74 82 C90 80 92 64 84 60 C82 70 78 74 70 76Z" fill="B"/>'], ...FEET(89, 11), ['s', '<path d="M28 46 C24 34 26 24 30 20 C36 21 42 28 46 36Z" fill="B"/>'], ['s', '<path d="M72 46 C76 34 74 24 70 20 C64 21 58 28 54 36Z" fill="B"/>'], ['b', '<path d="M50 30 C71 30 78 46 78 62 C78 80 66 88 50 88 C34 88 22 80 22 62 C22 46 29 30 50 30Z" fill="B"/>'], ['s', '<ellipse cx="50" cy="71" rx="14" ry="12" fill="L"/>'], ['n', '<path d="M48.6 56.6 h2.8 l-1.4 1.8z" fill="D"/>']] },
    bot: { a: { cx: 50, top: 31, ey: 54, ed: 9, my: 62, ny: 79, w: 1.05 }, parts: () => [['s', '<rect x="48.6" y="18" width="2.8" height="14" rx="1.4" fill="D"/>'], ['s', '<circle cx="50" cy="17" r="4.6" fill="A"/>'], ...FEET(89, 11, 9), ...ARMS(62, 29, 10), ['b', '<rect x="22" y="31" width="56" height="54" rx="18" fill="B"/>'], ['s', '<rect x="32" y="43" width="36" height="24" rx="11" fill="L"/>']] },
    bear: { a: { cx: 50, top: 22, ey: 39, ed: 8, my: 49, ny: 60, w: 1 }, parts: () => [...FEET(90, 10), ...ARMS(68, 21, 25), ['b', '<ellipse cx="50" cy="74" rx="19" ry="16" fill="B"/>'], ['s', '<circle cx="32" cy="23" r="7.5" fill="B"/>'], ['s', '<circle cx="68" cy="23" r="7.5" fill="B"/>'], ['b', '<circle cx="50" cy="41" r="21" fill="B"/>'], ['s', '<ellipse cx="50" cy="48" rx="8" ry="5.6" fill="L"/>'], ['n', '<ellipse cx="50" cy="46" rx="2.4" ry="1.6" fill="D"/>']] },
    owl: { a: { cx: 50, top: 28, ey: 45, ed: 9, my: 999, ny: 70, w: 1 }, parts: () => [...FEET(91, 7, 5), ['s', '<path d="M28 38 L26 20 L40 30Z" fill="D"/>'], ['s', '<path d="M72 38 L74 20 L60 30Z" fill="D"/>'], ['s', '<ellipse cx="25" cy="60" rx="6" ry="14" transform="rotate(12 25 60)" fill="D"/>'], ['s', '<ellipse cx="75" cy="60" rx="6" ry="14" transform="rotate(-12 75 60)" fill="D"/>'], ['b', '<ellipse cx="50" cy="58" rx="25" ry="30" fill="B"/>'], ['s', '<ellipse cx="50" cy="70" rx="15" ry="15" fill="L"/>'], ['s', '<path d="M47 50 L53 50 L50 55Z" fill="A2"/>']] },
    fox: { a: { cx: 50, top: 30, ey: 52, ed: 8, my: 60, ny: 72, w: 1 }, parts: () => [['s', '<path d="M70 84 C92 86 94 62 82 56 C84 70 76 76 66 78Z" fill="B"/>'], ['s', '<path d="M82 56 C88 58 90 64 88 68 C85 64 84 60 82 56Z" fill="L"/>'], ...FEET(89, 10), ['s', '<path d="M27 48 C22 36 24 24 28 18 C36 21 44 28 47 34Z" fill="B"/>'], ['s', '<path d="M73 48 C78 36 76 24 72 18 C64 21 56 28 53 34Z" fill="B"/>'], ['b', '<path d="M50 30 C70 30 78 48 78 64 C78 80 66 88 50 88 C34 88 22 80 22 64 C22 48 30 30 50 30Z" fill="B"/>'], ['s', '<path d="M50 88 C38 88 31 80 32 70 C40 72 45 68 50 62 C55 68 60 72 68 70 C69 80 62 88 50 88Z" fill="L"/>'], ['n', '<ellipse cx="50" cy="59" rx="2.2" ry="1.5" fill="D"/>']] },
    ghost: { a: { cx: 50, top: 25, ey: 47, ed: 8, my: 55, ny: 66, w: 1 }, float: true, parts: () => [['s', '<ellipse cx="25" cy="56" rx="5" ry="8" transform="rotate(30 25 56)" fill="B"/>'], ['s', '<ellipse cx="75" cy="56" rx="5" ry="8" transform="rotate(-30 75 56)" fill="B"/>'], ['b', '<path d="M24 52 C24 34 36 23 50 23 C64 23 76 34 76 52 L76 82 Q70 76 63 82 Q57 76 50 82 Q43 76 37 82 Q30 76 24 82 Z" fill="B"/>']] },
    dragon: { a: { cx: 50, top: 30, ey: 50, ed: 8, my: 58, ny: 70, w: 1 }, parts: () => [['s', '<path d="M22 52 C6 40 8 28 14 22 C18 34 26 38 32 44Z" fill="D"/>'], ['s', '<path d="M78 52 C94 40 92 28 86 22 C82 34 74 38 68 44Z" fill="D"/>'], ['s', '<path d="M72 82 C90 84 94 72 92 64 C86 72 80 74 70 74Z" fill="B"/>'], ...FEET(89, 10), ['s', '<path d="M36 35 C33 28 32 22 33 16 C38 20 42 26 44 31Z" fill="L"/>'], ['s', '<path d="M64 35 C67 28 68 22 67 16 C62 20 58 26 56 31Z" fill="L"/>'], ['b', '<ellipse cx="50" cy="58" rx="27" ry="28" fill="B"/>'], ['s', '<ellipse cx="50" cy="70" rx="15" ry="13" fill="L"/>']] },
    pebble: { a: { cx: 50, top: 51, ey: 64, ed: 9, my: 70, ny: 80, w: 1.1 }, parts: () => [...FEET(89, 13, 7), ['b', '<ellipse cx="50" cy="70" rx="33" ry="20" fill="B"/>']] },
    puff: { a: { cx: 50, top: 30, ey: 58, ed: 8, my: 65, ny: 76, w: 1.05 }, parts: () => [...FEET(90, 12), ['b', '<ellipse cx="50" cy="70" rx="29" ry="19" fill="B"/>'], ['b', '<circle cx="34" cy="55" r="14" fill="B"/>'], ['b', '<circle cx="66" cy="55" r="14" fill="B"/>'], ['b', '<circle cx="50" cy="46" r="17" fill="B"/>']] },
    bean: { a: { cx: 48, top: 22, ey: 46, ed: 7, my: 53, ny: 66, w: 0.95 }, parts: () => [...FEET(90, 9, 7), ['s', '<ellipse cx="28" cy="62" rx="5.5" ry="10" transform="rotate(20 28 62)" fill="B"/>'], ['s', '<ellipse cx="72" cy="60" rx="5.5" ry="10" transform="rotate(-24 72 60)" fill="B"/>'], ['b', '<path d="M46 20 C64 18 72 34 72 52 C72 74 66 88 50 88 C34 88 28 76 30 60 C31 50 26 40 30 30 C33 23 38 21 46 20Z" fill="B"/>']] },
    bud: { a: { cx: 50, top: 39, ey: 60, ed: 8, my: 67, ny: 79, w: 1 }, parts: () => [['s', '<path d="M50 40 C49 30 52 22 60 18" stroke="A" stroke-width="3.4" fill="none" stroke-linecap="round"/>'], ['s', '<path d="M60 18 C64 8 78 8 80 14 C76 22 66 24 60 18Z" fill="A"/>'], ...FEET(90, 10), ...ARMS(66, 25, 20), ['b', '<circle cx="50" cy="63" r="25" fill="B"/>']] },
    acorn: { a: { cx: 50, top: 28, ey: 58, ed: 8, my: 65, ny: 78, w: 1 }, parts: () => [...FEET(90, 10), ...ARMS(66, 25, 18), ['b', '<ellipse cx="50" cy="63" rx="24" ry="25" fill="B"/>'], ['s', '<path d="M24 50 C24 34 36 28 50 28 C64 28 76 34 76 50 C66 46 34 46 24 50Z" fill="A3"/>'], ['s', '<rect x="48" y="20" width="4" height="10" rx="2" fill="A3"/>']] },
    drop: { a: { cx: 50, top: 33, ey: 58, ed: 8, my: 65, ny: 77, w: 0.9 }, parts: () => [...FEET(90, 10), ...ARMS(66, 26, 18), ['b', '<path d="M50 16 C58 32 77 46 77 64 C77 80 65 88 50 88 C35 88 23 80 23 64 C23 46 42 32 50 16Z" fill="B"/>']] },
    hopper: { a: { cx: 50, top: 37, ey: 45, ed: 12, my: 66, ny: 80, w: 1.25 }, parts: () => [['s', '<ellipse cx="34" cy="88" rx="12" ry="5" fill="B"/>'], ['s', '<ellipse cx="66" cy="88" rx="12" ry="5" fill="B"/>'], ['b', '<ellipse cx="50" cy="68" rx="29" ry="21" fill="B"/>'], ['b', '<circle cx="38" cy="47" r="10" fill="B"/>'], ['b', '<circle cx="62" cy="47" r="10" fill="B"/>'], ['s', '<ellipse cx="50" cy="76" rx="16" ry="10" fill="L"/>']] },
    lop: { a: { cx: 50, top: 31, ey: 52, ed: 8, my: 59, ny: 74, w: 1 }, parts: () => [...FEET(90, 10), ['b', '<ellipse cx="50" cy="60" rx="25" ry="28" fill="B"/>'], ['s', '<ellipse cx="25" cy="54" rx="7" ry="20" transform="rotate(16 25 54)" fill="B"/>'], ['s', '<ellipse cx="75" cy="54" rx="7" ry="20" transform="rotate(-16 75 54)" fill="B"/>'], ['s', '<ellipse cx="50" cy="73" rx="14" ry="12" fill="L"/>'], ['n', '<path d="M48.7 56.4 h2.6 l-1.3 1.6z" fill="D"/>']] },
    dumpling: { a: { cx: 50, top: 40, ey: 63, ed: 9, my: 70, ny: 82, w: 1.05 }, parts: () => [['b', '<path d="M20 80 C18 58 32 42 50 40 C68 42 82 58 80 80 C72 89 28 89 20 80Z" fill="B"/>'], ['s', '<path d="M42 42 C44 34 48 31 50 30 C52 31 56 34 58 42 C54 40 46 40 42 42Z" fill="B"/>'], ['n', '<path d="M38 50 Q44 46 46 41 M62 50 Q56 46 54 41 M50 46 V40" stroke="D" stroke-width="1" fill="none" opacity=".35" stroke-linecap="round"/>']] },
    peak: { a: { cx: 50, top: 24, ey: 58, ed: 8, my: 65, ny: 78, w: 0.8 }, parts: () => [...FEET(90, 11), ['b', '<path d="M50 20 C58 20 80 66 79 80 C78 88 22 88 21 80 C20 66 42 20 50 20Z" fill="B"/>'], ['s', '<path d="M50 20 C54 20 61 32 64 40 C60 38 57 42 54 39 C51 43 47 40 45 42 C42 38 38 41 36 40 C39 32 46 20 50 20Z" fill="L"/>']] }
  };

  function eyesSVG(e, mood, a) {
    const L = a.cx - a.ed, R = a.cx + a.ed, y = a.ey, ink = '#1b1a1f';
    const arc = (x, up) => `<path d="M${x - 3} ${y + (up ? 1 : -1)} q3 ${up ? -4 : 3.5} 6 0" stroke="${ink}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`;
    if (e === 'happy' || mood === 'party') return arc(L, true) + arc(R, true);
    if (e === 'sleepy') return `<g class="av-blink">${arc(L, false)}${arc(R, false)}</g>`;
    const bead = (x, r = 2.7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}"/><circle cx="${x + 0.9}" cy="${y - 0.9}" r="${r * 0.32}" fill="#fff"/>`;
    if (e === 'wink') return `<g class="av-blink">${bead(L)}</g>${arc(R, true)}`;
    if (e === 'sparkle') return `<g class="av-blink">${bead(L, 3.2)}${bead(R, 3.2)}<circle cx="${L - 1}" cy="${y + 1}" r=".6" fill="#fff"/><circle cx="${R - 1}" cy="${y + 1}" r=".6" fill="#fff"/></g>`;
    return `<g class="av-blink">${bead(L)}${bead(R)}</g>`;
  }
  function mouthSVG(m, mood, a) {
    if (a.my > 100) return ''; const x = a.cx, y = a.my, ink = '#1b1a1f';
    if (mood === 'worried') return `<path d="M${x - 3} ${y + 1.5} q3 -2.6 6 0" stroke="${ink}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    if (m === 'grin' || mood === 'party') return `<path d="M${x - 3.6} ${y - 0.6} q3.6 5.4 7.2 0z" fill="${ink}"/>`;
    if (m === 'o') return `<ellipse cx="${x}" cy="${y + 0.5}" rx="1.7" ry="2" fill="${ink}"/>`;
    if (m === 'cat') return `<path d="M${x - 3.4} ${y} q1.7 2 3.4 0 q1.7 2 3.4 0" stroke="${ink}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    if (m === 'smile') return `<path d="M${x - 2.8} ${y} q2.8 2.8 5.6 0" stroke="${ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
    return ''; // 'none' - most clay friends have no mouth
  }
  // Hats are drawn with their brim at (0,0) and placed on each character's head.
  function hatSVG(h) {
    switch (h) {
      case 'cap': return `<path filter="url(#S)" d="M-17 0 C-16 -16 16 -16 17 0Z" fill="#86B6E3"/><path filter="url(#S)" d="M0 0 L24 0 Q22 5 10 4 L0 3Z" fill="#5E90C7"/>`;
      case 'beanie': return `<path filter="url(#S)" d="M-18 2 C-18 -20 18 -20 18 2 Z" fill="#E9A9A4"/><rect filter="url(#S)" x="-19" y="-3" width="38" height="8" rx="4" fill="#D98C86"/><circle filter="url(#S)" cx="0" cy="-19" r="5" fill="#F7F2EC"/>`;
      case 'party': return `<path filter="url(#S)" d="M-11 2 L0 -28 L11 2 Z" fill="#F1D27C"/><circle cx="-4" cy="-8" r="2" fill="#E8826F"/><circle cx="3" cy="-15" r="1.8" fill="#7FC7B4"/><circle filter="url(#S)" class="av-twinkle" cx="0" cy="-29" r="3.6" fill="#E8826F"/>`;
      case 'top': return `<rect filter="url(#S)" x="-13" y="-24" width="26" height="24" rx="3" fill="#3E4157"/><rect x="-13" y="-8" width="26" height="4" fill="#C8714E"/><ellipse filter="url(#S)" cx="0" cy="0" rx="21" ry="4.5" fill="#3E4157"/>`;
      case 'wizard': return `<path filter="url(#S)" d="M-18 2 L4 -34 L18 2 Z" fill="#8F7BE0"/><ellipse filter="url(#S)" cx="0" cy="2" rx="22" ry="4.5" fill="#7663C9"/><path class="av-twinkle" d="M2 -16 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4z" fill="#F1D27C"/>`;
      case 'crown': return `<path filter="url(#S)" d="M-17 2 L-15 -16 L-7 -7 L0 -20 L7 -7 L15 -16 L17 2 Z" fill="#E2B23C"/><circle cx="0" cy="-5" r="2.4" fill="#E8826F"/><circle cx="-9" cy="-3" r="1.6" fill="#86B6E3"/><circle cx="9" cy="-3" r="1.6" fill="#7FC7B4"/>`;
      case 'halo': return `<ellipse class="av-halo" cx="0" cy="-12" rx="16" ry="4.5" fill="none" stroke="#F1D27C" stroke-width="3.4"/>`;
      default: return '';
    }
  }
  function glassesSVG(g, a) {
    const L = a.cx - a.ed, R = a.cx + a.ed, y = a.ey, r = Math.max(5.2, a.ed * 0.72);
    if (g === 'round') return `<g fill="rgba(255,255,255,.18)" stroke="#3E4157" stroke-width="1.6"><circle cx="${L}" cy="${y}" r="${r}"/><circle cx="${R}" cy="${y}" r="${r}"/><path d="M${L + r} ${y} H${R - r}" fill="none"/></g>`;
    if (g === 'shades') return `<g fill="#26242c"><rect x="${L - r - 1}" y="${y - r * 0.7}" width="${2 * r + 2}" height="${r * 1.45}" rx="${r * 0.6}"/><rect x="${R - r - 1}" y="${y - r * 0.7}" width="${2 * r + 2}" height="${r * 1.45}" rx="${r * 0.6}"/><rect x="${L}" y="${y - 1}" width="${R - L}" height="2"/></g><path d="M${L - r * 0.4} ${y - r * 0.3} h3" stroke="#fff" stroke-width="1" opacity=".6"/>`;
    if (g === 'star') { const st = x => `<path d="M${x} ${y - r - 2} l${r * 0.42} ${r * 0.9} ${r * 0.98} ${r * 0.14} -${r * 0.72} ${r * 0.68} ${r * 0.18} ${r * 0.98} -${r * 0.86} -${r * 0.46} -${r * 0.86} ${r * 0.46} ${r * 0.18} -${r * 0.98} -${r * 0.72} -${r * 0.68} ${r * 0.98} -${r * 0.14}z" fill="#E9A9A4" stroke="#C8714E" stroke-width=".8"/>`; return st(L) + st(R) + `<path d="M${L + r * 0.6} ${y} H${R - r * 0.6}" stroke="#C8714E" stroke-width="1.4"/>`; }
    if (g === 'monocle') return `<circle cx="${R}" cy="${y}" r="${r + 0.6}" fill="rgba(255,255,255,.2)" stroke="#C99A2E" stroke-width="1.6"/><path d="M${R + r} ${y + 2} q4 10 -1 20" stroke="#C99A2E" fill="none" stroke-width="1"/>`;
    return '';
  }
  function accSVG(ac, a) {
    const x = a.cx, y = a.ny;
    if (ac === 'bowtie') return `<g filter="url(#S)" fill="#E8826F"><path d="M${x} ${y} l-9 -5.5 v11z"/><path d="M${x} ${y} l9 -5.5 v11z"/></g><circle cx="${x}" cy="${y}" r="2.4" fill="#C8714E"/>`;
    if (ac === 'scarf') return `<path filter="url(#S)" d="M${x - 19} ${y - 3} Q${x} ${y + 7} ${x + 19} ${y - 3} L${x + 19} ${y + 3} Q${x} ${y + 13} ${x - 19} ${y + 3} Z" fill="#7FC7B4"/><path filter="url(#S)" d="M${x + 8} ${y + 5} l5 13 h-7 l-3 -12z" fill="#62AE9A"/>`;
    if (ac === 'chain') return `<path d="M${x - 15} ${y - 4} Q${x} ${y + 9} ${x + 15} ${y - 4}" fill="none" stroke="#E2B23C" stroke-width="2.2" stroke-dasharray="2.6 1.4"/><circle filter="url(#S)" cx="${x}" cy="${y + 5}" r="4.4" fill="#E2B23C"/><text x="${x}" y="${y + 7.4}" font-size="6" text-anchor="middle" fill="#7a5200" font-weight="800">$</text>`;
    return '';
  }
  const capeSVG = (ac, a) => ac === 'cape' ? `<path class="av-cape" filter="url(#S)" d="M${a.cx - 16} ${a.ny - 6} C${a.cx - 30} ${a.ny + 6} ${a.cx - 30} 80 ${a.cx - 24} 86 Q${a.cx} 90 ${a.cx + 24} 86 C${a.cx + 30} 80 ${a.cx + 30} ${a.ny + 6} ${a.cx + 16} ${a.ny - 6} Z" fill="#C8714E"/>` : '';
  function petSVG(p) {
    if (p === 'coin') return `<g class="av-pet"><circle filter="url(#S)" cx="82" cy="83" r="7.5" fill="#E2B23C"/><text x="82" y="86.2" font-size="9" text-anchor="middle" fill="#8a5a00" font-weight="800">$</text></g>`;
    if (p === 'piggy') return `<g class="av-pet"><ellipse filter="url(#S)" cx="80" cy="85" rx="9" ry="7" fill="#E9A9A4"/><ellipse filter="url(#S)" cx="88" cy="85" rx="2.6" ry="2.3" fill="#D98C86"/><circle cx="77.5" cy="83" r="1" fill="#1b1a1f"/><circle cx="82.5" cy="83" r="1" fill="#1b1a1f"/></g>`;
    if (p === 'babydragon') return `<g class="av-pet"><ellipse filter="url(#S)" cx="81" cy="85" rx="8" ry="7" fill="#A9D8B8"/><path filter="url(#S)" d="M76.5 79 c0 -3 1 -5 2 -5 c1 2 1.5 3 1.4 4.6z M83 78.6 c0 -2 1 -4 2.4 -4.6 c.6 2 .4 3.6 -.2 4.8z" fill="#F1D27C"/><circle cx="78.5" cy="84" r="1" fill="#1b1a1f"/><circle cx="83.5" cy="84" r="1" fill="#1b1a1f"/></g>`;
    return '';
  }
  function auraSVG(au, id) {
    if (au === 'sparkle') return `<g>${[[16, 22], [84, 26], [12, 66], [88, 60], [50, 7]].map(([x, y], i) => `<path style="animation-delay:${i * .35}s" class="av-twinkle" d="M${x} ${y - 4} l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2z" fill="#fff"/>`).join('')}</g>`;
    if (au === 'flame') return `<ellipse class="av-flame" cx="50" cy="58" rx="40" ry="40" fill="url(#fl${id})"/>`;
    if (au === 'rainbow') return `<circle class="av-spin" cx="50" cy="56" r="41" fill="none" stroke="url(#rb${id})" stroke-width="4" stroke-dasharray="14 6" opacity=".8"/>`;
    return '';
  }
  // cfg: avatar config; opts: {size, mood: happy|calm|worried|party, anim}
  // The pig avatars (images cut from the ChatGPT sheets, shown exactly as made). Older looks map to a pig.
  function pigFor(cfg) { const P = window.VAULT_PIGS; if (cfg && cfg.pig && P.urls[cfg.pig]) return cfg.pig; let h = 0; for (const ch of JSON.stringify([cfg && cfg.species, cfg && cfg.color])) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return P.list[h % P.list.length]; }
  function pigSVG(cfg, opts) {
    const size = opts.size || 64, mood = opts.mood || 'happy', id = ++uid, pig = pigFor(cfg);
    const cls = ['vav', 'pigav', opts.anim === false ? 'still' : '', size < 90 ? 'small' : '', 'mood-' + mood].join(' ');
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="avatar"><defs><clipPath id="cl${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#cl${id})"><rect width="100" height="100" fill="#000"/><g class="av-body"><image href="${window.VAULT_PIGS.urls[pig]}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid meet"/></g></g></svg>`;
  }
  function avatarSVG(cfg, opts = {}) {
    if (window.VAULT_PIGS && window.VAULT_PIGS.list && window.VAULT_PIGS.list.length) return pigSVG(cfg, opts);
    const a0 = Object.assign({ species: 'blob', color: 'violet', eyes: 'round', mouth: 'none', hat: 'none', glasses: 'none', acc: 'none', pet: 'none', bg: 'studio', aura: 'none' }, cfg || {});
    const size = opts.size || 64, mood = opts.mood || 'happy', id = ++uid; const sp = SPECIES[a0.species] || SPECIES.blob; const a = sp.a;
    const c = COLORS[a0.color] || COLORS.violet, light = lum(c) > 0.8 ? shade(c, 0.5) : shade(c, 0.55), dark = shade(c, -0.35);
    const tok = { B: c, L: light, D: dark, A: lum(c) > 0.55 ? '#8FAE6B' : shade(c, 0.35), A2: '#E9A23B', A3: shade('#9A6A50', lum(c) < 0.35 ? 0.2 : 0) };
    const paint = s => s.replace(/(fill|stroke)="(B|L|D|A|A2|A3)"/g, (m, k, t) => `${k}="${tok[t]}"`);
    const grain = size >= 100; const bg = BGS[a0.bg] || BGS.studio;
    const parts = sp.parts().map(([f, el]) => f === 'n' ? paint(el) : paint(el).replace(/^<(\w+)/, `<$1 filter="url(#${f === 'b' ? 'B' : 'S'}${id})"`)).join('');
    const scale = 1; const hatT = hatSVG(a0.hat) ? `<g transform="translate(${a.cx} ${a.top}) scale(${(a.w || 1) * scale})">${hatSVG(a0.hat).replace(/url\(#S\)/g, `url(#S${id})`)}</g>` : '';
    const blush = mood === 'worried' ? '' : `<ellipse cx="${a.cx - a.ed - 4}" cy="${a.ey + 5}" rx="3.6" ry="2" fill="#E9867F" opacity=".32"/><ellipse cx="${a.cx + a.ed + 4}" cy="${a.ey + 5}" rx="3.6" ry="2" fill="#E9867F" opacity=".32"/>`;
    const worried = mood === 'worried' ? `<path class="av-drop" d="M${a.cx + a.ed + 12} ${a.ey - 12} q3.4 5 0 8 q-3.4 -3 0 -8z" fill="#9CC8F0"/><path d="M${a.cx - a.ed - 4} ${a.ey - 7} l6 2 M${a.cx + a.ed + 4} ${a.ey - 7} l-6 2" stroke="#1b1a1f" stroke-width="1.4" stroke-linecap="round"/>` : '';
    const fix = s => s.replace(/url\(#S\)/g, `url(#S${id})`);
    const cls = ['vav', opts.anim === false ? 'still' : '', size < 90 ? 'small' : '', 'mood-' + mood, 'sp-' + a0.species, sp.float ? 'floaty' : ''].join(' ');
    const stars = a0.bg === 'galaxy' ? [[18, 20], [80, 16], [70, 84], [26, 78], [88, 50], [12, 48]].map(([x, y], i) => `<circle class="av-twinkle" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="${i % 2 ? .9 : 1.4}" fill="#fff"/>`).join('') : '';
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="avatar"><defs>
<radialGradient id="bg${id}" cx="40%" cy="30%" r="85%"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></radialGradient>
${clayFilter('B' + id, 11, 11, grain)}${clayFilter('S' + id, 4.2, 6, grain)}<filter id="sh${id}" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="1.8"/></filter>
<radialGradient id="fl${id}"><stop offset=".55" stop-color="#F4B36B" stop-opacity="0"/><stop offset=".85" stop-color="#E8826F" stop-opacity=".5"/><stop offset="1" stop-color="#E8826F" stop-opacity="0"/></radialGradient>
<linearGradient id="rb${id}"><stop offset="0" stop-color="#E9A9A4"/><stop offset=".25" stop-color="#F1D27C"/><stop offset=".5" stop-color="#A9D8B8"/><stop offset=".75" stop-color="#86B6E3"/><stop offset="1" stop-color="#BBA9DD"/></linearGradient>
<clipPath id="cl${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs>
<g clip-path="url(#cl${id})"><rect width="100" height="100" fill="url(#bg${id})"/>${stars}${auraSVG(a0.aura, id)}
<ellipse class="av-shadow" cx="50" cy="93.5" rx="${sp.float ? 16 : 24}" ry="3" fill="#000" opacity="${sp.float ? .1 : .17}" filter="url(#sh${id})"/>
<g class="av-body">${fix(capeSVG(a0.acc, a))}${parts}${blush}${eyesSVG(a0.eyes, mood, a)}${mouthSVG(a0.mouth, mood, a)}${worried}${glassesSVG(a0.glasses, a)}${fix(accSVG(a0.acc, a))}${hatT}</g>${fix(petSVG(a0.pet))}</g></svg>`;
  }

  // ---- debt-boss monsters (clay too): generated from the debt's name so each one looks different ----
  function bossSVG(b, size = 92) {
    const s = b.seed || 7, id = ++uid; const hue = s % 360; const c = b.defeated ? '#a8a5b6' : `hsl(${hue},45%,58%)`, dk = b.defeated ? '#7d7a8d' : `hsl(${hue},40%,38%)`;
    const horns = 2 + (s % 3), eyesN = 1 + (s >> 3) % 3, spikes = (s >> 5) % 2;
    let hornSvg = ''; for (let i = 0; i < horns; i++) { const x = 30 + i * (40 / Math.max(1, horns - 1)); hornSvg += `<path filter="url(#bs${id})" d="M${x - 5} 36 L${x} ${17 + (i % 2) * 5} L${x + 5} 36Z" fill="${dk}"/>`; }
    let eyeSvg = ''; const ex = eyesN === 1 ? [50] : eyesN === 2 ? [41, 59] : [37, 50, 63];
    for (const x of ex) eyeSvg += b.defeated ? `<path d="M${x - 3.5} 50 l7 7 M${x + 3.5} 50 l-7 7" stroke="#2b2850" stroke-width="2.2"/>` : `<g class="bs-eye"><circle cx="${x}" cy="53" r="5" fill="#fff"/><circle cx="${x + 1}" cy="54" r="2.6" fill="#1b1a1f"/></g>`;
    const angry = b.defeated ? '' : `<path d="M${ex[0] - 7} 44 l10 3.5 M${ex[ex.length - 1] + 7} 44 l-10 3.5" stroke="#1b1a1f" stroke-width="2.2" stroke-linecap="round"/>`;
    const teeth = b.defeated ? `<path d="M40 70 q10 -5 20 0" stroke="#2b2850" stroke-width="2.2" fill="none"/>` : `<path d="M38 66 Q50 78 62 66 Z" fill="#2b2850"/><path d="M42 67 l2.6 4.4 2.6 -4.4 M53.4 67 l2.6 4.4 2.6 -4.4" fill="#fff"/>`;
    const spk = spikes ? `<path filter="url(#bs${id})" d="M20 60 l-8 -4 8 -4z M80 60 l8 -4 -8 -4z" fill="${dk}"/>` : '';
    return `<svg class="boss ${b.defeated ? 'down' : ''} ${b.target ? 'target' : ''}" width="${size}" height="${size}" viewBox="0 0 100 100"><defs>${clayFilter('bb' + id, 10, 12, false)}${clayFilter('bs' + id, 3.5, 5, false)}<filter id="sh${id}" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="1.8"/></filter></defs>
<ellipse cx="50" cy="92" rx="26" ry="3.4" fill="#000" opacity=".15" filter="url(#sh${id})"/><g class="bs-body">${hornSvg}${spk}<path filter="url(#bb${id})" d="M20 58 C20 36 34 28 50 28 C66 28 80 36 80 58 C80 78 68 88 50 88 C32 88 20 78 20 58Z" fill="${c}"/>${eyeSvg}${angry}${teeth}</g>${b.defeated ? '<text x="50" y="56" text-anchor="middle" font-size="15" font-weight="900" fill="#d9406f" transform="rotate(-14 50 56)" opacity=".9">DEFEATED</text>' : ''}</svg>`;
  }
  window.VaultArt = { avatarSVG, bossSVG, COLORS, SPECIES: Object.keys(SPECIES), pigFor: c => window.VAULT_PIGS && window.VAULT_PIGS.list.length ? pigFor(c) : null };
})();
