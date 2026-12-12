'use strict';
// Profile repair (re-engineering Phase 0, owner decision D2, 2026-12-01). Profiles damaged by the old import behaviour
// (a bank account turned into a card, card statements and their rows attached to it, several cards merged into one debt
// named after the bank account) are repaired in the open: a dry-run preview first, an encrypted backup required, a full
// audit record, and an undo that puts every changed row back. Nothing is changed silently, and nothing here is specific
// to any bank, person or amount.
//
// How card statements are told apart without relying on any bank's name: statements of the same card chain together
// (each one opens at the balance the previous one closed at) and close on about the same day of the month. Where the
// document text is available, the issuer and the last four digits it prints are used as well.
const AC = require('./accounts');
const CASH_LEDGER_FORMATS = ['chime', 'wallet'];
const DEBT_REF_TABLES = [['transactions', 'debt_id'], ['goals', 'debt_id'], ['vfc_challenges', 'debt_id'], ['vfc_milestones', 'debt_id'], ['debt_peaks', 'debt_id']];
const r2 = n => Math.round(n * 100) / 100;
const dom = d => Number(String(d).slice(8, 10));

/* Account identity (Phase B, root cause R2). One issuer printed two ways ("Credit One Bank" and "CREDIT ONE BANK, N.A.") is the
   same issuer. Statements are never put together on the last four digits or matching balances alone: when the identity
   evidence is incomplete or disagrees, the person confirms, and the API refuses to file the group until they do. */
