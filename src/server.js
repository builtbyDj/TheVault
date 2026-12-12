'use strict';
const INT = require('./integrity'); const FIG = require('./figure'); const EVD = require('./evidence'); const DR = require('./docrecord');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const SAFETY = require('./safety'); const TR = require('./transform'), L = require('./learn'), X = require('./extract'), I = require('./intel'), DB = require('./debt'), PD = require('./payday'), E = require('./engine');
const D = require('./db'), { compute, subKey } = require('./brain'), { parseStatement, categorize } = require('./parse');
const G = require('./game'), CSV = require('./csv'), SAMPLE = require('./sample'), ST = require('./statement');
const IN = require('./intake'), RDR = require('./readers'); const AC = require('./accounts'), RC = require('./reconcile'), PIC = require('./picture'), BMATCH = require('./billmatch'), MRI = require('./mri'), JN = require('./journey'), XF = require('./transfers'), QN = require('./questions'), AP = require('./accountplan');
const MODEL = (typeof process !== 'undefined' && process.env && process.env.VAULT_MODEL) || 'claude-opus-5-5';
// AI features are switched off until every model answer is checked against the app's own numbers (owner decision, Nov 2026).
const AI_ENABLED = false;
const EXPORT_VERSION = 3; // 3: accounts ledger, card statements, approved plans, merges
const envKey = () => (typeof process !== 'undefined' && process.env && process.env.ANTHROPIC_API_KEY) || null;
// One Claude call. Numbers always come from the engines; the model only explains them.
const aiCalls = []; // in-memory: at most 20 model calls per hour per running app
async function askClaude(key, system, content) {
  const now = Date.now(); while (aiCalls.length && aiCalls[0] < now - 36e5) aiCalls.shift(); if (aiCalls.length >= 20) return { error: 'Too many AI requests this hour. Every calculator still works.' }; aiCalls.push(now);
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const timer = ctl ? setTimeout(() => ctl.abort(), Number((typeof process !== 'undefined' && process.env && process.env.VAULT_AI_TIMEOUT_MS) || 30000)) : null;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { signal: ctl ? ctl.signal : undefined, method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 16000, fallbacks: 'default', output_config: { effort: 'low' }, system, messages: [{ role: 'user', content }] }) });
    const j = await r.json(); if (!r.ok) return { error: (j.error && j.error.message) || ('AI request failed (' + r.status + ')') };
    if (j.stop_reason === 'refusal') return { error: 'The AI declined to answer this one. Every number on your screens still comes from the calculators.' };
    return { text: (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim() };
  } catch (e) { return { error: e && e.name === 'AbortError' ? 'The AI service did not answer within 30 seconds. Every calculator still works.' : 'Could not reach the AI service: ' + e.message }; } finally { if (timer) clearTimeout(timer); }
}

