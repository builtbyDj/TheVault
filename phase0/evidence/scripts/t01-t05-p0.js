'use strict';
const { newApp, importText, F } = require('./harness');
const R = []; const rec = (id, title, expected, observed, status, notes = '') => R.push({ id, title, expected, observed, status, notes });
const sum = a => Math.round(a.reduce((s, x) => s + x, 0) * 100) / 100;
(async () => {
  // ---------- T01 fresh user, zero information ----------
  { const app = await newApp(); const tok = await app.signup('Fresh Person');
    const st = (await app.call('/api/state', 'GET', null, tok)).j; const pd = (await app.call('/api/payday', 'GET', null, tok)).j;
    const dash = (await app.call('/api/x/dashboard', 'GET', null, tok)).j; const g = (await app.call('/api/game', 'GET', null, tok)).j; const coach = (await app.call('/api/x/coach', 'POST', { q: 'how am I doing?' }, tok)).j;
    const s = st.state || st;
    const invented = [s.income && s.income.monthly, (s.debts || []).length, s.flow, s.payoff].filter(x => x != null && x !== 0 && !(Array.isArray(x) && !x.length));
    rec('T01', 'Fresh user, no data', 'No invented income/debt/score; missing data explained; onboarding resumes after reload',
      `income.monthly=${JSON.stringify(s.income && s.income.monthly)} (prov ${s.income && s.income.provenance}); debts=${(s.debts || []).length}; flow=${JSON.stringify(s.flow)}; payday.missing=${JSON.stringify(pd.missing)}; missingPrompts=${(s.missingPrompts || []).length}; onboarding steps done=${(s.onboarding || []).filter(o => o.done).length}/${(s.onboarding || []).length}; weather=${g.weather && g.weather.label}: "${g.weather && g.weather.headline}"; MRI overall=${dash.mri ? dash.mri.overall : 'n/a'}; coach="${String(coach.answer).slice(0, 140)}"`,
      invented.length ? 'FAIL' : 'PASS', 'Onboarding state is derived from stored data on every load (src/brain.js:89-96), so it resumes after reload by construction; the browser reload itself is covered in T24.');
    R[R.length - 1].raw = { mri: dash.mri && { overall: dash.mri.overall, scores: dash.mri.scores && dash.mri.scores.map(x => [x.key || x.name, x.score]) } };
    app.close(); }

  // ---------- T02 two accounts, transfer, spending ----------
  const t02 = () => ({ a: F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 100, rows: [[1, 'Payroll Deposit Acme Co', 1500], [2, 'Online Transfer to checking 2222', -400], [5, 'Kroger', -100]] }),
    b: F.stmt({ bank: 'Beta Savings Bank', last4: '2222', y: 2026, m: 10, beg: 50, rows: [[2, 'Online Transfer from checking 1111', 400], [3, 'Rent Payment Landlord LLC', -300]] }) });
  { const app = await newApp(); const tok = await app.signup('Two Accounts'); const { a, b } = t02();
    const ia = await importText(app, tok, a.text, { name: 'alpha-oct.txt' });
    const ib = await importText(app, tok, b.text, { name: 'beta-oct.txt', newAccount: { name: 'Beta checking', type: 'checking', last4: '2222' } });
    const acc = (await app.call('/api/accounts', 'GET', null, tok)).j; const st = (await app.call('/api/state', 'GET', null, tok)).j; const s = st.state || st;
    const txs = (await app.call('/api/transactions', 'GET', null, tok)).j;
    const cash = acc.accounts.filter(x => x.cash);
    const closing = Object.fromEntries(cash.map(x => [x.last4 || x.name, x.balance]));
    const income = s.income && s.income.byMonth ? s.income.byMonth['2026-10'] : null; const catSpend = s.categoryMonthlyAvg || {};
    const spendTotal = sum(Object.entries(catSpend).filter(([k]) => !['Income', 'Other deposit', 'Transfer'].includes(k)).map(([, v]) => v));
    const paired = txs.filter(t => t.pair_id); const xferNet = sum(paired.map(t => t.amount));
    const opening = acc.accounts.flatMap(x => x.statements || []).reduce((s2, x) => s2 + (x.opening || 0), 0);
    const ok = closing['1111'] === 1100 && closing['2222'] === 150 && income === 1500 && spendTotal === 400 && paired.length === 2 && xferNet === 0;
    rec('T02', 'Two accounts: payroll, transfer, groceries, rent', 'Closing A 1100, B 150; combined opening 150 / closing 1250; earned income 1500; spending 400; transfer net 0; external net +1100',
      `A import: commit=${ia.commit && ia.commit.status} added=${ia.commit && ia.commit.j.added}; B import: commit=${ib.commit && ib.commit.status} added=${ib.commit && ib.commit.j.added}; closing=${JSON.stringify(closing)}; combined opening=${opening}, closing=${sum(Object.values(closing))}; income(Oct)=${income}; category spend=${JSON.stringify(catSpend)} (non-income total ${spendTotal}); transfer legs linked=${paired.length} (xfer=${paired.map(t => t.xfer).join(',')}), net ${xferNet}; reconciles=${JSON.stringify(acc.accounts.flatMap(x => (x.statements || []).map(y => y.reconciles)))}`,
      ok ? 'PASS' : 'FAIL');
    // ---------- T03 re-upload reversed order + identical $20 purchases in both accounts ----------
    const before = txs.length;
    const r1 = await importText(app, tok, b.text, { name: 'beta-oct-again.txt' }); const r2 = await importText(app, tok, a.text, { name: 'alpha-oct-again.txt' });
    const after = (await app.call('/api/transactions', 'GET', null, tok)).j.length;
    const c20a = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 11, beg: 1100, rows: [[3, 'Corner Market', -20], [3, 'Corner Market', -20]] });
    const c20b = F.stmt({ bank: 'Beta Savings Bank', last4: '2222', y: 2026, m: 11, beg: 150, rows: [[3, 'Corner Market', -20]] });
    const q1 = await importText(app, tok, c20a.text, { name: 'alpha-nov.txt' }); const q2 = await importText(app, tok, c20b.text, { name: 'beta-nov.txt' });
    const q3 = await importText(app, tok, c20a.text, { name: 'alpha-nov-again.txt' });
    const all = (await app.call('/api/transactions', 'GET', null, tok)).j; const corner = all.filter(t => t.description === 'Corner Market');
    const acc2 = (await app.call('/api/accounts', 'GET', null, tok)).j; const recs = acc2.accounts.flatMap(x => (x.statements || []).map(y => `${x.last4}:${y.start}..${y.end}=${y.reconciles}`));
    rec('T03', 'Re-upload in reversed order; identical $20 purchases', 'Re-upload adds zero; all genuine identical purchases kept; each statement reconciles separately',
      `re-upload added: B=${r1.commit && r1.commit.j.added}, A=${r2.commit && r2.commit.j.added} (rows ${before} -> ${after}); preview flagged duplicates on re-upload: B ${r1.preview.j.transactions.filter(t => t.duplicate).length}/${r1.preview.j.transactions.length}, A ${r2.preview.j.transactions.filter(t => t.duplicate).length}/${r2.preview.j.transactions.length}; Corner Market rows: ${corner.length} (accounts ${corner.map(t => t.account_id).join(',')}); third upload of Nov A added ${q3.commit && q3.commit.j.added}; statements: ${recs.join(' | ')}`,
      r1.commit.j.added === 0 && r2.commit.j.added === 0 && corner.length === 3 && q3.commit.j.added === 0 ? 'PASS' : 'FAIL');
    app.close(); }

  // ---------- T04 ambiguous transfers ----------
  { const app = await newApp(); const tok = await app.signup('Ambiguous Transfers');
    const a = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 2000, rows: [[1, 'Payroll Deposit Acme Co', 1500], [4, 'Transfer to checking 2222', -100], [4, 'Transfer to checking 2222', -100], [4, 'Transfer to checking 2222', -100], [9, 'Transfer to checking 2222', -250], [12, 'Transfer to savings', -60], [14, 'Zelle to Sam Q', -80], [15, 'Cash App *Jordan', -45], [18, 'Transfer to checking 2222', -300], [22, 'Reversal transfer to 2222', 75]] });
    const b = F.stmt({ bank: 'Beta Savings Bank', last4: '2222', y: 2026, m: 10, beg: 10, rows: [[4, 'Transfer from checking 1111', 100], [5, 'Transfer from checking 1111', 100], [9, 'Transfer from checking 1111', 249.99], [18, 'Transfer from checking 1111', 150], [19, 'Transfer from checking 1111', 150], [22, 'Reversal', -75]] });
    await importText(app, tok, a.text, { name: 'a.txt' }); await importText(app, tok, b.text, { name: 'b.txt', newAccount: { name: 'Beta', type: 'checking', last4: '2222' } });
    const txs = (await app.call('/api/transactions', 'GET', null, tok)).j; const qs = (await app.call('/api/questions', 'GET', null, tok)).j;
    const byPair = {}; for (const t of txs.filter(t => t.pair_id)) (byPair[t.pair_id] ||= []).push(t);
    const multi = Object.values(byPair).filter(g => g.length !== 2); const legIds = txs.filter(t => t.pair_id).map(t => t.id);
    const st = (await app.call('/api/state', 'GET', null, tok)).j; const s = st.state || st;
    const desc = t => `${t.date.slice(5)} ${t.amount} ${t.xfer || ''}${t.pair_id ? '#' + t.pair_id : ''}`;
    rec('T04', 'Three same-amount candidates, near-miss, one-sided, split, reversal, payment apps', 'No leg in more than one pair; uncertain stays unresolved/asked; no false income or spending certainty; cash impact retained',
      `pairs=${Object.keys(byPair).length}, any pair with != 2 legs: ${multi.length}; legs unique: ${new Set(legIds).size === legIds.length}; linked: ${Object.values(byPair).map(g => g.map(desc).join(' <> ')).join(' ; ')}; open questions by type: ${JSON.stringify(qs.questions.reduce((o, q) => (o[q.type] = (o[q.type] || 0) + 1, o), {}))}; Oct income counted=${s.income.byMonth && s.income.byMonth['2026-10']}; categories=${JSON.stringify(s.categoryMonthlyAvg)}`,
      multi.length === 0 && new Set(legIds).size === legIds.length ? 'PASS' : 'FAIL', 'Split 300 -> 150+150 and 250 vs 249.99 near-miss are expected to stay unlinked; check they are asked about rather than counted as spending without a question.');
    R[R.length - 1].raw = { questions: qs.questions.map(q => ({ type: q.type, text: q.text })) };
    R[R.length - 1].phase0 = { spendingBounds: s.spendingBounds, unresolvedTransfers: s.unresolvedTransfers ?? null, cashOnHand: s.cashOnHand };
    app.close(); }

  // ---------- T05 card purchase + checking payment ----------
  { const app = await newApp(); const tok = await app.signup('Card Payer');
    await app.call('/api/debts', 'POST', { name: 'Capital One', balance: 500, apr: 24, min_payment: 35, due_day: 20, card_limit: 1000 }, tok);
    const chk = F.stmt({ bank: 'Alpha Credit Union', last4: '1111', y: 2026, m: 10, beg: 1000, rows: [[20, 'Capital One Mobile Pmt', -200]] });
    const ic = await importText(app, tok, chk.text, { name: 'chk.txt' });
    // the card statement itself: purchase 100, payment credit 200
    const card = `Capital One\nCredit card statement\nCard ending in 4444\nStatement closing date 10/31/2026\nPrevious balance $500.00\nPayments -$200.00\nPurchases $100.00\nNew balance $400.00\nMinimum payment due $35.00\nPayment due date 11/20/2026\nCredit limit $1,000.00\nPurchase APR 24.00%\n\n10/12/2026  Grocery Mart  $100.00\n10/20/2026  Payment Thank You  -$200.00\n`;
    const pc = await app.call('/api/import/preview', 'POST', { name: 'card.txt', data: Buffer.from(card).toString('base64'), mime: 'text/plain' }, tok);
    const debts = (await app.call('/api/debts', 'GET', null, tok)).j; const txs = (await app.call('/api/transactions', 'GET', null, tok)).j; const st = (await app.call('/api/state', 'GET', null, tok)).j; const s = st.state || st;
    const acc = (await app.call('/api/accounts', 'GET', null, tok)).j;
    rec('T05', 'Card purchase 100; checking pays card 200', 'Checking 800; liability 400; consumption 100 (not 300); checking cash outflow 200; net worth falls 100; payment applied once',
      `checking balance=${acc.accounts.filter(x => x.cash).map(x => x.balance)}; checking payment row: category=${txs[0] && txs[0].category}, debt_id=${txs[0] && txs[0].debt_id}, xfer=${txs[0] && txs[0].xfer}; card statement preview kind=${pc.j.kind} (type ${pc.j.extraction && pc.j.extraction.type}, fields ${Object.keys((pc.j.extraction && pc.j.extraction.fields) || {}).join(',')}); card debt balance after import=${debts[0] && debts[0].balance} (unchanged unless the user applies extracted fields); category spend=${JSON.stringify(s.categoryMonthlyAvg)}`,
      'PARTIAL', 'Card purchases are not imported as transactions (card statements go to field extraction), so consumption on the card is invisible; the checking payment shows as a category outflow tagged to the debt. The liability changes only if the user applies the extracted balance or confirms a payday payment.');
    // Phase 0: the card statement is now imported as a liability ledger - commit it through the same Add a month path
    const ccm = await importText(app, tok, card, { name: 'card.txt', newAccount: { name: 'Capital One card', type: 'credit card', institution: 'Capital One', last4: '4444' } });
    const st2 = (await app.call('/api/state', 'GET', null, tok)).j; const d2 = (await app.call('/api/debts', 'GET', null, tok)).j; const a2 = (await app.call('/api/accounts', 'GET', null, tok)).j;
    const opening = (await app.call('/api/state', 'GET', null, tok)).j; const qcb = ((await app.call('/api/questions', 'GET', null, tok)).j.questions || []).find(q => q.type === 'cardbal');
    if (qcb) await app.call('/api/questions/answer', 'POST', { id: qcb.id, value: 'statement' }, tok);
    const st3 = (await app.call('/api/state', 'GET', null, tok)).j; const d3 = (await app.call('/api/debts', 'GET', null, tok)).j;
    R[R.length - 1].phase0answered = { questionAsked: qcb ? qcb.text : null, debtAfterAnswer: d3.map(x => [x.name, x.balance, x.prov_balance]), netWorthAfterAnswer: st3.netWorth && st3.netWorth.value, consumption: st3.categoryMonthlyAvg };
    R[R.length - 1].phase0 = { cardRowsAdded: ccm.commit && ccm.commit.j.added, checking: a2.accounts.filter(x => x.type === 'checking').map(x => x.balance), cardAccount: a2.accounts.filter(x => x.type === 'credit card').map(x => x.balance), debts: d2.map(x => [x.name, x.balance, x.prov_balance]), consumption: st2.categoryMonthlyAvg, netWorth: st2.netWorth, cashOnHand: st2.cashOnHand };
    app.close(); }
  console.log(JSON.stringify(R, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