const normInst = s => { const t = String(s || '').toLowerCase().replace(/[.,'’]/g, ' ').replace(/\b(?:n ?a|inc|corp(?:oration)?|co|the|llc)\b/g, ' ').replace(/\s+/g, ' ').trim(); return t || null; };
function sameAccountDoubt(ids) {
  if (!ids || ids.length < 2) return null; const uniq = a => [...new Set(a)]; ids = ids.map(i => ({ ...i, institution: i.institution || i.issuer || null })); /* the issuer a card reader found counts as the institution */
  const l4 = uniq(ids.map(i => i.last4).filter(Boolean)); if (l4.length > 1) return { block: true, text: `These statements print different account numbers (ending ${l4.join(' and ')}). They are never filed into one account.` };
  const kinds = uniq(ids.map(i => i.kind).filter(k => k && k !== 'unknown')); if (kinds.length > 1) return { block: true, text: `These are different kinds of document (${kinds.map(k => k.replace('_', ' ')).join(' and ')}). They are never filed into one account.` };
  const why = []; const names = uniq(ids.map(i => i.institution).filter(Boolean)); if (uniq(names.map(normInst)).length > 1) why.push(`the issuer is printed as ${names.map(n => '"' + n + '"').join(' and ')}`);
  /* a statement is tied to the others by its number or by the same named issuer; one tied by neither joined on balances alone */
  const common = uniq(names.map(normInst)).length === 1 ? normInst(names[0]) : null; const loose = ids.filter(i => !i.last4 && !(common && normInst(i.institution) === common)).length;
  if (!l4.length && !names.length) why.push('none of them prints an account number or an issuer, so only their balances tie them together'); else if (loose) why.push(`${loose} of them print${loose === 1 ? 's' : ''} neither the account number nor the issuer`);
  return why.length ? { block: false, text: `Confirm these statements are the same account before filing: ${why.join(', and ')}. Nothing is put together on the last four digits or matching balances alone.` } : null;
}

// statements: [{ id, doc_id, period_start, period_end, opening, closing, format, text? }] -> groups, one per card
function groupCardStatements(statements, detect = () => ({})) {
  const st = [...statements].sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))); const groups = [];
  for (const s of st) { const d = detect(s) || {};
    const fit = g => { const last = g.items[g.items.length - 1];
      if (d.last4 && g.last4 && d.last4 !== g.last4) return -1; const instClash = d.institution && g.institution && normInst(d.institution) !== normInst(g.institution); if (instClash && !(d.last4 && g.last4 && d.last4 === g.last4)) return -1; /* same number, issuer read two ways: kept together, but only once you confirm */
      let score = 0; if (d.last4 && g.last4 === d.last4) score += 4; if (d.institution && g.institution && normInst(d.institution) === normInst(g.institution)) score += 2;
      if (s.opening != null && last.closing != null && Math.abs(Number(s.opening)) >= 0.01 && Math.abs(Number(s.opening) - Number(last.closing)) < 0.005) score += 3;
      const gap = Math.abs(dom(s.period_end) - dom(last.period_end)); if (Math.min(gap, 31 - gap) <= 2) score += 1; return score; };
    // joining a card needs strong evidence: the balance carrying over (3) or the same last four (4). The same issuer (2) or closing day (1)
    // alone never joins two statements - two cards from one issuer look alike. A tie between two cards is never decided here.
    const cands = groups.map(g => ({ g, sc: fit(g) })).filter(x => x.sc >= 3).sort((a, b) => b.sc - a.sc); const best = cands[0];
    if (best && cands[1] && cands[1].sc === best.sc) { best.g.ambiguous = (best.g.ambiguous || 0) + 1; cands[1].g.ambiguous = (cands[1].g.ambiguous || 0) + 1; }
    const near = groups.filter(g => fit(g) >= 1 && fit(g) < 3);
    if (best) { best.g.ids.push(d); best.g.items.push(s); best.g.institution ||= d.institution || null; best.g.last4 ||= d.last4 || null; best.g.issuer ||= d.issuer || null; }
    else groups.push({ ids: [d], items: [s], institution: d.institution || null, last4: d.last4 || null, issuer: d.issuer || null, closingDay: dom(s.period_end), possiblySameAs: near.length ? near.length : 0 }); }
  return groups.map((g, i) => { const newest = g.items[g.items.length - 1]; const who = g.institution || g.issuer;
    return { key: 'g' + (i + 1), suggestedName: who ? `${who} card${g.last4 ? ' ending ' + g.last4 : ''}` : `Card ${i + 1} (statements close around day ${g.closingDay})`, institution: g.institution, last4: g.last4, closingDay: g.closingDay,
      statements: g.items.map(x => ({ id: x.id, docId: x.doc_id, from: x.period_start, to: x.period_end, opening: x.opening, closing: x.closing })), newest: { to: newest.period_end, closing: newest.closing, docId: newest.doc_id },
      identifiedBy: [g.last4 ? 'the last four digits it prints' : null, g.institution ? 'the issuer it names' : null, g.items.length > 1 ? 'balances that carry from one statement to the next and the same closing day' : null].filter(Boolean),
      needsConfirmation: [g.ambiguous ? 'A statement here could also continue another card. Confirm these statements belong together before applying.' : null, (sameAccountDoubt(g.ids) || {}).text || null].filter(Boolean).join(' ') || null,
      note: g.possiblySameAs ? 'This may be the same card as another group (same issuer or closing day, but no balance carries over). It is kept separate; merge it later if it is the same card.' : null }; });
}