function createApp(db, opts = {}) {
  const sessions = new Map(); // token -> {uid, dek, exp}
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(obj)); };
  // request bodies: over 25 MB is refused with a plain message (the rest is read and dropped so the answer still arrives); bad JSON is a 400
  const body = req => new Promise((ok, no) => { let b = '', n = 0, over = false; req.on('data', c => { n += c.length; if (n > 25e6) { if (!over) { over = true; b = ''; const e = new Error('too large'); e.status = 413; no(e); } } else b += c; }); req.on('end', () => { if (over) return; try { ok(b ? JSON.parse(b) : {}); } catch (e) { e.status = 400; no(e); } }); });
  const authOf = req => { const t = (req.headers.authorization || '').replace('Bearer ', ''); const s = sessions.get(t); if (!s || s.exp < Date.now()) return null; return { ...s, token: t }; };
  const setProfile = (uid, key, value, provenance, source) => db.prepare('INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,provenance=excluded.provenance,source=excluded.source,updated=excluded.updated').run(uid, key, value == null ? null : String(value), provenance, source || 'user', new Date().toISOString());
  /* F-85: stored answers about which payee is which bill (profile key bill_links; older builds ignore it) */
  const billLink = (uid, billId, payee, answer) => { const r = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='bill_links'").get(uid); const L = BMATCH.readLinks(r && r.value); const e = L[String(billId)] || { yes: [], no: [] };
    e.yes = (e.yes || []).filter(x => x !== payee); e.no = (e.no || []).filter(x => x !== payee); (answer === 'yes' ? e.yes : e.no).push(payee); L[String(billId)] = e; setProfile(uid, 'bill_links', JSON.stringify(L), 'verified', 'you said which payee is which bill'); };
  const snapshot = uid => { const st = compute(db, uid); db.prepare('INSERT INTO snapshots(user_id,ts,json) VALUES(?,?,?)').run(uid, new Date().toISOString(), JSON.stringify(st)); return st; };
  const fails = new Map();

  // Category for a transaction: your remembered rules first, then employer words, then built-in rules, then renames/merges.
  const catFn = uid => {
    const pw = (db.prepare("SELECT value FROM profile WHERE user_id=? AND key='payroll_keywords'").get(uid) || {}).value;
    const rules = db.prepare('SELECT pattern,category FROM cat_rules WHERE user_id=? ORDER BY id DESC').all(uid);
    const alias = Object.fromEntries(db.prepare('SELECT from_cat,to_cat FROM cat_alias WHERE user_id=?').all(uid).map(r => [r.from_cat, r.to_cat]));
    return t => { const hay = (t.description + ' ' + (t.detail || '')).toLowerCase(); const r = rules.find(x => hay.includes(String(x.pattern).toLowerCase())); let c = r ? r.category : categorize(t, { payrollWords: pw }); for (let i = 0; i < 5 && alias[c]; i++) c = alias[c]; return c; };
  };
  // Money moved between your own accounts is excluded from income/spending everywhere this filter is used.
  // 'maybe' = looks like money moving between your own accounts and is waiting for your answer: not counted until you answer.
  const NOTX = "coalesce(xfer,'') NOT IN ('auto','yes','mark','maybe')";
  // Spending excludes payments already linked to one of your debts (paying a card is moving money to a debt, not buying something).
  const SPEND = NOTX + ' AND debt_id IS NULL';
  const accountsOf = uid => db.prepare('SELECT a.*, (SELECT count(*) FROM transactions t WHERE t.account_id=a.id) AS txCount, (SELECT count(*) FROM statements s WHERE s.account_id=a.id) AS stmtCount, (SELECT group_concat(DISTINCT s.format) FROM statements s WHERE s.account_id=a.id) AS formats FROM accounts a WHERE a.user_id=? ORDER BY a.id').all(uid);
  const isCash = a => AC.CASH_TYPES.includes(a.type || 'checking');
  const ownAccount0 = (uid, id) => db.prepare('SELECT * FROM accounts WHERE id=? AND user_id=?').get(Number(id), uid);
  // a card marked as part of another account (alias_of) stands for that account wherever rows are saved
  const ownAccount = (uid, id) => { const a = ownAccount0(uid, id); return a && a.alias_of ? ownAccount0(uid, a.alias_of) || a : a; };
  function insertTxs(uid, docId, txs, cats, accountId, marks) {
    const acct = accountId || D.ensureDefaultAccount(db, uid);
    const ins = db.prepare('INSERT OR IGNORE INTO transactions(user_id,doc_id,date,description,type,amount,category,seq,account_id,xfer) VALUES(?,?,?,?,?,?,?,?,?,?)'); const cat = catFn(uid); const seen = {}; let added = 0;
    txs.forEach((t, i) => { if (typeof P1 !== 'undefined') P1.matchManual(uid, acct, t); const type = t.type || (t.amount >= 0 ? 'Deposit' : 'Purchase'); const desc = I.redact(t.description); const k = [t.date, desc, t.amount, type].join('|'); const seq = seen[k] = (seen[k] ?? -1) + 1; added += Number(ins.run(uid, docId, t.date, desc, type, t.amount, (cats && cats[i]) || t.category || cat(t), seq, acct, marks && marks[i] ? 'mark' : null).changes); });
    if (typeof P1 !== 'undefined') P1.clearPostedHolds(uid, acct);
    return added;
  }
  // Fill in what the statement says about a fresh account (never overwrite what the person typed).
  // An account's type is only ever set while it has no evidence at all (its first document claims it); after that, only the person changes it.
  function fillAccount(id, det) { const a0 = accountsOf0(id); if (!a0) return; if (a0.name === 'Main account' && !a0.institution && det.institution) db.prepare('UPDATE accounts SET name=? WHERE id=?').run(`${det.institution} ${det.type || 'account'}`, id);
    db.prepare('UPDATE accounts SET institution=coalesce(institution,?), last4=coalesce(last4,?) WHERE id=?').run(det.institution || null, det.last4 || null, id);
    if (det.type && det.type !== a0.type && AC.fresh(a0) && !(det.role === 'liability' && AC.roleOfAccount(a0) === 'asset')) { db.prepare('UPDATE accounts SET type=? WHERE id=?').run(det.type, id); D.audit(db, a0.user_id, 'account_claimed', `${id} ${det.type}`); } }
  const accountsOf0 = id => db.prepare('SELECT a.*, (SELECT count(*) FROM transactions t WHERE t.account_id=a.id) AS txCount, (SELECT count(*) FROM statements s WHERE s.account_id=a.id) AS stmtCount FROM accounts a WHERE a.id=?').get(Number(id));
  // A document of one role never goes into an account of the other role (a card statement into a bank account, or the reverse).
  function roleClash(acctId, det) { const a0 = accountsOf0(acctId); if (!a0 || !det || det.role === 'unknown' || (AC.fresh(a0) && det.role !== 'liability')) return null; /* F-63: a card or loan never goes into an asset account, even an empty one */ return AC.roleOfAccount(a0) === det.role ? null : `This looks like a ${det.role === 'liability' ? 'card or loan' : 'bank'} statement, and ${a0.name} is a ${a0.type} account. Choose a ${det.role === 'liability' ? 'card' : 'bank'} account, or "new account".`; }
  function recordStatement(uid, acct, docId, st) {
    const ds = st.transactions.map(t => t.date).sort(); const ps = (st.period && st.period.start) || ds[0] || null, pe = (st.period && st.period.end) || ds[ds.length - 1] || null; if (!pe) return;
    db.prepare('DELETE FROM statements WHERE user_id=? AND account_id=? AND period_start IS ? AND period_end IS ?').run(uid, acct, ps, pe);
    db.prepare('INSERT INTO statements(user_id,account_id,doc_id,period_start,period_end,opening,closing,reconciles,format,created) VALUES(?,?,?,?,?,?,?,?,?,?)').run(uid, acct, docId, ps, pe, st.beginning ?? null, st.ending ?? null, st.reconciles == null ? null : st.reconciles ? 1 : 0, st.format || null, new Date().toISOString());
  }
  // Which account does this import belong to? High confidence -> that account (and why). Otherwise the caller must ask.
  function pickAccount(uid, text, name, st) {
    D.ensureDefaultAccount(db, uid); const det = AC.detectAccount(text, name, st); const accts = accountsOf(uid); for (const a of accts) a.stmts = db.prepare('SELECT opening, closing FROM statements WHERE account_id=?').all(a.id); const m = AC.matchAccount(det, accts);
    return { det, m, accts };
  }
  const xferRules = uid => Object.fromEntries(db.prepare('SELECT pattern,answer FROM xfer_rules WHERE user_id=?').all(uid).map(r => [r.pattern, r.answer]));
  const setRule = (uid, pattern, answer) => db.prepare('INSERT INTO xfer_rules(user_id,pattern,answer,created) VALUES(?,?,?,?) ON CONFLICT(user_id,pattern) DO UPDATE SET answer=excluded.answer').run(uid, pattern, answer, todayStr());
  const ownNames = uid => { const u = db.prepare('SELECT display_name FROM users WHERE id=?').get(uid) || {}; const extra = (db.prepare("SELECT value FROM profile WHERE user_id=? AND key='own_names'").get(uid) || {}).value || ''; return [...String(u.display_name || '').split(/\s+/), ...extra.split(',')].map(x => x.trim()).filter(x => x.length >= 3); };
  function linkPair(uid, outId, inId, status) { const pid = Number(db.prepare('SELECT coalesce(max(pair_id),0)+1 AS n FROM transactions WHERE user_id=?').get(uid).n); db.prepare('UPDATE transactions SET pair_id=?, xfer=? WHERE user_id=? AND id IN (?,?)').run(pid, status, uid, outId, inId); return pid; }
  // Re-check transfers and debt payments across all accounts. Only clear pairs are linked automatically.
  function applyTransfers(uid) {
    const load = () => db.prepare('SELECT id,account_id,date,amount,description,category,pair_id,xfer,debt_id FROM transactions WHERE user_id=?').all(uid);
    const accts = accountsOf(uid), debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid), rules = xferRules(uid), own = ownNames(uid);
    let txs = load();
    // rows you marked "transfer" get linked to their other side when it shows up
    for (const t of txs.filter(x => x.xfer === 'mark' && !x.pair_id)) { const o = txs.find(x => x.account_id !== t.account_id && !x.pair_id && x.xfer !== 'no' && Math.abs(x.amount + t.amount) < 0.005 && Math.abs(Date.parse(x.date) - Date.parse(t.date)) <= 3 * 864e5); if (o) { linkPair(uid, t.amount < 0 ? t.id : o.id, t.amount < 0 ? o.id : t.id, 'yes'); o.pair_id = t.pair_id = -1; } }
    // a payment on a card statement + the same amount leaving checking within 5 days = one transfer to the debt
    { const cardIds = new Set(accts.filter(a => a.type === 'credit card' || a.type === 'loan').map(a => a.id)); const cashIds = new Set(accts.filter(isCash).map(a => a.id)); const all = load();
      for (const p of all.filter(t => cardIds.has(t.account_id) && t.amount > 0 && !t.pair_id && /payment|thank you|autopay|pymt|pmt/i.test(t.description))) {
        const o = all.find(t => cashIds.has(t.account_id) && !t.pair_id && t.xfer !== 'no' && Math.abs(t.amount + p.amount) < 0.005 && Math.abs(Date.parse(t.date) - Date.parse(p.date)) <= 5 * 864e5);
        if (o) { linkPair(uid, o.id, p.id, 'auto'); o.pair_id = p.pair_id = -1; } } }
    db.prepare("UPDATE transactions SET xfer=NULL WHERE user_id=? AND xfer='maybe'").run(uid);
    txs = load(); const r = XF.detect({ txs, accounts: accts, rules, ownNames: own, debts });
    for (const p of r.autoPairs) linkPair(uid, p.out.id, p.in.id, 'auto');
    const maybe = db.prepare("UPDATE transactions SET xfer='maybe' WHERE id=? AND user_id=? AND xfer IS NULL AND pair_id IS NULL");
    for (const p of r.askPairs) { maybe.run(p.out.id, uid); maybe.run(p.in.id, uid); }
    // a transfer that names an account of yours with no statements here (added from "mentioned accounts"): its other side can never appear, so it is your own money moving
    { const withRows = new Set(txs.map(t => t.account_id)); const own = db.prepare("UPDATE transactions SET xfer='yes' WHERE id=? AND user_id=? AND pair_id IS NULL");
      for (const t of r.oneSided) { const mm = RC.mention(t.description); const a = mm && accts.find(x => x.id !== t.account_id && x.active !== 0 && !withRows.has(x.id) && (x.type || 'checking') === mm.type && (!mm.last4 || x.last4 === mm.last4)); if (a) own.run(t.id, uid); else maybe.run(t.id, uid); } }
    for (const d of r.debtPayments) db.prepare('UPDATE transactions SET debt_id=? WHERE id=? AND user_id=?').run(d.debt.id, d.tx.id, uid);
    return r;
  }
  /* filing a document is all or nothing (requirement 4): its rows, its statement record and its account changes are written
     together, or - if anything fails - none of them, so a retry never finds half a document. A savepoint also nests safely. */
  let spN = 0;
  function atomic(fn) { const sp = 'ingest' + (++spN); db.exec(`SAVEPOINT ${sp}`); try { const r = fn(); db.exec(`RELEASE ${sp}`); return r; } catch (e) { try { db.exec(`ROLLBACK TO ${sp}`); db.exec(`RELEASE ${sp}`); } catch {} throw e; } }
  function ingestText(uid, docId, text, opts = {}) { return atomic(() => ingestTextOnce(uid, docId, text, opts)); }
  function ingestTextOnce(uid, docId, text, opts = {}) {
    const st = ST.readStatement(text, opts); let acct = opts.accountId ? (ownAccount(uid, opts.accountId) || {}).id : null;
    if (acct) { const det0 = AC.detectAccount(text, opts.name, st); const clash = roleClash(acct, det0); if (clash) return { found: st.transactions.length, added: 0, needsAccount: true, roleClash: clash, detection: det0, format: st.format, warnings: [clash] }; }
    // a document with no rows read is stored and reported; it is never offered to an account
    if (!st.transactions.length) return { found: 0, added: 0, format: st.format, reconciles: st.reconciles, warnings: st.warnings || [], identity: st.identity || null };
    if (!acct) { const { det, m } = pickAccount(uid, text, opts.name, st);
      if (m.confidence === 'high') { fillAccount(m.match, det); acct = (ownAccount(uid, m.match) || { id: m.match }).id; }
      else return { found: st.transactions.length, added: 0, needsAccount: true, detection: det, match: m, question: QN.accountQuestion(det, m, opts.name || 'this statement'), format: st.format, reconciles: st.reconciles, warnings: st.warnings }; }
    if (st.pendingRows && st.pendingRows.length) P1.storeHolds(uid, acct, st.pendingRows);
    const added = insertTxs(uid, docId, st.transactions, null, acct); if (st.transactions.length) { recordStatement(uid, acct, docId, st); syncCardDebt(uid, acct, st, text, docId); applyTransfers(uid); matchActions(uid); }
    if (st.transactions.length) award(uid, st.format === 'csv' ? 'csv' : 'upload', docId);
    return { found: st.transactions.length, added, accountId: acct, beginning: st.beginning, ending: st.ending, reconciles: st.reconciles, format: st.format, bank: st.bank, skipped: st.skipped || 0, warnings: st.warnings, note: st.warnings[0] };
  }
  // Is this a card statement / paystub (review its numbers) rather than a list of bank transactions?
  /* an account name within 40 characters that keeps its kind and last four whole: the institution is shortened at a word, never the ending */
  const fitName = (inst, word, last4) => { const tail = ` ${word}${last4 ? ' ending ' + last4 : ''}`; let i = String(inst || '').trim(); if ((i + tail).length > 40) i = i.replace(/,?\s+(?:N\.?A\.?|Inc\.?|LLC|Corp\.?|Co\.?)$/i, ''); while ((i + tail).length > 40 && i.includes(' ')) i = i.slice(0, i.lastIndexOf(' ')); return (i + tail).length > 40 ? (i.slice(0, 40 - tail.length) + tail) : i + tail; };
  const isExtractDoc = (text, st) => ['card_statement', 'paystub'].includes(X.detectType(text)) && !['chime', 'csv', 'card'].includes(st.format);
  /* how each stored document was read, kept on the server so it survives closing the upload report (F-62) */
  const OUTK = 'doc_outcomes';
  const getJ = (uid, key, dflt) => { const r = db.prepare('SELECT value FROM profile WHERE user_id=? AND key=?').get(uid, key); try { return r ? JSON.parse(r.value) ?? dflt : dflt; } catch { return dflt; } };
  const putJ = (uid, key, val, source) => db.prepare('INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated=excluded.updated').run(uid, key, JSON.stringify(val), 'verified', source, new Date().toISOString());
  /* import sessions (A1): a batch is announced before its files are sent, so after a refresh, a closed tab or a lost connection
     the Vault still knows which files of the batch arrived and which never did. Only names and sizes are kept, never content. */
  const BATK = 'upload_batches';
  const batches = uid => getJ(uid, BATK, []);
  const linkBatch = (uid, batchId, index, patch) => { if (!batchId) return; const all = batches(uid); const b = all.find(x => x.id === batchId); const f = b && b.files[Number(index)]; if (!f) return; Object.assign(f, patch); if (patch.docId) for (const x of all) for (const g of x.files) if (!g.docId && g.name === f.name && g.size === f.size) { g.docId = patch.docId; delete g.reason; } putJ(uid, BATK, all, 'upload session'); };
  /* the explicit processing states (requirement 5): a document is Received, Stored, Read, Extracted, Reconciled, Confirmed and
     Filed in that order, and each is shown on its own - stored is never reported as read, nor read as filed */
  const STAGES = ['Received', 'Stored', 'Read', 'Extracted', 'Reconciled', 'Confirmed', 'Filed'];
  function stagesOf(o, n) {
    const st = o ? o.status : null; const sh = o && o.shape; const values = st === 'values to review' || st === 'reviewed'; const filed = n > 0 || st === 'reviewed';
    const v = { Received: true, Stored: true, Read: sh ? sh.lines > 0 : filed || (o && o.found > 0) ? true : null,
      Extracted: filed || values || (o && o.found > 0) ? true : sh ? false : null,
      Reconciled: values ? 'not applicable' : o && o.reconciles === true ? true : o && o.reconciles === false ? false : filed || (o && o.found > 0) ? 'not checked' : null,
      Confirmed: filed ? true : st === 'set aside' ? 'not applicable' : (o && o.found > 0) || values ? false : null, Filed: filed ? true : null };
    let failure = null;
    if (!filed && st !== 'set aside') {
      if (v.Read === false) failure = { stage: 'Read', reason: 'No text could be read from it (a scanned image or a photo has no text layer). Add its numbers by hand, or upload a text copy.' };
      else if (o && o.multipleAccounts) failure = { stage: 'Extracted', reason: o.note };
      else if (v.Extracted === false) failure = { stage: 'Extracted', reason: o ? o.note : 'Nothing was recognized.' };
      else if (st === 'needs your confirmation') failure = { stage: 'Confirmed', reason: o.note };
      else if (st === 'values to review') failure = { stage: 'Confirmed', reason: 'Values were read from it and wait for your review.' };
      else if (!o) failure = { stage: 'Read', reason: 'No reading of it was recorded (uploaded before reading was recorded).' };
    }
    const reached = STAGES.filter(k => v[k] === true).pop() || 'Stored';
    return { stages: STAGES.map(k => ({ name: k, state: v[k] === true ? 'done' : v[k] === false ? 'stopped' : v[k] == null ? 'not reached' : v[k] })), reached, failure };
  }
  const outcomes = uid => { const r = db.prepare('SELECT value FROM profile WHERE user_id=? AND key=?').get(uid, OUTK); try { return r ? JSON.parse(r.value) || {} : {}; } catch { return {}; } };
  const noteOutcome = (uid, docId, o) => { const all = outcomes(uid); all[docId] = { ...o, at: new Date().toISOString() }; db.prepare('INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated=excluded.updated').run(uid, OUTK, JSON.stringify(all), 'verified', 'document reader', new Date().toISOString()); };
  /* what the reader saw, without any of the document's words or amounts: pages, lines, lines that start with a date */
  const textShape = text => { const t = String(text || ''); const lines = t.split('\n').filter(l => l.trim()); const dated = lines.filter(l => /^\s*(\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2})\b/i.test(l)).length; return { pages: t.split('\f').length, lines: lines.length, dated }; };
  const shapeText = sh => `The reader found ${sh.pages} page${sh.pages === 1 ? '' : 's'}, ${sh.lines} line${sh.lines === 1 ? '' : 's'} of text and ${sh.dated} line${sh.dated === 1 ? '' : 's'} starting with a date.`;
  const identOf = pre => { const idn = pre.identity || null; return idn ? { kind: idn.kind, role: idn.role, layout: idn.layout, institution: idn.institution, last4: idn.last4, evidence: idn.evidence, confidence: idn.confidence } : null; };
  const whatOf = ident => ident ? `${String(ident.kind || '').replace('_', ' ')}${ident.institution ? ' from ' + ident.institution : ''}${ident.last4 ? ' ending ' + ident.last4 : ''}` : 'unidentified';
  /* one reader for a new upload and for a stored document read again: file it, or say exactly why not */
  /* which loan reader a document needs, or null when it is not a loan statement */
  function loanTypeOf(text, name, ident) { const t = IN.classifyDoc(text, name).type; if (['auto_loan', 'student_loan'].includes(t)) return t; return ident && ident.kind === 'loan_statement' || X.detectType(text) === 'loan_statement' ? 'auto_loan' : null; }
  function loanExtraction(text, loanT, ident) { const r = RDR.read(loanT, text) || { fields: {} }; const F = {}; const pick = { balance: r.fields.payoff || r.fields.balance, apr: r.fields.apr, payment: r.fields.payment, due_date: r.fields.due_date, remaining_months: r.fields.remaining_months };
    for (const [k, v] of Object.entries(pick)) if (v && v.value != null && v.value !== '') F[k] = { value: v.value, evidence: v.evidence || v.label || '' };
    const missing = ['balance', 'apr', 'payment'].filter(k => !F[k]); const lender = (r.fields.lender && r.fields.lender.value) || (r.fields.servicer && r.fields.servicer.value) || (ident && ident.institution) || null;
    return { type: 'loan_statement', loanType: loanT, fields: F, missing, dropped: [], issuerGuess: lender, last4: ident && ident.last4 || null }; }
  async function readStored(uid, docId, name, text, accountId) {
    const pre = ST.readStatement(text); const ident = identOf(pre); const what = whatOf(ident); const sh = textShape(text);
    /* a loan statement carries the loan's balance, rate and payment; its list of payments received is the same money as the
       payments in a bank statement, so it is never filed as account rows: its values go to review and become the debt (F-68) */
    const loanT = loanTypeOf(text, name, ident); if (loanT && !accountId) { const ex = loanExtraction(text, loanT, ident);
      noteOutcome(uid, docId, { shape: sh, kind: 'loan_statement', reconciles: null, found: 0, status: 'values to review', what: 'loan statement', note: 'Values were read from it (the loan balance, rate and payment). Review them on Add statements.' });
      D.audit(db, uid, 'upload', `${name} loan values`); return { code: 200, body: { found: 0, added: 0, format: 'document', warnings: [], docId, identity: ident, extraction: ex, shape: sh } }; }
    const res2 = isExtractDoc(text, pre) ? { found: 0, added: 0, format: 'document', warnings: [] } : ingestText(uid, docId, text, { name, accountId }); D.audit(db, uid, 'upload', `${name} +${res2.added}`);
    const note = o => noteOutcome(uid, docId, { shape: sh, kind: ident ? ident.kind : null, reconciles: res2.reconciles ?? null, found: res2.found || 0, multipleAccounts: pre.multipleAccounts || null, ...o });
    if (res2.needsAccount) { const why = res2.roleClash || (res2.match && res2.match.reason) || 'it does not say which account it is'; note({ status: 'needs your confirmation', what, note: `Not filed yet: ${why}. ${res2.found || 0} row${res2.found === 1 ? '' : 's'} read from it wait until you choose the account on Add statements.`, found: res2.found || 0 }); return { code: 409, body: { ...res2, docId, identity: ident, error: `Not filed yet - ${why}. Use Add a month to choose the account or create a new one; nothing was guessed.` } }; }
    if (!res2.found) { const ex = await X.extractDocument(text, { key: aiKey(uid) }); const known = ex && ex.type !== 'unknown';
      note(known ? { status: 'values to review', what: ex.type.replace('_', ' '), note: 'Values were read from it (not transactions). Review them on Add statements.' } : { status: 'not read', what, note: pre.multipleAccounts ? (pre.warnings || [])[0] : `No transactions were recognized${ident && ident.kind && ident.kind !== 'unknown' ? ` in this ${what}` : ' and it is not a document type the app knows'}. ${shapeText(sh)} Nothing was guessed.` });
      return { code: 200, body: { ...res2, docId, identity: ident, extraction: ex, shape: sh, warning: known ? null : pre.multipleAccounts ? (pre.warnings || [])[0] : ident && ident.kind && ident.kind !== 'unknown' ? `Stored. It looks like a ${what}, but no transactions could be read from it. ${shapeText(sh)} Nothing was guessed.` : 'Stored, but I could not tell what this document is, and no transactions were recognized. ' + shapeText(sh) + ' Nothing was guessed.' } }; }
    note({ status: 'filed', what, added: res2.added, note: `${res2.added} new of ${res2.found} rows${res2.reconciles ? ', reconciled to its own totals' : res2.reconciles === false ? ', did NOT reconcile - check it' : ''}`, found: res2.found, added: res2.added });
    return { code: 200, body: { ...res2, docId, identity: ident, state: snapshot(uid) } };
  }
  /* every stored document with its rows, account and last outcome; "read" means rows were filed or values were taken for review */
  function docStatus(uid) {
    const oc = outcomes(uid); const rows = Object.fromEntries(db.prepare('SELECT doc_id, count(*) n, max(account_id) acct FROM transactions WHERE user_id=? AND doc_id IS NOT NULL GROUP BY doc_id').all(uid).map(r => [r.doc_id, r]));
    const names = Object.fromEntries(db.prepare('SELECT id, name FROM accounts WHERE user_id=?').all(uid).map(r => [r.id, r.name]));
    const docs = db.prepare('SELECT id, name, mime, created, data IS NOT NULL AS has FROM documents WHERE user_id=? ORDER BY id').all(uid).map(d => { const r = rows[d.id]; const o = oc[d.id] || null; const n = r ? r.n : 0;
      const read = n > 0 || !!(o && ['reviewed', 'set aside'].includes(o.status));
      return { id: d.id, name: d.name, mime: d.mime, created: d.created, original: !!d.has, rows: n, account: r && r.acct ? names[r.acct] || null : null, read, status: n > 0 ? 'filed' : o ? o.status : 'not read', what: o ? o.what || null : null, note: n > 0 ? `${n} row${n === 1 ? '' : 's'} in ${(r && names[r.acct]) || 'an account'}` : o ? o.note : 'Stored, but nothing was read from it and no reason was recorded (uploaded before reasons were kept). Read it again to see why.' }; });
    for (const d of docs) Object.assign(d, stagesOf(oc[d.id] || null, d.rows));
    for (const d of docs) { const rc = DR.record(d, oc[d.id] || null, d.rows); d.plain = rc.label; d.plainKey = rc.key; d.plainWhy = rc.why; d.group = rc.group; d.counts = rc.counts; }
    const missing = []; for (const b of batches(uid)) b.files.forEach((f, ix) => { if (!f.docId && !f.dismissed) missing.push({ batchId: b.id, index: ix, at: b.at, name: f.name, size: f.size, reason: f.reason || null, state: f.reason ? 'not sent' : 'never arrived' }); });
    return { docs, total: docs.length, read: docs.filter(d => d.read).length, unread: docs.filter(d => !d.read).length, summary: DR.summarize(docs), stages: STAGES, missing };
  }
  // A card statement saved into a credit-card account keeps the matching debt in step: the statement's new balance is the
  // verified amount owed (only if it is newer than what we have). With no debt yet, one is created from what the statement shows.
  // A card statement updates the card it belongs to and nothing else. It never changes an account's type: a statement
  // offered to a bank account is refused (the import already asks for the right account). The debt is named after the
  // issuer, carries its source document and statement date, and takes the newest statement's terms - an older statement
  // never overwrites newer information. Debts of different cards are never merged.
  function syncCardDebt(uid, acct, st, text, docId) {
    if (!st || st.format !== 'card') return; const a = ownAccount(uid, acct); if (!a) return;
    if (!AC.LIAB_TYPES.includes(a.type)) { D.audit(db, uid, 'card_statement_not_applied', String(a.id)); return; }
    const owed = st.ending == null ? null : E.r2(-st.ending), asOf = st.period && st.period.end; const pc = X.parseCardStatement(text || ''); const f = pc.fields || {}; const val = k => f[k] ? f[k].value : null;
    const det = AC.detectAccount(text || '', '', st); const issuer = det.institution || pc.issuerGuess || a.institution || null; const nm = issuer ? `${issuer} card${det.last4 || a.last4 ? ' ending ' + (det.last4 || a.last4) : ''}` : a.name;
    let d = a.debt_id ? db.prepare('SELECT * FROM debts WHERE id=? AND user_id=?').get(a.debt_id, uid) : null;
    // adopt a debt the person typed in themselves only when it is linked to no other account and the name clearly fits
    if (!d) { const linked = new Set(db.prepare('SELECT debt_id FROM accounts WHERE user_id=? AND debt_id IS NOT NULL').all(uid).map(r => r.debt_id)); const words = [issuer, a.name].filter(Boolean).map(w => String(w).toLowerCase().replace(/credit card|card|account|bank|ending \d{4}/g, '').trim()).filter(w => w.length >= 3);
      const hits = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid).filter(x => !linked.has(x.id) && !x.source_doc && words.some(w => String(x.name).toLowerCase().includes(w))); if (hits.length === 1) d = hits[0]; }
    const due = val('payment_due_date') ? Number(String(val('payment_due_date')).slice(8, 10)) : null;
    if (docId) { const tm = getJ(uid, TERMK, {}); tm[docId] = { apr: val('apr'), min: val('min_payment'), limit: val('card_limit'), due }; putJ(uid, TERMK, tm, 'card statement terms'); }
    if (!d && owed != null) { const r = db.prepare('INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,card_limit,prov_balance,prov_apr,balance_date,source_doc,source_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, nm, owed, val('apr'), val('min_payment'), due, val('card_limit'), 'verified', val('apr') != null ? 'verified' : 'missing', asOf, docId || null, asOf || null); d = db.prepare('SELECT * FROM debts WHERE id=?').get(Number(r.lastInsertRowid)); rebaseDiscovered(uid, d.id); }
    if (!d) return; if (a.debt_id !== d.id) db.prepare('UPDATE accounts SET debt_id=? WHERE id=?').run(d.id, a.id);
    if (owed != null && (!d.balance_date || !asOf || asOf >= d.balance_date)) {
      db.prepare("UPDATE debts SET balance=?, prov_balance='verified', balance_date=?, interest_incomplete=0, source_doc=coalesce(?,source_doc), source_date=coalesce(?,source_date) WHERE id=? AND user_id=?").run(owed, asOf || todayStr(), docId || null, asOf || null, d.id, uid);
      // the newest statement's terms replace older ones; a value the statement does not show is left as it was (unknown stays unknown)
      if (val('apr') != null) db.prepare("UPDATE debts SET apr=?, prov_apr='verified' WHERE id=?").run(val('apr'), d.id);
      if (val('min_payment') != null) db.prepare('UPDATE debts SET min_payment=? WHERE id=?').run(val('min_payment'), d.id);
      if (due) db.prepare('UPDATE debts SET due_day=? WHERE id=?').run(due, d.id); if (val('card_limit') != null) db.prepare('UPDATE debts SET card_limit=? WHERE id=?').run(val('card_limit'), d.id); }
  }
  /* the terms each card statement showed, kept per document, so removing the newest statement restores the terms of the one before it */
  const TERMK = 'card_terms';
  /* remove a previously imported document and everything that came from it (real-world scenario: replacing or deleting a statement).
     Its rows go, except a row that also falls inside the period of another statement still on file for the same account: that
     statement holds the same row (rows are stored once), so it stays, credited to that statement. Transfer pairs it was part of
     are undone and checked again; plan payments matched to its rows are taken back; a card balance it set returns to the newest
     remaining statement, and a debt it created with no statement left is removed. All of it, or none of it. */
  function removeDocument(uid, docId) { return atomic(() => {
    const doc = db.prepare('SELECT id, name FROM documents WHERE id=? AND user_id=?').get(docId, uid); if (!doc) return null;
    const mine = db.prepare('SELECT id, account_id, date, pair_id, xfer FROM transactions WHERE user_id=? AND doc_id=?').all(uid, docId);
    const others = db.prepare('SELECT account_id, doc_id, period_start, period_end FROM statements WHERE user_id=? AND (doc_id IS NULL OR doc_id<>?)').all(uid, docId);
    let kept = 0, removed = 0; const gone = [];
    for (const t of mine) { const o = others.find(s => s.account_id === t.account_id && s.period_start && s.period_end && s.period_start <= t.date && t.date <= s.period_end);
      if (o) { db.prepare('UPDATE transactions SET doc_id=? WHERE id=?').run(o.doc_id, t.id); kept++; } else gone.push(t); }
    for (const pid of [...new Set(gone.map(t => t.pair_id).filter(Boolean))]) { db.prepare("UPDATE transactions SET xfer=CASE WHEN xfer='yes' THEN 'mark' ELSE NULL END, pair_id=NULL WHERE user_id=? AND pair_id=?").run(uid, pid); }
    for (const t of gone) { for (const pp of db.prepare('SELECT * FROM plan_payments WHERE user_id=? AND txn_id=?').all(uid, t.id)) { const x = db.prepare('SELECT * FROM plan_actions WHERE id=? AND user_id=?').get(pp.action_id, uid);
        if (x) { const left = E.r2(Math.max(0, (x.paid_amount || 0) - pp.amount)); db.prepare('UPDATE plan_actions SET paid_amount=?, status=?, txn_id=CASE WHEN txn_id=? THEN NULL ELSE txn_id END, updated=? WHERE id=?').run(left, left + 0.005 >= x.amount ? 'paid' : left > 0 ? 'partial' : 'approved', t.id, new Date().toISOString(), x.id); }
        db.prepare('DELETE FROM plan_payments WHERE id=?').run(pp.id); }
      db.prepare('UPDATE plan_actions SET txn_id=NULL WHERE user_id=? AND txn_id=?').run(uid, t.id); db.prepare('DELETE FROM transactions WHERE id=? AND user_id=?').run(t.id, uid); removed++; }
    const accts = [...new Set([...db.prepare('SELECT account_id FROM statements WHERE user_id=? AND doc_id=?').all(uid, docId).map(r => r.account_id), ...mine.map(t => t.account_id)])];
    db.prepare('DELETE FROM statements WHERE user_id=? AND doc_id=?').run(uid, docId);
    const terms = getJ(uid, TERMK, {}); const debtNotes = [];
    for (const aid of accts) { const a = ownAccount0(uid, aid); if (!a || !a.debt_id) continue; const d = db.prepare('SELECT * FROM debts WHERE id=? AND user_id=?').get(a.debt_id, uid); if (!d || d.source_doc !== docId) continue;
      const st = db.prepare('SELECT * FROM statements WHERE user_id=? AND account_id=? AND closing IS NOT NULL ORDER BY period_end DESC LIMIT 1').get(uid, aid);
      if (st) { const tt = terms[st.doc_id] || null; db.prepare("UPDATE debts SET balance=?, prov_balance='verified', balance_date=?, source_doc=?, source_date=? WHERE id=?").run(E.r2(-st.closing), st.period_end, st.doc_id, st.period_end, d.id);
        if (tt) { db.prepare('UPDATE debts SET apr=?, prov_apr=?, min_payment=?, card_limit=?, due_day=? WHERE id=?').run(tt.apr, tt.apr != null ? 'verified' : 'missing', tt.min, tt.limit, tt.due, d.id); debtNotes.push(`${d.name}: balance, rate, minimum and limit now from the statement ending ${st.period_end}`); }
        else debtNotes.push(`${d.name}: balance now from the statement ending ${st.period_end}; its rate, minimum payment and limit were not recorded for that statement, so they still show the removed statement's values - check them`); }
      else { db.prepare('UPDATE accounts SET debt_id=NULL WHERE id=?').run(aid); db.prepare('DELETE FROM debts WHERE id=? AND user_id=?').run(d.id, uid); db.prepare('DELETE FROM debt_peaks WHERE user_id=? AND debt_id=? AND defeated IS NULL').run(uid, d.id); debtNotes.push(`${d.name}: removed, because no statement for it is left`); } }
    delete terms[docId]; putJ(uid, TERMK, terms, 'card statement terms');
    const oc = outcomes(uid); const was = oc[docId] || null; delete oc[docId]; db.prepare('UPDATE profile SET value=? WHERE user_id=? AND key=?').run(JSON.stringify(oc), uid, OUTK);
    db.prepare('DELETE FROM documents WHERE id=? AND user_id=?').run(docId, uid);
    applyTransfers(uid); matchActions(uid);
    const values = was && ['values to review', 'reviewed'].includes(was.status) ? 'Values you reviewed from it (income, a loan, a card) stay as you saved them; change them on their own screens.' : null;
    D.audit(db, uid, 'document_removed', `${docId} -${removed} kept ${kept}`);
    return { removed, kept, name: doc.name, debts: debtNotes, values, note: `${removed} row${removed === 1 ? '' : 's'} removed` + (kept ? `; ${kept} kept because another statement on file covers the same dates` : '') + '.' };
  }); }
  async function docText(b) {
    if (typeof b.text === 'string' && b.text.trim()) return { text: b.text };
    if (!b.data) return { error: 'Choose a file or paste the text.', status: 400 };
    const buf = Buffer.from(b.data, 'base64');
    if (/\.pdf$/i.test(b.name || '') || b.mime === 'application/pdf') {
      let text = null; const tmp = path.join(require('os').tmpdir(), 'vault-' + crypto.randomBytes(8).toString('hex') + '.pdf');
      try { fs.writeFileSync(tmp, buf, { mode: 0o600 }); text = require('node:child_process').execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8', timeout: 20000 }); } catch { text = null; } finally { try { fs.unlinkSync(tmp); } catch {} }
      return text == null ? { error: 'Could not read this PDF here (pdftotext missing or file unreadable). Paste the statement text instead, or use the browser version which reads PDFs itself.', status: 422 } : { text };
    }
    if (/^image\//.test(b.mime || '')) return { error: 'Screenshots are read on your device first - use the Add statements screen in the app.', status: 422 };
    return { text: buf.toString('utf8') };
  }



  const toDebt = d => ({ interestMethod: d.interest_method || null, name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment, dueDay: d.due_day, cardLimit: d.card_limit, promoApr: d.promo_apr, promoEnds: d.promo_ends, annualFee: d.annual_fee, closingDay: d.closing_day, promoType: d.promo_type, deferredAccrued: d.deferred_accrued, interestMethod: d.interest_method });
  function debtSetup(uid, extraOverride, stratOverride) {
    const st = compute(db, uid); const debts = st.debts.map(toDebt); const P = st.profile;
    const mins = debts.reduce((a, d) => a + (d.minPayment || 0), 0);
    const approved = P.debt_strategy ? { strategy: P.debt_strategy.value, extra: Number(P.debt_extra?.value || 0) } : null;
    const extra = extraOverride != null ? Number(extraOverride) : approved ? approved.extra : 0; const strategy = stratOverride || approved?.strategy || 'avalanche';
    const budget = E.r2(mins + extra);
    return { st, debts, mins: E.r2(mins), approved, extra, strategy, budget };
  }
  const PPY = { weekly: 52, biweekly: 26, 'semi-monthly': 24, monthly: 12 };
  const todayStr = () => new Date().toISOString().slice(0, 10);
  function paydayBuild(uid, count = 6) {
    const st = compute(db, uid); const P = st.profile;
    // re-engineering Phase 2 (RE-17, D1): what you typed wins; otherwise the pay schedule found in your deposits is used, labelled, so you
    // never re-enter what the statements already show. The next payday comes from when your pay actually landed (INV-2).
    const pi = st.picture && st.picture.income; const DET = pi && pi.frequency && pi.perPaycheck ? { pay_schedule: pi.frequency, paycheck_amount: pi.perPaycheck, next_payday: pi.nextPayday, pay_days: pi.payDays ? pi.payDays.join(',') : null } : {};
    const fromDeposits = Object.keys(DET).filter(k => DET[k] != null && (P[k]?.value == null || P[k]?.value === ''));
    const v = k => (P[k]?.value != null && P[k]?.value !== '' ? P[k].value : DET[k] ?? undefined);
    const missing = [];
    if (!v('pay_schedule')) missing.push('Choose how often you are paid.');
    if (!v('paycheck_amount')) missing.push('Enter your usual take-home per paycheck.');
    if (v('pay_schedule') !== 'irregular' && !v('next_payday')) missing.push('Enter your next payday date.');
    if (v('pay_schedule') === 'semi-monthly' && !v('pay_days')) missing.push('Semi-monthly: which two days of the month (default 1 and 15)?');
    if (v('pay_schedule') === 'irregular' && !v('irregular_dates')) missing.push('Irregular income: enter expected paycheck dates (YYYY-MM-DD, comma separated).');
    if (!st.bills.length) missing.push('Add your bills with due days (rent first).');
    if (missing.length && !v('pay_schedule')) return { missing, plans: [], warnings: [] };
    const freq = v('pay_schedule'), tdy = todayStr();
    let anchor = v('next_payday') || tdy; const step = { weekly: 7, biweekly: 14 }[freq];
    if (step) while (PD.addDays(anchor, step) < PD.addDays(tdy, -14)) anchor = PD.addDays(anchor, step);
    else if (freq === 'monthly' || freq === 'semi-monthly') { const a = PD.addDays(tdy, -14); if (anchor < a) anchor = a.slice(0, 7) + '-01'; }
    const rows = db.prepare('SELECT * FROM paychecks WHERE user_id=?').all(uid); const actualByDate = {}, ovr = {}, conf = {};
    for (const r of rows) { if (r.actual != null) actualByDate[r.pay_date] = r.actual; if (r.overrides) ovr[r.pay_date] = JSON.parse(r.overrides); if (r.confirmed) { const c2 = JSON.parse(r.confirmed); delete c2._applied; conf[r.pay_date] = c2; } }
    const billNames = st.bills.map(b => b.name).join(' ');
    // re-engineering Phase 3: essentials come from the picture (cash spending by category, with rows that pay a bill already left out)
    const catM = (st.picture && st.picture.spending && st.picture.spending.essentials) || {}; const ess = [];
    const learned = k => P['learn_' + k]?.value != null ? Number(P['learn_' + k].value) : null;
    for (const [name, cats, skip] of [['Groceries', ['Groceries'], null], ['Gas', ['Gas'], null], ['Insurance', ['Insurance'], /insur|progressive|geico|state ?farm/i], ['Phone/Internet', ['Phone/Internet'], /phone|internet|comcast|xfinity|verizon|t-?mobile|at&t/i], ['Utilities', ['Utilities'], /electric|water|energy|duke|utilit/i], ...Object.keys(catM).filter(k => !['Groceries', 'Gas', 'Insurance', 'Phone/Internet', 'Utilities'].includes(k)).map(k => [k, [k], null])]) { /* every essential the picture counts (medical, child care...), not only the first five (F-71) */
      if (skip && skip.test(billNames)) continue; const m = learned(name) ?? cats.reduce((a, c) => a + (catM[c] || 0), 0); if (m > 0) ess.push({ name, monthly: E.r2(m) });
    }
    const irr = v('irregular_dates') ? String(v('irregular_dates')).split(/[,\s]+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)) : [];
    const payDays = v('pay_days') ? String(v('pay_days')).split(/[,\s]+/).map(Number).filter(Boolean) : [1, 15];
    const efTarget = Math.max(500, 0); const efSaved = Number(v('emergency_saved') ?? 0);
    const ds = debtSetup(uid); const prio = DB.priorityOrder(ds.debts, ds.strategy, { budget: ds.budget })[0];
    markMissed(uid); const arrears = arrearsOf(uid);
    const out = PD.generatePlans({ arrears, arrearsIndex: 0, priorityDebt: prio, strategyLabel: ds.approved ? ds.strategy : 'avalanche - not yet approved by you', frequency: freq, anchor, payDays, irregularDates: irr, expected: Number(v('paycheck_amount') || 0), actualByDate, count, second: v('pay2_schedule') && Number(v('pay2_amount')) > 0 && v('pay2_next') ? { frequency: v('pay2_schedule'), anchor: v('pay2_next'), amount: Number(v('pay2_amount')), name: 'Second job' } : null,
      bills: st.bills.filter(b => !b.cancelled).map(b => ({ name: b.name, amount: b.amount, dueDay: b.due_day, frequency: b.frequency || 'monthly', dueMonth: b.due_month, dueDay2: b.due_day2, dueDate: b.due_date })), giving: Number(v('giving_pct')) > 0 ? { pct: Math.min(50, Number(v('giving_pct'))), name: v('giving_name') || 'Giving', first: v('giving_when') === 'first' } : null,
      subSavings: st.subscriptions.cancelMonthly > 0 ? { monthly: st.subscriptions.cancelMonthly, ...subTarget(uid, st) } : null, debts: st.debts.map(d => ({ name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment, dueDay: d.due_day })), essentials: ess,
      emergency: { saved: efSaved, target: efTarget }, goals: st.goals.map(g => ({ id: g.id, name: g.name, target: g.target, saved: g.saved, priority: g.priority, monthly: g.monthly_contribution > 0 ? g.monthly_contribution : null })) });
    out.plans = out.plans.map(pl => { const o = ovr[pl.payDate]; if (!o) return pl; const r = PD.applyOverrides(pl, o); return r.ok ? { ...r.plan, adjusted: true } : pl; });
    // integrity (re-engineering Phase 0): a real overdraft is covered before anything optional; optional allocations are held
    // (not spent, not given a job) while a known obligation is unfunded or unknown, or the records contradict themselves
    const integ = INT.forUser(db, uid, tdy); out.integrity = { level: integ.level, issues: integ.issues.filter(i => i.suspends.includes('freeToSpend') || i.code === 'OVERDRAWN') };
    const OPT = ['personal', 'goal', 'extra_debt', 'emergency', 'sub_savings']; const up0 = out.plans.findIndex(pl => pl.payDate >= tdy);
    out.plans = out.plans.map((pl, i) => { let lines = pl.lines.map(l => ({ ...l }));
      if (i === up0 && integ.overdrawn.length && !integ.suspend.freeToSpend) { let need = Math.round(integ.overdrawn.reduce((s2, o) => s2 + o.amount, 0) * 100); const want = need;
        for (const k of OPT) for (const l of lines.filter(x => x.kind === k && x.amount > 0)) { if (need <= 0) break; const take = Math.min(need, Math.round(l.amount * 100)); l.amount = E.r2(l.amount - take / 100); need -= take; }
        lines.unshift({ key: 'overdraft', kind: 'overdraft', name: `Bring ${integ.overdrawn.map(o => o.name).join(' and ')} back above $0`, amount: E.r2((want - need) / 100), needed: E.r2(want / 100), note: need > 0 ? `${TR.money(need / 100)} of the overdraft is not covered by this paycheck's optional lines. Bills and essentials are not reduced to cover it - but many banks take an overdraft back from the next deposit automatically; if yours does, ${TR.money(need / 100)} of the lines above may come up short. Check how your bank recovers it.` : 'An overdraft is money owed to the bank. It is covered from optional money only - bills and essentials are never reduced for it. Many banks take it from the next deposit automatically.' }); }
      if (integ.suspend.freeToSpend) { const h = lines.filter(l => OPT.includes(l.kind) && l.amount > 0); const amt = E.r2(h.reduce((s2, l) => s2 + l.amount, 0)); for (const l of h) { l.held = l.amount; l.amount = 0; l.note = 'held until your obligations are known and funded'; }
        const reasons = integ.issues.filter(x => x.suspends.includes('freeToSpend')).map(x => x.text); const alloc = E.r2(lines.reduce((s2, l) => s2 + l.amount, 0));
        return { ...pl, lines, allocated: alloc, unallocated: E.r2(pl.income - alloc), held: { amount: amt, reasons, codes: integ.suspend.freeToSpend } }; }
      return { ...pl, lines, allocated: E.r2(lines.reduce((s2, l) => s2 + l.amount, 0)), unallocated: E.r2(pl.income - lines.reduce((s2, l) => s2 + l.amount, 0)) }; });
    out.plans.forEach(pl => {
      pl.confirmed = conf[pl.payDate] || null; pl.actions = PD.actionList(pl); const od = pl.lines.find(l => l.kind === 'overdraft' && l.amount > 0); if (od) pl.actions.unshift(`${od.name}: ${TR.money(od.amount)} first.`);
      if (pl.held && pl.held.amount > 0) pl.actions.unshift(`Held, not free to spend: ${TR.money(pl.held.amount)}. ${pl.held.reasons[0] || ''}`.trim());
      const x = pl.lines.find(l => l.kind === 'extra_debt' && l.amount > 0); const ppy2 = out.combined ? null : PPY[freq];
      if (x && ppy2 && !pl.confirmed) { const imp = DB.paydayImpact(ds.debts, ds.strategy, ds.mins + (ds.approved ? ds.extra : 0), x.amount, ppy2); const buf = pl.lines.find(l => l.kind === 'buffer'); if (imp) { pl.debtImpact = imp; pl.actions.unshift(`After your bills, essentials and minimums you have $${(pl.income - pl.mustHaveTotal).toFixed(2)} left from this paycheck. Putting $${x.amount.toFixed(2)} of it toward ${imp.targetDebt || 'your priority debt'} and keeping ${buf ? '$' + buf.amount.toFixed(2) : 'the rest'} as a cash buffer moves your debt-free date from ${imp.dateBefore} to ${imp.dateAfter} (about $${imp.interestSaved.toFixed(2)} less interest) if you keep this up each payday.${ds.approved ? '' : ' You have not approved a debt strategy yet - review it on the Debt tab.'}`); } }
    });
    // Per-account view: which account each line comes out of, and what to move where.
    const cashAccts = AC.balances(accountsOf(uid), db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), st.debts).filter(a => isCash(a) && a.active !== 0);
    if (cashAccts.length) {
      const dep = Number(v('deposit_account_id')) || cashAccts[0].id, spend = Number(v('spending_account_id')) || dep; let splits = []; try { splits = JSON.parse(v('pay_splits') || '[]').map(x => ({ to: Number(x.to), amount: Number(x.amount) || 0 })); } catch {}
      const nrm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const lineAccount = l => { if (l.kind === 'sinking') { const b = st.bills.find(x => x.name === l.bill); return b ? b.paid_from_account_id || null : null; } if (l.kind === 'bill') { const k = String(l.key || '').split(':')[1] || ''; const bn = k.split('|')[0]; const b = st.bills.find(x => nrm(x.name) === bn); return b ? b.paid_from_account_id || null : null; }
        if (l.kind === 'min' || l.kind === 'extra_debt') { const d = st.debts.find(x => x.name === l.debt); return d ? d.paid_from_account_id || null : null; } return spend; };
      const firstUp = Math.max(0, out.plans.findIndex(pl => pl.payDate >= tdy)); // today's balances only count toward the next upcoming paycheck
      out.plans.forEach((pl, i) => { pl.byAccount = AP.perAccount(pl, { accounts: cashAccts, lineAccount, deposit: dep, splits, useStart: i === firstUp }); pl.cashCounted = i === firstUp && cashAccts.some(a => a.balance != null); });
      // The next paycheck also counts the money already in your accounts: say so when that changes the picture.
      const nx = out.plans[firstUp]; if (nx && nx.cashCounted) { const paycheckShort = E.r2(nx.unfunded.reduce((s, u) => s + u.short, 0)), realShort = nx.byAccount.shortfall;
        if (paycheckShort > 0.005 && realShort < paycheckShort - 0.005) { const t = realShort > 0.005 ? `Counting the money already in your accounts, your ${nx.payDate} paycheck is short ${TR.money(realShort)} (the paycheck alone would be ${TR.money(paycheckShort)} short).` : `Your ${nx.payDate} paycheck alone is ${TR.money(paycheckShort)} short, but the money already in your accounts covers it.`; out.warnings.unshift(t); nx.actions.unshift(t); } }
      out.accounts = cashAccts.map(a => ({ id: a.id, name: a.name, balance: a.balance, balanceProv: a.balanceProv, balanceDate: a.balanceDate })); out.depositAccountId = dep;
    }
    // approved versions: the plan you approved stays as approved; if today's numbers differ, the new lines are only a proposal
    out.plans.forEach(pl => { const v = db.prepare("SELECT * FROM plan_versions WHERE user_id=? AND pay_date=? AND status='approved'").get(uid, pl.payDate); if (!v) { pl.approval = { status: 'proposed' }; return; }
      const acts = db.prepare('SELECT * FROM plan_actions WHERE user_id=? AND version_id=? ORDER BY id').all(uid, v.id); const sig = l => l.filter(x => x.amount > 0).map(x => x.key + '=' + x.amount).sort().join('|');
      pl.approval = { status: 'approved', version: v.version, approvedAt: v.created, changedSince: sig(JSON.parse(v.lines)) !== sig(pl.lines), actions: acts.map(x => ({ id: x.id, key: x.line_key, kind: x.kind, name: x.name, amount: x.amount, due: x.due, status: x.status, paid: x.paid_amount, matched: !!x.txn_id, note: x.note })) }; });
    out.missing = missing; out.emergencyGap = Math.max(0, efTarget - efSaved); out.essentialsUsed = ess; out.today = tdy;
    // INV-2: a typed or paystub payday that runs a day or more off from when pay actually lands is named, not silently used
    if (P.next_payday?.value && DET.next_payday && DET.pay_schedule === v('pay_schedule') && { weekly: 7, biweekly: 14 }[DET.pay_schedule]) { const stp = { weekly: 7, biweekly: 14 }[DET.pay_schedule]; const off = ((Math.round((Date.parse(P.next_payday.value) - Date.parse(DET.next_payday)) / 864e5) % stp) + stp) % stp; const d2 = off > stp / 2 ? off - stp : off;
      if (d2 !== 0) (out.warnings ||= []).push(`The payday on file (${P.next_payday.value}) is ${Math.abs(d2)} day${Math.abs(d2) === 1 ? '' : 's'} ${d2 > 0 ? 'later' : 'earlier'} than when your pay has been landing (${DET.next_payday}, ${pi.weekday}s). Plans use the date on file; change it on Payday if your pay lands earlier.`); }
    if (fromDeposits.length) out.payFrom = { keys: fromDeposits, note: `Pay schedule from your deposits: ${pi.basis}. Next payday ${pi.nextPayday} (when your pay has been landing). Change it on Payday if it is wrong.` };
    return out;
  }

  // ---------- approved plans and their items ----------
  const PAYABLE = ['bill', 'min', 'arrears', 'sinking', 'extra_debt', 'emergency', 'goal', 'giving', 'sub_savings'];
  // an approved item whose due date has passed without being marked paid is missed (a reminder is never proof of payment)
  function markMissed(uid) { db.prepare("UPDATE plan_actions SET status='missed', note='due date passed and it was not marked paid', updated=? WHERE user_id=? AND status='approved' AND due IS NOT NULL AND due < ? AND kind IN ('bill','min','arrears')").run(new Date().toISOString(), uid, todayStr()); }
  // what is still owed from missed or partly paid items of approved plans (each original item once, whatever version carried it)
  function arrearsOf(uid) {
    const rows = db.prepare("SELECT * FROM plan_actions WHERE user_id=? AND (status='missed' OR (status='partial' AND due IS NOT NULL AND due < ?)) AND kind IN ('bill','min','arrears')").all(uid, todayStr()); const out = [];
    for (const r of rows) { const origin = r.origin_id || r.id; if (out.some(x => x.id === origin)) continue; const o = r.origin_id ? db.prepare('SELECT * FROM plan_actions WHERE id=?').get(r.origin_id) : r; if (!o) continue;
      const owed = E.r2(o.amount - (o.paid_amount || 0)); if (owed > 0.005 && ['missed', 'partial'].includes(o.status) && !db.prepare("SELECT 1 FROM plan_actions WHERE user_id=? AND origin_id=? AND status='paid'").get(uid, o.id)) out.push({ id: o.id, name: o.name.replace(/^Past due: /, '').replace(/ \(was due .*\)$/, ''), amount: owed, due: o.due, payDate: o.pay_date, debt: o.kind === 'min' ? o.name.replace(/ minimum.*$/, '') : null }); }
    return out;
  }
  // record money paid against an item; for a past-due line, the original item is credited too (so it is never owed twice)
  function payAction(uid, x, paid, txnId) {
    const total = E.r2(Math.min(x.amount, (x.paid_amount || 0) + paid)); const status = total + 0.005 >= x.amount ? 'paid' : total > 0 ? 'partial' : x.status;
    db.prepare('UPDATE plan_actions SET paid_amount=?, status=?, txn_id=coalesce(txn_id, ?), updated=? WHERE id=?').run(total, status, txnId || null, new Date().toISOString(), x.id);
    if (x.origin_id) { const o = db.prepare('SELECT * FROM plan_actions WHERE id=?').get(x.origin_id); if (o) { const t2 = E.r2(Math.min(o.amount, (o.paid_amount || 0) + paid)); db.prepare('UPDATE plan_actions SET paid_amount=?, status=?, updated=? WHERE id=?').run(t2, t2 + 0.005 >= o.amount ? 'paid' : 'partial', new Date().toISOString(), o.id); } }
    return { status, paid: total };
  }
  // imported bank rows that pay an open item. One item can be settled by several rows (partial payments); each bank row
  // counts once (plan_payments.txn_id is unique). A row that matches what you already marked paid by hand confirms that
  // payment instead of adding to it, so nothing is paid twice.
  function matchActions(uid) {
    const open = db.prepare("SELECT * FROM plan_actions WHERE user_id=? AND status IN ('approved','partial','missed','paid') AND kind IN ('bill','min','arrears') ORDER BY due").all(uid); let n = 0;
    const cashIds = accountsOf(uid).filter(isCash).map(a => a.id); const now = () => new Date().toISOString();
    for (const x0 of open) {
      const carried = db.prepare("SELECT 1 FROM plan_actions WHERE user_id=? AND origin_id=? AND status IN ('approved','partial','missed','paid')").get(uid, x0.id); // a carried-forward line collects new payments and credits this one
      for (let guard = 0; guard < 6; guard++) {
        const x = db.prepare('SELECT * FROM plan_actions WHERE id=?').get(x0.id);
        const bankSum = E.r2(db.prepare('SELECT coalesce(sum(amount),0) AS s FROM plan_payments WHERE action_id=?').get(x.id).s);
        const handOnly = E.r2(Math.max(0, (x.paid_amount || 0) - bankSum)); const remaining = E.r2(x.amount - (x.paid_amount || 0));
        if ((remaining <= 0.005 || carried) && handOnly <= 0.005) break;
        const words = String(x.name).replace(/^Past due: /, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['minimum', 'payment', 'bill', 'past', 'from'].includes(w));
        const lo = PD.addDays(x.due || x.pay_date, -10), hi = PD.addDays(x.due || x.pay_date, 10);
        const rows = db.prepare(`SELECT * FROM transactions WHERE user_id=? AND amount<0 AND pair_id IS NULL AND date BETWEEN ? AND ? AND account_id IN (${cashIds.map(() => '?').join(',') || 'NULL'}) AND id NOT IN (SELECT txn_id FROM plan_payments WHERE user_id=?) AND id NOT IN (SELECT txn_id FROM plan_actions WHERE user_id=? AND txn_id IS NOT NULL) ORDER BY date, id`).all(uid, lo, hi, ...cashIds, uid, uid);
        const near = (a, b) => Math.abs(a - b) <= Math.max(0.01, b * 0.02); const named = t => words.some(w => t.description.toLowerCase().includes(w));
        const t = rows.find(t => (handOnly > 0.005 && near(-t.amount, handOnly)) || (!carried && remaining > 0.005 && (named(t) ? -t.amount <= remaining * 1.02 + 0.01 : near(-t.amount, remaining))));
        if (!t) break;
        const amt = E.r2(-t.amount);
        if (handOnly > 0.005 && amt <= handOnly + Math.max(0.01, handOnly * 0.02)) { // confirms money you already marked paid
          db.prepare('INSERT INTO plan_payments(user_id,action_id,txn_id,amount,created) VALUES(?,?,?,?,?)').run(uid, x.id, t.id, Math.min(amt, handOnly), now());
          db.prepare('UPDATE plan_actions SET txn_id=coalesce(txn_id,?), note=?, updated=? WHERE id=?').run(t.id, `your payment confirmed by "${t.description}" on ${t.date}`, now(), x.id); n++; continue;
        }
        const pay = E.r2(Math.min(remaining, amt)); payAction(uid, x, pay, t.id);
        db.prepare('INSERT INTO plan_payments(user_id,action_id,txn_id,amount,created) VALUES(?,?,?,?,?)').run(uid, x.id, t.id, pay, now());
        db.prepare('UPDATE plan_actions SET note=? WHERE id=?').run(`${bankSum > 0 ? 'another payment' : 'matched to'} "${t.description}" on ${t.date}`, x.id); n++;
      }
    }
    return n;
  }

  function budgetView(uid, monthArg) {
    const st = compute(db, uid); const txs = db.prepare(`SELECT date,amount,category FROM transactions WHERE user_id=? AND amount<0 AND ${SPEND}`).all(uid);
    const months = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort(); const month = monthArg || months[months.length - 1] || todayStr().slice(0, 7);
    const set = Object.fromEntries(db.prepare('SELECT category,amount FROM budgets WHERE user_id=?').all(uid).map(r => [r.category, r.amount]));
    const actual = {}; for (const t of txs.filter(t => t.date.slice(0, 7) === month)) actual[t.category] = E.r2((actual[t.category] || 0) - t.amount);
    const skip = ['Savings transfer', 'Refund', 'Income', 'Other deposit', 'Debt payment', 'Car loan']; const cats = [...new Set([...Object.keys(st.categoryMonthlyAvg), ...Object.keys(set), ...Object.keys(actual)])].filter(k => !skip.includes(k));
    const roll = (st.profile.budget_rollover || {}).value === 'yes'; const pm = (() => { const [yy, mm] = month.split('-').map(Number); return mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`; })(); const prevAct = {}; if (roll) for (const t of txs.filter(t => t.date.slice(0, 7) === pm)) prevAct[t.category] = E.r2((prevAct[t.category] || 0) - t.amount);
    const hadPrev = txs.some(t => t.date.slice(0, 7) === pm);
    const rows = cats.map(k => { const carryIn = roll && set[k] != null && hadPrev ? E.r2(Math.max(0, set[k] - (prevAct[k] || 0))) : 0; const budget = set[k] != null ? E.r2(set[k] + carryIn) : E.r2(st.categoryMonthlyAvg[k] || 0); const act = actual[k] || 0; return { category: k, budget, carryIn, source: set[k] != null ? 'you set' : 'your average', actual: act, left: E.r2(budget - act), pct: budget ? Math.round(act / budget * 100) : null, level: set[k] != null ? (!budget ? (act > 0 ? 'over' : 'ok') : act > budget + 0.005 ? 'over' : act >= budget * 0.8 ? 'warn' : 'ok') : (act > budget * 1.15 && act - budget >= 25 ? 'over' : 'ok') }; }).sort((a, b) => b.budget - a.budget);
    const daysLeft = month === todayStr().slice(0, 7) ? Math.max(0, new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate() - +todayStr().slice(8, 10)) : null;
    const alerts = rows.filter(r => r.level !== 'ok' && r.budget > 0).map(r => ({ category: r.category, level: r.level, text: r.level === 'over' ? `${r.category}: ${TR.money(r.actual)} of ${r.source === 'you set' ? 'your ' : 'your usual '}${TR.money(r.budget)} - ${TR.money(r.actual - r.budget)} over.` : `${r.category}: ${r.pct}% used (${TR.money(r.budget - r.actual)} left)${daysLeft != null ? ` with ${daysLeft} days to go` : ''}.` }));
    return { month, months, rows, alerts, daysLeft, totalBudget: E.r2(rows.reduce((s, r) => s + r.budget, 0)), totalActual: E.r2(rows.reduce((s, r) => s + r.actual, 0)), rollover: roll, note: 'Actuals come from the statements you uploaded for that month. Categories you have not set default to your monthly average.' + (roll ? ' Unused money from last month carries into the budgets you set.' : '') };
  }
  function xCtx(uid) {
    const st = compute(db, uid), ds = debtSetup(uid), today = todayStr(); const P = st.profile; const v = k => P[k]?.value; const nv = k => v(k) != null && v(k) !== '' ? Number(v(k)) : null;
    const txs = db.prepare(`SELECT date,description,amount,category FROM transactions WHERE user_id=? AND ${NOTX} ORDER BY date`).all(uid);
    const integ = INT.forUser(db, uid, today); /* re-engineering Phase 0: a surplus from records that contradict themselves is unknown, not a number */
    const surplus = integ.suspend.margins ? null : st.flow ? st.flow.remaining : st.observed ? st.observed.netAvg : null; /* savings from a filed savings statement win over the number typed in the profile, as in every other engine */ const savedKnown = st.savingsVerified != null || (v('emergency_saved') != null && v('emergency_saved') !== ''); const saved = st.savingsVerified != null ? st.savingsVerified : Number(v('emergency_saved') ?? 0);
    const essentials = st.essentials || 0; const emergencyMonths = essentials && savedKnown ? E.r2(saved / essentials) : null;
    const goals = st.goals.map(g => ({ id: g.id, name: g.name, target: g.target, saved: g.saved || 0, targetDate: g.target_date, priority: g.priority ?? 5 }));
    const salary = nv('salary_annual'); const ret = salary ? TR.retirement({ salary, contribPct: nv('k401_pct') || 0, matchCapPct: nv('match_cap_pct') || 0, matchRatePct: nv('match_rate_pct') ?? 100, balance: nv('retirement_balance') || 0, vestedPct: nv('vested_pct') ?? 100, returnPct: nv('return_pct') ?? 6 }, !(surplus != null && surplus < 0)) : null;
    const entries = db.prepare('SELECT * FROM income_entries WHERE user_id=?').all(uid); const streams = I.incomeStreams(entries, [], { today }).streams;
    const mc = {}; for (const t of txs) { const k = t.date.slice(0, 7); (mc[k] ||= { n: 0, net: 0 }); mc[k].n++; if (t.category !== 'Savings transfer') mc[k].net += t.amount; }
    const monthlyNets = Object.values(mc).filter(x => x.n >= 10).map(x => E.r2(x.net));
    const snaps = db.prepare('SELECT ts,json FROM snapshots WHERE user_id=? ORDER BY id').all(uid); const byMonth = {}; for (const sn of snaps) { try { const j = JSON.parse(sn.json); byMonth[sn.ts.slice(0, 7)] = Number(j.profile?.emergency_saved?.value ?? 0); } catch {} }
    const g = paydayBuild(uid); const confirmed = g.plans.filter(p => p.confirmed); const onTime = confirmed.filter(p => p.lines.filter(l => ['bill', 'min'].includes(l.kind) && l.amount > 0).every(l => (p.confirmed[l.key] ?? 0) + 0.005 >= l.amount)).length;
    const nextEmerg = (g.plans.find(p => !p.actual) || g.plans[0])?.lines.find(l => l.key === 'emergency');
    const dueSoon = db.prepare("SELECT date FROM deadlines WHERE user_id=? AND kind='insurance'").all(uid).some(d => { const k = I.daysBetween(today, d.date); return k >= 0 && k <= 45; });
    const patterns = I.spendingPatterns(txs, String(v('disc_protected') || '').split(',').map(x => x.trim()).filter(Boolean));
    const util = DB.utilizationOpportunities(ds.debts); const cmp = DB.compareAll(ds.debts, ds.budget, { startYM: today.slice(0, 7) }); const cur = cmp.results[ds.strategy] || cmp.results.avalanche;
    const sim = (x) => { const b = DB.simulate(ds.debts, ds.budget, ds.strategy, { startYM: today.slice(0, 7) }), a = DB.simulate(ds.debts, ds.budget + x, ds.strategy, { startYM: today.slice(0, 7) }); return b.feasible && a.feasible && !b.empty ? { before: b, after: a, interestSaved: E.r2(b.totalInterest - a.totalInterest) } : null; };
    const minOnly = DB.simulate(ds.debts, ds.mins, 'avalanche', { startYM: today.slice(0, 7) });
    const c = { today, st, ds, startYM: today.slice(0, 7), debts: ds.debts, saved, essentials, emergencyMonths, surplus, savedKnown, surplusHeld: !!integ.suspend.margins, surplusWhy: integ.suspend.margins ? FIG.holdText(integ.suspend.margins) : surplus == null ? 'What is left each month is not known yet: your take-home pay, bills or day-to-day spending are missing.' : null, flowShortfall: surplus != null && surplus < 0 ? E.r2(-surplus) : 0, incomeMonthly: st.income.monthly, goals, retirement: ret, util: util.overall != null ? { overall: util.overall } : null, utilGap: util.toReachOverallTarget, streams, streamCount: streams.length, hasSideIncome: entries.length > 0, monthlyNets, trackedDays: txs.length ? I.daysBetween(txs[0].date, txs[txs.length - 1].date) : 0, txDates: [...new Set(txs.map(t => t.date))], monthlySavings: Object.keys(byMonth).sort().map(k => byMonth[k]), confirmedChecks: confirmed.length, onTimeChecks: onTime, payday: { emergencyPerCheck: nextEmerg ? nextEmerg.amount : null }, plans: g.plans, insuranceSoon: dueSoon, spending: patterns, convenienceMonthly: patterns?.convenienceMonthly ?? null, missing: st.missingPrompts.filter(x => /APR|take-home income|savings/.test(x)), allMissing: st.missingPrompts, scenarioExtra: sim, interestSavedIfExtra: x => { const r = sim(x); return r ? r.interestSaved : null; },
      payoffNote: cmp.explanation && cmp.cheapest ? `For you, ${cmp.cheapest} is cheapest; the priciest option costs ${TR.money(Math.max(...Object.values(cmp.extraCostVsCheapest || { x: 0 })))} more.` : null, minOnlyNote: minOnly.feasible && !minOnly.empty ? `Paying only minimums, you would pay about ${TR.money(minOnly.totalInterest)} in interest and take ${minOnly.months} months.` : null,
      debtFree: !integ.suspend.projections && cur && cur.feasible && !cur.empty ? { date: cur.debtFreeDate, interest: cur.totalInterest, betterNote: cmp.cheapest && cmp.cheapest !== ds.strategy ? `${cmp.cheapest} would be cheaper.` : '' } : null, cmp, apy: nv('savings_apy') || 0, strategy: ds.strategy, saveRate: nextEmerg ? E.r2(nextEmerg.amount * (PPY[v('pay_schedule')] || 26) / 12) : 0 };
    c.integrity = integ;
    c.baseline = (() => { const row = db.prepare('SELECT json FROM baselines WHERE user_id=?').get(uid); if (row) return JSON.parse(row.json); if (txs.length || ds.debts.length) { const b = TR.makeBaseline(c); db.prepare('INSERT INTO baselines(user_id,ts,json) VALUES(?,?,?)').run(uid, today, JSON.stringify(b)); D.audit(db, uid, 'baseline_captured'); return b; } return null; })();
    c.savingsVerified = st.savingsVerified; c.lastTxDate = txs.length ? txs[txs.length - 1].date : null; c.dataAgeDays = c.lastTxDate ? I.daysBetween(c.lastTxDate, today) : null;
    { const nx = (g.plans || []).find(p => p.cashCounted); c.nextCashShort = nx && nx.byAccount ? nx.byAccount.shortfall : 0; } c.safety = SAFETY.policy(c);
    { const fv = k => { const f = db.prepare('SELECT value FROM facts WHERE user_id=? AND key=? ORDER BY updated DESC LIMIT 1').get(uid, k); const n = f ? Number(f.value) : NaN; return Number.isFinite(n) && n > 0 ? n : null; }; c.starterTarget = fv('starter_fund_target'); c.emergencyTargetMonths = fv('emergency_months_target'); }
    c.nextMove = TR.nextBestMove(c); return c;
  }
  function opportunities(c) {
    const o = []; const lo = c.plans.filter(p => p.confirmed && p.actual).map(p => E.r2(p.income - Object.entries(p.confirmed).reduce((a, [k, x]) => a + x, 0)));
    if (lo.length >= 3 && lo.slice(-3).every(x => x > 20)) { const avg = E.r2(lo.slice(-3).reduce((a, b) => a + b, 0) / 3); o.push({ title: `About ${TR.money(avg)} left after obligations for 3 pay periods`, detail: `Suggested split: ${TR.money(avg * 0.4)} emergency fund, ${TR.money(avg * 0.3)} to your priority debt, ${TR.money(avg * 0.15)} to a goal, ${TR.money(avg * 0.15)} flexibility.`, evidence: 'Your confirmed paychecks' }); }
    if (c.retirement && c.retirement.unusedMatchYear > 0) o.push({ title: 'You may be leaving employer match unclaimed', detail: `About ${TR.money(c.retirement.unusedMatchYear)} a year, based on the benefits info you entered.${c.retirement.safeToIncrease ? '' : ' Cover essentials first.'}`, evidence: 'Retirement inputs you provided' });
    if (c.insuranceSoon) o.push({ title: 'Insurance renewal is approaching', detail: 'A good time to compare quotes and ask about discounts.', evidence: 'Your deadlines' });
    const first = c.baseline, nowDebt = c.debts.reduce((a, d) => a + (d.balance || 0), 0); if (first && first.totalDebt - nowDebt >= 50) o.push({ title: 'Your debt has dropped - strategy recalculated', detail: `Total debt is down ${TR.money(first.totalDebt - nowDebt)} since you started.`, evidence: 'Baseline vs now' });
    const st = c.streams.filter(s => s.months >= 3 && s.monthOverMonth > 0); if (st.length) o.push({ title: `${st[0].name} income is growing`, detail: `Net profit ${TR.money(st[0].netProfit)} so far. Set aside a share for taxes.`, evidence: 'Your logged income' });
    return o;
  }
  // ---------------- game layer ----------------
  const award = (uid, kind, suffix = '', over) => { const r = over || G.XP[kind]; if (!r) return 0; const [xp, keys, reason] = r; const key = kind + (suffix !== '' && suffix != null ? ':' + suffix : '');
    return Number(db.prepare('INSERT OR IGNORE INTO xp_events(user_id,key,ts,xp,keys,reason) VALUES(?,?,?,?,?,?)').run(uid, key, new Date().toISOString(), xp, keys, reason).changes); };
  const gameRow = uid => { let g = db.prepare('SELECT * FROM game WHERE user_id=?').get(uid); if (!g) { db.prepare('INSERT INTO game(user_id) VALUES(?)').run(uid); g = db.prepare('SELECT * FROM game WHERE user_id=?').get(uid); } return { owned: JSON.parse(g.owned || '[]'), keysSpent: g.keys_spent || 0, seen: JSON.parse(g.seen || '{}') }; };
  const xpTotals = uid => db.prepare('SELECT coalesce(sum(xp),0) xp, coalesce(sum(keys),0) keys FROM xp_events WHERE user_id=?').get(uid);
  const userRow = uid => db.prepare('SELECT id,email,display_name,avatar,hidden FROM users WHERE id=?').get(uid);
  const avatarOf = u => { try { return u.avatar ? JSON.parse(u.avatar) : G.defaultAvatar(u.display_name || u.email); } catch { return G.defaultAvatar(String(u.id)); } };
  const aiKey = uid => !AI_ENABLED ? null : envKey() || (db.prepare("SELECT value FROM profile WHERE user_id=? AND key='ai_key_secret'").get(uid) || {}).value || null;
  function gameState(uid) {
    const c = xCtx(uid); const today = c.today; const st = c.st;
    for (const d of st.debts) db.prepare('INSERT INTO debt_peaks(user_id,debt_id,name,peak,apr) VALUES(?,?,?,?,?) ON CONFLICT(user_id,debt_id) DO UPDATE SET peak=max(peak,excluded.peak),name=excluded.name,apr=excluded.apr').run(uid, d.id, d.name, d.balance || 0, d.apr);
    const peaks = db.prepare('SELECT * FROM debt_peaks WHERE user_id=?').all(uid); const cur = c.cmp.results[c.strategy] || c.cmp.results.avalanche;
    const payoffDates = cur && cur.perDebt ? Object.fromEntries(Object.entries(cur.perDebt).map(([k, v]) => [k, v.payoffDate])) : {};
    const bosses = G.bosses({ debtRows: st.debts, peaks, payoffDates, order: cur && cur.order, today });
    for (const b of bosses) if (b.defeated && !(peaks.find(p => p.debt_id === b.id) || {}).defeated) db.prepare('UPDATE debt_peaks SET defeated=? WHERE user_id=? AND debt_id=?').run(today, uid, b.id);
    const ach = TR.achievements(c); const savingsNow = TR.makeBaseline(c).savings;
    const actDates = () => db.prepare('SELECT ts FROM xp_events WHERE user_id=?').all(uid).map(r => r.ts.slice(0, 10));
    let streak = G.streak(actDates(), today);
    for (const a of G.derivedAwards({ onboarding: st.onboarding, debtRows: st.debts, achievements: ach, bosses, goals: st.goals, debtPaidDown: bosses.reduce((s, b) => s + b.damage, 0), savingsGrowth: c.baseline ? savingsNow - c.baseline.savings : 0, streak })) award(uid, a.key.split(':')[0], a.key.split(':').slice(1).join(':'), [a.xp, a.keys, a.reason]);
    const week = G.isoWeek(today), weekStart = G.mondayOf(today);
    const weekEvents = db.prepare('SELECT key FROM xp_events WHERE user_id=? AND ts>=?').all(uid, weekStart).map(r => r.key);
    const quizTaken = !!db.prepare('SELECT 1 FROM quiz_results WHERE user_id=? LIMIT 1').get(uid);
    const negItems = [...st.bills.map(b => ({ name: b.name, amount: b.amount })), ...st.recurring.map(r => ({ name: r.name, amount: r.avgAmount }))];
    const u = userRow(uid);
    const qs = G.quests({ week, today, debtRows: st.debts, plans: c.plans, bills: st.bills, events: weekEvents, quizTaken, negotiables: I.negotiables(negItems), negotiated: !!db.prepare('SELECT 1 FROM negotiations WHERE user_id=? LIMIT 1').get(uid), capsules: !!db.prepare('SELECT 1 FROM capsules WHERE user_id=? LIMIT 1').get(uid), avatarSet: !!(u && u.avatar), goals: st.goals, subsUnreviewed: st.subscriptions.unreviewed, lastMonth: st.monthsOfData[st.monthsOfData.length - 1] || null });
    for (const q of qs) if (q.done) award(uid, 'quest', week + ':' + q.id, [q.xp, q.keys, 'Quest: ' + q.title]);
    streak = G.streak(actDates(), today);
    const tot = xpTotals(uid), lv = G.levelInfo(tot.xp), gr = gameRow(uid); const keys = { earned: tot.keys + (lv.level - 1), spent: gr.keysSpent }; keys.balance = Math.max(0, keys.earned - keys.spent);
    const qr = db.prepare('SELECT overall FROM quiz_results WHERE user_id=? ORDER BY id DESC LIMIT 1').get(uid);
    const unl = G.unlocks({ level: lv.level, streakBest: streak.best, saved: savingsNow, emergencyMonths: c.emergencyMonths, bossesDefeated: bosses.filter(b => b.defeated).length, quizTaken });
    const deadlines = I.deadlines({ bills: st.bills, debts: st.debts, custom: db.prepare('SELECT * FROM deadlines WHERE user_id=?').all(uid), today, days: 21 });
    const checking = st.cashOnHand;
    const wx = G.weather({ today, plans: c.plans, surplus: c.surplus, saved: c.saved, checking, deadlines });
    const ob = st.onboarding; const m = MRI.compute(P2.dnaCtx(uid)); /* re-engineering Phase 2 (RE-18): one MRI, the same one Financial DNA shows; the game layer only displays it */
    const events = db.prepare('SELECT key,ts,xp,keys,reason FROM xp_events WHERE user_id=? ORDER BY ts DESC').all(uid);
    const lastTs = gr.seen.lastTs || ''; const fresh = events.filter(e => e.ts > lastTs && (e.xp >= 100 || /^(boss|ach|goal|quest|streak|setup):/.test(e.key))).slice(0, 6);
    const goalsDone = st.goals.filter(g => g.target > 0 && g.saved >= g.target).map(g => g.id); const totalDebt = st.debts.reduce((s, d) => s + (d.balance || 0), 0);
    const capsules = db.prepare('SELECT * FROM capsules WHERE user_id=? ORDER BY id DESC').all(uid).map(x => G.capsuleState(x, { today, totalDebt, hadDebt: peaks.length > 0, saved: savingsNow, goalsDone }));
    const ym = today.slice(0, 7), prevYm = G.addDays(ym + '-01', -1).slice(0, 7);
    return { me: { id: uid, name: (u && u.display_name) || 'You', avatar: avatarOf(u), customized: !!(u && u.avatar) }, level: lv, keys, streak, quests: qs.map(q => ({ ...q, done: q.done })), bosses, weather: wx, mri: m, unlocks: unl,
      catalog: G.catalogView(gr.owned, unl, keys.balance), fresh, levelUp: gr.seen.level != null && lv.level > gr.seen.level ? lv.level : null, recent: events.slice(0, 20), recap: { thisMonth: G.recap(events, ym), lastMonth: G.recap(events, prevYm) },
      capsules, lifeEvents: Object.fromEntries(Object.entries(G.LIFE).map(([k, v]) => [k, { label: v.label, icon: v.icon, fields: v.fields, optional: v.optional || [] }])), lessonsRead: events.filter(e => e.key.startsWith('lesson:')).map(e => e.key.slice(7)), week, today };
  }
  const T = ['debts', 'bills', 'goals', 'income_entries', 'invoices', 'deadlines', 'negotiations'];
  const COLS = { debts: ['name', 'balance', 'apr', 'min_payment', 'due_day', 'card_limit', 'promo_apr', 'promo_ends', 'annual_fee', 'closing_day', 'prov_balance', 'prov_apr', 'paid_from_account_id', 'interest_method', 'promo_type', 'deferred_accrued'], bills: ['name', 'amount', 'due_day', 'prov', 'paid_from_account_id', 'frequency', 'due_month', 'due_day2', 'due_date'], goals: ['name', 'target', 'saved', 'kind', 'target_date', 'account_id'], income_entries: ['stream', 'kind', 'date', 'amount', 'expense', 'hours'], invoices: ['client', 'amount', 'due', 'paid'], deadlines: ['name', 'date', 'kind'], negotiations: ['bill', 'old_amount', 'new_amount', 'date', 'note'] };

  const BUILTIN_CATS = ['Income', 'Housing', 'Utilities', 'Groceries', 'Dining', 'Gas', 'Shopping', 'Phone/Internet', 'Insurance', 'Subscriptions', 'Debt payment', 'Car loan', 'Refund', 'Savings transfer', 'Cash App (unclassified)', 'Loan proceeds', 'Investment transfer', 'Reimbursement', 'Other deposit', 'Other'];
  const merchantPattern = d => String(d || '').replace(/[#*0-9]+/g, ' ').replace(/\b(pos|purchase|debit|card|recurring|payment|ach|web|pmt|online|mobile|www|com|inc|llc)\b/gi, ' ').trim().split(/\s+/).filter(w => w.length >= 2).slice(0, 2).join(' ').slice(0, 40);
  function subTarget(uid, st) {
    const t = (st.profile.sub_savings_target || {}).value; const saved = Number((st.profile.emergency_saved || {}).value || 0); const debtsLeft = st.debts.filter(d => d.balance > 0); const goal = st.goals.find(g => (g.saved || 0) < g.target);
    const target = t || (saved < 1000 ? 'emergency' : debtsLeft.length ? 'debt' : goal ? 'goal' : 'emergency');
    const pri = debtsLeft.filter(d => d.apr != null).sort((a, b) => b.apr - a.apr)[0];
    return { target, targetName: target === 'debt' ? (pri ? pri.name : 'your priority debt') : target === 'goal' ? (goal ? goal.name : 'your goal') : 'Emergency fund' };
  }
  // ---------------- clarifying questions: context, store, answers ----------------
  const storeQ = (uid, q, status, answer) => db.prepare('INSERT INTO questions(user_id,qid,status,answer,evidence_hash,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,qid) DO UPDATE SET status=excluded.status,answer=excluded.answer,evidence_hash=excluded.evidence_hash,updated=excluded.updated').run(uid, q.id, status, answer, q.hash, todayStr());
  // A debt added after your starting point was captured existed already: fold it into the starting point so it never shows as "debt went up".
  // Buckets are labels on real savings: a change that would put more in buckets than their savings holds is undone and explained.
  function bucketCheck(uid, change) {
    const before = compute(db, uid).bucketsOver; db.exec('BEGIN'); try { change(); const st = compute(db, uid); if (st.bucketsOver > before + 0.005) { db.exec('ROLLBACK'); const p = st.bucketPools.find(x => x.over > 0) || {}; return { error: `That would put ${TR.money(p.inBuckets)} in buckets that draw on ${p.name}, which holds ${TR.money(p.available)}. Lower the amount, or update your savings first.`, over: st.bucketsOver }; } db.exec('COMMIT'); return null; } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  }
  function rebaseDiscovered(uid, debtId) {
    const row = db.prepare('SELECT json FROM baselines WHERE user_id=?').get(uid); const d = db.prepare('SELECT * FROM debts WHERE id=? AND user_id=?').get(debtId, uid); if (!row || !d || !(d.balance > 0)) return;
    const b = JSON.parse(row.json); if (!b.original) { const { original, discovered, ...orig } = b; b.original = orig; } b.totalDebt = E.r2((b.totalDebt || 0) + d.balance); b.debtCount = (b.debtCount || 0) + 1; if ((d.apr ?? 0) >= 15) b.highAprDebt = E.r2((b.highAprDebt || 0) + d.balance); if (d.apr != null) b.monthlyInterest = E.r2((b.monthlyInterest || 0) + d.balance * d.apr / 1200);
    (b.discovered ||= []).push({ name: d.name, balance: d.balance, added: todayStr() }); db.prepare('UPDATE baselines SET json=? WHERE user_id=?').run(JSON.stringify(b), uid); D.audit(db, uid, 'baseline_rebased', d.name);
  }
  function questionsFor(uid) {
    const r = applyTransfers(uid); const st = compute(db, uid); const stmts = db.prepare('SELECT * FROM statements WHERE user_id=? ORDER BY period_end').all(uid);
    const accts = AC.balances(accountsOf(uid), stmts, st.debts).map(a => ({ ...a, cash: isCash(a) })); const all = db.prepare('SELECT id,account_id,date,amount,description,category,pair_id,xfer,debt_id FROM transactions WHERE user_id=?').all(uid);
    const rules = xferRules(uid); const stored = Object.fromEntries(db.prepare('SELECT * FROM questions WHERE user_id=?').all(uid).map(q => [q.qid, q]));
    // account pairs that trade money but haven't been confirmed as both yours
    const linked = {}; for (const t of db.prepare("SELECT id,account_id,date,amount,description,pair_id FROM transactions WHERE user_id=? AND pair_id IS NOT NULL AND xfer IN ('auto','yes')").all(uid)) (linked[t.pair_id] ||= []).push(t);
    const linkedPairs = Object.values(linked).map(ps => ({ out: ps.find(t => t.amount < 0), in: ps.find(t => t.amount > 0) })).filter(p => p.out && p.in);
    const pairs = {}; for (const p of [...linkedPairs, ...r.askPairs]) { const k = XF.pairKey(p.out.account_id, p.in.account_id); if (rules[k]) continue; const x = pairs[k] ||= { a: Math.min(p.out.account_id, p.in.account_id), b: Math.max(p.out.account_id, p.in.account_id), count: 0, examples: [] }; x.count++; if (x.examples.length < 3) x.examples.push({ date: p.out.date, amount: p.in.amount }); }
    const live = all.filter(t => !['auto', 'yes', 'mark'].includes(t.xfer));
    const inc = {}; for (const t of live.filter(t => t.category === 'Income')) { const k = t.date.slice(0, 7); (inc[k] ||= {})[t.account_id] = (inc[k][t.account_id] || 0) + t.amount; }
    const deposits = Object.entries(inc).sort().map(([month, byA]) => ({ month, account_id: Number(Object.entries(byA).sort((x, y) => y[1] - x[1])[0][0]) }));
    const monthsBy = {}; for (const t of all) { (monthsBy[t.account_id] ||= {})[t.date.slice(0, 7)] = ((monthsBy[t.account_id] || {})[t.date.slice(0, 7)] || 0) + 1; }
    const full = id => Object.entries(monthsBy[id] || {}).filter(([, n]) => n >= 5).map(([mo]) => mo).sort(); const union = [...new Set(accts.flatMap(a => full(a.id)))].sort(); const missingMonths = [];
    for (const a of accts.filter(a => a.cash && full(a.id).length)) { const mine = full(a.id); const gaps = union.filter(mo => mo > mine[0] && !mine.includes(mo) && !((monthsBy[a.id] || {})[mo])); const mo = gaps[gaps.length - 1]; if (mo) missingMonths.push({ account_id: a.id, month: mo, label: new Date(mo + '-15').toLocaleString('en-US', { month: 'long' }), others: accts.filter(o => o.id !== a.id && full(o.id).includes(mo)).length }); }
    const gaps = []; for (const a of accts) { const ss = stmts.filter(x => x.account_id === a.id && x.opening != null && x.closing != null).sort((x, y) => x.period_end.localeCompare(y.period_end)); for (let i = 1; i < ss.length; i++) if (ss[i].period_start > ss[i - 1].period_end && Math.abs(ss[i].opening - ss[i - 1].closing) > 0.01) gaps.push({ account_id: a.id, prevEnd: ss[i - 1].period_end, next: ss[i].period_start, closing: ss[i - 1].closing, opening: ss[i].opening }); }
    const p2pG = {}; for (const t of live.filter(t => t.amount < 0 && XF.P2P_RE.test(t.description) && !t.debt_id)) (p2pG[XF.merchantKey(t.description)] ||= []).push(t);
    const nMonths = Math.max(1, union.length); const p2p = Object.entries(p2pG).map(([key, ts]) => ({ key, label: (ts[0].description.match(XF.P2P_RE) || ['Cash App'])[0], monthly: E.r2(-ts.reduce((s2, t) => s2 + t.amount, 0) / nMonths), examples: ts.slice(0, 3).map(t => ({ date: t.date, amount: t.amount })) })).filter(x => x.monthly > 100 && !rules['m:' + x.key] && !db.prepare('SELECT 1 FROM cat_rules WHERE user_id=? AND lower(pattern)=?').get(uid, x.key));
    const subsG = {}; for (const t of live.filter(t => t.amount < 0 && t.category === 'Subscriptions')) { const k = subKey(t.description) + '|' + t.date.slice(0, 7); (subsG[k] ||= []).push(t); }
    const dupSubs = Object.entries(subsG).filter(([, ts]) => new Set(ts.map(t => t.account_id)).size > 1).map(([k, ts]) => ({ key: k.split('|')[0], name: ts[0].description, month: k.split('|')[1], count: ts.length, accounts: [...new Set(ts.map(t => t.account_id))], examples: ts.map(t => ({ date: t.date, amount: t.amount, account_id: t.account_id })) }));
    const latest = union[union.length - 1] || null; const debtPayments = []; const seenDebt = new Set();
    for (const t of all.filter(t => t.debt_id && t.amount < 0 && latest && t.date.slice(0, 7) === latest).sort((x, y) => y.date.localeCompare(x.date))) { if (seenDebt.has(t.debt_id)) continue; const d = st.debts.find(x => x.id === t.debt_id); if (d) { seenDebt.add(t.debt_id); debtPayments.push({ tx: t, debt: d }); } }
    const sugTx = all.filter(t => !t.pair_id);
    const bills = st.bills.map(b2 => ({ ...b2, suggestion: AP.suggestAccount(b2.name, b2.amount, sugTx) }));
    const dep = (st.profile.deposit_account_id || {}).value;
    // a card statement that disagrees with a NEWER balance you typed: ask which is current (never silently overwrite either way)
    const bucketdraw = st.bucketsOver > 0 ? st.bucketPools.filter(p => p.over > 0).map(p => ({ ...p, goals: st.goals.filter(g => p.goals.includes(g.id) && g.saved > 0) })) : [];
    const cardbal = []; for (const a of accts.filter(x => x.type === 'credit card' && x.debt_id)) { const d = st.debts.find(x => x.id === a.debt_id); const s0 = stmts.filter(x => x.account_id === a.id && x.closing != null).sort((x, y) => y.period_end.localeCompare(x.period_end))[0];
      if (d && s0 && d.balance_date && s0.period_end < d.balance_date && Math.abs(-s0.closing - (d.balance || 0)) >= 0.01) cardbal.push({ debt: d, owed: E.r2(-s0.closing), asOf: s0.period_end }); }
    const balpay = []; try { const pdb = paydayBuild(uid); const nx = (pdb.plans || []).find(p => p.cashCounted); const dep = Number((st.profile.deposit_account_id || {}).value) || (accts.find(a => a.cash) || {}).id;
      for (const a of accts.filter(x => x.cash && x.id === dep && x.source === 'you entered it' && !x.balance_includes_pay)) if (nx && a.balanceDate === nx.payDate) balpay.push({ id: a.id, date: a.balanceDate, balance: a.balance, pay: nx.income }); } catch {}
    return QN.build({ bucketdraw, cardbal, balpay, accounts: accts, askPairs: r.askPairs, newAccountPairs: Object.values(pairs), oneSided: r.oneSided, deposits: [...new Set(deposits.map(d => d.account_id))].length > 1 ? deposits : null, depositAccount: dep ? Number(dep) : null, bills, debtUnknown: r.debtUnknown, debtPayments, missingMonths, gaps, p2p, dupSubs, stored });
  }
  function answerQuestion(uid, q, v) {
    const ids = (q.evidence || []).map(e => e.id).filter(Boolean); let status = 'answered', go = null;
    if (q.type === 'xfer') { const [o, i] = q.evidence; if (v === 'yes') { linkPair(uid, o.id, i.id, 'yes'); setRule(uid, 'm:' + XF.merchantKey(o.description), 'yes'); } else if (v === 'no') { db.prepare("UPDATE transactions SET xfer='no' WHERE user_id=? AND id IN (?,?)").run(uid, o.id, i.id); setRule(uid, 'm:' + XF.merchantKey(o.description), 'no'); } else status = 'dismissed'; }
    else if (q.type === 'acctpair') { const [a1, b1] = q.id.split(':')[1].split('-').map(Number); setRule(uid, XF.pairKey(a1, b1), v === 'yes' ? 'yes' : 'no'); }
    else if (q.type === 'onesided') { const key = q.id.slice(9); if (v === 'not') setRule(uid, 'm:' + key, 'no'); else { setRule(uid, 'm:' + key, 'yes'); for (const id of ids) db.prepare("UPDATE transactions SET xfer='mark' WHERE id=? AND user_id=? AND pair_id IS NULL").run(id, uid); if (v === 'mine_add') go = 'accounts'; } }
    else if (q.type === 'bucketdraw') { const ev = (q.evidence || [])[0] || {}; if (v === 'update') go = 'plan'; else { const g = db.prepare('SELECT * FROM goals WHERE id=? AND user_id=?').get(Number(v), uid); if (g) db.prepare('UPDATE goals SET saved=? WHERE id=?').run(E.r2(Math.max(0, (g.saved || 0) - ev.over)), g.id); } }
    else if (q.type === 'cardbal') { const did = Number(q.id.split(':')[1]); const ev = (q.evidence || [])[0] || {}; if (v === 'statement' && ev.owed != null) db.prepare("UPDATE debts SET balance=?, prov_balance='verified', balance_date=? WHERE id=? AND user_id=?").run(ev.owed, ev.asOf, did, uid); }
    else if (q.type === 'balpay') { const aid = Number(q.id.split(':')[1]); if (ownAccount(uid, aid) && ['yes', 'no'].includes(v)) db.prepare('UPDATE accounts SET balance_includes_pay=? WHERE id=? AND user_id=?').run(v, aid, uid); }
    else if (q.type === 'deposit') setProfile(uid, 'deposit_account_id', Number(v), 'verified', 'question');
    else if (q.type === 'billacct') { const a1 = ownAccount(uid, v); if (a1) db.prepare('UPDATE bills SET paid_from_account_id=? WHERE id=? AND user_id=?').run(a1.id, Number(q.id.split(':')[1]), uid); }
    else if (q.type === 'debtnew') { const key = q.id.slice(8); if (v === 'add') { const t0 = q.evidence[0]; const nm = String(t0.description).replace(/\b(payment|pmt|autopay|online|mobile|web|ach)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'New debt'; const dId = Number(db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,prov_balance,prov_apr) VALUES(?,?,NULL,NULL,?,'missing','missing')").run(uid, nm, E.r2(Math.abs(t0.amount))).lastInsertRowid); for (const id of ids) db.prepare('UPDATE transactions SET debt_id=? WHERE id=? AND user_id=?').run(dId, id, uid); go = 'plan'; }
      else { for (const id of ids) db.prepare("UPDATE transactions SET category='Other' WHERE id=? AND user_id=?").run(id, uid); if (key.length >= 3) db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(uid, key, 'Other', todayStr()); } }
    else if (q.type === 'debtpay') { if (v === 'yes') { const t0 = q.evidence[0]; const t1 = db.prepare('SELECT debt_id FROM transactions WHERE id=? AND user_id=?').get(t0.id, uid); const d = t1 && db.prepare('SELECT * FROM debts WHERE id=? AND user_id=?').get(t1.debt_id, uid); if (d && d.balance != null) db.prepare("UPDATE debts SET balance=?, prov_balance='estimated' WHERE id=?").run(Math.max(0, E.r2(d.balance + t0.amount)), d.id); } }
    else if (q.type === 'missing') { if (v === 'upload') { status = 'dismissed'; go = 'addmonth'; } }
    else if (q.type === 'p2p') { const key = q.id.slice(4); if (v === 'own') { setRule(uid, 'm:' + key, 'yes'); for (const t of db.prepare('SELECT id,description FROM transactions WHERE user_id=? AND amount<0 AND pair_id IS NULL').all(uid)) if (XF.merchantKey(t.description) === key) db.prepare("UPDATE transactions SET xfer='mark' WHERE id=?").run(t.id); }
      else { db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(uid, key, v, todayStr()); for (const t of db.prepare('SELECT id,description FROM transactions WHERE user_id=? AND amount<0').all(uid)) if (XF.merchantKey(t.description) === key) db.prepare('UPDATE transactions SET category=? WHERE id=?').run(v, t.id); } }
    else if (q.type === 'dupsub') { if (v === 'twice') go = 'subs'; }
    storeQ(uid, q, status, v); if (q.type !== 'debtpay' && q.type !== 'deposit' && q.type !== 'billacct') applyTransfers(uid); return { go };
  }
  const USER_TABLES = ['repair_log', 'rfx_feedback', 'rfx_plan_changes', 'rfx_rule_history', 'rfx_rules', 'rfx_decisions', 'vfc_milestones', 'vfc_entries', 'vfc_events', 'vfc_mastery', 'vfc_challenges', 'decisions', 'stage_history', 'memory_items', 'coach_turns', 'consent_log', 'change_events', 'reminder_state', 'scenarios', 'inbox_items', 'facts', 'credit_scores', 'credit_factors', 'old_accounts', 'experiments', 'lesson_progress', 'holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments', 'plan_versions', 'plan_actions', 'merges', 'baseline_history', 'baselines', 'achievements', 'challenges', 'quiz_results', 'income_entries', 'invoices', 'deadlines', 'negotiations', 'paychecks', 'profile', 'transactions', 'debts', 'bills', 'goals', 'xp_events', 'game', 'debt_peaks', 'capsules', 'budgets', 'sub_reviews', 'cat_rules', 'cat_alias', 'accounts', 'statements', 'questions', 'xfer_rules'];
  const EXPORT_TABLES = ['debts', 'accounts', 'transactions', 'statements', 'questions', 'xfer_rules', 'bills', 'goals', 'income_entries', 'invoices', 'deadlines', 'negotiations', 'paychecks', 'baselines', 'achievements', 'challenges', 'quiz_results', 'xp_events', 'game', 'debt_peaks', 'capsules', 'budgets', 'sub_reviews', 'cat_rules', 'cat_alias', 'plan_versions', 'plan_actions', 'baseline_history', 'holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments', 'facts', 'credit_scores', 'credit_factors', 'old_accounts', 'experiments', 'lesson_progress', 'scenarios', 'inbox_items', 'change_events', 'reminder_state', 'memory_items', 'coach_turns', 'consent_log', 'decisions', 'stage_history', 'vfc_challenges', 'vfc_events', 'vfc_entries', 'vfc_mastery', 'vfc_milestones', 'rfx_decisions', 'rfx_rules', 'rfx_rule_history', 'rfx_plan_changes', 'rfx_feedback', 'audit'];
  // profile names are unique (case and extra spaces ignored), so nobody picks the wrong profile
  const nameKey = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const nameTaken = (name, exceptId) => db.prepare('SELECT id, display_name FROM users').all().some(u => u.id !== exceptId && nameKey(u.display_name) === nameKey(name));
  const takenMsg = NM => `Someone on this device already uses the name "${NM}". Add a last initial or a nickname so you can tell the profiles apart.`;
  const P1 = require('./phase1').makePhase1({ db, json, body, compute, paydayBuild, accountsOf, isCash, ownAccount, todayStr, arrearsOf, xCtx, TR, AC, PD, E, D });
  const P2 = require('./phase2').makePhase2({ db, json, body, compute, accountsOf, todayStr, P1, D, snapshot, xCtx, I, rebaseDiscovered });
  const P3 = require('./phase3').makePhase3({ db, json, body, compute, todayStr, P1, D });
  const P4 = require('./phase4').makePhase4({ db, json, body, compute, todayStr, P3, D, paydayBuild });
  const P5 = require('./phase5').makePhase5({ db, json, body, todayStr, P1, P2, P3, P4, D, L, xCtx, paydayBuild, budgetView, aiEnabled: AI_ENABLED || !!opts.testModel, askModelFor: opts.testModel ? () => opts.testModel : uid => { const k = aiKey(uid); return k ? (sys, content) => askClaude(k, sys, content) : null; } });
  const P6 = require('./phase6').makePhase6({ db, json, body, todayStr, P1, P2, P3, P4, P5, D, xCtx, compute, challengeOutcomes: uid => P7.outcomes(uid), rippleOutcomes: uid => P8.outcomes(uid) });
  const P7 = require('./phase7').makePhase7({ db, json, body, todayStr, D, compute, xCtx, paydayBuild, P1, P2 });
  const RP = require('./repair').makeRepair({ db, D, X, todayStr, applyTransfers }); const RPG = require('./repair');
  const P8 = require('./phase8').makePhase8({ db, json, body, todayStr, D, compute, xCtx, paydayBuild, budgetView, P1, P2, P3, P4 });
  async function api(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/api/signup' && m === 'POST') {
      const b = await body(req); const name = String(b.name || '').trim().slice(0, 40); let email = String(b.email || '').toLowerCase().trim();
      if (!email && name) email = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + crypto.randomBytes(3).toString('hex') + '@vault.local';
      if (!/^\S+@\S+\.\S+$/.test(email) || String(b.password || '').length < 10) return json(res, 400, { error: 'Enter your name (or email) and a password of 10+ characters.' });
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return json(res, 409, { error: 'Account exists.' });
      if (name && nameTaken(name)) return json(res, 409, { error: takenMsg(name) });
      const k = D.newUserKeys(b.password);
      let av = null; if (b.avatar) { const v = G.validateAvatar(b.avatar, [], {}); if (v.ok) av = JSON.stringify(v.avatar); }
      const r = db.prepare('INSERT INTO users(email,salt,pw_hash,dek_iv,dek_tag,dek_enc,created,display_name,avatar,hidden) VALUES(?,?,?,?,?,?,?,?,?,?)').run(email, k.salt, k.pw_hash, k.dek_iv, k.dek_tag, k.dek_enc, new Date().toISOString(), name || email.split('@')[0], av, b.hidden ? 1 : 0);
      const uid = Number(r.lastInsertRowid); D.ensureDefaultAccount(db, uid); D.audit(db, uid, 'signup'); award(uid, 'welcome'); if (av) award(uid, 'avatar');
      db.prepare('INSERT OR IGNORE INTO game(user_id,seen) VALUES(?,?)').run(uid, JSON.stringify({ lastTs: new Date().toISOString(), level: 1 }));
      const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { uid, dek: k.dek, exp: Date.now() + 864e5 }); return json(res, 200, { token });
    }
    if (p === '/api/login' && m === 'POST') {
      const b = await body(req); const email = String(b.email || '').toLowerCase().trim(); const byName = b.id == null && b.name != null ? db.prepare('SELECT id, display_name FROM users').all().find(x => nameKey(x.display_name) === nameKey(b.name)) : null; if (byName) b.id = byName.id; else if (b.id == null && b.name != null) return json(res, 401, { error: 'No Vault with that name. Check the spelling, or create one.' }); const fkey = b.id != null ? 'id:' + b.id : email;
      const f = fails.get(fkey) || { n: 0, until: 0 }; if (f.until > Date.now()) return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
      const u = b.id != null ? db.prepare('SELECT * FROM users WHERE id=?').get(Number(b.id)) : db.prepare('SELECT * FROM users WHERE email=?').get(email); let dek = null;
      try { dek = u && D.unlock(u, String(b.password || '')); } catch { dek = null; }
      if (!dek) { f.n++; if (f.n >= 5) { f.until = Date.now() + 3e5; f.n = 0; } fails.set(fkey, f); if (u) D.audit(db, u.id, 'login_failed'); return json(res, 401, { error: b.id != null ? 'Wrong password.' : 'Wrong email or password.' }); }
      fails.delete(fkey); D.audit(db, u.id, 'login');
      const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { uid: u.id, dek, exp: Date.now() + 864e5 }); return json(res, 200, { token });
    }
    if (p === '/api/profiles/any' && m === 'GET') return json(res, 200, { any: !!db.prepare('SELECT 1 FROM users LIMIT 1').get() });
    if (p === '/api/profiles' && m === 'GET') return json(res, 200, db.prepare('SELECT id,email,display_name,avatar FROM users WHERE coalesce(hidden,0)=0 ORDER BY id').all().map(u => ({ id: u.id, name: u.display_name || u.email.split('@')[0], avatar: avatarOf(u), level: G.levelInfo(xpTotals(u.id).xp).level })));
    const a = authOf(req); if (!a) return json(res, 401, { error: 'Sign in required.' });
    const uid = a.uid;
    if (p === '/api/logout') { sessions.delete(a.token); return json(res, 200, { ok: true }); }
    if (p === '/api/state' && m === 'GET') return json(res, 200, { ...compute(db, uid), snapshotId: P1.snapshotId(uid) });
    { const r1 = await P1.handle(uid, p, m, url, req, res); if (r1 !== undefined) return r1; }
    { const r2 = await P2.handle(uid, p, m, url, req, res); if (r2 !== undefined) return r2; }
    { const r3 = await P3.handle(uid, p, m, url, req, res); if (r3 !== undefined) return r3; }
    { const r4 = await P4.handle(uid, p, m, url, req, res); if (r4 !== undefined) return r4; }
    { const r5 = await P5.handle(uid, p, m, url, req, res); if (r5 !== undefined) return r5; }
    { const r6 = await P6.handle(uid, p, m, url, req, res); if (r6 !== undefined) return r6; }
    { const r7 = await P7.handle(uid, p, m, url, req, res); if (r7 !== undefined) return r7; }
    { const r8 = await P8.handle(uid, p, m, url, req, res); if (r8 !== undefined) return r8; }
    if (p === '/api/profile' && m === 'POST') {
      const b = await body(req); const allowed = ['budget_rollover', 'pay2_schedule', 'pay2_amount', 'pay2_next', 'pay2_account_id', 'cash_cushion', 'monthly_income', 'pay_schedule', 'emergency_saved', 'checking_balance', 'debt_budget', 'next_payday', 'salary_annual', 'k401_pct', 'match_cap_pct', 'match_rate_pct', 'vested_pct', 'retirement_balance', 'return_pct', 'savings_apy', 'disc_employment', 'disc_stability', 'disc_struggles', 'disc_triggers', 'disc_protected', 'disc_lifestyle', 'disc_goals', 'tax_rate_pct', 'target_hourly', 'debt_strategy', 'debt_extra', 'paycheck_amount', 'pay_days', 'irregular_dates', 'goal_text', 'is_entrepreneur', 'state', 'payroll_keywords', 'giving_pct', 'giving_name', 'giving_when', 'sub_savings_target', 'deposit_account_id', 'spending_account_id', 'pay_splits', 'own_names'];
      if (!allowed.includes(b.key)) return json(res, 400, { error: 'Unknown field.' });
      const NUMKEYS = ['pay2_amount', 'pay2_account_id', 'cash_cushion', 'monthly_income', 'emergency_saved', 'checking_balance', 'debt_budget', 'salary_annual', 'k401_pct', 'match_cap_pct', 'match_rate_pct', 'vested_pct', 'retirement_balance', 'return_pct', 'savings_apy', 'tax_rate_pct', 'target_hourly', 'debt_extra', 'paycheck_amount', 'giving_pct'];
      if (NUMKEYS.includes(b.key) && b.value != null && b.value !== '' && !Number.isFinite(Number(b.value))) return json(res, 400, { error: 'Enter a number.' });
      if (['next_payday', 'pay2_next'].includes(b.key) && b.value && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.value))) return json(res, 400, { error: 'Enter the date as YYYY-MM-DD.' });
      if (b.key === 'pay2_schedule' && b.value && !['weekly', 'biweekly', 'monthly'].includes(b.value)) return json(res, 400, { error: 'Second job: weekly, biweekly or monthly.' });
      if (b.key === 'pay_schedule' && b.value && !['weekly', 'biweekly', 'semi-monthly', 'monthly', 'irregular'].includes(b.value)) return json(res, 400, { error: 'Unknown pay schedule.' });
      setProfile(uid, b.key, b.value, ['verified', 'estimated'].includes(b.provenance) ? b.provenance : 'estimated', b.source || 'user');
      if (/^disc_/.test(b.key)) award(uid, 'discovery');
      if (b.key === 'payroll_keywords') for (const t of db.prepare("SELECT id,description,type FROM transactions WHERE user_id=? AND type='Deposit'").all(uid)) db.prepare('UPDATE transactions SET category=? WHERE id=? AND user_id=?').run(categorize(t, { payrollWords: b.value }), t.id, uid);
      if (['paycheck_amount', 'pay_schedule'].includes(b.key)) P1.logField(uid, 'profile', 0, b.key, b.value, todayStr(), 'you');
      D.audit(db, uid, 'profile_set', b.key); return json(res, 200, snapshot(uid));
    }
    // sample data and real statements never mix (all three ways in)
    if (['/api/import/commit', '/api/paste', '/api/upload'].includes(p) && m === 'POST' && db.prepare("SELECT 1 FROM profile WHERE user_id=? AND key='sample_data' AND value='true'").get(uid)) return json(res, 409, { error: 'This profile holds sample data. Clear the sample data first (More > Add statements) so made-up and real numbers never mix.' });
    if (p === '/api/upload' && m === 'POST') {
      const b = await body(req); if (!b.name || !b.data) return json(res, 400, { error: 'name and base64 data required' });
      const buf = Buffer.from(b.data, 'base64'); const sha = crypto.createHash('sha256').update(buf).digest('hex');
      // the same file again is a retry, never a second copy (A3): a document not yet read is read again; one already read is reported
      const dup = db.prepare('SELECT id, name FROM documents WHERE user_id=? AND sha=?').get(uid, sha);
      if (dup) { linkBatch(uid, b.batchId, b.index, { docId: dup.id }); const ds = docStatus(uid).docs.find(d => d.id === dup.id);
        if (ds && ds.read) { const oc0 = outcomes(uid); if (oc0[dup.id]) { oc0[dup.id].duplicateUploads = (oc0[dup.id].duplicateUploads || 0) + 1; db.prepare('UPDATE profile SET value=? WHERE user_id=? AND key=?').run(JSON.stringify(oc0), uid, OUTK); } }
        if (ds && ds.read) return json(res, 200, { duplicate: true, docId: dup.id, found: 0, added: 0, status: ds.status, warnings: [], note: `This exact file is already in your Vault (${ds.status}${ds.account ? ', ' + ds.account : ''}). Nothing was added twice.` });
        const dt0 = await docText(b); if (dt0.error) return json(res, dt0.status, { error: dt0.error }); const rr0 = await readStored(uid, dup.id, dup.name, dt0.text, b.accountId); return json(res, rr0.code, { ...rr0.body, retried: true }); }
      const dt = await docText(b); const text = dt.text;
      if (dt.error && !(buf.length && (/\.pdf$/i.test(b.name) || /^image\//.test(b.mime || '') || b.mime === 'application/pdf'))) return json(res, dt.status, { error: dt.error });
      const e = D.encrypt(a.dek, buf);
      if (dt.error) { /* a scanned page or photo with no text layer: stored, and the stage where it stopped is recorded (requirement 5) */
        const r0 = db.prepare('INSERT INTO documents(user_id,name,mime,iv,tag,data,sha,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, b.name, b.mime || '', e.iv, e.tag, e.data, sha, new Date().toISOString()); const id0 = Number(r0.lastInsertRowid); linkBatch(uid, b.batchId, b.index, { docId: id0 });
        const why = 'No text could be read from it (a scanned image or a photo has no text layer). Add its numbers by hand, or upload a text copy.'; noteOutcome(uid, id0, { status: 'not read', what: 'unidentified', note: why, shape: { pages: 1, lines: 0, dated: 0 }, found: 0 });
        return json(res, 200, { found: 0, added: 0, docId: id0, warnings: [why], warning: 'Stored. ' + why }); }
      const r = db.prepare('INSERT INTO documents(user_id,name,mime,iv,tag,data,sha,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, b.name, b.mime || '', e.iv, e.tag, e.data, sha, new Date().toISOString());
      linkBatch(uid, b.batchId, b.index, { docId: Number(r.lastInsertRowid) }); const rr = await readStored(uid, Number(r.lastInsertRowid), b.name, text, b.accountId); return json(res, rr.code, rr.body);
    }
    // every stored document, how it was read and why; documents that produced nothing can be read again (Phase 4 finding F-62)
    /* Financial Evidence Center: why each number is believed, built from the same routes the screens use (src/evidence.js) */
    if (p === '/api/evidence' && m === 'GET') { const sub = path0 => new Promise(ok => { const r0 = { c: 200, headersSent: false, writeHead(code) { this.c = code; }, end(s0) { try { ok(this.c < 300 ? JSON.parse(s0) : {}); } catch { ok({}); } } }; api({ method: 'GET', headers: req.headers, on() {} }, r0, new URL(path0, 'http://x')).catch(() => ok({})); });
      const pic = await sub('/api/picture'), dna = await sub('/api/dna'), plan = await sub('/api/debt/plan'), payday = await sub('/api/payday'), fc = await sub('/api/forecast?days=30');
      return json(res, 200, EVD.build({ today: todayStr(), docs: docStatus(uid).docs, outcomes: outcomes(uid), statements: db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), accounts: accountsOf(uid), debts: db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid),
        txs: db.prepare('SELECT id, doc_id, account_id, date, description, amount, category, xfer, pair_id, debt_id FROM transactions WHERE user_id=? ORDER BY date, id').all(uid), terms: getJ(uid, TERMK, {}), pic, dna, plan, payday, fc })); }
    if (p === '/api/documents/status' && m === 'GET') return json(res, 200, docStatus(uid));
    if (p === '/api/upload/batch' && m === 'POST') { const b = await body(req); const files = (Array.isArray(b.files) ? b.files : []).slice(0, 100).map(f => ({ name: String(f.name || '').slice(0, 200), size: Number(f.size) || 0, docId: null }));
      if (!files.length) return json(res, 400, { error: 'No files.' }); const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); const all = [{ id, at: new Date().toISOString(), files }, ...batches(uid)].slice(0, 5); putJ(uid, BATK, all, 'upload session'); return json(res, 200, { batchId: id }); }
    if (p === '/api/upload/batch/skip' && m === 'POST') { const b = await body(req); linkBatch(uid, String(b.batchId || ''), b.index, { reason: String(b.reason || 'not sent').slice(0, 200) }); return json(res, 200, docStatus(uid)); }
    if (p === '/api/upload/batch/dismiss' && m === 'POST') { const b = await body(req); const all = batches(uid); for (const x of all) if (!b.batchId || x.id === b.batchId) for (const f of x.files) if (!f.docId) f.dismissed = true; putJ(uid, BATK, all, 'upload session'); return json(res, 200, docStatus(uid)); }
    { const km = p.match(/^\/api\/documents\/(\d+)\/mark$/); if (km && m === 'POST') { const b = await body(req); const st0 = { reviewed: 'reviewed', aside: 'set aside', unaside: null }[b.status]; if (st0 === undefined) return json(res, 400, { error: 'status must be reviewed, aside or unaside' }); const row = db.prepare('SELECT id FROM documents WHERE id=? AND user_id=?').get(Number(km[1]), uid); if (!row) return json(res, 404, { error: 'No such document.' });
      const prev = outcomes(uid)[row.id] || {}; noteOutcome(uid, row.id, st0 ? { ...prev, status: st0, note: st0 === 'reviewed' ? 'Its values were reviewed and saved.' : 'You set this document aside; it is not counted as unread.' } : { ...prev, status: 'not read', note: 'Brought back; read it again to see why it was not read.' }); return json(res, 200, docStatus(uid)); } }
    { const om = p.match(/^\/api\/documents\/(\d+)\/original$/); if (om && m === 'GET') { const row = db.prepare('SELECT id,name,mime,iv,tag,data FROM documents WHERE id=? AND user_id=?').get(Number(om[1]), uid); if (!row) return json(res, 404, { error: 'No such document.' }); if (!row.data) return json(res, 410, { error: 'The original was deleted; add the file again.' });
      let buf = null; try { buf = D.decrypt(a.dek, row); } catch { buf = null; } if (!buf) return json(res, 422, { error: 'The stored copy cannot be read.' }); return json(res, 200, { id: row.id, name: row.name, mime: row.mime, data: Buffer.from(buf).toString('base64') }); } }
    { const rm = p.match(/^\/api\/documents\/(\d+)\/read$/); if (rm && m === 'POST') { const b = await body(req); const row = db.prepare('SELECT id,name,mime,iv,tag,data FROM documents WHERE id=? AND user_id=?').get(Number(rm[1]), uid); if (!row) return json(res, 404, { error: 'No such document.' });
      let text = typeof b.text === 'string' && b.text.trim() ? b.text : null; if (!text && row.data) { let buf = null; try { buf = D.decrypt(a.dek, row); } catch { buf = null; } if (buf) { const dt = await docText({ name: row.name, mime: row.mime, data: Buffer.from(buf).toString('base64') }); if (!dt.error) text = dt.text; } }
      if (!text) { noteOutcome(uid, row.id, { status: 'not read', note: 'No text could be taken from this file. If it is a scan or a photo, add a screenshot of each page instead.' }); return json(res, 422, { error: 'No text could be taken from this file.', docId: row.id }); }
      D.audit(db, uid, 'document_read_again', String(row.id)); const rr = await readStored(uid, row.id, row.name, text, b.accountId); return json(res, rr.code, rr.body); } }
    // ---------------- upload report and one confirmation pass (re-engineering Phase 1, RE-20) ----------------
    // files that could not be filed are grouped by what they are (role, issuer, last four, balances that carry from one statement to the
    // next); each group gets one proposed account - an existing one when the evidence is clear, otherwise a new one, pre-filled - and the
    // person confirms all of it at once. Nothing is created or filed until then.
    /* one identity for a document, used by the upload plan and by the confirmation that files it, so they never disagree (R2) */
    function docIdentity(text, name) { const st = ST.readStatement(text, { name }); const det = AC.detectAccount(text, name, st); return { institution: det.institution || null, last4: det.last4 || null, kind: (st.identity || {}).kind || null }; }
    if (p === '/api/upload/plan' && m === 'POST') { const b = await body(req); const items = (Array.isArray(b.docs) ? b.docs : []).slice(0, 60).map(x => { const d0 = db.prepare('SELECT id, name FROM documents WHERE id=? AND user_id=?').get(Number(x.docId), uid); if (!d0) return null; const text = String(x.text || ''); const st = ST.readStatement(text, { name: d0.name }); const det = AC.detectAccount(text, d0.name, st);
        return { docId: d0.id, name: d0.name, text, st, det, period_start: st.period && st.period.start, period_end: st.period && st.period.end || (st.transactions.length ? st.transactions.map(t => t.date).sort().slice(-1)[0] : null), opening: st.beginning, closing: st.ending }; }).filter(Boolean);
      const accts = accountsOf(uid); for (const a2 of accts) a2.stmts = db.prepare('SELECT opening, closing FROM statements WHERE account_id=?').all(a2.id); const groups = [];
      for (const role of ['liability', 'asset', 'unknown']) for (const kind of [...new Set(items.filter(i => i.det.role === role).map(i => (i.st.identity || {}).kind || 'unknown'))]) { const its = items.filter(i => i.det.role === role && ((i.st.identity || {}).kind || 'unknown') === kind);
        const gs = RPG.groupCardStatements(its.map(i => ({ id: i.docId, doc_id: i.docId, period_start: i.period_start, period_end: i.period_end || '0000-00-00', opening: i.opening, closing: i.closing, format: i.st.format })), s2 => { const it = its.find(i => i.docId === s2.id); const di = docIdentity(it.text, it.name); return { institution: di.institution, last4: di.last4, kind: di.kind }; });
        for (const g of gs) { const first = its.find(i => i.docId === g.statements[0].id); const word = kind === 'wallet_statement' ? 'wallet' : kind === 'card_statement' ? 'card' : kind === 'loan_statement' ? 'loan' : role === 'asset' ? (first.det.type === 'savings' ? 'savings' : 'checking') : 'account'; const m0 = AC.matchAccount({ ...first.det, opening: first.opening, ending: first.closing }, accts);
          const type = kind === 'wallet_statement' ? 'wallet' : kind === 'card_statement' ? 'credit card' : kind === 'loan_statement' ? 'loan' : first.det.type || (role === 'asset' ? 'checking' : null);
          groups.push({ key: 'g' + (groups.length + 1), role, kind, type, typeOpen: role === 'asset' && its.some(i => g.statements.some(s2 => s2.id === i.docId) && ((i.st.identity || {}).layout === 'asset-generic')), files: g.statements.map(s2 => ({ docId: s2.id, name: its.find(i => i.docId === s2.id).name, period: [s2.from, s2.to], reconciles: its.find(i => i.docId === s2.id).st.reconciles, rows: its.find(i => i.docId === s2.id).st.transactions.length })),
            existing: m0.match && m0.confidence !== 'none' ? { id: m0.match, confidence: m0.confidence, reason: m0.reason } : null, suggestedName: g.institution ? fitName(g.institution, word, g.last4) : `${word[0].toUpperCase() + word.slice(1)} ${groups.filter(x => x.kind === kind).length + 1}` + (g.last4 ? ` ending ${g.last4}` : ''), institution: g.institution, last4: g.last4,
            identifiedBy: g.identifiedBy, needsConfirmation: kind === 'unknown' ? 'I could not tell what this document is - it may be an investment, insurance or other statement the Vault does not file. It stays stored and is not filed unless you choose an account for it (F-74).' : g.needsConfirmation, leaveStored: kind === 'unknown', note: g.note, unreadable: its.filter(i => g.statements.some(s2 => s2.id === i.docId) && !i.st.transactions.length).map(i => ({ name: i.name, why: (i.st.warnings || [])[0] || 'no rows could be read' })) }); } }
      return json(res, 200, { groups, accounts: accts.filter(a2 => a2.active !== 0).map(a2 => ({ id: a2.id, name: a2.name, type: a2.type })), note: 'Nothing has been filed yet. Check each group, then file them all at once.' }); }
    if (p === '/api/upload/confirm' && m === 'POST') { const b = await body(req); const out = []; const docName = id => (db.prepare('SELECT name FROM documents WHERE id=? AND user_id=?').get(Number(id), uid) || {}).name || null;
      for (const g of (Array.isArray(b.groups) ? b.groups : []).slice(0, 30)) { let acct = g.accountId && ownAccount0(uid, g.accountId) ? Number(g.accountId) : null;
        /* checked before any account is made: a group whose identity evidence disagrees or is incomplete is filed only when the person confirmed it is one account */
        { const doubt = RPG.sameAccountDoubt((g.files || []).map(f => { const d0 = db.prepare('SELECT name FROM documents WHERE id=? AND user_id=?').get(Number(f.docId), uid); return docIdentity(String(f.text || ''), d0 ? d0.name : ''); }));
          if (doubt && (doubt.block || g.confirmedSame !== true)) { for (const f of g.files || []) out.push({ docId: f.docId, name: docName(f.docId), status: 'not filed', note: doubt.text }); continue; } }
        /* a new account is made only with a type the person (or the reader) gave: a document nobody could identify is never filed into an invented checking account (F-74) */
        if (!acct && g.newAccount && !AC.TYPES.includes(g.newAccount.type) && (g.files || []).length && (g.files || []).every(f => ((ST.readStatement(String(f.text || '')).identity || {}).kind || 'unknown') === 'unknown')) { for (const f of g.files || []) { out.push({ docId: f.docId, name: docName(f.docId), status: 'left stored', note: 'Not filed: I could not tell what this document is. Choose an account for it if it is one of yours.' }); const o0 = outcomes(uid)[Number(f.docId)] || {}; noteOutcome(uid, Number(f.docId), { ...o0, status: 'left stored', note: 'Not filed: I could not tell what this document is (it may be an investment, insurance or other statement the Vault does not file). It stays stored. If it is one of your bank, card or wallet statements, choose its account on Add statements.' }); } continue; }
        if (!acct && g.newAccount && String(g.newAccount.name || '').trim()) { const na = g.newAccount; acct = Number(db.prepare("INSERT INTO accounts(user_id,name,type,institution,last4,balance_prov,active,created,identity_set) VALUES(?,?,?,?,?,'missing',1,?,'you')").run(uid, String(na.name).trim().slice(0, 40), AC.TYPES.includes(na.type) ? na.type : 'checking', String(na.institution || '').slice(0, 40) || null, /^\d{4}$/.test(String(na.last4 || '')) ? String(na.last4) : null, new Date().toISOString()).lastInsertRowid); }
        if (!acct) { for (const f of g.files || []) out.push({ docId: f.docId, name: docName(f.docId), status: 'skipped', note: 'No account chosen.' }); continue; }
        const fs2 = (g.files || []).map(f => ({ ...f, d0: db.prepare('SELECT id, name FROM documents WHERE id=? AND user_id=?').get(Number(f.docId), uid) })).filter(f => f.d0).map(f => ({ ...f, st: ST.readStatement(String(f.text || ''), { name: f.d0.name }) })).sort((x, y) => String((x.st.period || {}).end || '').localeCompare(String((y.st.period || {}).end || '')));
        for (const f of fs2) { const r0 = ingestText(uid, f.d0.id, String(f.text || ''), { name: f.d0.name, accountId: acct }); { const o0 = outcomes(uid)[f.d0.id] || {}; if (r0.found && !r0.needsAccount) noteOutcome(uid, f.d0.id, { ...o0, status: 'filed', found: r0.found, added: r0.added, reconciles: r0.reconciles ?? null, note: `${r0.added} new of ${r0.found} rows${r0.reconciles ? ', reconciled to its own totals' : r0.reconciles === false ? ', did NOT reconcile - check it' : ''}` }); } out.push({ docId: f.d0.id, name: f.d0.name, accountId: acct, status: r0.needsAccount ? 'not filed' : r0.found ? 'filed' : 'not read', added: r0.added, found: r0.found, reconciles: r0.reconciles, note: r0.needsAccount ? (r0.roleClash || 'the account does not fit this document') : r0.found ? null : ((r0.warnings || [])[0] || 'no rows could be read') }); } }
      D.audit(db, uid, 'upload_confirm', `${out.filter(x => x.status === 'filed').length} filed`); return json(res, 200, { results: out, state: snapshot(uid) }); }
    if (p === '/api/paste' && m === 'POST') {
      const b = await body(req); const e = D.encrypt(a.dek, Buffer.from(String(b.text || '')));
      const r = db.prepare('INSERT INTO documents(user_id,name,mime,iv,tag,data,sha,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, 'pasted-statement.txt', 'text/plain', e.iv, e.tag, e.data, crypto.randomBytes(8).toString('hex'), new Date().toISOString());
      const txt = String(b.text || ''); if (isExtractDoc(txt, ST.readStatement(txt))) { const ex = await X.extractDocument(txt, { key: aiKey(uid) }); return json(res, 200, { found: 0, added: 0, extraction: ex }); }
      const out = ingestText(uid, Number(r.lastInsertRowid), txt, { accountId: b.accountId, name: b.name }); D.audit(db, uid, 'paste', `+${out.added}`);
      if (out.needsAccount) return json(res, 409, { ...out, error: 'Which account is this statement from? Use Add a month to choose.' }); return json(res, 200, { ...out, state: snapshot(uid) });
    }
    if (p === '/api/documents' && m === 'GET') return json(res, 200, db.prepare('SELECT id,name,mime,created,length(data) AS bytes FROM documents WHERE user_id=?').all(uid));
    // retention: the transactions you saved stay; only the stored original file (encrypted) is removed
    { const xm = p.match(/^\/api\/documents\/(\d+)\/remove$/); if (xm && m === 'POST') { const b = await body(req); if (b.confirm !== true) return json(res, 400, { error: 'Confirm removing this document and everything filed from it.' }); const out = removeDocument(uid, Number(xm[1])); if (!out) return json(res, 404, { error: 'No such document.' }); return json(res, 200, { ...out, status: docStatus(uid), state: snapshot(uid) }); } }
    { const dm = p.match(/^\/api\/documents\/(\d+)$/); if (dm && m === 'DELETE') { const r0 = db.prepare('UPDATE documents SET data=NULL, iv=NULL, tag=NULL WHERE id=? AND user_id=?').run(Number(dm[1]), uid); if (!Number(r0.changes)) return json(res, 404, { error: 'Not found.' }); D.audit(db, uid, 'document_deleted', dm[1]); return json(res, 200, { ok: true }); } }
    if (p === '/api/documents/originals' && m === 'DELETE') { const r0 = db.prepare('UPDATE documents SET data=NULL, iv=NULL, tag=NULL WHERE user_id=? AND data IS NOT NULL').run(uid); D.audit(db, uid, 'documents_deleted', String(r0.changes)); return json(res, 200, { deleted: Number(r0.changes) }); }
    if (p === '/api/transactions' && m === 'GET') { const acc = url.searchParams.get('account'); return json(res, 200, acc ? db.prepare('SELECT id,date,description,type,amount,category,account_id,xfer,pair_id,debt_id FROM transactions WHERE user_id=? AND account_id=? ORDER BY date DESC LIMIT 500').all(uid, Number(acc)) : db.prepare('SELECT id,date,description,type,amount,category,account_id,xfer,pair_id,debt_id FROM transactions WHERE user_id=? ORDER BY date DESC LIMIT 500').all(uid)); }
    if (p === '/api/transactions/xfer' && m === 'POST') { // "this is / isn't a transfer between my accounts"
      const b = await body(req); const t = db.prepare('SELECT * FROM transactions WHERE id=? AND user_id=?').get(b.id, uid); if (!t) return json(res, 404, { error: 'No such transaction.' });
      if (b.value) { if (!t.pair_id) db.prepare("UPDATE transactions SET xfer='mark' WHERE id=?").run(t.id); else db.prepare("UPDATE transactions SET xfer='yes' WHERE user_id=? AND pair_id=?").run(uid, t.pair_id); applyTransfers(uid); }
      else { if (t.pair_id) db.prepare("UPDATE transactions SET xfer='no', pair_id=NULL WHERE user_id=? AND pair_id=?").run(uid, t.pair_id); else db.prepare("UPDATE transactions SET xfer='no' WHERE id=?").run(t.id); }
      D.audit(db, uid, 'transfer_flag', `${t.id} ${b.value ? 'yes' : 'no'}`); return json(res, 200, { ok: true, state: snapshot(uid) });
    }
    const tm = p.match(/^\/api\/(debts|bills|goals|income_entries|invoices|deadlines|negotiations)(?:\/(\d+))?$/);
    if (tm) {
      const t = tm[1], id = tm[2], cols = COLS[t];
      const NUM = { debts: ['balance', 'apr', 'min_payment', 'due_day', 'card_limit', 'promo_apr', 'annual_fee', 'closing_day', 'deferred_accrued'], bills: ['amount', 'due_day', 'due_month', 'due_day2'], goals: ['target', 'saved'] }[t] || [];
      const bad = b => { for (const c of NUM) if (b[c] != null && b[c] !== '' && !Number.isFinite(Number(b[c]))) return `Enter a number for ${c.replace('_', ' ')}.`; if (b.due_day != null && b.due_day !== '' && !(Number(b.due_day) >= 1 && Number(b.due_day) <= 31)) return 'Due day must be 1 to 31.'; if (t === 'bills' && b.frequency != null && !['weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'once'].includes(b.frequency)) return 'How often: weekly, biweekly, semimonthly, monthly, quarterly, yearly or once.';
        if (b.due_date != null && b.due_date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.due_date))) return 'Enter the date as YYYY-MM-DD.';
        if (t === 'bills' && ['weekly', 'biweekly', 'once'].includes(b.frequency) && !b.due_date) return b.frequency === 'once' ? 'A one-time bill needs its due date.' : 'Enter the next date it is due, so I can find every one after it.';
        if (t === 'bills' && b.frequency === 'semimonthly' && !(Number(b.due_day2) >= 1)) return 'Twice a month: enter both due days.'; if (b.due_month != null && b.due_month !== '' && !(Number(b.due_month) >= 1 && Number(b.due_month) <= 12)) return 'Month must be 1 to 12.';
        if (b.interest_method != null && b.interest_method !== '' && !['monthly', 'daily'].includes(b.interest_method)) return 'Interest is charged monthly or daily (leave empty if you are not sure).';
        if (b.promo_type != null && b.promo_type !== '' && !['waived', 'deferred'].includes(b.promo_type)) return 'Promotion type is waived or deferred.'; return null; };
      const own = () => id && db.prepare(`SELECT 1 FROM ${t} WHERE id=? AND user_id=?`).get(id, uid);
      if (m === 'GET') return json(res, 200, db.prepare(`SELECT * FROM ${t} WHERE user_id=?`).all(uid));
      if (m === 'POST') { const b = await body(req); const er = bad(b); if (er) return json(res, 400, { error: er }); const vals = cols.map(c => b[c] === '' ? null : NUM.includes(c) && b[c] != null ? Number(b[c]) : (b[c] ?? null)); let ir;
        if (t === 'goals') { if (b.account_id != null && b.account_id !== '' && !ownAccount(uid, b.account_id)) return json(res, 400, { error: 'No such account.' }); const over = bucketCheck(uid, () => { ir = db.prepare(`INSERT INTO ${t}(user_id,${cols.join(',')}) VALUES(?,${cols.map(() => '?').join(',')})`).run(uid, ...vals); }); if (over) return json(res, 400, over); } else ir = db.prepare(`INSERT INTO ${t}(user_id,${cols.join(',')}) VALUES(?,${cols.map(() => '?').join(',')})`).run(uid, ...vals); D.audit(db, uid, 'add_' + t, b.name);
        if (t === 'debts') { const nid = Number(ir.lastInsertRowid); if (b.balance != null && b.balance !== '') db.prepare('UPDATE debts SET balance_date=? WHERE id=?').run(todayStr(), nid); for (const c of ['balance', 'apr', 'min_payment', 'card_limit', 'due_day', 'annual_fee', 'promo_apr', 'promo_ends', 'closing_day']) if (b[c] != null && b[c] !== '') P1.logField(uid, 'debt', nid, c, b[c], todayStr(), 'you'); rebaseDiscovered(uid, nid); applyTransfers(uid); } if (t === 'negotiations' && Number(b.new_amount) < Number(b.old_amount)) award(uid, 'negotiation', Number(ir.lastInsertRowid)); if (t === 'invoices') award(uid, 'invoice', Number(ir.lastInsertRowid)); return json(res, 200, snapshot(uid)); }
      if (m === 'PUT' && id) { if (!own()) return json(res, 404, { error: 'Not found.' }); const b = await body(req); const er = bad(b); if (er) return json(res, 400, { error: er }); const set = cols.filter(c => c in b); const doSet = () => { if (set.length) db.prepare(`UPDATE ${t} SET ${set.map(c => c + '=?').join(',')} WHERE id=? AND user_id=?`).run(...set.map(c => b[c] === '' ? null : NUM.includes(c) && b[c] != null ? Number(b[c]) : b[c]), id, uid); if (t === 'debts' && (set.includes('balance') || (set.includes('interest_method') && b.interest_method))) db.prepare('UPDATE debts SET interest_incomplete=0 WHERE id=? AND user_id=?').run(id, uid); if (t === 'debts') for (const c of set.filter(c => ['balance', 'apr', 'min_payment', 'card_limit', 'due_day', 'annual_fee', 'promo_apr', 'promo_ends', 'closing_day'].includes(c))) P1.logField(uid, 'debt', id, c, b[c], todayStr(), c === 'balance' && b.correction === true ? 'correction (you)' : 'you'); };
        if (t === 'goals') { const over = bucketCheck(uid, doSet); if (over) return json(res, 400, over); } else doSet(); if (t === 'debts' && 'balance' in b) db.prepare('UPDATE debts SET balance_date=? WHERE id=? AND user_id=?').run(todayStr(), id, uid); D.audit(db, uid, 'edit_' + t, id); if (t === 'debts') applyTransfers(uid); return json(res, 200, snapshot(uid)); }
      if (m === 'DELETE' && id) { if (!own()) return json(res, 404, { error: 'Not found.' }); db.prepare(`DELETE FROM ${t} WHERE id=? AND user_id=?`).run(id, uid); if (t === 'debts') db.prepare('DELETE FROM debt_peaks WHERE user_id=? AND debt_id=? AND defeated IS NULL').run(uid, id); D.audit(db, uid, 'del_' + t, id); return json(res, 200, snapshot(uid)); }
    }
    if (p === '/api/transactions/recategorize' && m === 'POST') { const b = await body(req); db.prepare('UPDATE transactions SET category=? WHERE id=? AND user_id=?').run(String(b.category).slice(0, 40), b.id, uid);
      if (b.remember) { const t = db.prepare('SELECT description FROM transactions WHERE id=? AND user_id=?').get(b.id, uid); const pat = merchantPattern(t ? t.description : ''); if (pat) { db.prepare('DELETE FROM cat_rules WHERE user_id=? AND lower(pattern)=lower(?)').run(uid, pat); db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(uid, pat, String(b.category).slice(0, 40), todayStr()); db.prepare('UPDATE transactions SET category=? WHERE user_id=? AND instr(lower(description), lower(?)) > 0').run(String(b.category).slice(0, 40), uid, pat); } } D.audit(db, uid, 'recategorize', b.id); return json(res, 200, snapshot(uid)); }




    if (p === '/api/extract/apply' && m === 'POST') {
      const b = await body(req); const f = b.fields || {}; const n = k => (f[k] == null || f[k] === '') ? null : Number(f[k]);
      /* the document whose values were reviewed is recorded as reviewed here, on the server, so it never stays "waiting" (and its
         card or loan never stays "not on file") because a caller skipped a second request */
      const markReviewed = () => { if (b.docId == null) return; const row = db.prepare('SELECT id FROM documents WHERE id=? AND user_id=?').get(Number(b.docId), uid); if (!row) return; const prev = outcomes(uid)[row.id] || {}; noteOutcome(uid, row.id, { ...prev, status: 'reviewed', note: 'Its values were reviewed and saved.' }); };
      if (b.type === 'card_statement') {
        if (!b.name) return json(res, 400, { error: 'Name this account (e.g. Capital One).' });
        const dueDay = f.payment_due_date ? Number(String(f.payment_due_date).slice(8, 10)) || null : n('due_day'), closeDay = f.closing_date ? Number(String(f.closing_date).slice(8, 10)) || null : n('closing_day');
        const vals = { balance: n('balance'), apr: n('apr'), min_payment: n('min_payment'), due_day: dueDay, card_limit: n('card_limit'), annual_fee: n('annual_fee'), promo_apr: n('promo_apr'), promo_ends: f.promo_ends || null, closing_day: closeDay };
        if (Object.values(vals).some(x => typeof x === 'number' && Number.isNaN(x))) return json(res, 400, { error: 'A number looks invalid.' });
        const ex = db.prepare('SELECT id FROM debts WHERE user_id=? AND lower(name)=lower(?)').get(uid, b.name);
        const asOf = /^\d{4}-\d{2}-\d{2}$/.test(String(f.closing_date || '')) ? f.closing_date : todayStr(); const conflicts = [];
        if (ex) { // P1-11: each value is applied with the statement's date; anything newer already on file is never overwritten - it becomes a question
          for (const k of Object.keys(vals).filter(k => vals[k] != null)) { const r0 = P1.applyField(uid, 'debt', ex.id, k, vals[k], asOf, 'card statement', b.name); if (r0 === 'conflict') conflicts.push(k); else if (r0 === 'applied' && k === 'balance') db.prepare("UPDATE debts SET balance_date=?, prov_balance='verified', interest_incomplete=0 WHERE id=? AND user_id=?").run(asOf, ex.id, uid); }
          if (vals.apr != null && !conflicts.includes('apr')) db.prepare("UPDATE debts SET prov_apr='verified' WHERE id=? AND user_id=?").run(ex.id, uid); }
        else { db.prepare('INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,card_limit,annual_fee,promo_apr,promo_ends,closing_day,prov_balance,prov_apr,balance_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, b.name, vals.balance, vals.apr, vals.min_payment, vals.due_day, vals.card_limit, vals.annual_fee, vals.promo_apr, vals.promo_ends, vals.closing_day, 'verified', vals.apr != null ? 'verified' : 'missing', vals.balance != null ? asOf : null);
          const did = Number(db.prepare('SELECT max(id) n FROM debts WHERE user_id=?').get(uid).n); for (const k of Object.keys(vals).filter(k => vals[k] != null)) P1.logField(uid, 'debt', did, k, vals[k], asOf, 'card statement'); if (vals.balance != null) rebaseDiscovered(uid, did); }
        markReviewed(); D.audit(db, uid, 'extract_apply_card', b.name); return json(res, 200, { ...snapshot(uid), conflicts: conflicts.length ? conflicts : undefined });
      }
      if (b.type === 'loan_statement') { const nm = String(b.name || '').trim(); if (!nm) return json(res, 400, { error: 'Name this loan (e.g. the lender).' });
        const lt = ['auto_loan', 'student_loan'].includes(b.loanType) ? b.loanType : 'auto_loan'; const f2 = { ...f }; if (f2.balance != null && f2.payoff == null) f2.payoff = f2.balance;
        try { P2.applyReader(uid, lt, f2, nm); } catch (e2) { return json(res, 400, { error: e2.message }); } markReviewed(); D.audit(db, uid, 'extract_apply_loan', nm); return json(res, 200, snapshot(uid)); }
      if (b.type === 'paystub') {
        if (n('net_pay') == null) return json(res, 400, { error: 'Net pay is required.' });
        const payAsOf = /^\d{4}-\d{2}-\d{2}$/.test(String(f.pay_date || '')) ? f.pay_date : todayStr(); const pc = P1.applyField(uid, 'profile', 0, 'paycheck_amount', n('net_pay'), payAsOf, 'paystub confirmed by user');
        if (pc === 'applied' || pc === 'same') db.prepare("UPDATE profile SET source='paystub confirmed by user', provenance='verified' WHERE user_id=? AND key='paycheck_amount'").run(uid);
        if (f.pay_frequency_guess) setProfile(uid, 'pay_schedule', f.pay_frequency_guess, 'verified', 'paystub confirmed by user');
        const step = { weekly: 7, biweekly: 14 }[f.pay_frequency_guess]; if (f.pay_date && step) { let nx = PD.addDays(f.pay_date, step); while (nx < todayStr()) nx = PD.addDays(nx, step); setProfile(uid, 'next_payday', nx, 'estimated', 'projected from paystub pay date'); }
        markReviewed(); D.audit(db, uid, 'extract_apply_paystub'); return json(res, 200, snapshot(uid));
      }
      return json(res, 400, { error: 'Unknown document type.' });
    }
    if (p === '/api/calendar.ics' && m === 'GET') {
      /* reminders outside the app without sending anything: the person's own calendar alerts them; amounts only when they chose to show them (P4-06 showAmounts) */
      const LCP = require('./lifecal'); const pf0 = P4.prefsOf(uid); const pf = { ...LCP.DEFAULT_PREFS, ...pf0, topics: { ...LCP.DEFAULT_PREFS.topics, ...(pf0.topics || {}) } };
      const days = Math.max(7, Math.min(366, Math.round(Number(url.searchParams.get('days') || 90)) || 90)); const cal = P4.calendar(uid, days); const ev = []; const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; const d8 = s => s.replace(/-/g, '');
      const esc2 = t => String(t).replace(/[,;\\]/g, c => '\\' + c).replace(/\n/g, '\\n'); const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      const lead = Math.max(0, Math.min(60, Number(pf.leadDays) || 0)); const before = n => n <= 0 ? 'PT9H' : `-P${n - 1}DT15H`;
      for (const e of cal.entries.filter(e => e.date)) { const pay = e.kind === 'payday'; if (pay ? !pf.topics.paydays : !pf.topics.bills) continue; ev.push([pay ? e.name : e.name + (pf.showAmounts && e.amount ? ` ($${e.amount})` : ''), e.date, [e.kind === 'payment' ? 'payment due' : e.kind, e.recurrence, e.status].filter(Boolean).join(', ') + '. From The Vault: open the app for the full picture.', pay ? before(0) : before(lead)]); }
      const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vault//EN', 'X-WR-CALNAME:The Vault reminders', ...ev.flatMap(([t, d, desc, trig]) => ['BEGIN:VEVENT', `UID:vault-${d8(d)}-${slug(t)}@local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(d)}`, `SUMMARY:${esc2(t)}`, `DESCRIPTION:${esc2(desc)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(t)}`, `TRIGGER:${trig}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'];
      res.writeHead(200, { 'content-type': 'text/calendar', 'cache-control': 'no-store' }); return res.end(lines.join('\r\n'));
    }
    if (p === '/api/report/monthly' && m === 'GET') {
      const st = compute(db, uid), ds = debtSetup(uid); const cmp = DB.compareAll(ds.debts, ds.budget, { startYM: todayStr().slice(0, 7) }); const c = cmp.cheapest ? cmp.results[cmp.cheapest] : null; const f$ = n => '$' + (n ?? 0).toFixed(2);
      const L = [`# Vault monthly report - ${todayStr()}`, '', `Roadmap stage: ${st.roadmap.stage} - ${st.roadmap.name} (${st.roadmap.why})`, ''];
      if (st.observed) L.push('## Cash flow (from your statements, monthly average)', `- Money in ${f$(st.observed.incomeAvg)}`, `- Money out ${f$(st.observed.outflowAvg)}`, `- Net ${f$(st.observed.netAvg)}`, '');
      L.push('## Where it goes', ...Object.entries(st.categoryMonthlyAvg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${f$(v)}`), '');
      L.push('## Debts', ...(st.debts.map(d => `- ${d.name}: ${f$(d.balance)}${d.apr != null ? ` at ${d.apr}%` : ' (APR needed)'}`)), c ? `- Debt-free ${c.debtFreeDate} under ${cmp.cheapest} (${f$(c.totalInterest + c.totalFees)} interest and fees)` : '- Payoff plan needs APRs and minimums.', '');
      if (st.emergency) L.push('## Emergency fund', `- Saved ${f$(st.emergency.saved)}; next milestone ${f$(st.emergency.nextMilestone)}`, '');
      L.push('## Still needed from you', ...(st.missingPrompts.length ? st.missingPrompts.map(x => '- ' + x) : ['- Nothing - your profile is complete.']), '', 'Vault provides information and modeling, not licensed financial, tax or legal advice.');
      return json(res, 200, { markdown: L.join('\n') });
    }

    if (p === '/api/x/dashboard' && m === 'GET') {
      const c = xCtx(uid); const rec = TR.recommend(c); const three = TR.threeScenarios(c, {}, c.saveRate, c.ds.approved ? c.ds.extra : 0); const heldProj = c.integrity.suspend.projections || c.integrity.suspend.margins;
      const qr = db.prepare('SELECT ts,scores,overall FROM quiz_results WHERE user_id=? ORDER BY id').all(uid); const kn = qr.length ? { latest: JSON.parse(qr[qr.length - 1].scores), overall: qr[qr.length - 1].overall, change: qr.length > 1 ? qr[qr.length - 1].overall - qr[0].overall : null, taken: qr.length, level: L.scoreQuiz(Object.fromEntries([])).level } : null;
      if (kn) kn.level = kn.overall < 50 ? 'beginner' : kn.overall < 80 ? 'intermediate' : 'advanced';
      const ach = TR.achievements(c); const have = new Set(db.prepare('SELECT key FROM achievements WHERE user_id=?').all(uid).map(r => r.key)); const fresh = [];
      for (const a of ach) if (a.earned && !have.has(a.key)) { db.prepare('INSERT OR IGNORE INTO achievements(user_id,key,ts) VALUES(?,?,?)').run(uid, a.key, c.today); fresh.push(a.key); }
      const dates = Object.fromEntries(db.prepare('SELECT key,ts FROM achievements WHERE user_id=?').all(uid).map(r => [r.key, r.ts]));
      const chs = db.prepare('SELECT * FROM challenges WHERE user_id=?').all(uid).map(ch => ({ key: ch.key, label: TR.CHALLENGES[ch.key]?.label, desc: TR.CHALLENGES[ch.key]?.desc, status: ch.status, start: ch.start, ...TR.challengeProgress(ch, c) }));
      const metrics = TR.successMetrics(c.baseline, c, kn); const now = TR.makeBaseline(c); const b = c.baseline;
      const nwNow = now.savings - now.totalDebt, nwBase = b ? b.savings - b.totalDebt : null;
      const cont = three.continue, rc = three.recommended; const r9 = x => x.rows.find(r => r.months === 9);
      const answers = { betterOff: b ? (Math.abs(nwNow - nwBase) < 1 ? `No change yet - your savings minus debt is the same as when you started (${b.ts}). Your first move below is what changes that.` : nwNow - nwBase > 0 ? `Yes - your savings minus debt is ${TR.money(nwNow - nwBase)} better than when you started (${b.ts}).` : `Not yet - savings minus debt is ${TR.money(nwBase - nwNow)} lower than at your start. That is okay; the plan below shows how it turns around.`) : 'Add a statement or debts and I will capture your starting point.',
        progress: metrics ? [metrics.totalDebtChange != null ? `Total debt ${metrics.totalDebtChange <= 0 ? 'down' : 'up'} ${TR.money(metrics.totalDebtChange)}` : null, metrics.savingsChange != null ? `Savings ${metrics.savingsChange >= 0 ? 'up' : 'down'} ${TR.money(metrics.savingsChange)}` : null, metrics.monthlyInterestChange != null ? `Monthly interest ${metrics.monthlyInterestChange <= 0 ? 'down' : 'up'} ${TR.money(metrics.monthlyInterestChange)}` : null].filter(Boolean) : [],
        blocking: [c.flowShortfall ? `A monthly gap of ${TR.money(c.flowShortfall)}` : null, now.monthlyInterest > 0 ? `${TR.money(now.monthlyInterest)}/month going to interest` : null, c.saved < 1000 ? 'No starter fund yet' : null, ...c.allMissing.slice(0, 2)].filter(Boolean),
        ifContinue: heldProj ? 'Not projected yet: ' + c.integrity.issues.filter(i => i.suspends.includes('projections') || i.suspends.includes('margins')).map(i => i.text).join(' ') : cont.debtFreeDate ? `At your current pace you are debt-free ${cont.debtFreeDate}. In 9 months: debt ${TR.money(r9(cont).debt)}, savings ${TR.money(r9(cont).savings)}.` : 'I need APRs and minimums to project your debt.', whatToChange: rc.debtFreeDate && cont.debtFreeDate ? `Following the recommended split gets you debt-free ${rc.debtFreeDate}, saving ${TR.money(cont.totalInterest - rc.totalInterest)} in interest.` : rec.note };
      D.audit(db, uid, 'dashboard_view');
      return json(res, 200, { integrity: c.integrity, projectionHeld: heldProj ? c.integrity.issues.filter(i => i.suspends.includes('projections') || i.suspends.includes('margins')).map(i => i.text) : null, today: c.today, baseline: b, now, projection: three, nextMove: c.nextMove, answers, achievements: ach.map(a => ({ ...a, date: dates[a.key] || null })), newAchievements: fresh, challenges: chs, challengeCatalog: TR.CHALLENGES, metrics, knowledge: kn, lessons: L.lessons(c, kn?.level === 'beginner' || !kn ? 'beginner' : 'x').slice(0, 5), retirement: c.retirement, goals: { buckets: c.goals, ...I.goalPlan(c.goals.map(g => ({ ...g })), Math.max(0, c.surplus || 0), c.today), note: 'Virtual buckets: tracked allocations inside this app, not money held at a bank.' },
        opportunities: opportunities(c), debtChart: (() => { const r = c.cmp.results[c.strategy]; return r && r.feasible && !r.empty ? { strategy: c.strategy, series: r.series.slice(0, 121), debtFreeDate: r.debtFreeDate, startYM: c.startYM } : null; })(), emergency: { saved: c.saved, months: c.emergencyMonths, target: Math.max(1000, c.essentials * 3) }, disclaimers: ['Projections are estimates from the numbers you entered; they are not guarantees.', 'Virtual savings are tracked allocations, not verified bank balances.', 'Information and modeling only - not licensed financial, tax, legal or investment advice.'] });
    }
    if (p === '/api/x/project' && m === 'POST') { const b = await body(req); const c = xCtx(uid); const n = k => Math.max(-1e6, Number(b[k]) || 0); return json(res, 200, TR.threeScenarios(c, { extraDebt: n('extraDebt'), extraSave: n('extraSave'), incomeDelta: n('incomeDelta'), expenseCut: n('expenseCut') }, c.saveRate, c.ds.approved ? c.ds.extra : 0)); }
    if (p === '/api/x/retirement' && m === 'POST') { const b = await body(req); const map = { salary: 'salary_annual', contribPct: 'k401_pct', matchCapPct: 'match_cap_pct', matchRatePct: 'match_rate_pct', vestedPct: 'vested_pct', balance: 'retirement_balance', returnPct: 'return_pct' }; for (const [k, key] of Object.entries(map)) if (b[k] != null && b[k] !== '' && Number.isFinite(Number(b[k]))) setProfile(uid, key, Number(b[k]), 'verified', 'user entered'); D.audit(db, uid, 'retirement_inputs'); return json(res, 200, xCtx(uid).retirement || { needs: 'Enter your annual salary.' }); }
    if (p === '/api/x/savings-compare' && m === 'POST') { const b = await body(req); const offers = (b.offers || []).slice(0, 6).map(o => ({ name: String(o.name || 'Account'), apy: Number(o.apy) || 0, minBalance: Number(o.minBalance) || 0, monthlyFee: Number(o.monthlyFee) || 0, insured: o.insured, promoEnds: o.promoEnds || null, withdrawalLimit: o.withdrawalLimit || null })); return json(res, 200, { results: TR.compareSavings(offers, Number(b.amount) || 0, Number(b.months) || 12), note: TR.SAVINGS_NOTE }); }
    if (p === '/api/x/learn' && m === 'GET') { const c = xCtx(uid); const qr = db.prepare('SELECT ts,scores,overall FROM quiz_results WHERE user_id=? ORDER BY id').all(uid).map(r => ({ ts: r.ts, scores: JSON.parse(r.scores), overall: r.overall })); const lvl = qr.length ? (qr[qr.length - 1].overall < 50 ? 'beginner' : qr[qr.length - 1].overall < 80 ? 'intermediate' : 'advanced') : 'beginner'; return json(res, 200, { level: lvl, lessons: L.lessons(c, lvl), quiz: L.quizPublic(), history: qr, topics: ['Budgeting', 'Credit', 'Debt', 'Savings', 'Interest', 'Retirement', 'Investing', 'Planning'] }); }
    if (p === '/api/x/quiz' && m === 'POST') { const b = await body(req); const r = L.scoreQuiz(b.answers || {}); if (r.overall == null) return json(res, 400, { error: 'Answer at least one question.' }); const qi = db.prepare('INSERT INTO quiz_results(user_id,ts,scores,overall) VALUES(?,?,?,?)').run(uid, todayStr(), JSON.stringify(r.scores), r.overall); D.audit(db, uid, 'quiz', r.overall); award(uid, 'quiz', Number(qi.lastInsertRowid)); return json(res, 200, r); }
    if (p === '/api/x/challenge' && m === 'POST') {
      const b = await body(req); if (!TR.CHALLENGES[b.key]) return json(res, 400, { error: 'Unknown challenge.' }); const c = xCtx(uid); const ex = db.prepare('SELECT * FROM challenges WHERE user_id=? AND key=?').get(uid, b.key);
      if (b.action === 'start') { const data = { startSavings: E.r2(c.saved + c.goals.reduce((a, g) => a + g.saved, 0)), startDebt: E.r2(c.debts.reduce((a, d) => a + (d.balance || 0), 0)), checkins: 0 }; db.prepare("INSERT INTO challenges(user_id,key,start,target,status,data) VALUES(?,?,?,?, 'active', ?) ON CONFLICT(user_id,key) DO UPDATE SET start=excluded.start,target=excluded.target,status='active',data=excluded.data").run(uid, b.key, c.today, Number(b.target) || null, JSON.stringify(data)); award(uid, 'challenge_start', b.key + ':' + c.today); }
      else if (b.action === 'checkin' && ex) { const d = JSON.parse(ex.data || '{}'); d.checkins = (d.checkins || 0) + 1; db.prepare('UPDATE challenges SET data=? WHERE user_id=? AND key=?').run(JSON.stringify(d), uid, b.key); award(uid, 'checkin', G.isoWeek(c.today)); }
      else if (b.action === 'stop' && ex) db.prepare("UPDATE challenges SET status='stopped' WHERE user_id=? AND key=?").run(uid, b.key);
      return json(res, 200, { ok: true });
    }
    { const gm = p.match(/^\/api\/goals\/(\d+)\/contribute$/); if (gm && m === 'POST') { const b = await body(req); const amt = Number(b.amount); if (!(amt > 0)) return json(res, 400, { error: 'Enter an amount above zero.' }); const g = db.prepare('SELECT saved FROM goals WHERE id=? AND user_id=?').get(gm[1], uid); if (!g) return json(res, 404, { error: 'No such goal.' }); const over = bucketCheck(uid, () => db.prepare('UPDATE goals SET saved=coalesce(saved,0)+? WHERE id=? AND user_id=?').run(amt, gm[1], uid)); if (over) return json(res, 400, over); db.prepare('UPDATE goals SET saved=? WHERE id=? AND user_id=?').run(E.r2((g.saved || 0) + amt), gm[1], uid); D.audit(db, uid, 'goal_contribute', `${gm[1]} +${amt}`);
      const td = todayStr(), nToday = db.prepare('SELECT count(*) n FROM xp_events WHERE user_id=? AND key LIKE ?').get(uid, 'contribute:' + td + ':%').n; if (nToday < 3) award(uid, 'contribute', td + ':' + nToday); return json(res, 200, snapshot(uid)); } }
    if (p === '/api/x/coach' && m === 'POST') { const b = await body(req); return json(res, 200, await P5.ask(uid, b.q)); } // R-04: the old route now uses the one coach
    if (p === '/api/x/briefing' && m === 'GET') {
      const c = xCtx(uid); const w = c.st.week; const txs = db.prepare(`SELECT date,amount,category FROM transactions WHERE user_id=? AND ${SPEND} ORDER BY date`).all(uid); const wk = txs.length ? I.weeklyReview(txs, txs[txs.length - 1].date) : null; const b = c.baseline, now = TR.makeBaseline(c);
      const improved = [], declined = []; if (b) { const dd = b.totalDebt - now.totalDebt; (dd > 0 ? improved : dd < 0 ? declined : []).push(`Total debt ${dd > 0 ? 'down' : 'up'} ${TR.money(dd)} since you started`); const sv = now.savings - b.savings; (sv > 0 ? improved : sv < 0 ? declined : []).push(`Savings ${sv > 0 ? 'up' : 'down'} ${TR.money(sv)}`); }
      if (wk) for (const ch of wk.changes.slice(0, 3)) (ch.change < 0 ? improved : declined).push(`${ch.category} spending ${ch.change < 0 ? 'down' : 'up'} ${TR.money(ch.change)} vs last week`);
      const lesson = L.lessons(c)[0]; const dl = I.deadlines({ bills: c.st.bills, debts: c.st.debts, custom: db.prepare('SELECT * FROM deadlines WHERE user_id=?').all(uid), today: c.today, days: 14 });
      const attention = [...(c.flowShortfall ? [`Your plan is short ${TR.money(c.flowShortfall)}/month`] : []), ...dl.slice(0, 4).map(d => `${d.name} on ${d.date}`)];
      return json(res, 200, { week: wk, improved, declined, learned: lesson ? `${lesson.term}: ${lesson.plain}${lesson.personal ? ' ' + lesson.personal : ''}` : null, opportunities: opportunities(c), needsAttention: attention, nextAction: c.nextMove, note: 'Setbacks are normal. This briefing reports what changed; it never scores you.' });
    }
    if (p === '/api/x/baseline/reset' && m === 'POST') { const old = db.prepare('SELECT * FROM baselines WHERE user_id=?').get(uid); if (old) db.prepare('INSERT INTO baseline_history(user_id,ts,json,reason,replaced) VALUES(?,?,?,?,?)').run(uid, old.ts, old.json, 'you reset it', new Date().toISOString()); db.prepare('DELETE FROM baselines WHERE user_id=?').run(uid); D.audit(db, uid, 'baseline_reset'); return json(res, 200, { ok: true }); }
    if (p === '/api/intel/overview' && m === 'GET') {
      const st = compute(db, uid), ds = debtSetup(uid), today = todayStr(); const P = st.profile; const v = k => P[k]?.value;
      const txs = db.prepare(`SELECT date,description,type,amount,category FROM transactions WHERE user_id=? AND ${NOTX} ORDER BY date`).all(uid);
      const protectedCats = String(v('disc_protected') || '').split(',').map(x => x.trim()).filter(Boolean);
      const cpy = PPY[v('pay_schedule')] || 26; const stability = v('disc_stability') || (st.income.irregular ? 'variable' : 'stable');
      const highApr = st.debts.some(d => (d.apr ?? 0) >= 15); const saved = Number(v('emergency_saved') ?? 0);
      const emergency = I.emergencyIntel({ monthlyEssentials: st.essentials || 0, saved, stability, highAprDebt: highApr, checksPerYear: cpy });
      const avail = Math.max(0, st.flow ? st.flow.remaining : (st.observed ? st.observed.netAvg : 0));
      const goals = I.goalPlan(st.goals.map(g => ({ name: g.name, target: g.target, saved: g.saved, targetDate: g.target_date })), avail, today);
      const outflow = st.flow ? st.flow.fixed + st.flow.flexible : st.observed?.outflowAvg ?? 0;
      const entries = db.prepare('SELECT * FROM income_entries WHERE user_id=?').all(uid), inv = db.prepare('SELECT * FROM invoices WHERE user_id=?').all(uid);
      const streams = I.incomeStreams(entries, inv, { taxRatePct: v('tax_rate_pct') != null && v('tax_rate_pct') !== '' ? Number(v('tax_rate_pct')) : null, targetHourly: Number(v('target_hourly') || 15), today, primaryMonthly: st.income.monthly || 0, emergencyMonths: emergency.monthsCovered || 0 });
      const pv = I.pivots({ incomeMonthly: st.income.monthly, obligationsMonthly: outflow, flexibleMonthly: st.flexAvg, debtMinMonthly: ds.mins, streams: streams.streams, roadmap: st.roadmap, emergencyMonths: emergency.monthsCovered || 0, highAprDebt: highApr });
      const lastDate = txs.length ? txs[txs.length - 1].date : null;
      const snaps = db.prepare('SELECT ts,json FROM snapshots WHERE user_id=? ORDER BY id').all(uid); const cut = new Date(Date.now() - 7 * 864e5).toISOString(); const base = [...snaps].reverse().find(x => x.ts <= cut) || (snaps.length > 1 ? snaps[0] : null);
      const negItems = [...st.bills.map(b => ({ name: b.name, amount: b.amount })), ...st.recurring.map(r => ({ name: r.name, amount: r.avgAmount }))];
      const negs = db.prepare('SELECT * FROM negotiations WHERE user_id=?').all(uid);
      return json(res, 200, { asOf: today, discovery: { employment: v('disc_employment'), stability: v('disc_stability'), struggles: v('disc_struggles'), triggers: v('disc_triggers'), protected: protectedCats, lifestyle: v('disc_lifestyle'), goals: v('disc_goals') }, emergency, goals,
        spending: I.spendingPatterns(txs, protectedCats), weekly: lastDate ? I.weeklyReview(txs, lastDate) : null, progress: I.progress(base ? JSON.parse(base.json) : null, st), pivots: pv, streams,
        deadlines: I.deadlines({ bills: st.bills, debts: st.debts, custom: db.prepare('SELECT * FROM deadlines WHERE user_id=?').all(uid), today, days: 45, entrepreneur: v('is_entrepreneur') === 'true' }),
        negotiation: { candidates: I.negotiables(negItems), results: negs, savings: I.savingsFromNegotiations(negs) }, savingsDiscovery: I.savingsDiscovery(), creditRules: I.CREDIT_RULES,
        investing: { readiness: I.investingReadiness({ emergencyMonths: emergency.monthsCovered || 0, highAprDebt: highApr, positiveCashFlow: avail > 0 }), education: I.EDUCATION } });
    }
    if (p === '/api/intel/scenario' && m === 'POST') {
      const b = await body(req); const st = compute(db, uid), ds = debtSetup(uid); const saved = Number(st.profile.emergency_saved?.value ?? 0); const surplus = st.flow ? st.flow.remaining : st.observed?.netAvg ?? null;
      const r = I.runScenario({ debts: ds.debts, debtBudget: ds.budget, strategy: ds.strategy, startYM: todayStr().slice(0, 7), surplus, efPerMonth: 0, efTarget: Math.max(1000, st.essentials * 3), saved }, { ...b, taxRatePct: b.taxRatePct ?? (st.profile.tax_rate_pct?.value != null ? Number(st.profile.tax_rate_pct.value) : undefined) }); return json(res, r.error ? 400 : 200, r);
    }
    if (p === '/api/intel/letter' && m === 'POST') { const b = await body(req); const r = I.letter(b.type, b.fields || {}); return json(res, r.error ? 400 : 200, r); }
    if (p === '/api/intel/script' && m === 'POST') { const b = await body(req); if (b.topic && b.topic !== 'billing') { const r = I.negotiationCoach(String(b.topic), b); return json(res, r.error ? 400 : 200, r); } return json(res, 200, I.negotiationScript({ provider: b.provider || 'your provider', type: b.type || 'service', currentAmount: b.currentAmount, goal: b.goal })); }
    if (p === '/api/intel/compound' && m === 'POST') { const b = await body(req); return json(res, 200, I.compound(+b.monthly, +b.years, +b.annualPct)); }
    if (p === '/api/integrity' && m === 'GET') return json(res, 200, INT.forUser(db, uid, todayStr()));
    // cross-document reconciliation: pairs between your own accounts, and accounts that appear only in transfer descriptions
    if (p === '/api/reconcile' && m === 'GET') { const txs = db.prepare('SELECT id,account_id,date,amount,description,category,pair_id,xfer,debt_id FROM transactions WHERE user_id=?').all(uid); const accts = accountsOf(uid);
      const pairs = {}; for (const t of txs.filter(t => t.pair_id && ['auto', 'yes'].includes(t.xfer))) (pairs[t.pair_id] ||= []).push(t);
      const own = Object.values(pairs).map(ps => ({ out: ps.find(t => t.amount < 0), in: ps.find(t => t.amount > 0) })).filter(x => x.out && x.in && !x.out.debt_id && !x.in.debt_id && accts.some(a => a.id === x.in.account_id && isCash(a)));
      return json(res, 200, { ownTransfers: own.map(x => ({ date: x.out.date, amount: -x.out.amount, from: x.out.account_id, to: x.in.account_id, out: x.out.description, in: x.in.description, category: x.out.category })), waiting: txs.filter(t => t.xfer === 'maybe').length, mentioned: RC.mentionedAccounts(txs.filter(t => t.xfer !== 'yes'), accts) }); }
    // the financial picture every engine reads (re-engineering Phase 2, RE-16)
    if (p === '/api/picture' && m === 'GET') return json(res, 200, PIC.build(db, uid, todayStr()));
    // the first look (Phase 3, F-36): seven steps from documents to a plan, with priorities ranked from the picture
    if (p === '/api/journey' && m === 'GET') { const pc = PIC.build(db, uid, todayStr()); const docs = db.prepare('SELECT count(*) n FROM documents WHERE user_id=?').get(uid).n; const withRows = db.prepare('SELECT count(DISTINCT doc_id) n FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').get(uid).n;
      let plans = null; try { plans = paydayBuild(uid, 2).plans; } catch (e) { plans = null; } return json(res, 200, JN.steps({ pc, docs, docsWithRows: withRows, plans, docsUnread: (ds0 => ds0.unread + ds0.missing.length)(docStatus(uid)) })); }
    // regular payments the statements show that are not on file: proposed, never added without your confirmation (RE-15)
    if (p === '/api/obligations' && m === 'GET') { const pc = PIC.build(db, uid, todayStr()); return json(res, 200, { state: pc.obligations.state, proposals: pc.obligations.proposals, bills: pc.obligations.bills, debtMinimums: pc.obligations.debtMinimums }); }
    /* F-85: your answer to "Is this payee your bill?" - yes links the payee to the bill; no means it is never matched to it again */
    if (p === '/api/bills/match' && m === 'POST') { const b = await body(req); const bill = db.prepare('SELECT id, name FROM bills WHERE id=? AND user_id=?').get(Number(b.billId), uid); const k = BMATCH.payeeKey(String(b.payee || ''));
      if (!bill) return json(res, 404, { error: 'That bill is no longer on file.' }); if (!k || !['yes', 'no'].includes(b.answer)) return json(res, 400, { error: 'Say yes or no for one payee.' });
      billLink(uid, bill.id, k, b.answer); D.audit(db, uid, 'bill_match', `${bill.id} ${k} ${b.answer}`); const after = PIC.build(db, uid, todayStr()); return json(res, 200, { ok: true, billId: bill.id, payee: k, answer: b.answer, flexibleMonthly: after.spending.flexibleMonthly }); }
    if (p === '/api/obligations/confirm' && m === 'POST') { const b = await body(req); const pc = PIC.build(db, uid, todayStr()); const byKey = Object.fromEntries(pc.obligations.proposals.map(x => [x.key, x])); const done = [];
      for (const it of (b.confirm || [])) { const pr = byKey[it.key]; if (!pr) continue; const amt = it.amount != null ? Number(it.amount) : pr.amount; const dd = it.dueDay != null ? Number(it.dueDay) : pr.dueDay; const nm = String(it.name || pr.name).trim().slice(0, 60) || pr.name;
        if (!(amt > 0) || !(dd >= 1 && dd <= 31)) return json(res, 400, { error: `Check the amount and due day for ${pr.name}.` });
        if ((it.kind || pr.kind) === 'loan') { const r0 = db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,prov_balance,prov_apr,paid_from_account_id) VALUES(?,?,NULL,NULL,?,?,'missing','missing',?)").run(uid, nm, amt, dd, pr.paidFrom); done.push({ key: pr.key, debtId: Number(r0.lastInsertRowid) }); }
        else { const fq = ['monthly', 'quarterly', 'semiannual', 'yearly'].includes(it.frequency) ? it.frequency : (pr.frequency || 'monthly'); const dm = fq === 'monthly' ? null : (it.dueMonth != null ? Number(it.dueMonth) : pr.dueMonth || null); if (fq !== 'monthly' && !(dm >= 1 && dm <= 12)) return json(res, 400, { error: `Choose the month ${pr.name} is next due.` });
        const r0 = db.prepare("INSERT INTO bills(user_id,name,amount,due_day,prov,frequency,due_month,paid_from_account_id) VALUES(?,?,?,?,'verified',?,?,?)").run(uid, nm, amt, dd, fq, dm, pr.paidFrom); done.push({ key: pr.key, billId: Number(r0.lastInsertRowid) }); billLink(uid, Number(r0.lastInsertRowid), pr.key, 'yes'); }
        D.audit(db, uid, 'obligation_confirmed', `${pr.key} ${amt}`); }
      const dis = new Set(String((db.prepare("SELECT value FROM profile WHERE user_id=? AND key='obligations_dismissed'").get(uid) || {}).value || '').split('|').filter(Boolean)); for (const k of (b.dismiss || [])) if (byKey[k]) { dis.add(k); D.audit(db, uid, 'obligation_dismissed', k); }
      if ((b.dismiss || []).length) setProfile(uid, 'obligations_dismissed', [...dis].join('|'), 'verified', 'you said these are not regular obligations');
      const after = PIC.build(db, uid, todayStr()); return json(res, 200, { ok: true, done, state: after.obligations.state, proposals: after.obligations.proposals.length }); }
    if (p === '/api/reconcile/mentioned' && m === 'POST') { const b = await body(req); const txs = db.prepare('SELECT id,account_id,date,amount,description,category,pair_id,xfer,debt_id FROM transactions WHERE user_id=?').all(uid);
      const g = RC.mentionedAccounts(txs.filter(t => t.xfer !== 'yes'), accountsOf(uid)).find(x => x.key === b.key); if (!g) return json(res, 404, { error: 'That account is no longer only mentioned in transfers.' });
      if (b.confirm !== true) return json(res, 400, { error: 'Confirm that this account is yours.' });
      const nm = String(b.name || g.suggestedName).trim().slice(0, 40) || g.suggestedName; const r0 = db.prepare("INSERT INTO accounts(user_id,name,type,last4,balance_prov,active,created,identity_set) VALUES(?,?,?,?,'missing',1,?,'you')").run(uid, nm, g.type, g.last4, todayStr());
      const st = db.prepare("UPDATE transactions SET xfer='yes' WHERE id=? AND user_id=? AND pair_id IS NULL"); for (const t of g.rows) st.run(t.id, uid); D.audit(db, uid, 'mentioned_account_added', `${r0.lastInsertRowid} ${g.type} ${g.rows.length} rows`);
      return json(res, 200, { ok: true, accountId: Number(r0.lastInsertRowid), name: nm, rows: g.rows.length }); }
    // ---------------- profile repair and guided re-import (re-engineering Phase 0, decision D2) ----------------
    if (p === '/api/repair/scan' && m === 'GET') return json(res, 200, { ...RP.scan(uid, a.dek), log: RP.log(uid) });
    if (p === '/api/repair/apply' && m === 'POST') { const b = await body(req); const r = RP.apply(uid, a.dek, b); return json(res, r.status, r); }
    if (p === '/api/repair/reimport' && m === 'GET') return json(res, 200, RP.reimportPlan(uid));
    if (p === '/api/repair/reimport' && m === 'POST') { const b = await body(req);
      const r = RP.reimport(uid, b, d => { if (!/text|csv/.test(d.mime || 'text/plain')) return { status: 'add the file again', note: 'Stored as the original file; add it again from Add statements so it is read with the corrected import.' };
        let text = null; try { const row = db.prepare('SELECT iv, tag, data FROM documents WHERE id=?').get(d.id); text = row && row.data ? D.decrypt(a.dek, row).toString('utf8') : null; } catch { text = null; } if (!text) return { status: 'not available', note: 'The stored copy was deleted or cannot be read.' };
        const out = ingestText(uid, d.id, text, { name: d.name }); return out.needsAccount ? { status: 'needs your answer', note: (out.question && out.question.why) || out.roleClash || 'Which account is this from?', question: out.question || null } : out.found ? { status: 'read', found: out.found, added: out.added, accountId: out.accountId, reconciles: out.reconciles } : { status: 'not recognized', note: 'No transactions were recognized; nothing was guessed.' }; });
      return json(res, r.status, r); }
    { const um = p.match(/^\/api\/repair\/undo\/(\d+)$/); if (um && m === 'POST') { const r = RP.undo(uid, um[1]); return json(res, r.status, r); } }
    if (p === '/api/debt/plan' && m === 'GET') {
      const q = Object.fromEntries(url.searchParams); const ds = debtSetup(uid, q.extra, q.strategy); const today = todayStr(); const start = today.slice(0, 7);
      const cmp = DB.compareAll(ds.debts, ds.budget, { startYM: start }); const slim = {}; for (const [k, r] of Object.entries(cmp.results)) { const { schedule, ...rest } = r; slim[k] = rest; }
      const chosen = cmp.results[ds.strategy];
      // integrity (re-engineering Phase 0): no payoff date from debts whose balances are unknown or records that contradict themselves
      const ig = INT.forUser(db, uid, today); const held = ig.issues.filter(i => i.suspends.includes('projections')); if (held.length) for (const k of Object.keys(slim)) slim[k] = { ...slim[k], debtFreeDate: null, held: true };
      const issues = [...held.map(i => ({ question: i.text, code: i.code })), ...DB.validateDebts(ds.debts).questions];
      return json(res, 200, { integrity: { level: ig.level, held: held.map(i => i.code) }, budget: ds.budget, minimums: ds.mins, extra: ds.extra, strategy: ds.strategy, approved: ds.approved, issues, results: slim, cheapest: cmp.cheapest, sustainable: cmp.sustainable, extraCostVsCheapest: cmp.extraCostVsCheapest, explanation: cmp.explanation, schedule: chosen?.schedule || [], released: chosen?.released || [],
        scenarios: DB.scenarios(ds.debts, ds.mins, ds.strategy, [0, 25, 50, 100, 200, ...(q.custom ? [Number(q.custom)] : [])], { startYM: start }), promoAlerts: DB.promoAlerts(ds.debts, today), utilization: DB.utilizationOpportunities(ds.debts), assumptions: DB.simulate(ds.debts, ds.budget, ds.strategy, { startYM: start }).assumptions, neverInitiatesPayments: true });
    }
    if (p === '/api/debt/approve' && m === 'POST') {
      const b = await body(req); if (!DB.STRATS.includes(b.strategy) || !(Number(b.extra) >= 0)) return json(res, 400, { error: 'Pick a strategy and an extra amount of 0 or more.' });
      setProfile(uid, 'debt_strategy', b.strategy, 'verified', 'user approved'); setProfile(uid, 'debt_extra', Number(b.extra), 'verified', 'user approved'); D.audit(db, uid, 'debt_plan_approved', `${b.strategy} +$${b.extra}`); award(uid, 'strategy'); return json(res, 200, { approved: true });
    }
    if (p === '/api/debt/balance-transfer' && m === 'POST') { const b = await body(req); const need = [['balance', 'the balance'], ['currentApr', 'your current APR'], ['monthlyPayment', 'what you can pay each month'], ['feePct', 'the transfer fee %'], ['promoApr', 'the promotional APR'], ['promoMonths', 'how many months the promotion lasts'], ['apr', 'the APR after the promotion ends (it is in the offer\'s terms)']].filter(([k]) => b[k] == null || b[k] === '' || !Number.isFinite(Number(b[k])));
      if (need.length) return json(res, 400, { error: 'I need ' + need.map(x => x[1]).join(', ') + ' to compare - I will not guess these.', missing: need.map(x => x[0]) });
      return json(res, 200, DB.balanceTransfer({ balance: +b.balance, currentApr: +b.currentApr, monthlyPayment: +b.monthlyPayment, feePct: +b.feePct, promoApr: +b.promoApr, promoMonths: +b.promoMonths, apr: +b.apr })); }
    if (p === '/api/payday' && m === 'GET') return json(res, 200, paydayBuild(uid));
    if (p === '/api/payday/start' && m === 'POST') { // Payday Mode: enter the real paycheck, get the plan
      const b = await body(req); const amt = Number(b.actual); if (!(amt >= 0)) return json(res, 400, { error: 'Enter your actual paycheck amount.' });
      let g = paydayBuild(uid); if (!g.plans.length) return json(res, 400, { error: 'Finish setup first: ' + g.missing.join(' ') });
      const date = b.date || (g.plans.find(pl => !pl.actual && pl.payDate >= PD.addDays(g.today, -7)) || g.plans[0]).payDate;
      db.prepare('INSERT INTO paychecks(user_id,pay_date,actual) VALUES(?,?,?) ON CONFLICT(user_id,pay_date) DO UPDATE SET actual=excluded.actual').run(uid, date, amt);
      D.audit(db, uid, 'payday_start', `${date} $${amt}`); award(uid, 'payday_start', date); g = paydayBuild(uid);
      return json(res, 200, { date, plan: g.plans.find(pl => pl.payDate === date), warnings: g.warnings });
    }
    if (p === '/api/payday/approve' && m === 'POST') { // approve this paycheck's plan: a new version; the previous one is superseded
      const b = await body(req); const g = paydayBuild(uid); const pl = g.plans.find(x => x.payDate === b.date); if (!pl) return json(res, 404, { error: 'No such paycheck.' });
      db.exec('BEGIN'); try {
        const prev = db.prepare("SELECT * FROM plan_versions WHERE user_id=? AND pay_date=? AND status='approved'").get(uid, pl.payDate);
        if (prev) { db.prepare("UPDATE plan_versions SET status='superseded' WHERE id=?").run(prev.id); db.prepare("UPDATE plan_actions SET status='superseded', updated=? WHERE version_id=? AND status='approved'").run(new Date().toISOString(), prev.id); }
        const ver = (prev ? prev.version : Number(db.prepare('SELECT coalesce(max(version),0) n FROM plan_versions WHERE user_id=? AND pay_date=?').get(uid, pl.payDate).n)) + 1;
        const vid = Number(db.prepare("INSERT INTO plan_versions(user_id,pay_date,version,status,income,lines,created) VALUES(?,?,?,'approved',?,?,?)").run(uid, pl.payDate, ver, pl.income, JSON.stringify(pl.lines), new Date().toISOString()).lastInsertRowid);
        for (const l of pl.lines.filter(x => x.amount > 0 && PAYABLE.includes(x.kind))) {
          // carry over what was already paid on the same item in the superseded version
          const old = prev ? db.prepare('SELECT * FROM plan_actions WHERE version_id=? AND line_key=?').get(prev.id, l.key) : null;
          const st0 = old && old.paid_amount > 0 ? (old.paid_amount + 0.005 >= l.amount ? 'paid' : 'partial') : 'approved';
          db.prepare('INSERT INTO plan_actions(user_id,version_id,pay_date,line_key,kind,name,amount,due,status,paid_amount,txn_id,origin_id,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, vid, pl.payDate, l.key, l.kind, l.name, l.amount, l.due || null, st0, old ? old.paid_amount : 0, old ? old.txn_id : null, l.origin || null, new Date().toISOString());
          if (old && old.txn_id) db.prepare('UPDATE plan_actions SET txn_id=NULL WHERE id=?').run(old.id);
        }
        db.exec('COMMIT'); D.audit(db, uid, 'plan_approved', `${pl.payDate} v${ver}`);
        matchActions(uid); return json(res, 200, { version: ver, plan: paydayBuild(uid).plans.find(x => x.payDate === pl.payDate) });
      } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
    }
    if (p === '/api/payday/action' && m === 'POST') { // mark an item paid, partly paid or missed (you say what happened; the app never moves money)
      const b = await body(req); const x = db.prepare('SELECT * FROM plan_actions WHERE id=? AND user_id=?').get(Number(b.id), uid); if (!x) return json(res, 404, { error: 'Not found.' });
      if (x.status === 'superseded') return json(res, 400, { error: 'That plan was replaced by a newer approved version. Mark the item there.' });
      if (b.status === 'missed') { db.prepare("UPDATE plan_actions SET status='missed', note='you marked it missed', updated=? WHERE id=?").run(new Date().toISOString(), x.id); D.audit(db, uid, 'plan_action', `${x.id} missed`); return json(res, 200, { status: 'missed' }); }
      const amt = b.status === 'paid' && (b.amount == null || b.amount === '') ? E.r2(x.amount - (x.paid_amount || 0)) : Number(b.amount);
      if (!(amt > 0) || !Number.isFinite(amt)) return json(res, 400, { error: 'Enter how much you paid.' }); if (amt > x.amount - (x.paid_amount || 0) + 0.005) return json(res, 400, { error: `That is more than the ${TR.money(x.amount - (x.paid_amount || 0))} left on this item.` });
      const r2 = payAction(uid, x, amt, null); D.audit(db, uid, 'plan_action', `${x.id} ${r2.status} ${amt}`);
      // a debt payment you mark lowers that debt once (interest by its own method), exactly like confirming it on Payday
      if (['min', 'extra_debt', 'arrears'].includes(x.kind)) { const dn = x.kind === 'arrears' ? x.name.replace(/^Past due: /, '').replace(/ minimum.*$/, '').replace(/ \(was due .*\)$/, '') : x.name.replace(/ minimum.*$/, '').replace(/^Extra toward /, '').replace(/ \(.*\)$/, ''); const d = db.prepare('SELECT * FROM debts WHERE user_id=? AND name=?').get(uid, dn);
        if (d && d.balance != null) { const ac = DB.accruedInterest({ balance: d.balance, apr: d.apr, method: d.interest_method, from: d.balance_date, to: todayStr() }); const nb = Math.max(0, E.r2(d.balance + ac.interest - amt)); db.prepare("UPDATE debts SET balance=?, prov_balance='estimated', balance_date=?, interest_incomplete=? WHERE id=?").run(nb, todayStr(), !d.interest_method && d.apr ? 1 : (d.interest_incomplete || 0), d.id); db.prepare('UPDATE plan_actions SET applied=coalesce(applied,0)+? WHERE id=?').run(amt, x.id); return json(res, 200, { ...r2, debt: { name: d.name, from: d.balance, to: nb, note: ac.note } }); } }
      return json(res, 200, r2);
    }
    if (p === '/api/payday/adjust' && m === 'POST') {
      const b = await body(req); const g = paydayBuild(uid); const base = g.plans.find(pl => pl.payDate === b.date); if (!base) return json(res, 404, { error: 'No such paycheck.' });
      const prev = db.prepare('SELECT overrides FROM paychecks WHERE user_id=? AND pay_date=?').get(uid, b.date); const merged = { ...(prev?.overrides ? JSON.parse(prev.overrides) : {}), ...(b.overrides || {}) };
      const r = PD.applyOverrides(base, merged, { emergencyGap: g.emergencyGap }); if (!r.ok) return json(res, 400, r);
      db.prepare('INSERT INTO paychecks(user_id,pay_date,overrides) VALUES(?,?,?) ON CONFLICT(user_id,pay_date) DO UPDATE SET overrides=excluded.overrides').run(uid, b.date, JSON.stringify(merged));
      D.audit(db, uid, 'payday_adjust', b.date); return json(res, 200, { plan: { ...r.plan, actions: PD.actionList(r.plan) }, impact: r.impact });
    }
    if (p === '/api/payday/confirm' && m === 'POST') {
      const b = await body(req); const g = paydayBuild(uid); const pl = g.plans.find(x => x.payDate === b.date); if (!pl) return json(res, 404, { error: 'No such paycheck.' });
      const conf = {}; for (const [k, v2] of Object.entries(b.confirmed || {})) if (v2 !== '' && v2 != null && !Number.isNaN(Number(v2))) conf[k] = Number(v2);
      const prevRow = db.prepare('SELECT confirmed FROM paychecks WHERE user_id=? AND pay_date=?').get(uid, b.date);
      db.prepare('INSERT INTO paychecks(user_id,pay_date,confirmed) VALUES(?,?,?) ON CONFLICT(user_id,pay_date) DO UPDATE SET confirmed=excluded.confirmed').run(uid, b.date, JSON.stringify(conf));
      const cmp = PD.comparePlanActual(pl, conf); const ppy = { weekly: 52, biweekly: 26, 'semi-monthly': 24, monthly: 12 }[(compute(db, uid).profile.pay_schedule || {}).value]; const learned = [];
      if (ppy) for (const l of pl.lines.filter(x => x.kind === 'essential' && conf[x.key] != null)) { const name = l.name; const cur = (g.essentialsUsed.find(e => e.name === name) || {}).monthly; if (cur != null) { const nv = PD.learnEstimate(cur, l.amount, conf[l.key], ppy); setProfile(uid, 'learn_' + name, nv, 'estimated', 'learned from payday ' + b.date); learned.push({ name, from: cur, to: nv }); } }
      // Record debt payments: reduce balances by the change in what you confirmed paid (never double-applies).
      const appliedBefore = (prevRow && prevRow.confirmed && JSON.parse(prevRow.confirmed)._applied) || {}; const paidBy = {};
      for (const l of pl.lines) if (l.debt && conf[l.key] != null) paidBy[l.debt] = E.r2((paidBy[l.debt] || 0) + conf[l.key]);
      const applied = { ...appliedBefore }, balanceUpdates = [];
      for (const [name, amt] of Object.entries(paidBy)) { const delta = E.r2(amt - (appliedBefore[name] || 0)); if (delta === 0) continue; const d = db.prepare('SELECT id,balance,apr,balance_date,interest_method,interest_incomplete FROM debts WHERE user_id=? AND name=?').get(uid, name); if (!d || d.balance == null) continue;
        const ac = DB.accruedInterest({ balance: d.balance, apr: d.apr, method: d.interest_method, from: d.balance_date, to: todayStr() }); const interest = delta > 0 ? ac.interest : 0;
        const nb = Math.max(0, E.r2(d.balance + interest - delta)); db.prepare("UPDATE debts SET balance=?, prov_balance='estimated', balance_date=?, interest_incomplete=? WHERE id=? AND user_id=?").run(nb, todayStr(), delta > 0 && !d.interest_method && d.apr ? 1 : (d.interest_incomplete || 0), d.id, uid); applied[name] = amt;
        balanceUpdates.push({ name, from: d.balance, interest, paid: delta, to: nb, method: ac.method, note: `Estimate: ${ac.note} Your $${delta.toFixed(2)} payment was subtracted. Enter the balance from your next statement or a payoff quote when you have it.` }); }
      db.prepare('UPDATE paychecks SET confirmed=? WHERE user_id=? AND pay_date=?').run(JSON.stringify({ ...conf, _applied: applied }), uid, b.date);
      D.audit(db, uid, 'payday_confirm', b.date); award(uid, 'payday_confirm', b.date); return json(res, 200, { comparison: cmp, learned, balanceUpdates });
    }
    if (p === '/api/audit' && m === 'GET') return json(res, 200, db.prepare('SELECT ts,action,detail FROM audit WHERE user_id=? ORDER BY id DESC LIMIT 200').all(uid));
    if (p === '/api/snapshots' && m === 'GET') return json(res, 200, db.prepare('SELECT id,ts FROM snapshots WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid));
    if (p === '/api/export' && m === 'GET') {
      const u = userRow(uid); const out = { vault: 'export-v3', version: EXPORT_VERSION, exported: new Date().toISOString(), me: { name: u.display_name, avatar: avatarOf(u) }, profile: compute(db, uid).profile };
      for (const t of EXPORT_TABLES) out[t] = db.prepare(`SELECT * FROM ${t} WHERE user_id=?`).all(uid); out.profile_rows = db.prepare('SELECT * FROM profile WHERE user_id=?').all(uid);
      out.profile = out.profile_rows.filter(r => !/_secret$/.test(r.key)); delete out.profile_rows;
      D.audit(db, uid, 'export'); return json(res, 200, out);
    }
    /* PD-03 change password; PD-07 deleting needs the password; PD-04 auto-lock setting (Off, 5, 10, 15 or 30 minutes; 10 unless chosen) */
    if (p === '/api/password' && m === 'POST') {
      const b = await body(req); const cur = String(b.current || ''), nxt = String(b.next || ''); const fk = 'pw:' + uid, f = fails.get(fk) || { n: 0, until: 0 };
      if (f.until > Date.now()) return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
      if (nxt.length < 10) return json(res, 400, { error: 'The new password needs 10 or more characters.', field: 'next' });
      if (nxt === cur) return json(res, 400, { error: 'The new password must be different from the current one.', field: 'next' });
      const u = db.prepare('SELECT * FROM users WHERE id=?').get(uid); let k = null; try { k = D.rewrapUserKeys(u, cur, nxt); } catch { k = null; }
      if (!k) { f.n++; if (f.n >= 5) { f.until = Date.now() + 3e5; f.n = 0; } fails.set(fk, f); D.audit(db, uid, 'password_change_failed'); return json(res, 403, { error: 'The current password is not right. Nothing was changed.', field: 'current' }); }
      fails.delete(fk); db.prepare('UPDATE users SET salt=?, pw_hash=?, dek_iv=?, dek_tag=?, dek_enc=? WHERE id=?').run(k.salt, k.pw_hash, k.dek_iv, k.dek_tag, k.dek_enc, uid); D.audit(db, uid, 'password_changed');
      return json(res, 200, { ok: true });
    }
    if (p === '/api/security' && m === 'GET') return json(res, 200, { autolockMinutes: getJ(uid, 'autolock_minutes', 10), choices: [0, 5, 10, 15, 30] });
    if (p === '/api/security' && m === 'PUT') { const b = await body(req); const v = Number(b.autolockMinutes); if (![0, 5, 10, 15, 30].includes(v)) return json(res, 400, { error: 'Choose Off, 5, 10, 15 or 30 minutes.' }); putJ(uid, 'autolock_minutes', v, 'security settings'); return json(res, 200, { autolockMinutes: v }); }
    if (p === '/api/account' && m === 'DELETE') {
      { const b = await body(req); const fk = 'del:' + uid, f = fails.get(fk) || { n: 0, until: 0 }; if (f.until > Date.now()) return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
        const u = db.prepare('SELECT * FROM users WHERE id=?').get(uid); let ok = false; try { ok = !!(u && b.password && D.unlock(u, String(b.password))); } catch { ok = false; }
        if (!ok) { f.n++; if (f.n >= 5) { f.until = Date.now() + 3e5; f.n = 0; } fails.set(fk, f); return json(res, 403, { error: b.password ? 'Wrong password. Nothing was deleted.' : 'Enter your password to delete this Vault. Nothing was deleted.', field: 'password' }); } }
      for (const t of [...USER_TABLES, 'documents', 'snapshots']) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(uid);
      db.prepare('DELETE FROM audit WHERE user_id=?').run(uid); db.prepare('DELETE FROM users WHERE id=?').run(uid);
      for (const [k, s] of sessions) if (s.uid === uid) sessions.delete(k); return json(res, 200, { deleted: true });
    }
    if (p === '/api/council' && m === 'POST') {
      const key = aiKey(uid); if (!key) { const bq = await body(req); const det = await P5.ask(uid, bq.question || 'how am I doing', { perspectives: true }); return json(res, 200, { configured: false, deterministic: det, message: AI_ENABLED ? 'The AI Advisor needs an Anthropic API key. Add yours under More > Privacy & data > AI key. Everything else works without it.' : 'The AI Advisor is switched off for now. It will come back once every answer it gives is checked against your own numbers. The coach and all calculators work without it.' }); }
      const b = await body(req); const st = compute(db, uid);
      const facts = JSON.stringify({ income: st.income.monthly, flow: st.flow, essentials: st.essentials, emergency: st.emergency, payoff: st.payoff, roadmap: st.roadmap, missing: st.missingPrompts, debts: st.debts.map(d => ({ n: d.name, bal: d.balance, apr: d.apr })) });
      const r = await askClaude(key, 'You are the reasoning layer of Vault, a personal finance tool. Use ONLY the numbers in FACTS; never compute or invent figures. Present tradeoffs, not commands. Say what is missing. You are not a licensed advisor.', `FACTS: ${facts}\n\nQUESTION: ${String(b.question || '').slice(0, 1000)}`);
      D.audit(db, uid, 'council'); return json(res, 200, { configured: true, answer: r.text || r.error });
    }
    // ---------------- accounts ----------------
    if (p === '/api/accounts' && m === 'GET') {
      D.ensureDefaultAccount(db, uid); const debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid); const stmts = db.prepare('SELECT * FROM statements WHERE user_id=? ORDER BY period_end').all(uid);
      const list = AC.balances(accountsOf(uid), stmts, debts); const txs = db.prepare('SELECT id,account_id,date,amount,description,pair_id,xfer FROM transactions WHERE user_id=?').all(uid);
      const merges = db.prepare('SELECT id, from_account, created FROM merges WHERE user_id=? AND undone IS NULL ORDER BY id DESC LIMIT 5').all(uid).map(x => ({ id: x.id, from: JSON.parse(x.from_account).name, created: x.created }));
      return json(res, 200, { merges, accounts: list.map(a => ({ ...a, cash: isCash(a), statements: stmts.filter(s2 => s2.account_id === a.id).map(s2 => ({ start: s2.period_start, end: s2.period_end, opening: s2.opening, closing: s2.closing, reconciles: s2.reconciles, format: s2.format })) })), moved: XF.movedSummary(txs, list), types: AC.TYPES, debts: debts.map(d => ({ id: d.id, name: d.name })) });
    }
    if (p === '/api/accounts' && m === 'POST') {
      const b = await body(req); const nm = String(b.name || '').trim().slice(0, 40); if (!nm) return json(res, 400, { error: 'Give the account a name.' }); const ty = AC.TYPES.includes(b.type) ? b.type : 'checking'; const l4 = /^\d{4}$/.test(String(b.last4 || '')) ? String(b.last4) : null;
      const r = db.prepare("INSERT INTO accounts(user_id,name,type,institution,last4,debt_id,balance_prov,active,created,identity_set) VALUES(?,?,?,?,?,?,?,1,?,'you')").run(uid, nm, ty, String(b.institution || '').slice(0, 40) || null, l4, b.debt_id ? Number(b.debt_id) : null, 'missing', new Date().toISOString());
      D.audit(db, uid, 'account_add', nm); return json(res, 200, { id: Number(r.lastInsertRowid) });
    }
    { const am = p.match(/^\/api\/accounts\/(\d+)$/); if (am && m === 'PUT') {
      const a0 = ownAccount(uid, am[1]); if (!a0) return json(res, 404, { error: 'No such account.' }); const b = await body(req);
      if (b.name != null) { const nm = String(b.name).trim().slice(0, 40); if (!nm) return json(res, 400, { error: 'Name cannot be empty.' }); db.prepare('UPDATE accounts SET name=? WHERE id=?').run(nm, a0.id); }
      // the person shaping an account (type, bank, last four, or a new name) makes its identity theirs: no document changes it afterwards
      if ((b.type != null && AC.TYPES.includes(b.type)) || b.institution != null || b.last4 !== undefined || (b.name != null && String(b.name).trim() !== a0.name)) db.prepare("UPDATE accounts SET identity_set='you' WHERE id=?").run(a0.id);
      if (b.type != null && AC.TYPES.includes(b.type)) db.prepare('UPDATE accounts SET type=? WHERE id=?').run(b.type, a0.id);
      if (b.institution != null) db.prepare('UPDATE accounts SET institution=? WHERE id=?').run(String(b.institution).slice(0, 40) || null, a0.id);
      if (b.last4 !== undefined) { if (b.last4 && !/^\d{4}$/.test(String(b.last4))) return json(res, 400, { error: 'Only the last 4 digits, please.' }); db.prepare('UPDATE accounts SET last4=? WHERE id=?').run(b.last4 ? String(b.last4) : null, a0.id); }
      if (b.balance != null && b.balance !== '') { if (!Number.isFinite(Number(b.balance))) return json(res, 400, { error: 'Enter a number.' }); db.prepare("UPDATE accounts SET current_balance=?, balance_prov='verified', balance_date=?, balance_at=?, balance_includes_pay=NULL WHERE id=?").run(E.r2(Number(b.balance)), todayStr(), new Date().toISOString(), a0.id); }
      if (b.includesPay !== undefined) { if (![null, 'yes', 'no'].includes(b.includesPay)) return json(res, 400, { error: 'includesPay must be yes, no or null.' }); db.prepare('UPDATE accounts SET balance_includes_pay=? WHERE id=?').run(b.includesPay, a0.id); }
      if (b.debt_id !== undefined) db.prepare('UPDATE accounts SET debt_id=? WHERE id=?').run(b.debt_id ? Number(b.debt_id) : null, a0.id);
      if (b.active != null) db.prepare('UPDATE accounts SET active=? WHERE id=?').run(b.active ? 1 : 0, a0.id);
      if (b.alias_of !== undefined) { const par = b.alias_of ? ownAccount(uid, b.alias_of) : null; if (b.alias_of && (!par || par.id === a0.id || par.alias_of)) return json(res, 400, { error: 'Pick the account this card belongs to.' }); db.prepare('UPDATE accounts SET alias_of=? WHERE id=?').run(par ? par.id : null, a0.id); if (par) { db.prepare('UPDATE OR IGNORE transactions SET account_id=? WHERE user_id=? AND account_id=?').run(par.id, uid, a0.id); } }
      D.audit(db, uid, 'account_edit', a0.id); return json(res, 200, { ok: true });
    } }
    if (p === '/api/accounts/merge' && m === 'POST') { // move everything from one account into another, then remove the empty one
      const b = await body(req); const from = ownAccount(uid, b.from), to = ownAccount(uid, b.to); if (!from || !to || from.id === to.id) return json(res, 400, { error: 'Pick two different accounts.' });
      // Merging means "these two are really the same account", so a row that is identical in both is one transaction counted twice.
      // Say how many first: merging two genuinely different accounts would wrongly combine real identical purchases.
      const same = db.prepare('SELECT count(*) n FROM transactions f WHERE f.user_id=? AND f.account_id=? AND EXISTS (SELECT 1 FROM transactions t WHERE t.user_id=f.user_id AND t.account_id=? AND t.date=f.date AND t.description=f.description AND t.amount=f.amount AND t.type=f.type AND t.seq=f.seq)').get(uid, from.id, to.id).n;
      const total = db.prepare('SELECT count(*) n FROM transactions WHERE user_id=? AND account_id=?').get(uid, from.id).n;
      if (b.preview) return json(res, 200, { moving: total - same, identical: same });
      // Every row is kept (identical ones get the next sequence number, so two real $20 purchases stay two). Duplicates are removed
      // only when you ask (dedupe: true) - and everything the merge changes is logged so it can be undone.
      db.exec('BEGIN'); try {
        const log = { rows: [], removed: [], statements: [], links: [], profile: [], pairs: [] };
        const rows = db.prepare('SELECT * FROM transactions WHERE user_id=? AND account_id=? ORDER BY id').all(uid, from.id); let dupes = 0;
        for (const t of rows) {
          const clash = db.prepare('SELECT 1 FROM transactions WHERE user_id=? AND account_id=? AND date=? AND description=? AND amount=? AND type=? AND seq=?').get(uid, to.id, t.date, t.description, t.amount, t.type, t.seq);
          if (clash && b.dedupe) { log.removed.push(t); db.prepare('DELETE FROM transactions WHERE id=?').run(t.id); dupes++; continue; }
          const seq = clash ? Number(db.prepare('SELECT max(seq) n FROM transactions WHERE user_id=? AND account_id=? AND date=? AND description=? AND amount=? AND type=?').get(uid, to.id, t.date, t.description, t.amount, t.type).n) + 1 : t.seq;
          log.rows.push({ id: t.id, seq: t.seq }); db.prepare('UPDATE transactions SET account_id=?, seq=? WHERE id=?').run(to.id, seq, t.id);
        }
        const broken = db.prepare('SELECT id, pair_id, xfer FROM transactions WHERE user_id=? AND pair_id IN (SELECT pair_id FROM transactions WHERE user_id=? AND pair_id IS NOT NULL GROUP BY pair_id HAVING count(DISTINCT account_id) < 2)').all(uid, uid);
        log.pairs = broken; for (const x of broken) db.prepare('UPDATE transactions SET pair_id=NULL, xfer=NULL WHERE id=?').run(x.id);
        log.statements = db.prepare('SELECT id FROM statements WHERE user_id=? AND account_id=?').all(uid, from.id).map(r => r.id); db.prepare('UPDATE statements SET account_id=? WHERE user_id=? AND account_id=?').run(to.id, uid, from.id);
        for (const t of ['bills', 'debts', 'sub_reviews']) { for (const r of db.prepare(`SELECT ${t === 'sub_reviews' ? 'key AS id' : 'id'} FROM ${t} WHERE user_id=? AND paid_from_account_id=?`).all(uid, from.id)) log.links.push({ t, id: r.id }); db.prepare(`UPDATE ${t} SET paid_from_account_id=? WHERE user_id=? AND paid_from_account_id=?`).run(to.id, uid, from.id); }
        for (const k of ['deposit_account_id', 'spending_account_id']) if (db.prepare('SELECT 1 FROM profile WHERE user_id=? AND key=? AND value=?').get(uid, k, String(from.id))) { log.profile.push(k); db.prepare('UPDATE profile SET value=? WHERE user_id=? AND key=?').run(String(to.id), uid, k); }
        db.prepare('DELETE FROM accounts WHERE id=? AND user_id=?').run(from.id, uid);
        const mid = Number(db.prepare('INSERT INTO merges(user_id,from_account,to_id,log,created) VALUES(?,?,?,?,?)').run(uid, JSON.stringify(from), to.id, JSON.stringify(log), new Date().toISOString()).lastInsertRowid);
        db.exec('COMMIT'); D.audit(db, uid, 'account_merge', `${from.id} -> ${to.id} (merge ${mid})`);
        return json(res, 200, { mergeId: mid, moved: log.rows.length, removedDuplicates: dupes, state: snapshot(uid) });
      } catch (e) { try { db.exec('ROLLBACK'); } catch {} return json(res, 500, { error: 'The merge did not happen (nothing was changed).' }); }
    }
    if (p === '/api/accounts/merges' && m === 'GET') return json(res, 200, db.prepare('SELECT id, from_account, to_id, created, undone FROM merges WHERE user_id=? ORDER BY id DESC LIMIT 20').all(uid).map(x => ({ id: x.id, from: JSON.parse(x.from_account).name, toId: x.to_id, created: x.created, undone: x.undone })));
    if (p === '/api/accounts/merge/undo' && m === 'POST') { // put everything back exactly as it was
      const b = await body(req); const mg = db.prepare('SELECT * FROM merges WHERE id=? AND user_id=?').get(Number(b.id), uid); if (!mg) return json(res, 404, { error: 'Not found.' }); if (mg.undone) return json(res, 400, { error: 'That merge was already undone.' });
      const from = JSON.parse(mg.from_account), log = JSON.parse(mg.log);
      db.exec('BEGIN'); try {
        const cols = Object.keys(from).filter(c => c !== 'txCount' && c !== 'id'); const nid = Number(db.prepare(`INSERT INTO accounts(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).run(...cols.map(c => from[c])).lastInsertRowid);
        for (const r of log.rows) db.prepare('UPDATE transactions SET account_id=?, seq=? WHERE id=? AND user_id=?').run(nid, r.seq, r.id, uid);
        for (const t of log.removed) { const c2 = Object.keys(t).filter(c => c !== 'account_id'); db.prepare(`INSERT INTO transactions(${c2.join(',')},account_id) VALUES(${c2.map(() => '?').join(',')},?)`).run(...c2.map(c => t[c]), nid); }
        for (const x of log.pairs) db.prepare('UPDATE transactions SET pair_id=?, xfer=? WHERE id=? AND user_id=?').run(x.pair_id, x.xfer, x.id, uid);
        for (const id of log.statements) db.prepare('UPDATE statements SET account_id=? WHERE id=? AND user_id=?').run(nid, id, uid);
        for (const l of log.links) db.prepare(`UPDATE ${l.t} SET paid_from_account_id=? WHERE user_id=? AND ${l.t === 'sub_reviews' ? 'key' : 'id'}=?`).run(nid, uid, l.id);
        for (const k of log.profile) db.prepare('UPDATE profile SET value=? WHERE user_id=? AND key=?').run(String(nid), uid, k);
        db.prepare('UPDATE merges SET undone=? WHERE id=?').run(new Date().toISOString(), mg.id); db.exec('COMMIT');
      } catch (e) { try { db.exec('ROLLBACK'); } catch {} return json(res, 500, { error: 'Undo did not happen (nothing was changed).' }); }
      D.audit(db, uid, 'account_merge_undo', String(mg.id)); applyTransfers(uid); return json(res, 200, { ok: true, state: snapshot(uid) });
    }
    // ---------------- clarifying questions ----------------
    if (p === '/api/questions' && m === 'GET') { const qs = questionsFor(uid); return json(res, 200, { questions: qs, total: qs.length }); }
    if (p === '/api/questions/dismiss' && m === 'POST') { const b = await body(req); const q = questionsFor(uid).find(x => x.id === b.id); if (!q) return json(res, 404, { error: 'That question is no longer open.' }); storeQ(uid, q, 'dismissed', null); return json(res, 200, { ok: true }); }
    if (p === '/api/questions/answer' && m === 'POST') {
      const b = await body(req); const q = questionsFor(uid).find(x => x.id === b.id); if (!q) return json(res, 404, { error: 'That question is no longer open.' });
      const v2 = String(b.value || ''); if (!q.options.some(o => o.value === v2)) return json(res, 400, { error: 'Pick one of the options.' }); const r = answerQuestion(uid, q, v2);
      D.audit(db, uid, 'question_answer', `${q.type} ${v2}`); return json(res, 200, { ok: true, ...r, state: snapshot(uid) });
    }
    // ---------------- guided "add a month": preview, review, commit ----------------
    if (p === '/api/import/preview' && m === 'POST') {
      const b = await body(req); const dt = await docText(b); if (dt.error) return json(res, dt.status, { error: dt.error });
      const st = ST.readStatement(dt.text, { csvMap: b.csvMap, isCsv: /\.csv$/i.test(b.name || '') || /csv/.test(b.mime || '') });
      const docType = IN.classifyDoc(dt.text, b.name); // P1-10: what kind of document this is, with its evidence
      if (isExtractDoc(dt.text, st) || (!st.transactions.length && st.format !== 'csv')) { const ex = await X.extractDocument(dt.text, { key: aiKey(uid) }); const route = IN.routeFor(docType.type);
        const reader = route === 'store' || (docType.type === 'paystub' && ex.type === 'unknown') ? RDR.read(docType.type, dt.text) : null; if (reader) return json(res, 200, { kind: 'reader', reader, docType, text: dt.text });
        return json(res, 200, { kind: ex.type === 'unknown' ? (route === 'store' ? 'stored' : 'unknown') : 'extraction', extraction: ex, text: dt.text, docType, readerPhase: IN.READER_PHASE[docType.type] || null }); }
      const { det, m: am, accts } = pickAccount(uid, dt.text, b.name, st); const chosen = b.accountId && ownAccount(uid, b.accountId) ? Number(b.accountId) : am.confidence === 'high' ? am.match : null;
      const have = {}; if (chosen) for (const t of db.prepare('SELECT date,description,amount FROM transactions WHERE user_id=? AND account_id=?').all(uid, chosen)) { const k = t.date + '|' + t.description + '|' + t.amount; have[k] = (have[k] || 0) + 1; }
      const others = db.prepare('SELECT id,account_id,date,amount,description FROM transactions WHERE user_id=? AND pair_id IS NULL').all(uid).filter(t => t.account_id !== chosen);
      const cat = catFn(uid); const seen = {};
      const txs = st.transactions.map((t, i) => { const desc = I.redact(t.description); const k = t.date + '|' + desc + '|' + t.amount; seen[k] = (seen[k] || 0) + 1; const other = others.find(o => Math.abs(o.amount + t.amount) < 0.005 && Math.abs(Date.parse(o.date) - Date.parse(t.date)) <= 3 * 864e5); const sig = XF.XFER_RE.test(desc) ? 'wording' : null;
        return { i, date: t.date, description: desc, detail: t.detail || '', amount: t.amount, type: t.type || null, category: t.category || cat(t), duplicate: seen[k] <= (have[k] || 0), how: t.how || null, xferHint: other ? `matches ${(accts.find(a => a.id === other.account_id) || {}).name || 'another account'} on ${other.date.slice(5)}` : sig ? 'says transfer' : null, xfer: !!(other && sig) }; });
      const byMonth = {}; for (const t of txs) { const mo = t.date.slice(0, 7); const x = byMonth[mo] ||= { month: mo, count: 0, moneyIn: 0, moneyOut: 0, duplicates: 0 }; x.count++; if (t.amount >= 0) x.moneyIn = E.r2(x.moneyIn + t.amount); else x.moneyOut = E.r2(x.moneyOut - t.amount); if (t.duplicate) x.duplicates++; }
      const cats = [...new Set([...db.prepare('SELECT DISTINCT category FROM transactions WHERE user_id=?').all(uid).map(r => r.category), ...txs.map(t => t.category), ...BUILTIN_CATS])].filter(Boolean).sort();
      const cardFields = st.format === 'card' ? await X.extractDocument(dt.text, { key: aiKey(uid) }) : null;
      return json(res, 200, { docType, kind: 'transactions', extraction: cardFields, account: { detection: det, match: am, chosen, question: am.needsChoice ? QN.accountQuestion(det, am, b.name || 'this statement') : null, accounts: accts.filter(a => a.active !== 0).map(a => ({ id: a.id, name: a.name, type: a.type, institution: a.institution, last4: a.last4 })), types: AC.TYPES }, duplicatesChecked: !!chosen, format: st.format, bank: st.bank, period: st.period, beginning: st.beginning, ending: st.ending, computedEnding: st.computedEnding, reconciles: st.reconciles, warnings: st.warnings, csv: st.csv || null, skipped: st.skipped || 0, months: Object.values(byMonth).sort((x, y) => x.month.localeCompare(y.month)), transactions: txs, categories: cats, text: b.text ? undefined : dt.text });
    }
    if (p === '/api/import/commit' && m === 'POST') {
      const b = await body(req); const rows = (Array.isArray(b.transactions) ? b.transactions : []).filter(t => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number.isFinite(Number(t.amount)) && String(t.description || '').trim()).slice(0, 5000);
      if (!rows.length) return json(res, 400, { error: 'Nothing selected to add.' });
      let acct = b.accountId && ownAccount0(uid, b.accountId) ? Number(b.accountId) : null; // the account chosen; rows go to the account it stands for (alias_of)
      const det1 = b.text ? AC.detectAccount(String(b.text), b.name, ST.readStatement(String(b.text), { csvMap: b.csvMap })) : null;
      if (acct && det1) { const clash = roleClash(acct, det1); if (clash) return json(res, 409, { error: clash, needsAccount: true, roleClash: true }); }
      if (!acct && b.newAccount && String(b.newAccount.name || '').trim()) { const na = b.newAccount; acct = Number(db.prepare("INSERT INTO accounts(user_id,name,type,institution,last4,balance_prov,active,created,identity_set) VALUES(?,?,?,?,?,?,1,?,'you')").run(uid, String(na.name).trim().slice(0, 40), AC.TYPES.includes(na.type) ? na.type : det1 && det1.role === 'liability' ? 'credit card' : 'checking', String(na.institution || '').slice(0, 40) || null, /^\d{4}$/.test(String(na.last4 || '')) ? String(na.last4) : null, 'missing', new Date().toISOString()).lastInsertRowid); }
      let pendingRows = []; if (b.text) { const st0 = ST.readStatement(String(b.text), { csvMap: b.csvMap }); pendingRows = st0.pendingRows || []; const { det, m: m0 } = pickAccount(uid, String(b.text), b.name, st0); if (!acct && m0.confidence === 'high') acct = m0.match;
        const cur = acct && ownAccount0(uid, acct); if (cur && det.last4 && cur.last4 && cur.last4 !== det.last4) return json(res, 409, { error: `This statement is for an account ending ${det.last4}, but ${cur.name} ends ${cur.last4}. Choose another account or "new account".`, needsAccount: true });
        const chosen = acct && ownAccount0(uid, acct); if (chosen && !chosen.alias_of) fillAccount(acct, det); }
      if (acct) acct = ownAccount(uid, acct).id;
      if (!acct) return json(res, 400, { error: 'Pick which account this statement belongs to (or choose "new account").', needsAccount: true });
      for (const ru of (b.rules || []).slice(0, 50)) { const pat = String(ru.pattern || '').trim().slice(0, 60), c = String(ru.category || '').trim().slice(0, 40); if (pat.length >= 3 && c && !db.prepare('SELECT 1 FROM cat_rules WHERE user_id=? AND lower(pattern)=lower(?)').get(uid, pat)) db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(uid, pat, c, todayStr()); }
      const text = String(b.text || rows.map(t => `${t.date} ${t.description} ${t.amount}`).join('\n')); const e = D.encrypt(a.dek, Buffer.from(text));
      const dr = db.prepare('INSERT INTO documents(user_id,name,mime,iv,tag,data,sha,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, String(b.name || 'statement').slice(0, 120), 'text/plain', e.iv, e.tag, e.data, crypto.randomBytes(8).toString('hex'), new Date().toISOString());
      const txs = rows.map(t => ({ date: t.date, description: String(t.description).slice(0, 120), amount: E.r2(Number(t.amount)), type: typeof t.type === 'string' && /^[A-Za-z][A-Za-z ]{0,30}$/.test(t.type) ? t.type : Number(t.amount) >= 0 ? 'Deposit' : 'Purchase', detail: t.detail || '' }));
      if (pendingRows.length) P1.storeHolds(uid, acct, pendingRows);
      const added = insertTxs(uid, Number(dr.lastInsertRowid), txs, rows.map(t => t.category ? String(t.category).slice(0, 40) : null), acct, rows.map(t => !!t.xfer));
      if (b.text) { const st2 = ST.readStatement(String(b.text), { csvMap: b.csvMap }); if (st2.transactions.length) { st2.transactions = txs; recordStatement(uid, acct, Number(dr.lastInsertRowid), st2); syncCardDebt(uid, acct, st2, String(b.text), Number(dr.lastInsertRowid)); } } else recordStatement(uid, acct, Number(dr.lastInsertRowid), { transactions: txs, format: 'manual' });
      applyTransfers(uid); matchActions(uid);
      award(uid, 'upload', Number(dr.lastInsertRowid)); D.audit(db, uid, 'import_commit', `${b.name || ''} +${added}`);
      const spent = E.r2(-txs.filter(t => t.amount < 0).reduce((s2, t) => s2 + t.amount, 0)), earned = E.r2(txs.filter(t => t.amount > 0).reduce((s2, t) => s2 + t.amount, 0));
      return json(res, 200, { added, skipped: rows.length - added, accountId: acct, moneyIn: earned, moneyOut: spent, openQuestions: questionsFor(uid).length, state: snapshot(uid) });
    }
    // ---------------- categories: rename, merge, remembered rules ----------------
    if (p === '/api/categories' && m === 'GET') {
      const st = compute(db, uid); const counts = db.prepare('SELECT category, count(*) n FROM transactions WHERE user_id=? GROUP BY category').all(uid); const bud = Object.fromEntries(db.prepare('SELECT category,amount FROM budgets WHERE user_id=?').all(uid).map(r => [r.category, r.amount]));
      return json(res, 200, { categories: counts.map(c => ({ name: c.category, count: c.n, monthlyAvg: st.categoryMonthlyAvg[c.category] || 0, budget: bud[c.category] ?? null, builtin: BUILTIN_CATS.includes(c.category), usedForEssentials: ['Groceries', 'Gas'].includes(c.category) })).sort((x, y) => y.count - x.count), rules: db.prepare('SELECT id,pattern,category,created FROM cat_rules WHERE user_id=? ORDER BY id DESC').all(uid), aliases: db.prepare('SELECT from_cat,to_cat FROM cat_alias WHERE user_id=?').all(uid), all: [...new Set([...BUILTIN_CATS, ...counts.map(c => c.category)])].sort() });
    }
    if (p === '/api/categories/rename' && m === 'POST') {
      const b = await body(req); const from = String(b.from || '').trim(), to = String(b.to || '').trim().slice(0, 40); if (!from || !to || from === to) return json(res, 400, { error: 'Pick a category and a new name.' });
      const moved = Number(db.prepare('UPDATE transactions SET category=? WHERE user_id=? AND category=?').run(to, uid, from).changes); db.prepare('UPDATE cat_rules SET category=? WHERE user_id=? AND category=?').run(to, uid, from);
      const bf = db.prepare('SELECT amount FROM budgets WHERE user_id=? AND category=?').get(uid, from); if (bf) { const bt = db.prepare('SELECT amount FROM budgets WHERE user_id=? AND category=?').get(uid, to); db.prepare('INSERT INTO budgets(user_id,category,amount) VALUES(?,?,?) ON CONFLICT(user_id,category) DO UPDATE SET amount=excluded.amount').run(uid, to, E.r2((bt ? bt.amount : 0) + bf.amount)); db.prepare('DELETE FROM budgets WHERE user_id=? AND category=?').run(uid, from); }
      db.prepare('UPDATE cat_alias SET to_cat=? WHERE user_id=? AND to_cat=?').run(to, uid, from); db.prepare('DELETE FROM cat_alias WHERE user_id=? AND from_cat=?').run(uid, to);
      db.prepare('INSERT INTO cat_alias(user_id,from_cat,to_cat) VALUES(?,?,?) ON CONFLICT(user_id,from_cat) DO UPDATE SET to_cat=excluded.to_cat').run(uid, from, to);
      D.audit(db, uid, 'category_rename', `${from} -> ${to}`); return json(res, 200, { moved, state: snapshot(uid) });
    }
    if (p === '/api/rules' && m === 'POST') {
      const b = await body(req); const pat = String(b.pattern || '').trim().slice(0, 60), c = String(b.category || '').trim().slice(0, 40); if (pat.length < 3 || !c) return json(res, 400, { error: 'Use at least 3 letters of the merchant name and pick a category.' });
      db.prepare('DELETE FROM cat_rules WHERE user_id=? AND lower(pattern)=lower(?)').run(uid, pat); db.prepare('INSERT INTO cat_rules(user_id,pattern,category,created) VALUES(?,?,?,?)').run(uid, pat, c, todayStr());
      const applied = b.apply === false ? 0 : Number(db.prepare("UPDATE transactions SET category=? WHERE user_id=? AND instr(lower(description), lower(?)) > 0").run(c, uid, pat).changes);
      D.audit(db, uid, 'rule_add', `${pat} -> ${c}`); return json(res, 200, { applied, state: snapshot(uid) });
    }
    { const rm = p.match(/^\/api\/rules\/(\d+)$/); if (rm && m === 'DELETE') { db.prepare('DELETE FROM cat_rules WHERE id=? AND user_id=?').run(rm[1], uid); return json(res, 200, { ok: true }); } }
    // ---------------- subscription review ----------------
    if (p === '/api/subscriptions' && m === 'GET') { const st = compute(db, uid); const g = paydayBuild(uid); const line = (g.plans[0] || { lines: [] }).lines.find(l => l.kind === 'sub_savings'); return json(res, 200, { ...st.subscriptions, target: subTarget(uid, st), perPaycheck: line ? line.amount : null }); }
    if (p === '/api/subscriptions/account' && m === 'POST') { const b = await body(req); const key = String(b.key || '').slice(0, 40); const acc = b.account_id ? ownAccount(uid, b.account_id) : null; if (!key) return json(res, 400, { error: 'Missing subscription.' });
      db.prepare('INSERT INTO sub_reviews(user_id,key,name,amount,decision,updated,paid_from_account_id) VALUES(?,?,?,?,NULL,?,?) ON CONFLICT(user_id,key) DO UPDATE SET paid_from_account_id=excluded.paid_from_account_id').run(uid, key, String(b.name || '').slice(0, 120), Number(b.amount) || 0, todayStr(), acc ? acc.id : null); return json(res, 200, { ok: true }); }
    if (p === '/api/subscriptions' && m === 'POST') {
      const b = await body(req); const key = String(b.key || '').slice(0, 40); if (!key) return json(res, 400, { error: 'Missing subscription.' });
      if (b.decision == null || b.decision === '') db.prepare('UPDATE sub_reviews SET decision=NULL WHERE user_id=? AND key=?').run(uid, key);
      else { if (!['keep', 'could', 'cancel'].includes(b.decision)) return json(res, 400, { error: 'Choose Keep, Could cancel or Cancel.' }); db.prepare('INSERT INTO sub_reviews(user_id,key,name,amount,decision,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET decision=excluded.decision,updated=excluded.updated,name=excluded.name,amount=excluded.amount').run(uid, key, String(b.name || '').slice(0, 120), Number(b.amount) || 0, b.decision, todayStr()); award(uid, 'sub_review', key); if (b.decision === 'cancel') award(uid, 'sub_cancel', key); }
      if (b.target) setProfile(uid, 'sub_savings_target', String(b.target), 'verified', 'user');
      D.audit(db, uid, 'subscription_review', `${key} ${b.decision}`); const st = snapshot(uid); return json(res, 200, { ...st.subscriptions, target: subTarget(uid, st) });
    }
    // ---------------- month-vs-month category trends ----------------
    if (p === '/api/trends' && m === 'GET') {
      const n = Math.min(12, Math.max(2, Number(url.searchParams.get('months')) || 6)); const txs = db.prepare(`SELECT date,description,amount,category FROM transactions WHERE user_id=? AND amount<0 AND ${SPEND}`).all(uid);
      const mc = {}; for (const t of txs) { const k = t.date.slice(0, 7); mc[k] = (mc[k] || 0) + 1; } const months = Object.keys(mc).filter(k => mc[k] >= 5).sort().slice(-n);
      const skip = ['Savings transfer', 'Refund', 'Income', 'Other deposit', 'Loan proceeds', 'Investment transfer', 'Reimbursement', 'Debt payment', 'Car loan']; const by = {};
      for (const t of txs) { const mo = t.date.slice(0, 7); if (!months.includes(mo) || skip.includes(t.category)) continue; const c = by[t.category] ||= { category: t.category, totals: {}, top: {} }; c.totals[mo] = E.r2((c.totals[mo] || 0) - t.amount); if (!c.top[mo] || -t.amount > -c.top[mo].amount) c.top[mo] = t; }
      const last = months[months.length - 1]; const prior = months.slice(-4, -1);
      const rows = Object.values(by).map(c => { const series = months.map(mo => ({ month: mo, amount: c.totals[mo] || 0 })); const lastAmt = c.totals[last] || 0; const avg = prior.length ? E.r2(prior.reduce((s2, mo) => s2 + (c.totals[mo] || 0), 0) / prior.length) : null; const change = avg != null ? E.r2(lastAmt - avg) : null; const pct = avg ? Math.round(change / avg * 100) : null;
        const spike = avg != null && change >= 25 && (avg === 0 || lastAmt >= avg * 1.4); const drop = avg != null && change <= -25 && lastAmt <= avg * 0.7; const top = c.top[last];
        const note = spike ? `${c.category} ${avg ? `jumped ${pct}%` : 'is new'} (+${TR.money(change)}) vs your ${prior.length}-month average.${top ? ` Biggest: ${top.description} ${TR.money(-top.amount)} on ${top.date.slice(5)}.` : ''}` : drop ? `${c.category} is down ${Math.abs(pct)}% (${TR.money(change)}) vs your average. Nice.` : null;
        return { category: c.category, series, last: lastAmt, average: avg, change, changePct: pct, spike, drop, note }; }).sort((x, y) => y.last - x.last);
      return json(res, 200, { months, latest: last || null, rows, spikes: rows.filter(r => r.spike).map(r => r.note), note: 'Compares your latest month with the average of the months before it. A spike is +40% and at least $25.' });
    }
    // ---------------- me / avatar ----------------
    if (p === '/api/me' && m === 'GET') { const u = userRow(uid); return json(res, 200, { id: uid, name: u.display_name, email: /@vault\.local$/.test(u.email) ? null : u.email, avatar: avatarOf(u), hidden: !!u.hidden, aiKeySet: !!(db.prepare("SELECT 1 FROM profile WHERE user_id=? AND key='ai_key_secret'").get(uid)), aiFromServer: !!envKey() }); }
    if (p === '/api/me' && m === 'PUT') {
      const b = await body(req); const u = userRow(uid);
      if (b.name != null) { const nm = String(b.name).trim().slice(0, 40); if (!nm) return json(res, 400, { error: 'Name cannot be empty.' }); if (nameTaken(nm, uid)) return json(res, 409, { error: takenMsg(nm) }); db.prepare('UPDATE users SET display_name=? WHERE id=?').run(nm, uid); }
      if (b.hidden != null) db.prepare('UPDATE users SET hidden=? WHERE id=?').run(b.hidden ? 1 : 0, uid);
      if (b.avatar) { const gs = gameState(uid); const v = G.validateAvatar(b.avatar, gameRow(uid).owned, gs.unlocks); if (!v.ok) return json(res, 400, { error: v.error }); db.prepare('UPDATE users SET avatar=? WHERE id=?').run(JSON.stringify(v.avatar), uid); award(uid, 'avatar'); }
      if (b.aiKey != null) { const k2 = String(b.aiKey).trim(); if (k2) setProfile(uid, 'ai_key_secret', k2, 'verified', 'user'); else db.prepare("DELETE FROM profile WHERE user_id=? AND key='ai_key_secret'").run(uid); }
      D.audit(db, uid, 'me_update'); const u2 = userRow(uid); return json(res, 200, { id: uid, name: u2.display_name, avatar: avatarOf(u2), hidden: !!u2.hidden, aiKeySet: !!(db.prepare("SELECT 1 FROM profile WHERE user_id=? AND key='ai_key_secret'").get(uid)) });
    }
    // ---------------- game ----------------
    if (p === '/api/game' && m === 'GET') return json(res, 200, gameState(uid));
    if (p === '/api/game/seen' && m === 'POST') { const gs = gameState(uid); const g = gameRow(uid); g.seen = { lastTs: new Date().toISOString(), level: gs.level.level }; db.prepare('UPDATE game SET seen=? WHERE user_id=?').run(JSON.stringify(g.seen), uid); return json(res, 200, { ok: true }); }
    if (p === '/api/game/buy' && m === 'POST') {
      const b = await body(req); const gs = gameState(uid); const g = gameRow(uid); const r = G.buy(String(b.slot), String(b.id), g.owned, gs.unlocks, gs.keys.balance); if (!r.ok) return json(res, 400, r);
      db.prepare('UPDATE game SET owned=?, keys_spent=? WHERE user_id=?').run(JSON.stringify([...g.owned, r.key]), g.keysSpent + r.cost, uid); D.audit(db, uid, 'game_buy', r.key); return json(res, 200, { ok: true, item: r.item, keys: gs.keys.balance - r.cost });
    }
    if (p === '/api/game/daily' && m === 'POST') { const n = award(uid, 'daily', todayStr()); return json(res, 200, { awarded: n > 0 }); }
    if (p === '/api/game/checkin' && m === 'POST') { const b = await body(req); const n = award(uid, 'checkin', G.isoWeek(todayStr())); if (b.note) D.audit(db, uid, 'checkin_note', String(b.note).slice(0, 300)); return json(res, 200, { awarded: n > 0 }); }
    if (p === '/api/game/lesson' && m === 'POST') { const b = await body(req); if (!L.LESSONS[b.id]) return json(res, 400, { error: 'Unknown lesson.' }); const n = award(uid, 'lesson', b.id); return json(res, 200, { awarded: n > 0 }); }
    if (p === '/api/game/life' && m === 'POST') {
      const b = await body(req); const c = xCtx(uid); const r = G.lifeSim(String(b.event), b.params || {}, { incomeMonthly: c.incomeMonthly, surplus: c.surplus, saved: c.saved, essentials: c.essentials });
      if (r.error) return json(res, r.missing ? 422 : 400, r); award(uid, 'life_sim', b.event); return json(res, 200, r);
    }
    if (p === '/api/capsules' && m === 'POST') {
      const b = await body(req); const msg = String(b.message || '').trim().slice(0, 2000); if (!msg) return json(res, 400, { error: 'Write a message first.' });
      const when = ['date', 'debt_free', 'starter_fund'].includes(b.unlock_when) || /^goal:\d+$/.test(String(b.unlock_when || '')) ? String(b.unlock_when) : 'date';
      if (when === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.unlock_date || ''))) return json(res, 400, { error: 'Pick the date it should open.' });
      const r = db.prepare('INSERT INTO capsules(user_id,created,unlock_date,unlock_when,message) VALUES(?,?,?,?,?)').run(uid, todayStr(), when === 'date' ? b.unlock_date : null, when, msg); award(uid, 'capsule', Number(r.lastInsertRowid)); return json(res, 200, { ok: true });
    }
    { const cm = p.match(/^\/api\/capsules\/(\d+)(\/open)?$/); if (cm) {
      const row = db.prepare('SELECT * FROM capsules WHERE id=? AND user_id=?').get(cm[1], uid); if (!row) return json(res, 404, { error: 'No such capsule.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM capsules WHERE id=? AND user_id=?').run(cm[1], uid); return json(res, 200, { ok: true }); }
      if (cm[2] && m === 'POST') { const gs = gameState(uid); const c2 = gs.capsules.find(x => x.id === row.id); if (!c2 || !c2.ready) return json(res, 400, { error: 'Still sealed. ' + (c2 ? c2.why : '') }); db.prepare('UPDATE capsules SET opened=? WHERE id=?').run(todayStr(), row.id); return json(res, 200, { message: row.message }); }
    } }
    // ---------------- monthly budget vs actual ----------------
    if (p === '/api/budget' && m === 'GET') return json(res, 200, budgetView(uid, url.searchParams.get('month')));
    if (p === '/api/budgets' && m === 'POST') { const b = await body(req); const amt = Number(b.amount); if (!b.category || !(amt >= 0)) return json(res, 400, { error: 'Pick a category and an amount.' }); db.prepare('INSERT INTO budgets(user_id,category,amount) VALUES(?,?,?) ON CONFLICT(user_id,category) DO UPDATE SET amount=excluded.amount').run(uid, String(b.category).slice(0, 40), amt); award(uid, 'budget', String(b.category).slice(0, 40)); return json(res, 200, { ok: true }); }
    if (p === '/api/budgets' && m === 'DELETE') { const cat = url.searchParams.get('category'); db.prepare('DELETE FROM budgets WHERE user_id=? AND category=?').run(uid, cat); return json(res, 200, { ok: true }); }
    // ---------------- sample data (made-up person) ----------------
    if (p === '/api/demo' && m === 'POST') {
      if (db.prepare('SELECT 1 FROM transactions WHERE user_id=? LIMIT 1').get(uid) || db.prepare('SELECT 1 FROM debts WHERE user_id=? LIMIT 1').get(uid)) return json(res, 409, { error: 'This profile already has data. Sample data can only be loaded into an empty profile.' });
      const now = new Date(); let bal = 180.25; SAMPLE.reseed(424242); const sAcct = D.ensureDefaultAccount(db, uid); db.prepare("UPDATE accounts SET name=CASE WHEN name='Main account' THEN 'Sample checking' ELSE name END, institution=coalesce(institution,'Chime') WHERE id=?").run(sAcct);
      for (let k = 4; k >= 1; k--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)); const r = SAMPLE.month(d.getUTCFullYear(), d.getUTCMonth() + 1, bal, { payDays: [1, 15], pay: [1460, 1510], cashOut: 2, counts: [['Groceries', 6], ['Dining', 12], ['Gas', 5], ['Shopping', 4]] }); bal = r.ending;
        const e = D.encrypt(a.dek, Buffer.from(r.text)); const dr = db.prepare('INSERT INTO documents(user_id,name,mime,iv,tag,data,sha,created) VALUES(?,?,?,?,?,?,?,?)').run(uid, `sample-${d.toISOString().slice(0, 7)}.txt`, 'text/plain', e.iv, e.tag, e.data, crypto.randomBytes(8).toString('hex'), new Date().toISOString()); ingestText(uid, Number(dr.lastInsertRowid), r.text, { accountId: sAcct }); }
      const P = (k, v) => setProfile(uid, k, v, 'verified', 'sample data'); const td = todayStr(); const nextPay = td.slice(8) < '15' ? td.slice(0, 8) + '15' : PD.addDays(td.slice(0, 8) + '28', 7).slice(0, 8) + '01';
      P('sample_data', 'true'); P('pay_schedule', 'semi-monthly'); P('pay_days', '1,15'); P('paycheck_amount', 1480); P('next_payday', nextPay); P('emergency_saved', 140); P('checking_balance', 85); P('disc_stability', 'stable'); P('disc_protected', 'Subscriptions'); P('salary_annual', 34000); P('k401_pct', 2); P('match_cap_pct', 4); P('match_rate_pct', 50);
      for (const [n, amt, dd] of [['Rent', 1050, 1], ['Comcast internet', 70.58, 6], ['Verizon phone', 85, 9], ['City Utilities', 110, 12], ['Progressive insurance', 142.3, 14], ['Netflix', 15.49, 15], ['Spotify', 11.99, 20]]) db.prepare("INSERT INTO bills(user_id,name,amount,due_day,prov) VALUES(?,?,?,?,'verified')").run(uid, n, amt, dd);
      for (const [n, b2, apr, mn, lim, dd, cl] of [['Capital One', 1840, 29.99, 55, 2500, 22, 18], ['Credit One', 640, 28.24, 35, 700, 24, 20], ['VW Credit (car)', 14200, 7.9, 292, null, 18, null]]) db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,card_limit,due_day,closing_day,prov_balance,prov_apr) VALUES(?,?,?,?,?,?,?,?,'verified','verified')").run(uid, n, b2, apr, mn, lim, dd, cl);
      for (const [n, t, sv, dt] of [['Emergency fund', 1000, 140, null], ['Beach trip', 600, 60, PD.addDays(td, 200)]]) db.prepare('INSERT INTO goals(user_id,name,target,saved,target_date) VALUES(?,?,?,?,?)').run(uid, n, t, sv, dt);
      D.audit(db, uid, 'sample_loaded'); return json(res, 200, { ok: true, state: snapshot(uid) });
    }
    if (p === '/api/demo' && m === 'DELETE') {
      const since = (db.prepare("SELECT updated FROM profile WHERE user_id=? AND key='sample_data'").get(uid) || {}).updated;
      if (since) db.prepare("DELETE FROM xp_events WHERE user_id=? AND ts>=? AND (key LIKE 'setup:%' OR key LIKE 'apr:%' OR key LIKE 'ach:%' OR key LIKE 'boss:%' OR key LIKE 'goal:%' OR key LIKE 'paydown:%' OR key LIKE 'saved:%' OR key LIKE 'upload:%' OR key LIKE 'quest:%' OR key LIKE 'payday%' OR key LIKE 'contribute:%' OR key LIKE 'strategy%' OR key LIKE 'streak:%')").run(uid, since);
      for (const t of ['sub_reviews', 'cat_rules', 'cat_alias', 'transactions', 'documents', 'debts', 'bills', 'goals', 'paychecks', 'profile', 'baselines', 'snapshots', 'debt_peaks', 'achievements', 'challenges', 'budgets', 'income_entries', 'invoices', 'deadlines', 'negotiations']) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(uid);
      for (const t of ['statements', 'questions', 'xfer_rules', 'facts', 'credit_scores', 'credit_factors', 'old_accounts', 'experiments', 'lesson_progress', 'holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments', 'plan_versions', 'plan_actions', 'baseline_history', 'accounts']) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(uid); D.ensureDefaultAccount(db, uid);
      D.audit(db, uid, 'sample_cleared'); return json(res, 200, { ok: true, state: snapshot(uid) });
    }
    // ---------------- restore from an export / backup ----------------
    if (p === '/api/import' && m === 'POST') {
      const b = await body(req); const d = b.data; if (!d || !['export', 'export-v3'].includes(d.vault) || !Array.isArray(d.transactions)) return json(res, 400, { error: 'That is not a Vault export or backup file.' });
      const okNum = v => v == null || Number.isFinite(Number(v)); const okId = v => v == null || Number.isInteger(Number(v));
      const badRows = d.transactions.filter(t => !t || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.date)) || !Number.isFinite(Number(t.amount)) || typeof t.description !== 'string' || !okId(t.account_id) || !okId(t.pair_id)).length
        + ['debts', 'bills', 'goals'].reduce((n, k) => n + (Array.isArray(d[k]) ? d[k].filter(r => !r || !okNum(r.balance) || !okNum(r.amount) || !okNum(r.apr) || !okNum(r.min_payment) || !okNum(r.target) || !okNum(r.saved)).length : 0), 0);
      if (Number(d.version) > EXPORT_VERSION) return json(res, 400, { error: 'This backup was made by a newer version of the Vault. Update the app first - nothing was changed.' });
      const badMore = (Array.isArray(d.accounts) ? d.accounts.filter(a => !a || typeof a.name !== 'string' || !okId(a.id) || !okNum(a.current_balance)).length : 0) + (Array.isArray(d.statements) ? d.statements.filter(x => !x || !okNum(x.opening) || !okNum(x.closing) || !okId(x.account_id)).length : 0)
        + (Array.isArray(d.plan_actions) ? d.plan_actions.filter(x => !x || !Number.isFinite(Number(x.amount)) || !okId(x.version_id)).length : 0);
      if (badRows + badMore) return json(res, 400, { error: `This backup has ${badRows + badMore} damaged row${badRows + badMore === 1 ? '' : 's'}, so nothing was changed. Try another backup file.` });
      if (badRows) return json(res, 400, { error: `This backup has ${badRows} damaged row${badRows === 1 ? '' : 's'}, so nothing was changed. Try another backup file.` });
      db.exec('BEGIN'); try {
      for (const t of USER_TABLES) if (t !== 'audit') db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(uid);
      const idMap = { debts: {}, goals: {}, accounts: {}, transactions: {}, plan_versions: {}, plan_actions: {}, scenarios: {}, vfc_challenges: {}, rfx_decisions: {}, rfx_rules: {} }; const cols = t => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
      for (const t of ['profile', ...EXPORT_TABLES]) { if (t === 'audit' || !Array.isArray(d[t])) continue; const cs = cols(t).filter(c => c !== 'user_id');
        for (const row0 of d[t]) { const row = { ...row0 }; const oldId = row.id; if ('id' in row && ['debts', 'goals', 'transactions', 'income_entries', 'invoices', 'deadlines', 'negotiations', 'quiz_results', 'capsules', 'cat_rules', 'accounts', 'statements', 'plan_versions', 'plan_actions', 'baseline_history', 'holds', 'wishlist', 'field_log', 'conflicts', 'plan_payments', 'facts', 'credit_scores', 'old_accounts', 'experiments', 'scenarios', 'inbox_items', 'change_events', 'memory_items', 'coach_turns', 'consent_log', 'decisions', 'vfc_challenges', 'vfc_events', 'vfc_entries', 'vfc_mastery', 'vfc_milestones', 'rfx_decisions', 'rfx_rules', 'rfx_rule_history', 'rfx_plan_changes', 'rfx_feedback'].includes(t)) delete row.id;
          if (t === 'rfx_decisions') { row.matched_tx_id = row.matched_tx_id == null ? null : (idMap.transactions[row.matched_tx_id] ?? null); row.wishlist_id = null; }
          if (t === 'rfx_rules' && row.goal_id != null) row.goal_id = idMap.goals[row.goal_id] ?? null; if (t === 'rfx_rule_history') row.rule_id = idMap.rfx_rules[row.rule_id] ?? null;
          if (t === 'rfx_plan_changes' || t === 'rfx_feedback') { row.decision_id = row.decision_id == null ? null : (idMap.rfx_decisions[row.decision_id] ?? null); if (t === 'rfx_plan_changes') for (const k of ['before', 'after']) { try { const o = JSON.parse(row[k] || '{}'); if (o.goalId != null) o.goalId = idMap.goals[o.goalId] ?? o.goalId; for (const pt of Array.isArray(o.parts) ? o.parts : []) if (pt && pt.goalId != null) pt.goalId = idMap.goals[pt.goalId] ?? pt.goalId; row[k] = JSON.stringify(o); } catch {} } }
          if (t === 'vfc_milestones') row.debt_id = idMap.debts[row.debt_id] ?? row.debt_id;
          if (t === 'vfc_challenges') { if (row.goal_id != null) row.goal_id = idMap.goals[row.goal_id] ?? null; if (row.debt_id != null) row.debt_id = idMap.debts[row.debt_id] ?? null; try { const bl = JSON.parse(row.baseline || '{}'); if (bl.debts) bl.debts = Object.fromEntries(Object.entries(bl.debts).map(([k, v2]) => [idMap.debts[k] ?? k, v2])); row.baseline = JSON.stringify(bl); } catch {} }
          if ((t === 'vfc_events' || t === 'vfc_entries') && row.challenge_id != null) { row.challenge_id = idMap.vfc_challenges[row.challenge_id] ?? null; if (row.challenge_id == null && t === 'vfc_entries') continue; }
          if (t === 'vfc_entries' && /^tx:\d+$/.test(row.ref || '')) row.ref = 'tx:' + (idMap.transactions[row.ref.slice(3)] ?? row.ref.slice(3));
          if (t === 'facts' && row.linked_type && row.linked_id != null) row.linked_id = (idMap[row.linked_type === 'debt' ? 'debts' : row.linked_type === 'account' ? 'accounts' : row.linked_type === 'goal' ? 'goals' : 'none'] || {})[row.linked_id] ?? row.linked_id;
          if (t === 'holds') row.account_id = idMap.accounts[row.account_id] ?? row.account_id;
          if (t === 'goals' && row.debt_id != null) row.debt_id = idMap.debts[row.debt_id] ?? null; if (t === 'scenarios' && row.goal_id != null) row.goal_id = idMap.goals[row.goal_id] ?? null; if (t === 'inbox_items' && row.scenario_id != null) row.scenario_id = idMap.scenarios[row.scenario_id] ?? null; if (t === 'decisions' && row.source_id != null) { row.source_id = row.source_kind === 'scenario' ? (idMap.scenarios[row.source_id] ?? null) : null; } if (t === 'change_events' && row.applied) { row.applied = null; row.note = 'Restored from a backup - undo is not available for this change.'; }
          if (t === 'plan_payments') { row.action_id = idMap.plan_actions[row.action_id] ?? row.action_id; row.txn_id = idMap.transactions[row.txn_id] ?? row.txn_id; }
          if ((t === 'field_log' || t === 'conflicts') && row.entity === 'debt') row.entity_id = idMap.debts[row.entity_id] ?? row.entity_id;
          if (t === 'plan_actions') { row.version_id = idMap.plan_versions[row.version_id] ?? row.version_id; row.txn_id = row.txn_id == null ? null : (idMap.transactions[row.txn_id] ?? null); row.origin_id = row.origin_id == null ? null : (idMap.plan_actions[row.origin_id] ?? null); }
          const amap = x => x == null ? x : (idMap.accounts[x] ?? x); if (['transactions', 'statements'].includes(t) && 'account_id' in row) row.account_id = amap(row.account_id); if (['bills', 'debts', 'sub_reviews'].includes(t) && 'paid_from_account_id' in row) row.paid_from_account_id = amap(row.paid_from_account_id); if (t === 'transactions' && row.debt_id != null) row.debt_id = idMap.debts[row.debt_id] ?? row.debt_id; if (t === 'accounts' && row.debt_id != null) row.debt_id = idMap.debts[row.debt_id] ?? row.debt_id;
          if (t === 'profile' && ['deposit_account_id', 'spending_account_id'].includes(row.key)) row.value = String(amap(Number(row.value)));
          if (t === 'profile' && row.key === 'pay_splits') { try { row.value = JSON.stringify(JSON.parse(row.value).map(x => ({ ...x, to: amap(Number(x.to)) }))); } catch {} }
          /* documents are not in a backup: keep which rows came from which statement as a negative key that can never point at a document */ if ((t === 'transactions' || t === 'statements') && row.doc_id != null) row.doc_id = -Math.abs(Number(row.doc_id)); if (t === 'debt_peaks') row.debt_id = idMap.debts[row.debt_id] ?? row.debt_id; if (t === 'xp_events') { const km = String(row.key).match(/^(apr|boss|goal):(\d+)$/); if (km) row.key = km[1] + ':' + ((km[1] === 'goal' ? idMap.goals : idMap.debts)[km[2]] ?? km[2]); }
          if (t === 'capsules' && /^goal:/.test(row.unlock_when || '')) row.unlock_when = 'goal:' + (idMap.goals[row.unlock_when.slice(5)] ?? row.unlock_when.slice(5));
          if (t === 'profile' && row.key === 'ai_key_secret') continue;
          const use = cs.filter(c => c in row && row[c] !== undefined); const r = db.prepare(`INSERT OR REPLACE INTO ${t}(user_id${use.map(c => ',' + c).join('')}) VALUES(?${use.map(() => ',?').join('')})`).run(uid, ...use.map(c => row[c] != null && typeof row[c] === 'object' && !(row[c] instanceof Uint8Array) ? JSON.stringify(row[c]) : row[c]));
          if (idMap[t]) idMap[t][oldId] = Number(r.lastInsertRowid); } }
      if (!Array.isArray(d.accounts) || !d.accounts.length) { const acc = D.ensureDefaultAccount(db, uid); db.prepare('UPDATE transactions SET account_id=? WHERE user_id=? AND account_id IS NULL').run(acc, uid); }
      for (const g of db.prepare('SELECT id, scenario_id FROM goals WHERE user_id=? AND scenario_id IS NOT NULL').all(uid)) db.prepare('UPDATE goals SET scenario_id=? WHERE id=?').run(idMap.scenarios[g.scenario_id] ?? null, g.id);
      for (const k of ['deposit_account_id', 'spending_account_id']) { const row = db.prepare('SELECT value FROM profile WHERE user_id=? AND key=?').get(uid, k); if (row) db.prepare('UPDATE profile SET value=? WHERE user_id=? AND key=?').run(String(idMap.accounts[Number(row.value)] ?? row.value), uid, k); }
      { const row = db.prepare("SELECT value FROM profile WHERE user_id=? AND key='pay_splits'").get(uid); if (row) { try { db.prepare("UPDATE profile SET value=? WHERE user_id=? AND key='pay_splits'").run(JSON.stringify(JSON.parse(row.value).map(x => ({ ...x, to: idMap.accounts[Number(x.to)] ?? x.to }))), uid); } catch {} } }
      if (d.me) { if (d.me.name && !nameTaken(String(d.me.name).slice(0, 40), uid)) db.prepare('UPDATE users SET display_name=? WHERE id=?').run(String(d.me.name).slice(0, 40), uid); if (d.me.avatar) db.prepare('UPDATE users SET avatar=? WHERE id=?').run(JSON.stringify(d.me.avatar), uid); }
      db.exec('COMMIT'); } catch (e) { try { db.exec('ROLLBACK'); } catch {} return json(res, 400, { error: 'This backup could not be restored, so nothing was changed (' + String(e.message).slice(0, 80) + ').' }); }
      D.audit(db, uid, 'import', `${d.transactions.length} transactions`); return json(res, 200, { ok: true, transactions: d.transactions.length, state: snapshot(uid) });
    }
    return json(res, 404, { error: 'Not found' });
  }
  const OCR_FILES = { 'tesseract.min.js': ['tesseract.js', 'dist', 'tesseract.min.js'], 'worker.min.js': ['tesseract.js', 'dist', 'worker.min.js'], 'eng.traineddata.gz': ['@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'],
    ...Object.fromEntries(['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map(f => [f, ['tesseract.js-core', f]])) };
  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      /* F-87: the screenshot reader comes from this server (its own installed copy), never from a CDN */
      const ocrFile = OCR_FILES[file.replace(/^ocr\//, '')]; if (/^ocr\//.test(file)) { const f = ocrFile && path.join(__dirname, '..', 'node_modules', ...ocrFile);
        if (!f || !fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
        res.writeHead(200, { 'content-type': /\.gz$/.test(file) ? 'application/octet-stream' : 'text/javascript; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'max-age=86400' }); return res.end(fs.readFileSync(f)); }
      if (!/^(pigs\/)?[a-z0-9._-]+$/i.test(file) || !fs.existsSync(path.join(__dirname, '..', 'public', file))) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
      const type = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' }[file.split('.').pop()] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cache-control': 'no-cache', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; img-src 'self' data: blob:; connect-src 'self' data: blob:" });
      res.end(fs.readFileSync(path.join(__dirname, '..', 'public', file)));
    } catch (e) {
      if (typeof process !== 'undefined' && process.env && process.env.VAULT_DEBUG) console.error(e);
      if (res.headersSent) return res.end();
      if (e && e.status === 413) return json(res, 413, { error: 'That file is over 25 MB, which is more than the Vault reads at once. Split it, or export a shorter date range.' });
      if (e && e.status === 400) return json(res, 400, { error: 'That request could not be read.' });
      json(res, 500, { error: 'Server error' });
    }
  }
  const server = http.createServer(handle);
  return { server, sessions, handle, db };
}
if (require.main === module) {
  // The computer (server) version keeps money records unencrypted in vault.sqlite. Until it is encrypted it does not start by
  // default (owner decision pending). The encrypted browser edition runs on this computer instead: npm run build:web && npm run serve:web
  if (process.env.VAULT_ALLOW_PLAINTEXT_SERVER !== '1') {
    console.log('The computer (server) version is switched off: it stores your money records without encryption.\n\nUse the encrypted browser edition on this computer instead:\n  npm run build:web\n  npm run serve:web   (then open http://127.0.0.1:8080)\n\nHave data in vault.sqlite already? Start it once to move it out:\n  VAULT_ALLOW_PLAINTEXT_SERVER=1 npm start\nthen Me > Privacy > Download encrypted backup, and restore that file in the browser edition.');
    process.exit(1);
  }
  const db = D.open(); const { server } = createApp(db); const port = process.env.PORT || 3000;
  server.listen(port, '127.0.0.1', () => console.log(`Vault running at http://127.0.0.1:${port}`));
}
module.exports = { createApp, askClaude };
