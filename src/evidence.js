'use strict';
// Financial Evidence Center (real-world validation, 2026-12-05): why the Vault believes each number. Nothing here computes a
// new financial figure. It gathers the figures the engines already use (picture, DNA, debt plan, Payday, forecast), and for each
// one says where it came from (the documents and rows behind it), the formula, the assumptions, and whether it is VERIFIED
// (printed on a document or entered or confirmed by you), CALCULATED (plain arithmetic on verified figures), an ESTIMATE
// (depends on an assumption no document shows) or UNKNOWN (missing; never filled in by a guess).
const r2 = n => Math.round(n * 100) / 100; const sum = a => a.reduce((x, y) => x + y, 0);
const VERIFIED = 'verified', CALC = 'calculated', EST = 'estimate', UNK = 'unknown', HELD = 'held'; const FIG = require('./figure');
const OWN = t => (t.pair_id && ['auto', 'yes', 'mark'].includes(t.xfer)) || ['yes', 'mark'].includes(t.xfer);
const dayAfter = d => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !['bill', 'payment', 'monthly', 'autopay', 'card'].includes(w));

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

function build(c) {
  const { today, docs, outcomes = {}, statements = [], accounts = [], debts = [], txs = [], terms = {}, pic = {}, dna = {}, plan = {}, payday = {}, fc = {} } = c;
  const acctOf = id => accounts.find(a => a.id === id) || null; const docName = id => (docs.find(d => d.id === id) || {}).name || (id ? 'document ' + id : 'entered by you');
  const rowsOf = id => txs.filter(t => t.doc_id === id);
  const ev = t => ({ id: t.id, date: t.date, description: t.description, amount: t.amount, account: (acctOf(t.account_id) || {}).name || null, document: docName(t.doc_id) });

  /* 1. every document */
  const docRows = docs.map(d => { const o = outcomes[d.id] || null; const mine = rowsOf(d.id); const st = statements.filter(s => s.doc_id === d.id); const s0 = st[0] || null; const a = s0 ? acctOf(s0.account_id) : mine[0] ? acctOf(mine[0].account_id) : null;
    const excluded = mine.filter(OWN).length, debtPay = mine.filter(t => !OWN(t) && t.debt_id).length, waiting = mine.filter(t => t.xfer === 'maybe').length; const found = o && o.found || 0;
    const ps = plainStatus(d, o, mine.length);
    return { id: d.id, name: d.name, status: ps.label, statusKey: ps.key, statusWhy: ps.why, original: d.original, what: d.what || (o && o.what) || null,
      institution: a ? a.institution || null : null, accountType: a ? a.type : o && o.kind === 'loan_statement' ? 'loan' : null, last4: a ? a.last4 || null : null, account: a ? a.name : null,
      period: s0 ? { start: s0.period_start, end: s0.period_end } : null, opening: s0 ? s0.opening : null, closing: s0 ? s0.closing : null, reconciles: s0 ? (s0.reconciles == null ? null : !!s0.reconciles) : o ? o.reconciles ?? null : null,
      counts: { extracted: found, imported: mine.length, duplicates: Math.max(0, found - mine.length), excludedTransfers: excluded, debtPayments: debtPay, waitingForYou: waiting, repeatUploads: o && o.duplicateUploads || 0 } }; });
  const count = k => docRows.filter(d => d.statusKey === k).length;
  const docSummary = { uploaded: docRows.length, imported: count('imported'), reviewed: count('reviewed'), partial: count('partial'), duplicate: count('duplicate'), extracted: count('extracted'), unsupported: count('unsupported'), unreadable: count('unreadable'), held: count('held'), setAside: count('set aside'), notRecorded: count('uploaded') };
  docSummary.reconciled = docRows.filter(d => (d.statusKey === 'imported' && d.reconciles === true) || d.statusKey === 'reviewed' || d.statusKey === 'duplicate').length;
  docSummary.needsReview = docRows.filter(d => ['partial', 'extracted', 'unsupported', 'unreadable', 'held', 'uploaded'].includes(d.statusKey) || (d.statusKey === 'imported' && d.reconciles !== true)).length;

  /* 2. statement chains per account: order, gaps, overlaps, balances that carry over */
  const chains = accounts.filter(a => a.active !== 0).map(a => { const ss = statements.filter(s => s.account_id === a.id && s.period_end).sort((x, y) => String(x.period_end).localeCompare(String(y.period_end))); const issues = [];
    for (let i = 1; i < ss.length; i++) { const p = ss[i - 1], n = ss[i];
      if (n.period_start && n.period_start > dayAfter(p.period_end)) issues.push({ kind: 'gap', text: `No statement on file from ${dayAfter(p.period_end)} to ${n.period_start}. Rows and balances for those dates are missing.` });
      else if (n.period_start && n.period_start <= p.period_end) issues.push({ kind: 'overlap', text: `${docName(n.doc_id)} (${n.period_start} to ${n.period_end}) overlaps ${docName(p.doc_id)} (${p.period_start} to ${p.period_end}). Rows on the shared dates are stored once.` });
      if (p.closing != null && n.opening != null && Math.abs(p.closing - n.opening) >= 0.005 && n.period_start === dayAfter(p.period_end)) issues.push({ kind: 'break', text: `The statement ending ${p.period_end} closes at ${p.closing.toFixed(2)}, but the next one opens at ${n.opening.toFixed(2)}.` }); }
    for (const s of ss.filter(s => s.reconciles === 0)) issues.push({ kind: 'unreconciled', text: `${docName(s.doc_id)}: its rows do not add up to its own opening and closing balances.` });
    return { accountId: a.id, account: a.name, type: a.type, institution: a.institution || null, last4: a.last4 || null, statements: ss.map(s => ({ document: docName(s.doc_id), docId: s.doc_id, start: s.period_start, end: s.period_end, opening: s.opening, closing: s.closing, reconciles: s.reconciles == null ? null : !!s.reconciles })), issues }; });

  /* 3. figures, each with its status, source, formula and evidence */
  const figures = [];
  /* the data contract (Phase A): a held or unknown figure carries no number, and a figure with no number is unknown (or held) */
  const fig = (key, group, label, value, status, source, formula, evidence = [], extra = {}) => { const st = status === HELD || status === UNK ? status : value == null ? UNK : status; figures.push({ key, group, label, value: st === HELD || st === UNK ? null : value, status: st, source, formula, evidence, ...extra }); };

  /* balances and available cash */
  for (const a of (pic.accounts || [])) { const ch = chains.find(x => x.accountId === a.id); const last = ch && ch.statements[ch.statements.length - 1];
    const status = a.balance == null ? UNK : a.source === 'statement' || a.source === 'you entered it' || a.source === 'linked debt' ? VERIFIED : EST;
    fig('balance:' + a.id, 'Balances', `${a.name} balance`, a.balance, status, a.balance == null ? 'No statement or balance on file.' : a.source === 'statement' ? `Closing balance printed on ${last ? last.document : 'its newest statement'} (${a.balanceDate})` : a.source === 'linked debt' ? 'Balance of the debt linked to this card (see Debts)' : `${a.source}${a.balanceDate ? ' on ' + a.balanceDate : ''}`,
      a.source === 'statement' ? 'statement closing balance, as printed' : null, [], { asOf: a.balanceDate || null, chainIssues: ch ? ch.issues : [] }); }
  const cashAccts = (pic.accounts || []).filter(a => a.role === 'asset'); const cashUnknown = cashAccts.filter(a => a.balance == null);
  fig('cash', 'Balances', 'Savings and available cash (all accounts you hold)', pic.cash ? pic.cash.known : null, cashUnknown.length ? EST : CALC, cashAccts.map(a => `${a.name} ${a.balance == null ? 'unknown' : a.balance.toFixed(2)}`).join('; '), 'sum of the newest verified balance of every checking, savings, wallet and cash account', [],
    { asOf: pic.cash ? pic.cash.asOf : null, note: cashUnknown.length ? `${cashUnknown.length} account(s) have no balance on file and are not included.` : null });
  const sav = cashAccts.filter(a => a.type === 'savings'); fig('savings', 'Balances', 'Savings', sav.length ? r2(sum(sav.map(a => a.balance || 0))) : null, sav.length ? (sav.every(a => a.balance != null) ? CALC : EST) : UNK, sav.length ? sav.map(a => a.name).join('; ') : 'No savings account on file.', 'sum of savings account balances');

  /* income */
  const inc = pic.income || {}; const streams = inc.streams || [];
  for (const s of streams) { const key = words(s.label); const deps = txs.filter(t => t.amount > 0 && !OWN(t) && words(t.description).some(w => key.includes(w))).sort((x, y) => x.date.localeCompare(y.date));
    const amts = deps.map(t => t.amount); const lo = amts.length ? Math.min(...amts) : null, hi = amts.length ? Math.max(...amts) : null; const varies = amts.length > 1 && hi - lo > Math.max(1, 0.01 * hi);
    fig('income:' + s.label, 'Income', `Income: ${s.label}`, s.monthly, CALC, `${s.count} deposits on your statements (${s.why})`, `${s.mean.toFixed(2)} average deposit x ${({ weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 })[s.frequency] || '?'} a year / 12`, deps.map(ev),
      { frequency: s.frequency, perPaycheck: s.mean, next: s.next || null, review: [varies ? `Paycheck amounts vary from ${lo.toFixed(2)} to ${hi.toFixed(2)}; the monthly figure uses their average. Confirm what a normal paycheck is.` : null, /no statement on file/.test(s.why || '') ? 'The pay schedule was read across months with no statement on file. Confirm you were paid as usual in those months.' : null].filter(Boolean).join(' ') || null }); }
  if (!streams.length) fig('income', 'Income', 'Monthly income', inc.monthly ?? null, inc.monthly == null ? UNK : inc.source === 'you entered it' ? VERIFIED : EST, inc.source || 'No paychecks found on your statements and none entered.', inc.basis || null);
  fig('income:total', 'Income', 'Monthly income used in every plan', inc.monthly ?? null, inc.monthly == null ? UNK : streams.length ? CALC : VERIFIED, inc.source || 'none', inc.basis || null, [], { frequency: inc.frequency || null, nextPayday: inc.nextPayday || null, mismatch: inc.mismatch || null, calendarMonths: inc.byMonth || null });

  /* recurring bills and obligations */
  const obl = pic.obligations || {};
  for (const b of (obl.bills || [])) { const key = words(b.name); const rows = txs.filter(t => t.amount < 0 && !OWN(t) && key.length && words(t.description).some(w => key.includes(w))).sort((x, y) => x.date.localeCompare(y.date));
    fig('bill:' + b.name, 'Obligations', `${b.name}`, b.monthly, /confirmed|you entered/i.test(b.source || '') ? VERIFIED : EST, b.source || '', `${b.frequency || 'monthly'} amount${b.frequency && b.frequency !== 'monthly' ? ' converted to a monthly figure' : ''}`, rows.map(ev), { dueDay: b.dueDay || null }); }
  if (obl.proposals && obl.proposals.length) fig('bills:proposed', 'Obligations', 'Regular payments found but not confirmed', obl.pendingMonthly || 0, EST, `${obl.proposals.length} found on your statements and waiting for your confirmation; not counted until you confirm`, null);
  fig('bills:total', 'Obligations', 'Monthly obligations (bills + debt minimums)', obl.monthly ?? null, obl.state === 'on file' ? CALC : UNK, `bills ${obl.billsMonthly ?? '?'} + debt minimums ${obl.debtMinimums ?? '?'}`, 'confirmed bills per month + every debt\'s minimum payment');

  /* cards and loans */
  for (const d of (pic.debts || [])) { const row = debts.find(x => x.id === d.id) || {}; const a = accounts.find(x => x.debt_id === d.id); const fromDoc = row.source_doc ? docName(row.source_doc) : null; const tt = row.source_doc ? terms[row.source_doc] : null; const isCard = a && a.type === 'credit card' || d.limit != null;
    const pv = (v, prov) => v == null ? UNK : prov === 'verified' ? VERIFIED : prov === 'missing' ? UNK : EST;
    const balSt = pv(d.balance, row.prov_balance || (fromDoc ? 'verified' : 'estimated')); const aprSt = pv(d.apr, row.prov_apr);
    const minSt = d.minPayment == null ? UNK : tt && tt.min === d.minPayment ? VERIFIED : fromDoc || row.prov_balance === 'verified' ? VERIFIED : EST; const limSt = !isCard ? 'not applicable' : d.limit == null ? UNK : VERIFIED;
    const src = fromDoc ? `${fromDoc} (statement date ${row.source_date || d.asOf || '?'})` : d.source || 'entered by you';
    fig('debt:' + d.id, isCard ? 'Credit cards' : 'Loans', d.name, d.balance, balSt, src, isCard ? 'new balance printed on the newest statement' : 'principal balance as printed or entered', a ? txs.filter(t => t.account_id === a.id).sort((x, y) => x.date.localeCompare(y.date)).map(ev) : [],
      { kind: isCard ? 'card' : 'loan', apr: { value: d.apr, status: aprSt }, minPayment: { value: d.minPayment, status: minSt }, limit: { value: isCard ? d.limit : null, status: limSt }, utilization: isCard && d.limit ? r2(d.balance / d.limit * 100) : null, dueDay: d.dueDay || null, asOf: d.asOf || null }); }

  /* transfers between your own accounts, and card payments */
  const pairs = {}; for (const t of txs.filter(t => t.pair_id && ['auto', 'yes', 'mark'].includes(t.xfer))) (pairs[t.pair_id] ||= []).push(t);
  const transfers = Object.values(pairs).filter(p => p.length === 2).map(p => { const out = p.find(t => t.amount < 0) || p[0], inn = p.find(t => t !== out); const ta = acctOf(inn.account_id) || {};
    return { date: out.date, amount: Math.abs(out.amount), from: (acctOf(out.account_id) || {}).name, to: ta.name, kind: ['credit card', 'loan'].includes(ta.type) ? 'card or loan payment' : 'own-account transfer', how: out.xfer === 'auto' ? 'matched automatically (same amount, opposite sides, within days)' : 'you confirmed it', rows: [ev(out), ev(inn)] }; }).sort((x, y) => x.date.localeCompare(y.date));
  const oneSided = txs.filter(t => !t.pair_id && ['yes', 'mark'].includes(t.xfer)).map(ev); const waiting = txs.filter(t => t.xfer === 'maybe').map(ev);
  const debtPays = txs.filter(t => t.debt_id && !OWN(t)).map(t => ({ ...ev(t), debt: (debts.find(d => d.id === t.debt_id) || {}).name || null }));

  /* spending */
  const sp = pic.spending || {}; const ess = sp.essentials || {}; const flex = sp.byCategory || {}; const disc = Object.fromEntries(Object.entries(flex).filter(([k]) => !(k in ess)));
  fig('spend:essential', 'Spending', 'Essential spending per month (groceries, gas, medical and similar)', sp.essentialsMonthly ?? null, sp.flexibleMonthly == null ? UNK : CALC, `average of ${(pic.monthsCovered || []).length} month(s): ${(pic.monthsCovered || []).join(', ')}`, Object.entries(ess).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' + ') || null);
  fig('spend:discretionary', 'Spending', 'Discretionary spending per month', sp.flexibleMonthly == null ? null : r2(sp.flexibleMonthly - (sp.essentialsMonthly || 0)), sp.flexibleMonthly == null ? UNK : CALC, sp.basis || '', Object.entries(disc).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' + ') || null, [], { byMonth: sp.flexByMonth || null });
  const ds = pic.debtState || { complete: true, waitingDocuments: [] }; const cardsWaiting = (ds.waitingDocuments || []).length;
  fig('spend:cards', 'Spending', 'Purchases on credit cards per month', sp.cardChargesMonthly ?? null, cardsWaiting || sp.cardChargesMonthly == null ? UNK : CALC, cardsWaiting ? `${cardsWaiting} card or loan statement(s) are waiting to be filed, so card purchases are not known yet` : 'rows on your card statements, other than payments, interest and fees', obl.debtMinimums != null ? 'not added to the spending above: they are paid off through your card payments, and the cards\' minimums are in your obligations' : 'not added to the spending above: they are paid off through your card payments; the cards\' minimums are not known yet');
  const mb = sp.moneyBack || { counted: [], notMatched: [] };
  if (mb.counted.length) fig('spend:moneyback', 'Spending', 'Refunds, reversals and reimbursements counted against the purchase they return', r2(sum(mb.counted.map(t => t.amount))), CALC, `${mb.counted.length} matched to an earlier purchase (same merchant, or a reimbursement of exactly that amount)`, 'subtracted from spending in the month the money came back, in the category of the purchase it returns', mb.counted.map(t => ({ ...t, document: docName((txs.find(x => x.id === t.id) || {}).doc_id), account: (acctOf((txs.find(x => x.id === t.id) || {}).account_id) || {}).name || null })));
  if (mb.notMatched.length) fig('spend:moneyback-unmatched', 'Spending', 'Money back not matched to a purchase', r2(sum(mb.notMatched.map(t => t.amount))), EST, 'counted as neither income nor spending', null, mb.notMatched.map(t => ({ ...t, document: docName((txs.find(x => x.id === t.id) || {}).doc_id), account: (acctOf((txs.find(x => x.id === t.id) || {}).account_id) || {}).name || null })), { review: `${mb.notMatched.length} refund or reimbursement row(s) match no purchase on file. They are not counted as income or as lower spending. Check what each one repaid.` });
  fig('spend:essentials-total', 'Spending', 'All essential costs per month (bills + minimums + essential spending)', pic.essentialsMonthly ?? null, pic.essentialsMonthly == null ? UNK : CALC, 'used by Payday and the emergency-fund target', 'bills + debt minimums + essential spending');

  /* margin, safe to spend, payoff */
  const mg = pic.margin || {};
  const mgHeld = mg.held && [].concat(mg.held).some(c => c !== 'MISSING_INPUTS');
  fig('margin', 'Plan', 'Monthly financial margin', mg.monthly ?? null, mgHeld ? HELD : mg.monthly == null ? UNK : mg.flexibleUnknown ? EST : CALC, mgHeld ? FIG.holdText(mg.held) : mg.monthly == null ? `Not known yet: needs ${(mg.missing || []).join(', ') || 'more information'}.` : `range ${mg.low ?? '?'} to ${mg.high ?? '?'} (your lowest and highest spending month)`, mg.basis || null, [], { missing: mg.missing || [] });
  const sts = fc.safeToSpend || {};
  fig('safe', 'Plan', `Safe to spend until ${sts.through || fc.through || '?'}`, sts.status === 'ok' ? sts.amount : null, sts.status === 'ok' ? EST : UNK, sts.limitedBy ? `limited by ${sts.limitedBy.event} on ${sts.limitedBy.date}` : (sts.notes || []).join(' ') || sts.status || '', 'lowest forecast cash balance from today to the next payday after it, after every bill, minimum and essential; minus the reserve', [], { assumptions: ['Bills, minimums and paychecks arrive on their usual dates and amounts.', 'Essential spending continues at your average.'], gate: fc.gate || null, notCounted: fc.notCounted || [] });
  const res0 = (plan.results || {})[plan.strategy] || null;
  const payoffKnown = !!(res0 && res0.debtFreeDate) && ds.complete !== false;
  fig('payoff', 'Plan', `Debt-free date (${plan.strategy || 'no strategy'})`, payoffKnown ? res0.debtFreeDate : null, payoffKnown ? EST : UNK, ds.complete === false ? 'Not known: cards or loans shown in your documents are not on file yet.' : res0 && res0.debtFreeDate ? `${res0.months} months, total interest ${res0.totalInterest}` : 'no debts with known balances', `monthly budget ${plan.budget ?? '?'} = minimums ${plan.minimums ?? '?'} + extra ${plan.extra ?? 0}`, [], { assumptions: plan.assumptions || [], perDebt: res0 ? res0.perDebt : null, held: !!(res0 && res0.held), issues: plan.issues || [] });

  /* Financial MRI and DNA */
  const mri = dna.mri || {};
  for (const dm of (mri.dims || [])) fig('mri:' + dm.key, 'Financial MRI', dm.label, dm.score ?? null, dm.status === 'known' ? CALC : UNK, dm.status === 'known' ? 'your own statements and confirmed figures' : `not known yet: needs ${dm.need || 'more data'}`, dm.formula || null);
  if (mri.overall != null) fig('mri:overall', 'Financial MRI', `Overall (${mri.grade || ''})`, mri.overall, CALC, mri.overallBasis || '', 'average of the areas with enough evidence; areas without it are left out, not scored');
  const prof = (dna.profiles || []).map(p => ({ name: p.name || p.key, why: p.why || p.evidence || null }));

  /* 4. verification status by area */
  const area = (name, status, why) => ({ area: name, status, why });
  const cashChains = chains.filter(c0 => !['credit card', 'loan'].includes(c0.type) && c0.statements.length); const cashIssues = cashChains.flatMap(c0 => c0.issues.map(i => `${c0.account}: ${i.text}`));
  const unknownBal = (pic.accounts || []).filter(a => a.balance == null);
  const verification = [
    area('Account balances', !cashChains.length ? 'Unknown' : cashIssues.length || unknownBal.length ? 'Review required' : 'Reconciled', !cashChains.length ? 'No bank, savings or wallet statement is on file.' : [...cashIssues, ...unknownBal.map(a => `${a.name}: no balance on file`)].join(' ') || 'Every statement adds up to its own totals, and each one opens where the one before it closed.'),
    area('Income', inc.monthly == null ? 'Unknown' : figures.some(f => f.group === 'Income' && f.review) || inc.mismatch ? 'Review required' : 'Reconciled', inc.monthly == null ? 'No income found or entered.' : figures.filter(f => f.group === 'Income' && f.review).map(f => f.review).join(' ') || (inc.mismatch ? String(inc.mismatch.text || inc.mismatch) : `${inc.basis || ''}`)),
    area('Recurring obligations', obl.state !== 'on file' ? 'Unknown' : obl.proposals && obl.proposals.length ? 'Review required' : 'Reconciled', obl.state !== 'on file' ? 'No regular payments confirmed yet.' : obl.proposals && obl.proposals.length ? `${obl.proposals.length} regular payment(s) found and waiting for your confirmation.` : `${(obl.bills || []).length} confirmed from your statements or entered by you.`),
    area('Debt balances', !(pic.debts || []).length ? 'Unknown' : figures.filter(f => f.key.startsWith('debt:')).some(f => f.status !== VERIFIED || f.apr.status !== VERIFIED || f.minPayment.status !== VERIFIED) ? 'Review required' : 'Reconciled', !(pic.debts || []).length ? 'No debts on file.' : figures.filter(f => f.key.startsWith('debt:')).map(f => { const miss = [['balance', f.status], ['APR', f.apr.status], ['minimum payment', f.minPayment.status]].filter(x => x[1] !== VERIFIED).map(x => `${x[0]} ${x[1]}`); return miss.length ? `${f.label}: ${miss.join(', ')}.` : ''; }).filter(Boolean).join(' ') || 'Balance, APR and minimum payment of every debt are printed on its statement or entered by you.'),
    area('Spending', sp.flexibleMonthly == null ? 'Unknown' : cashIssues.length || waiting.length ? 'Review required' : 'Reconciled', sp.flexibleMonthly == null ? 'No spending on file.' : waiting.length ? `${waiting.length} row(s) may be transfers between your own accounts and wait for your answer; they are not counted as spending until you answer.` : cashIssues.length ? 'Spending comes from statements with gaps or that do not reconcile (see Account balances).' : 'From reconciled statements; transfers between your own accounts and debt payments are excluded.'),
    area('Transfers between your accounts', waiting.length ? 'Review required' : 'Reconciled', `${transfers.length} matched pair(s)${oneSided.length ? `, ${oneSided.length} to an account with no statement here` : ''}${waiting.length ? `, ${waiting.length} waiting for your answer` : ''}.`),
    area('Unsupported or unread documents', docSummary.needsReview ? 'Review required' : 'Reconciled', docSummary.needsReview ? docRows.filter(d => ['partial', 'extracted', 'unsupported', 'unreadable', 'held', 'uploaded'].includes(d.statusKey)).map(d => `${d.name}: ${d.status}.`).join(' ') : 'None.') ];

  /* 5. missing information, assumptions, and figures to confirm by hand */
  const missing = [], confirm = [], assumptions = [];
  for (const f of figures) { if (f.status === UNK) missing.push(`${f.label}: unknown. ${f.source || ''}`.trim()); if (f.status === HELD) confirm.push(`${f.label}: ${f.source || 'held until you answer.'}`); if (f.apr && f.apr.status === UNK) missing.push(`${f.label}: APR unknown. It is not estimated; interest and the payoff date for it are held until you enter it.`); if (f.minPayment && f.minPayment.status === UNK) missing.push(`${f.label}: minimum payment unknown.`); if (f.limit && f.limit.status === UNK) missing.push(`${f.label}: credit limit unknown, so utilization cannot be worked out.`); if (f.review) confirm.push(f.review); if (f.status === EST) confirm.push(`${f.label}: an estimate (${f.formula || f.source}).`); }
  for (const c0 of chains) for (const i of c0.issues) (i.kind === 'gap' ? missing : confirm).push(`${c0.account}: ${i.text}`);
  for (const i of (pic.integrity && pic.integrity.issues) || []) confirm.push(i.text);
  for (const q of pic.questions || []) confirm.push(q.text || q.question || String(q));
  for (const d of docRows.filter(d => ['partial', 'extracted', 'unsupported', 'unreadable', 'held'].includes(d.statusKey))) confirm.push(`${d.name}: ${d.status}. ${d.statusWhy}`);
  for (const m of (mg.missing || [])) missing.push(typeof m === 'string' ? m : m.text || JSON.stringify(m));
  for (const m of (payday.missing || [])) missing.push(String(m)); for (const w of (payday.warnings || [])) confirm.push(String(w.text || w));
  for (const a of (plan.assumptions || [])) assumptions.push(a); assumptions.push('Transfers are matched only when the same amount leaves one of your accounts and arrives in another within a few days, or when you confirm it.');
  assumptions.push('A row is stored once per account: the same date, description and amount in two overlapping statements is the same transaction.'); assumptions.push('Averages use only the months covered by your statements: ' + ((pic.monthsCovered || []).join(', ') || 'none') + '.');

  return { generated: new Date().toISOString(), asOf: today, statusKey: { held: 'could be worked out, but waits for your answer or for a record to be confirmed; no number is shown until then', verified: 'printed on a document, or entered or confirmed by you', calculated: 'plain arithmetic on verified figures; the formula is shown', estimate: 'depends on an assumption that no document shows', unknown: 'missing; never filled in by a guess' },
    documents: docRows, documentSummary: docSummary, statementChains: chains, verification, figures, transfers: { pairs: transfers, toAccountsWithoutStatements: oneSided, waitingForYou: waiting, debtPayments: debtPays },
    dna: { primary: dna.primary || null, secondary: dna.secondary || null, profiles: prof, strengths: dna.strengths || [], rootCause: dna.rootCause || null, confidence: dna.confidence || null, note: dna.note || null },
    debtPlan: { strategy: plan.strategy || null, budget: plan.budget ?? null, minimums: plan.minimums ?? null, extra: plan.extra ?? null, results: plan.results || null, cheapest: plan.cheapest || null, held: plan.integrity ? plan.integrity.held || [] : [] },
    missing: [...new Set(missing)], confirm: [...new Set(confirm)], assumptions: [...new Set(assumptions)], monthsCovered: pic.monthsCovered || [] };
}
module.exports = { build, plainStatus };