function makeRepair({ db, D, X, todayStr, applyTransfers }) {
  const now = () => new Date().toISOString();
  const docText = (uid, dek, docId) => { if (!dek || !docId) return null; const d = db.prepare('SELECT mime, iv, tag, data FROM documents WHERE id=? AND user_id=?').get(docId, uid); if (!d || !d.data || !/text|csv/.test(d.mime || 'text/plain')) return null; try { return D.decrypt(dek, d).toString('utf8'); } catch { return null; } };
  const detectFor = (uid, dek) => s => { const t = docText(uid, dek, s.doc_id); if (!t) return {}; const det = AC.detectAccount(t, '', { format: 'card' }); let issuer = null; try { issuer = X.parseCardStatement(t).issuerGuess || null; } catch {} return { institution: det.institution, last4: det.last4, issuer, text: t }; };
  // which accounts need repair, and what the repair would do (nothing is changed here)
  function scan(uid, dek) {
    const accts = db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid); const debts = db.prepare('SELECT * FROM debts WHERE user_id=?').all(uid); const items = [];
    for (const a of accts.filter(x => x.active !== 0)) { const sts = db.prepare('SELECT * FROM statements WHERE user_id=? AND account_id=?').all(uid, a.id); const inc = db.prepare("SELECT count(*) n FROM transactions WHERE user_id=? AND account_id=? AND category='Income' AND amount>0").get(uid, a.id).n;
      const isLiab = AC.LIAB_TYPES.includes(a.type); const bankEv = sts.some(s => CASH_LEDGER_FORMATS.includes(s.format)) || inc >= 2; const cardSts = sts.filter(s => s.format === 'card');
      const linkedDebt = a.debt_id ? debts.find(d => d.id === a.debt_id) : null; const namedDebts = debts.filter(d => String(d.name).trim().toLowerCase() === String(a.name).trim().toLowerCase());
      const retyped = isLiab && bankEv; const cashWithDebt = !isLiab && (linkedDebt || namedDebts.length || cardSts.length);
      if (!retyped && !cashWithDebt) continue;
      const groups = groupCardStatements(cardSts, detectFor(uid, dek)); const old = [...new Map([linkedDebt, ...namedDebts].filter(Boolean).map(d => [d.id, d])).values()];
      for (const g of groups) { const t = detectFor(uid, dek)({ doc_id: g.newest.docId }); let f = {}; if (t.text) { try { f = X.parseCardStatement(t.text).fields || {}; } catch {} } const val = k => f[k] ? f[k].value : null;
        const owed = g.newest.closing == null ? null : r2(-Number(g.newest.closing)); const prior = old.find(d => d.balance != null && owed != null && Math.abs(Number(d.balance) - owed) < 0.005);
        // a merged debt's terms may belong to another card, so they are never copied: the statement's own values, or unknown (the preview shows the old values to assign by hand)
        g.debt = { name: g.suggestedName, balance: owed, balanceDate: g.newest.to, apr: val('apr'), minPayment: val('min_payment'), limit: val('card_limit'), source: owed == null ? 'missing' : 'the newest statement', carriesFrom: prior ? prior.name : null,
          unknown: [val('apr') == null ? 'apr' : null, val('min_payment') == null ? 'minPayment' : null, val('card_limit') == null ? 'limit' : null].filter(Boolean) };
        g.rows = db.prepare(`SELECT count(*) n FROM transactions WHERE user_id=? AND account_id=? AND doc_id IN (${g.statements.map(() => '?').join(',') || 'NULL'})`).get(uid, a.id, ...g.statements.map(s => s.docId)).n; }
      // rows that cannot be traced to a statement (no link kept) are never guessed at: they stay where they are, and the preview says so
      const unlinked = cardSts.length ? db.prepare('SELECT count(*) n FROM transactions WHERE user_id=? AND account_id=? AND doc_id IS NULL').get(uid, a.id).n : 0;
      items.push({ accountId: a.id, name: a.name, unlinkedRows: unlinked, unlinkedNote: unlinked ? `${unlinked} row(s) on ${a.name} are not linked to any statement, so they cannot be told apart and stay on ${a.name}. "Read my statements again" sorts them with the corrected import.` : null, currentType: a.type, restoreType: retyped ? 'checking' : a.type, why: retyped ? `${a.name} is recorded as a ${a.type} but holds bank-account evidence${inc >= 2 ? ` (${inc} paycheck-like deposits)` : ''}${sts.some(s => CASH_LEDGER_FORMATS.includes(s.format)) ? ' and bank statements' : ''}.` : `${a.name} is a ${a.type} account with a card debt or card statements attached to it.`,
        keepsRows: db.prepare('SELECT count(*) n FROM transactions WHERE user_id=? AND account_id=?').get(uid, a.id).n - groups.reduce((s, g) => s + g.rows, 0), cards: groups, replacesDebts: old.map(d => ({ id: d.id, name: d.name, balance: d.balance, apr: d.apr, minPayment: d.min_payment, limit: d.card_limit, note: 'Its terms may mix several cards; assign them to the right card if you know them.' })) }); }
    return { items, needed: items.length > 0, note: items.length ? 'Nothing has been changed. Review each fix, download an encrypted backup, then apply. Every change can be undone.' : 'No damaged accounts were found.', limits: ['Card statements are told apart by the balances that carry from one statement to the next and their closing day, plus the issuer and last four digits when the text is stored. Check the grouping and the names before applying.', 'Values a statement does not show (APR, minimum, limit) stay unknown unless the earlier debt already had them.'] };
  }
  // apply the scanned plan, with the person's changes (names, account type) - only after a backup
  function apply(uid, dek, b) {
    if (b.backupConfirmed !== true) return { status: 400, error: 'Download an encrypted backup first, then confirm it.' };
    const plan = scan(uid, dek); if (!plan.needed) return { status: 200, nothing: true, note: plan.note };
    const ov = b.overrides || {}; const amb = plan.items.flatMap(it => it.cards).filter(g => g.needsConfirmation && !(ov[g.key] || {}).confirmed); if (amb.length) return { status: 400, error: `Confirm ${amb.length === 1 ? 'the card group' : amb.length + ' card groups'} marked check first: ${amb.map(g => g.suggestedName).join(', ')}.`, needsConfirmation: amb.map(g => g.key) };
    const before = { accounts: [], statements: [], transactions: [], debts: [], refs: [] }; const created = { accounts: [], debts: [] }; const t0 = now();
    db.exec('BEGIN'); try {
      for (const it of plan.items) { const a = db.prepare('SELECT * FROM accounts WHERE id=?').get(it.accountId); before.accounts.push(a);
        const typ = AC.TYPES.includes((ov[it.accountId] || {}).type) ? ov[it.accountId].type : it.restoreType; db.prepare('UPDATE accounts SET type=?, debt_id=NULL WHERE id=?').run(typ, a.id);
        for (const old of it.replacesDebts) { const d = db.prepare('SELECT * FROM debts WHERE id=?').get(old.id); if (d && !before.debts.some(x => x.id === d.id)) before.debts.push(d); }
        const newDebtFor = {};
        for (const g of it.cards) { const nm = String((ov[g.key] || {}).name || g.suggestedName).slice(0, 40);
          const na = Number(db.prepare("INSERT INTO accounts(user_id,name,type,institution,last4,balance_prov,active,created) VALUES(?,?,'credit card',?,?,'missing',1,?)").run(uid, nm, g.institution, g.last4, now()).lastInsertRowid); created.accounts.push(na);
          for (const s of g.statements) { before.statements.push(db.prepare('SELECT * FROM statements WHERE id=?').get(s.id)); db.prepare('UPDATE statements SET account_id=? WHERE id=?').run(na, s.id);
            for (const tx of db.prepare('SELECT id, account_id, debt_id FROM transactions WHERE user_id=? AND account_id=? AND doc_id=?').all(uid, a.id, s.docId)) { before.transactions.push(tx); db.prepare('UPDATE transactions SET account_id=? WHERE id=?').run(na, tx.id); } }
          if (g.debt.balance != null) { const o2 = ov[g.key] || {}; const num = v => v == null || v === '' || !(Number(v) >= 0) ? null : Number(v); const dd = { ...g.debt, apr: num(o2.apr) ?? g.debt.apr, minPayment: num(o2.minPayment) ?? g.debt.minPayment, limit: num(o2.limit) ?? g.debt.limit }; const nd = Number(db.prepare('INSERT INTO debts(user_id,name,balance,apr,min_payment,card_limit,prov_balance,prov_apr,balance_date,source_doc,source_date) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(uid, nm, dd.balance, dd.apr, dd.minPayment, dd.limit, 'verified', dd.apr != null ? 'verified' : 'missing', dd.balanceDate, g.newest.docId || null, dd.balanceDate).lastInsertRowid);
            created.debts.push(nd); db.prepare('UPDATE accounts SET debt_id=? WHERE id=?').run(nd, na); if (dd.carriesFrom) { const od = it.replacesDebts.find(x => x.name === dd.carriesFrom); if (od) newDebtFor[od.id] = nd; } } }
        // references to a replaced debt follow the card it really was (matched by balance); otherwise they are cleared, and listed for undo
        for (const old of it.replacesDebts) { const to = newDebtFor[old.id] || null;
          for (const [tb, col] of DEBT_REF_TABLES) { let rows = []; try { rows = db.prepare(`SELECT rowid AS rid, ${col} AS v FROM ${tb} WHERE user_id=? AND ${col}=?`).all(uid, old.id); } catch { continue; }
            for (const r of rows) { before.refs.push({ table: tb, col, rid: r.rid, value: r.v }); if (tb === 'vfc_milestones' && to == null) continue; try { db.prepare(`UPDATE ${tb} SET ${col}=? WHERE rowid=?`).run(to, r.rid); } catch {} } }
          db.prepare('DELETE FROM debts WHERE id=? AND user_id=?').run(old.id, uid); } }
      const lid = Number(db.prepare("INSERT INTO repair_log(user_id,kind,created,status,plan,before,after) VALUES(?,'repair',?,'applied',?,?,?)").run(uid, t0, JSON.stringify({ items: plan.items, overrides: ov }), JSON.stringify(before), JSON.stringify(created)).lastInsertRowid);
      D.audit(db, uid, 'profile_repair', `log ${lid}: ${plan.items.length} account(s), ${created.accounts.length} card(s)`); db.exec('COMMIT');
      if (applyTransfers) applyTransfers(uid); return { status: 200, id: lid, created, note: 'Repaired. Your earlier records are kept in the repair log, and Undo puts them back exactly.' };
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} return { status: 500, error: 'The repair did not happen; nothing was changed. (' + String(e.message).slice(0, 120) + ')' }; }
  }
  // guided re-import: clears what came from documents (keeping the documents themselves, goals, budgets, bills, preferences,
  // manual entries and anything you typed), so the statements can be read again by the corrected import
  function reimportPlan(uid) {
    const docs = db.prepare('SELECT id, name, mime, created, (data IS NOT NULL) AS kept FROM documents WHERE user_id=? ORDER BY id').all(uid);
    const rows = db.prepare('SELECT count(*) n FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').get(uid).n; const sts = db.prepare('SELECT count(*) n FROM statements WHERE user_id=?').get(uid).n;
    const debts = db.prepare("SELECT id, name FROM debts WHERE user_id=? AND (source_doc IS NOT NULL OR id IN (SELECT debt_id FROM accounts WHERE user_id=? AND debt_id IS NOT NULL AND current_balance IS NULL))").all(uid, uid);
    return { documents: docs.map(d => ({ id: d.id, name: d.name, created: d.created, kept: !!d.kept, readAgain: /text|csv/.test(d.mime || 'text/plain') ? 'read again automatically' : 'add the file again (the stored copy is kept as evidence)' })),
      clears: { transactionsFromDocuments: rows, statements: sts, debtsFromStatements: debts.map(d => d.name) }, keeps: ['goals and their contributions', 'budgets and bills', 'preferences and profile facts', 'manual entries', 'balances and debts you typed', 'the stored documents', 'plans, decisions and history'],
      note: 'Nothing has been changed. Download an encrypted backup, then confirm. Undo puts everything back.' };
  }
  function reimport(uid, b, ingest) {
    if (b.backupConfirmed !== true) return { status: 400, error: 'Download an encrypted backup first, then confirm it.' };
    const before = { transactions: db.prepare('SELECT * FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').all(uid), statements: db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid), accounts: db.prepare('SELECT * FROM accounts WHERE user_id=?').all(uid),
      debts: db.prepare("SELECT * FROM debts WHERE user_id=? AND (source_doc IS NOT NULL OR id IN (SELECT debt_id FROM accounts WHERE user_id=? AND debt_id IS NOT NULL AND current_balance IS NULL))").all(uid, uid) };
    db.exec('BEGIN'); try {
      db.prepare('DELETE FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').run(uid); db.prepare('DELETE FROM statements WHERE user_id=?').run(uid);
      for (const d of before.debts) { db.prepare('UPDATE accounts SET debt_id=NULL WHERE debt_id=? AND user_id=?').run(d.id, uid); db.prepare('DELETE FROM debts WHERE id=?').run(d.id); }
      // accounts that held only document data return to having no evidence; their type and identity can be set again by the next document
      for (const a of before.accounts) { const left = db.prepare('SELECT count(*) n FROM transactions WHERE account_id=?').get(a.id).n; if (!left && a.current_balance == null) db.prepare("UPDATE accounts SET active=CASE WHEN id=(SELECT min(id) FROM accounts WHERE user_id=?) THEN 1 ELSE 0 END, type=CASE WHEN id=(SELECT min(id) FROM accounts WHERE user_id=?) THEN 'checking' ELSE type END, institution=NULL, last4=NULL, name=CASE WHEN id=(SELECT min(id) FROM accounts WHERE user_id=?) THEN 'Main account' ELSE name END WHERE id=?").run(uid, uid, uid, a.id); }
      const lid = Number(db.prepare("INSERT INTO repair_log(user_id,kind,created,status,plan,before,after) VALUES(?,'reimport',?,'applied',?,?,?)").run(uid, now(), JSON.stringify(reimportPlan(uid)), JSON.stringify(before), JSON.stringify({})).lastInsertRowid); db.exec('COMMIT');
      // read the stored text documents again with the corrected import; anything that needs an answer becomes a question, never a guess
      const report = []; for (const d of db.prepare('SELECT id, name, mime FROM documents WHERE user_id=? ORDER BY id').all(uid)) report.push({ id: d.id, name: d.name, ...ingest(d) });
      D.audit(db, uid, 'profile_reimport', `log ${lid}`); return { status: 200, id: lid, report, note: 'Cleared and read again. Files that could not be read here are listed - add them again from Add statements.' };
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} return { status: 500, error: 'Nothing was changed. (' + String(e.message).slice(0, 120) + ')' }; }
  }
  function undo(uid, id) {
    const lg = db.prepare('SELECT * FROM repair_log WHERE id=? AND user_id=?').get(Number(id), uid); if (!lg) return { status: 404, error: 'Not found.' }; if (lg.status === 'undone') return { status: 200, already: true };
    const bf = JSON.parse(lg.before || '{}'), af = JSON.parse(lg.after || '{}'); const put = (tb, row) => { const cols = Object.keys(row); db.prepare(`INSERT OR REPLACE INTO ${tb}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).run(...cols.map(c => row[c])); };
    db.exec('BEGIN'); try {
      if (lg.kind === 'repair') { for (const tx of bf.transactions || []) db.prepare('UPDATE transactions SET account_id=?, debt_id=? WHERE id=?').run(tx.account_id, tx.debt_id, tx.id); for (const s of bf.statements || []) put('statements', s);
        for (const d of bf.debts || []) put('debts', d); for (const r of bf.refs || []) { try { db.prepare(`UPDATE ${r.table} SET ${r.col}=? WHERE rowid=?`).run(r.value, r.rid); } catch {} } for (const a of bf.accounts || []) put('accounts', a);
        for (const d of af.debts || []) db.prepare('DELETE FROM debts WHERE id=? AND user_id=?').run(d, uid); for (const a of af.accounts || []) db.prepare('DELETE FROM accounts WHERE id=? AND user_id=?').run(a, uid); }
      else { db.prepare('DELETE FROM transactions WHERE user_id=? AND doc_id IS NOT NULL').run(uid); db.prepare('DELETE FROM statements WHERE user_id=?').run(uid); for (const tx of bf.transactions || []) put('transactions', tx); for (const s of bf.statements || []) put('statements', s);
        for (const d of bf.debts || []) put('debts', d); const keep = new Set((bf.accounts || []).map(a => a.id)); for (const a of db.prepare('SELECT id FROM accounts WHERE user_id=?').all(uid)) if (!keep.has(a.id)) db.prepare('DELETE FROM accounts WHERE id=?').run(a.id); for (const a of bf.accounts || []) put('accounts', a); }
      db.prepare("UPDATE repair_log SET status='undone', undone=? WHERE id=?").run(now(), lg.id); D.audit(db, uid, 'profile_repair_undo', String(lg.id)); db.exec('COMMIT'); if (applyTransfers) applyTransfers(uid); return { status: 200, ok: true, note: 'Undone - your records are exactly as they were before.' };
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} return { status: 500, error: 'Undo did not happen; nothing was changed. (' + String(e.message).slice(0, 120) + ')' }; }
  }
  const log = uid => db.prepare('SELECT id, kind, created, status, undone FROM repair_log WHERE user_id=? ORDER BY id DESC').all(uid);
  return { scan, apply, reimportPlan, reimport, undo, log };
}
module.exports = { makeRepair, groupCardStatements, sameAccountDoubt, normInst };
