'use strict';
/* Phase B: the fifteen reader layouts (test/system/layouts.js) drawn as real PDF pages, so they are read by the production PDF
   reader (web/pdf.js) the way a customer's statement is. Each fixed-column line is split into its cells, and every cell is placed
   at its own column position in a proportional font; money cells are right-aligned to the end of their column, as statements
   print them. Expected values come from the truth used to write each layout, never from the app. Every name and number is invented. */
const Lw = require('../system/layouts'); const { helpers: H } = require('./corpus');
const CH = 4.75; const X0 = 36; const MONEYCELL = /^[-+=(]?\$?\d[\d,]*\.\d{2}\)?(?: CR)?$/;
function draw(text) {
  const pages = []; let cur = null; let y = 0;
  const lines = text.split('\n'); const widthAt = new Map();
  /* a column ends where the next cell on its header line starts: the right edge used to right-align money under it */
  for (const line of lines) { const cells = [...line.matchAll(/\S+(?: \S+)*/g)]; cells.forEach((c, i) => { const next = cells[i + 1]; widthAt.set(c.index, next ? next.index - 2 : c.index + c[0].length + 6); }); }
  for (const line of lines) {
    if (!cur || y > 760) { cur = H.page(); pages.push({ items: cur.items }); y = 40; }
    for (const c of line.matchAll(/\S+(?: \S+)*/g)) { const s = c[0]; const x = X0 + c.index * CH;
      if (MONEYCELL.test(s) && c.index > 8) cur.api.r(Math.min(576, X0 + (widthAt.get(c.index) || c.index + s.length) * CH), y, s); else cur.api.t(x, y, s, y === 40 && pages.length === 1 && c.index === 0 ? { size: 12, bold: true } : {}); }
    y += line.trim() ? 12 : 8;
  }
  return pages;
}
function variants() {
  const docs = [];
  const sets = [['wallet', Lw.walletTruth(), Lw.WALLET, r => r[3], ['wallet_statement', 'bank_statement'], 'PEBBLEPAY', null, T => [T.opening, T.closing]],
    ['card', Lw.cardTruth(), Lw.CARD, r => -r[2], ['card_statement'], 'WILLOWCREST BANK', T => T.last4, T => [-T.previous, -T.newBalance]],
    ['bank', Lw.bankTruth(), Lw.BANK, r => r[2], ['bank_statement'], 'LAKESHORE COMMUNITY BANK', T => T.last4, T => [T.opening, T.closing]]];
  for (const [kind, T, B, signed, kinds, inst, l4, bal] of sets) for (const [name, make] of Object.entries(B)) {
    const [beginning, ending] = bal(T);
    docs.push({ name: `variant-${kind}-${name}.pdf`, pages: draw(make(T)), expected: { kind: kinds[0], kinds, institution: inst, last4: l4 ? l4(T) : null, beginning, ending, period: { start: T.start, end: T.end }, txs: T.rows.map(r => ({ date: r[0], amount: signed(r) })) } });
  }
  return docs.map(d => ({ ...d, html: H.html(d.pages) }));
}
module.exports = { variants, draw };
