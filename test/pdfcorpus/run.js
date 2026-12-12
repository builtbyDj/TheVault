'use strict';
// Real-PDF harness: render every corpus document to a PDF file in Chromium, read it with the production PDF reader inside the
// built single-file app (web/pdf.js, the same code a customer's browser runs), then score what the readers make of it against
// the values used to draw it. Usage: node test/pdfcorpus/run.js [--set=heldout]   (needs dist/the-vault.html: npm run build:web)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const SET = (process.argv.find(a => a.startsWith('--set=')) || '--set=corpus').slice(6); const SETS = { corpus: [() => require('./corpus').corpus, 'pdfcorpus'], heldout: [() => require('./heldout').heldout, 'pdfcorpus-heldout'], heldout2: [() => require('./heldout2').heldout2, 'pdfcorpus-heldout2'], household: [() => require('./household').household, 'pdfcorpus-household'], scenarios: [() => require('./scenarios').scenarios, 'pdfcorpus-scenarios'], variants: [() => require('./variants').variants, 'pdfcorpus-variants'] };
if (!SETS[SET]) throw new Error('unknown set ' + SET); const corpus = SETS[SET][0](); const { score } = require('./score');
const ROOT = path.join(__dirname, '..', '..'); const OUT = path.join(ROOT, 'reengineering', 'evidence', SETS[SET][1]);

async function renderAndRead() {
  const b = await chromium.launch(); const docs = corpus(); fs.mkdirSync(OUT, { recursive: true });
  const pp = await b.newPage(); for (const d of docs) { await pp.setContent(d.html); d.pdf = await pp.pdf({ preferCSSPageSize: true, printBackground: true }); fs.writeFileSync(path.join(OUT, d.name), d.pdf); } await pp.close();
  const app = await b.newPage(); await app.goto('file://' + path.join(ROOT, 'dist', 'the-vault.html')); await app.waitForFunction(() => !!window.VaultPDF, null, { timeout: 30000 });
  for (const d of docs) { const out = await app.evaluate(async ([b64, name]) => { const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const f = new File([bytes], name, { type: 'application/pdf' }); const text = await window.VaultPDF(f); const layout = window.VaultPDFLayout ? window.VaultPDFLayout(f) : null; return { text, layout: layout ? await layout : null }; }, [d.pdf.toString('base64'), d.name]);
    d.text = out.text; d.layout = out.layout; fs.writeFileSync(path.join(OUT, d.name.replace(/\.pdf$/, '.txt')), d.text || ''); if (d.layout) fs.writeFileSync(path.join(OUT, d.name.replace(/\.pdf$/, '.layout.json')), JSON.stringify(d.layout)); }
  await b.close(); return docs;
}
(async () => { const docs = await renderAndRead(); const rows = await score(docs); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(rows, null, 2));
  for (const r of rows) { console.log(`\n${r.doc}: ${r.verdict}`); for (const c of r.checks || []) if (!c.good) console.log(`   x ${c.label}: got ${JSON.stringify(c.got)}, want ${JSON.stringify(c.want)}`); if (r.missing && r.missing.length) console.log('     missing e.g.', r.missing.join(' ')); if (r.extra && r.extra.length) console.log('     extra e.g.', r.extra.join(' ')); }
  const all = rows.filter(r => r.total); console.log(`\nchecks passed: ${all.reduce((s, r) => s + r.passed, 0)} of ${all.reduce((s, r) => s + r.total, 0)}; documents fully read: ${rows.filter(r => /^pass/.test(r.verdict)).length} of ${rows.length}`);
})().catch(e => { console.error(e); process.exit(1); });
