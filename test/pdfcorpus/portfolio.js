'use strict';
// Requirement 8 driver: files the household's documents (their pdf.js text, as the browser sends it) through the same API calls
// the upload screen makes - batch, upload, one confirmation pass, the values review for paystubs and the loan statement, the
// regular-payments confirmation - and collects every downstream figure. Shared by test/reeng-portfolio.test.js.
const fs = require('fs'); const path = require('path'); const HH = require('./household');
const EV = path.join(__dirname, '..', '..', 'reengineering', 'evidence', 'pdfcorpus-household');
const docsWithText = () => HH.household().map(d => ({ ...d, text: fs.readFileSync(path.join(EV, d.name.replace(/\.pdf$/, '.txt')), 'utf8') })).sort((a, b) => a.name.localeCompare(b.name));
async function fileAll(c, only, order, tag = '%PDF synthetic ') {
  let docs = docsWithText().filter(d => !only || only(d)); if (order) docs = order(docs); const log = [];
  const bb = (await c('/api/upload/batch', 'POST', { files: docs.map(d => ({ name: d.name, size: d.text.length })) })).j; const pending = [], review = [];
  for (const [i, d] of docs.entries()) { const r = await c('/api/upload', 'POST', { name: d.name, mime: 'application/pdf', data: Buffer.from(tag + d.name).toString('base64'), text: d.text, batchId: bb.batchId, index: i });
    log.push({ name: d.name, status: r.status, found: r.j && r.j.found, added: r.j && r.j.added, reconciles: r.j && r.j.reconciles, extraction: r.j && r.j.extraction ? r.j.extraction.type : null, reader: r.j && r.j.reader ? r.j.reader.type : null, kind: r.j && r.j.identity ? r.j.identity.kind : null, warning: r.j && (r.j.warning || (r.j.warnings || [])[0] || r.j.error) || null });
    if (r.status === 409 && r.j.needsAccount && r.j.docId) pending.push({ docId: r.j.docId, text: d.text }); else if (r.j && r.j.extraction && r.j.extraction.type !== 'unknown') review.push({ ...r.j.extraction, _file: d.name, _docId: r.j.docId }); }
  let plan = null, confirm = null;
  if (pending.length) { plan = (await c('/api/upload/plan', 'POST', { docs: pending })).j; const texts = Object.fromEntries(pending.map(x => [x.docId, x.text]));
    const groups = plan.groups.map(g => { const acc = g.existing && g.existing.confidence === 'high' ? g.existing.id : null; return { files: g.files.map(f => ({ docId: f.docId, text: texts[f.docId] })), confirmedSame: !!g.needsConfirmation, accountId: acc, newAccount: acc ? null : { name: g.suggestedName, type: g.type, institution: g.institution, last4: g.last4 } }; });
    confirm = (await c('/api/upload/confirm', 'POST', { groups })).j; }
  return { docs, log, plan, confirm, review };
}
module.exports = { docsWithText, fileAll };
