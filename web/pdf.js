/* Reads a PDF statement in the browser (pdf.js) and rebuilds the text in the same column layout as `pdftotext -layout`. */
window.VaultPDF = async function (file) {
  const blob = (b64, type) => URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type }));
  const inline = window.VAULT_PDFJS; // single-file edition: pdf.js travels inside the page
  const pdfjs = await import(inline ? blob(window.VAULT_PDFJS, 'text/javascript') : new URL('vendor/pdf.min.mjs', document.baseURI).href);
  pdfjs.GlobalWorkerOptions.workerSrc = inline ? blob(window.VAULT_PDFWORKER, 'text/javascript') : new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n); const tc = await page.getTextContent(); const items = tc.items.filter(i => i.str && i.str.trim());
    const widths = items.filter(i => i.str.length > 2).map(i => i.width / i.str.length).sort((a, b) => a - b); const cw = widths.length ? widths[Math.floor(widths.length / 2)] : 5;
    const rows = []; for (const it of items) { const y = it.transform[5]; let r = rows.find(r => Math.abs(r.y - y) < 2.5); if (!r) rows.push(r = { y, items: [] }); r.items.push(it); }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map(r => { r.items.sort((a, b) => a.transform[4] - b.transform[4]); let line = '', end = 0; for (const it of r.items) { const x = it.transform[4]; let col = Math.round(x / cw); if (line.length && x - end > cw * 1.5) col = Math.max(col, line.length + 2); else if (line.length && col <= line.length) col = line.length + (x - end > cw * 0.3 ? 1 : 0); line = line.padEnd(col, ' ') + it.str; end = x + it.width; } return line; });
    const indent = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length), 99); pages.push(lines.map(l => l.slice(Math.min(indent, l.match(/^ */)[0].length))).join('\n'));
  }
  return pages.join('\n\f');
};
