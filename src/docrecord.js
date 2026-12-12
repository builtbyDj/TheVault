'use strict';
// One record of what happened to each stored document (Phase B, root cause R3). The upload report, the document list and the
// Evidence Center all read their state, counts and headline from here, so they can no longer count different things.
// A document is in exactly one state. Counts: read = rows the reader found; filed = rows in the ledger from it; new = rows it
// added when filed; duplicates = rows it found that were already on file (only once it was filed); waiting = rows read but
// not filed until you confirm (never counted as duplicates).
/* the plain status of one document, in the words of the validation plan: Uploaded, Extracted, Reviewed, Imported, Partially
   processed, Unsupported, Unreadable, plus Duplicate, Held (several accounts) and Set aside */
function plainStatus(d, o, imported) {
  const found = o && o.found || 0;
  if (o && o.status === 'set aside') return { key: 'set aside', label: 'Set aside', why: 'You set it aside. It is not counted anywhere.' };
  if (o && o.multipleAccounts && !imported) return { key: 'held', label: 'Held: several accounts', why: `It holds ${o.multipleAccounts.length} accounts (ending ${o.multipleAccounts.join(' and ')}). One document is never read into several accounts, so nothing was taken from it. To proceed, add each account's own statement, or enter the figures by hand.` };
  if (imported > 0 && o && o.reconciles === false) return { key: 'partial', label: 'Partially processed', why: `${imported} rows were imported, but they do not add up to the statement's own opening and closing balances. Some rows may be missing or misread. Compare it with the original before relying on it.` };
  if (imported > 0) return { key: 'imported', label: 'Imported', why: `${imported} row${imported === 1 ? '' : 's'} imported${o && o.reconciles === true ? ' and they add up to the statement\'s own totals' : o && o.reconciles == null ? '; the statement prints no totals to check them against' : ''}.` };
  if (d.rows === 0 && found > 0 && o && o.status === 'filed') return { key: 'duplicate', label: 'Duplicate', why: `All ${found} rows were already on file from another statement. Nothing was counted twice.` };
  if (o && o.status === 'reviewed') return { key: 'reviewed', label: 'Reviewed', why: 'Its values (not transactions) were reviewed and saved.' };
  if (o && o.status === 'needs your confirmation' && (!o.kind || o.kind === 'unknown')) return { key: 'unsupported', label: 'Unsupported', why: 'Its text was read, but I could not tell what this document is (it may be an investment, insurance or other statement the Vault does not file). Nothing was taken from it and no account was made for it. If it is one of your bank, card or wallet statements, choose its account on Add statements.' };
  if (o && ['values to review', 'needs your confirmation'].includes(o.status)) return { key: 'extracted', label: 'Extracted, waiting for you', why: o.note || 'Read, and waiting for your confirmation.' };
  if (o && o.shape && o.shape.lines === 0) return { key: 'unreadable', label: 'Unreadable', why: 'No text could be read from it. A scanned image or a photo has no text layer, so nothing was taken from it and nothing was assumed. Upload a text copy (the bank\'s own PDF or CSV), add a screenshot of each page, or enter its figures by hand.' };
  if (o && ['not read', 'left stored'].includes(o.status)) return { key: 'unsupported', label: 'Unsupported', why: o.note || 'Its text was read, but it is not a document type the Vault files. Nothing was taken from it.' };
  if (!o) return { key: 'uploaded', label: 'Uploaded', why: 'Stored, but no reading of it was recorded.' };
  return { key: 'uploaded', label: 'Uploaded', why: o.note || '' };
}


const GROUP = { imported: 'filed', partial: 'filed', duplicate: 'filed', reviewed: 'filed', extracted: 'waiting', 'set aside': 'setAside', held: 'notRead', unsupported: 'notRead', unreadable: 'notRead', uploaded: 'notRead' };

function counts(o, filed) {
  const found = o && o.found || 0; const st = o && o.status; const isFiled = filed > 0 || st === 'filed';
  const added = isFiled ? (o && o.added != null ? o.added : filed) : 0;
  return { read: Math.max(found, filed), filed, new: added, duplicates: isFiled && found ? Math.max(0, found - added) : 0, waiting: !isFiled && st === 'needs your confirmation' ? found : 0 };
}

function record(d, o, filed) { const ps = plainStatus(d, o || null, filed); return { key: ps.key, label: ps.label, why: ps.why, group: GROUP[ps.key] || 'notRead', counts: counts(o || null, filed) }; }

function summarize(recs) {
  const by = g => recs.filter(r => r.group === g).length;
  const s = { total: recs.length, filed: by('filed'), waiting: by('waiting'), notRead: by('notRead'), setAside: by('setAside'), rowsWaiting: recs.reduce((x, r) => x + r.counts.waiting, 0) };
  const parts = [`${s.filed} filed`, `${s.waiting} read and waiting for you`, `${s.notRead} not read`].concat(s.setAside ? [`${s.setAside} set aside`] : []);
  s.headline = `${s.total} stored: ${parts.join(', ')}.`; return s;
}

/* the same groups for lines of an upload report, which also has files that never became a stored document */
const LINE_GROUP = { filed: 'filed', 'already in your Vault': 'duplicate upload', 'values to review': 'waiting', 'needs your confirmation': 'waiting' };
function lineGroup(status) { return LINE_GROUP[status] || (status === 'not stored' ? 'not stored' : 'notRead'); }

module.exports = { plainStatus, counts, record, summarize, lineGroup, GROUP };
