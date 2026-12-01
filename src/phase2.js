'use strict';
// Phase 2 routes: loan calculators, credit intelligence, the Living Financial Profile (facts), "what we've learned"
// review with value statuses, and the document readers' apply step. Engines: loans.js, credit.js, readers.js.
const LN = require('./loans'), CR = require('./credit'), RD = require('./readers'), DNA = require('./dna'), IN = require('./intake'), AC = require('./academy');
const C = x => Math.round(Number(x || 0) * 100), Dd = c => Math.round(c) / 100;

// FLI-1: the facts the profile can learn, what each is used for, and how it is collected (progressively, never required)
const CATALOG = [
  { area: 'life', key: 'age', label: 'Age', use: 'Career and life-stage planning, retirement timing', kind: 'confirmed' },
  { area: 'life', key: 'life_stage', label: 'Life stage', use: 'Which priorities fit now', kind: 'confirmed' },
  { area: 'work', key: 'occupation', label: 'What you do for a living', use: 'Career and income scenarios', kind: 'confirmed' },
  { area: 'work', key: 'career_goal', label: 'Career ambition and target pay', use: 'Future income scenarios', kind: 'intention' },
  { area: 'income', key: 'salary_annual', label: 'Annual salary (gross)', use: 'Paycheck allocation, salary targets', kind: 'confirmed' },
  { area: 'vehicle', key: 'vehicle', label: 'Current vehicle (and its loan)', use: 'Vehicle upgrade planning', kind: 'confirmed' },
  { area: 'vehicle', key: 'vehicle_plan', label: 'Plans for your vehicle', use: 'Keep, upgrade or replace', kind: 'intention' },
  { area: 'housing', key: 'housing', label: 'Housing situation (rent, own, family)', use: 'Moving and homeownership planning', kind: 'confirmed' },
  { area: 'housing', key: 'lease_end', label: 'Lease end date', use: 'Renew-or-move decision ahead of time', kind: 'confirmed' },
  { area: 'housing', key: 'housing_plan', label: 'Satisfied where you live? Plans', use: 'Move or homeownership simulations', kind: 'intention' },
  { area: 'pets', key: 'pets', label: 'Pets and their care (vet, vaccinations, grooming)', use: 'Recurring and annual pet costs in the calendar', kind: 'confirmed' },
  { area: 'obligations', key: 'obligations', label: 'Other financial obligations', use: 'Upcoming expense forecasting', kind: 'confirmed' },
  { area: 'goals', key: 'top_goals', label: 'Your biggest goals (next 2 years)', use: 'Personal roadmap and goal timelines', kind: 'intention' },
  { area: 'habits', key: 'habits_to_change', label: 'Habits you want to change', use: 'Behaviour experiments and interventions', kind: 'preference' },
  { area: 'lifestyle', key: 'lifestyle', label: 'Lifestyle preferences and what matters to you', use: 'Sustainable budgeting', kind: 'preference' },
  { area: 'family', key: 'dependents', label: 'People you support financially', use: 'Household and dependent costs', kind: 'confirmed' },
  { area: 'risk', key: 'risk_tolerance', label: 'Risk tolerance (low / medium / high)', use: 'Contingency planning and reserves', kind: 'preference' },
  { area: 'future', key: 'desired_lifestyle', label: 'The life you want', use: 'Long-term affordability projections', kind: 'intention' },
  { area: 'future', key: 'retirement_age', label: 'Age for more financial freedom', use: 'Retirement and wealth timeline', kind: 'intention' },
  { area: 'debt', key: 'debt_free_by', label: 'When you want to be debt-free', use: 'Debt strategy pace', kind: 'intention' },
  { area: 'business', key: 'business_plan', label: 'Planning to start a business?', use: 'Business simulator and runway', kind: 'intention' },
  { area: 'lifestyle', key: 'non_negotiables', label: 'Expenses you will not give up', use: 'Kept out of cut suggestions', kind: 'preference' },
  { area: 'habits', key: 'avoid_reviewing', label: 'Do you tend to avoid looking at bills or balances?', use: 'Gentler reminders and simple action plans (self-reported only)', kind: 'preference' },
  { area: 'knowledge', key: 'experience', label: 'Experience with financial products (new / some / experienced)', use: 'How much explanation to give', kind: 'preference' },
];
const KINDS = ['confirmed', 'estimate', 'preference', 'intention'];

function makePhase2(x) {
  const { db, json, body, compute, accountsOf, todayStr, P1, D, snapshot, xCtx, I, rebaseDiscovered } = x;
  const now = () => new Date().toISOString();
  const facts = uid => db.prepare('SELECT * FROM facts WHERE user_id=? ORDER BY area, key, id').all(uid);
  const factVal = (uid, key) => { const f = db.prepare('SELECT * FROM facts WHERE user_id=? AND key=? ORDER BY updated DESC, id DESC LIMIT 1').get(uid, key); return f || null; };
  function setFact(uid, o) {
    const ex = db.prepare('SELECT id FROM facts WHERE user_id=? AND area=? AND key=? AND kind=?').get(uid, o.area, o.key, o.kind || 'confirmed');
    if (ex) { db.prepare('UPDATE facts SET label=?, value=?, effective_date=?, last_confirmed=?, scope=?, confidence=?, linked_type=?, linked_id=?, source=?, updated=? WHERE id=?').run(o.label || null, String(o.value), o.effective_date || null, o.last_confirmed || todayStr(), o.scope || null, o.confidence || null, o.linked_type || null, o.linked_id ?? null, o.source || 'you', now(), ex.id); return ex.id; }
    return Number(db.prepare('INSERT INTO facts(user_id,area,key,label,value,kind,effective_date,last_confirmed,scope,confidence,linked_type,linked_id,source,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, o.area, o.key, o.label || null, String(o.value), o.kind || 'confirmed', o.effective_date || null, o.last_confirmed || todayStr(), o.scope || null, o.confidence || null, o.linked_type || null, o.linked_id ?? null, o.source || 'you', now(), now()).lastInsertRowid);
  }

  function creditView(uid) {
    const st = compute(db, uid); const linked = db.prepare("SELECT a.debt_id, s.closing, s.period_end FROM accounts a JOIN statements s ON s.account_id=a.id WHERE a.user_id=? AND a.type='credit card' AND a.debt_id IS NOT NULL AND s.closing IS NOT NULL ORDER BY s.period_end").all(uid); const rep = {}; for (const r of linked) rep[r.debt_id] = { balance: -r.closing, date: r.period_end };
    const cards = st.debts.filter(d => d.card_limit != null || /card|visa|master|amex|discover/i.test(d.name)).map(d => ({ name: d.name, balance: d.balance || 0, limit: d.card_limit, apr: d.apr, closingDay: d.closing_day, dueDay: d.due_day, reported: rep[d.id] || null }));
    const f = db.prepare('SELECT * FROM credit_factors WHERE user_id=?').get(uid); const fx = f ? { latePayments: f.late_payments, lastLate: f.last_late, collections: f.collections, collectionsAmount: f.collections_amount, inquiries12m: f.inquiries_12m, oldestAccountMonths: f.oldest_account_months, totalAccounts: f.total_accounts } : {};
    return { ...CR.plan({ cards, factors: fx, scores: db.prepare('SELECT * FROM credit_scores WHERE user_id=?').all(uid) }), factorsSource: f ? f.source : null, scoreIds: db.prepare('SELECT id,date,score FROM credit_scores WHERE user_id=? ORDER BY date').all(uid) };
  }

  // P2-07: what the Vault has learned, each value with one of six statuses
  function learned(uid) {
    const st = compute(db, uid); const tdy = todayStr(); const items = [];
    const open = new Set(db.prepare("SELECT entity||':'||entity_id||':'||field AS k FROM conflicts WHERE user_id=? AND status='open'").all(uid).map(r => r.k));
    const age = d => d ? Math.round((Date.parse(tdy) - Date.parse(d)) / 864e5) : null;
    const status = (prov, src, date, maxAge, conflictKey) => conflictKey && open.has(conflictKey) ? 'conflicting' : prov === 'missing' || prov == null ? 'missing' : date && age(date) > maxAge ? 'outdated' : /confirmed|you/i.test(src || '') && prov === 'verified' ? 'user confirmed' : prov === 'verified' ? 'source verified' : 'estimated';
    const P = k => st.profile[k] || {}; const add = (key, label, value, s, source, date) => items.push({ key, label, value, status: s, source: source || null, asOf: date || null });
    add('take_home', 'Monthly take-home', st.income.monthly, status(P('monthly_income').provenance || (st.income.monthly != null ? 'estimated' : 'missing'), P('monthly_income').source, null, 60), P('monthly_income').source || (st.income.months ? 'deposits in your statements' : null));
    add('paycheck', 'Take-home per paycheck', P('paycheck_amount').value != null ? Number(P('paycheck_amount').value) : null, status(P('paycheck_amount').provenance || 'missing', P('paycheck_amount').source, (P('paycheck_amount').updated || '').slice(0, 10), 90, 'profile:0:paycheck_amount'), P('paycheck_amount').source, (P('paycheck_amount').updated || '').slice(0, 10));
    const cards = st.debts.filter(d => d.card_limit != null || /card|visa|master|amex|discover/i.test(d.name)); const others = st.debts.filter(d => !cards.includes(d));
    for (const d of st.debts) add('debt:' + d.id, `${d.name} balance`, d.balance, d.balance == null ? 'missing' : status(d.prov_balance || 'estimated', d.prov_balance === 'verified' ? 'statement' : 'typed', d.balance_date, 45, `debt:${d.id}:balance`), d.interest_incomplete ? 'estimate - interest not included' : d.prov_balance === 'verified' ? 'statement' : 'typed or estimated', d.balance_date);
    add('card_debt', 'Credit card debt (total)', Dd(cards.reduce((s, d) => s + C(d.balance), 0)), cards.length ? (cards.some(d => d.prov_balance !== 'verified') ? 'estimated' : 'source verified') : 'missing', cards.length ? `${cards.length} card(s)` : 'no cards on file');
    add('total_debt', 'Total outstanding debt', Dd(st.debts.reduce((s, d) => s + C(d.balance), 0)), st.debts.length ? (st.debts.some(d => d.prov_balance !== 'verified') ? 'estimated' : 'source verified') : 'missing', `${st.debts.length} debt(s)${others.length ? `, incl. ${others.map(d => d.name).join(', ')}` : ''}`);
    const fixed = Dd(st.bills.reduce((s, b) => s + C(b.amount) * ({ weekly: 52 / 12, biweekly: 26 / 12, semimonthly: 2, quarterly: 1 / 3, yearly: 1 / 12, once: 0 }[b.frequency] ?? 1), 0) + st.debts.reduce((s, d) => s + C(d.min_payment), 0));
    add('fixed', 'Monthly fixed obligations', fixed, st.bills.length ? 'user confirmed' : 'missing', 'your bills and minimum payments');
    add('emergency', 'Emergency savings', st.savingsVerified ?? (P('emergency_saved').value != null ? Number(P('emergency_saved').value) : null), st.savingsVerified != null ? 'source verified' : P('emergency_saved').value != null ? 'user confirmed' : 'missing', st.savingsVerified != null ? 'savings account balance' : 'typed');
    const spendAvg = Object.values(st.categoryMonthlyAvg || {}).reduce((s, v) => s + v, 0); add('spending', 'Average monthly spending', Dd(C(spendAvg)), spendAvg ? 'source verified' : 'missing', 'your statements');
    const cv = creditView(uid); const h = cv.history.latest;
    add('score', 'Credit score', h ? h.score : null, !h ? 'missing' : age(h.date) > 120 ? 'outdated' : 'user confirmed', h ? `${h.source || 'entered'} - ${[h.bureau, h.model].filter(Boolean).join(' ') || 'bureau/model not given'}` : null, h ? h.date : null);
    for (const c of cv.utilization.per) add('util:' + c.name, `${c.name} utilization`, c.utilization, 'source verified', `${c.balance} of ${c.limit} limit`);
    add('util', 'Overall credit utilization', cv.utilization.overall, cv.utilization.overall == null ? 'missing' : 'estimated', cv.utilization.missingLimits.length ? `limits missing for ${cv.utilization.missingLimits.join(', ')}` : 'balances and limits on file');
    const missingDocs = []; for (const d of others) if (d.prov_balance !== 'verified') missingDocs.push(`${d.name}: upload its latest statement (balance, APR, payment) - or type them. I will not estimate a balance without evidence.`);
    if (!h) missingDocs.push('Credit score: add a screenshot or type it from a real source.'); if (!P('paycheck_amount').value) missingDocs.push('Take-home pay: upload a recent paystub.');
    const n = items.length, known = items.filter(i => !['missing'].includes(i.status)).length;
    return { items, missingNext: missingDocs, completeness: Math.round((known / n) * 100), formula: 'values known (any status but missing) ÷ values listed', statuses: ['source verified', 'user confirmed', 'estimated', 'missing', 'conflicting', 'outdated'] };
  }

  // P2-08: save what a reader found, after the person reviewed it; every value goes through the conflict detector
  function applyReader(uid, type, f, name) {
    const v = k => (f[k] == null || f[k] === '' ? null : f[k]); const n = k => (v(k) == null ? null : Number(v(k))); const asOf = v('date') || v('due_date') || todayStr(); const out = { saved: [], conflicts: [] };
    const debtUpsert = (dname, vals) => { let d = db.prepare('SELECT * FROM debts WHERE user_id=? AND lower(name)=lower(?)').get(uid, dname);
      if (!d) { db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,prov_balance,prov_apr,balance_date) VALUES(?,?,?,?,?,?,?,?,?)").run(uid, dname, vals.balance, vals.apr, vals.min_payment, vals.due_day, vals.balance != null ? 'verified' : 'missing', vals.apr != null ? 'verified' : 'missing', asOf); d = db.prepare('SELECT * FROM debts WHERE user_id=? AND lower(name)=lower(?)').get(uid, dname); for (const k of Object.keys(vals)) if (vals[k] != null) P1.logField(uid, 'debt', d.id, k, vals[k], asOf, type.replace('_', ' ')); rebaseDiscovered(uid, d.id); out.saved.push(`new debt ${dname}`); return d; }
      for (const k of Object.keys(vals).filter(k => vals[k] != null)) { const r = P1.applyField(uid, 'debt', d.id, k, vals[k], asOf, type.replace('_', ' '), dname); if (r === 'conflict') out.conflicts.push(k); else if (r === 'applied') { out.saved.push(`${dname} ${k}`); if (k === 'balance') db.prepare("UPDATE debts SET balance_date=?, prov_balance='verified', interest_incomplete=0 WHERE id=?").run(asOf, d.id); } } return d; };
    if (type === 'credit_score') { const s = n('score'); if (!(s >= 300 && s <= 900)) throw new Error('A score between 300 and 900 is needed.'); db.prepare('INSERT INTO credit_scores(user_id,score,bureau,model,date,source,created) VALUES(?,?,?,?,?,?,?)').run(uid, s, v('bureau'), v('model'), v('date') || todayStr(), 'screenshot (reviewed by you)', now()); out.saved.push('credit score'); }
    else if (type === 'credit_report') { db.prepare('INSERT INTO credit_factors(user_id,late_payments,collections,inquiries_12m,total_accounts,source,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET late_payments=coalesce(excluded.late_payments,late_payments), collections=coalesce(excluded.collections,collections), inquiries_12m=coalesce(excluded.inquiries_12m,inquiries_12m), total_accounts=coalesce(excluded.total_accounts,total_accounts), source=excluded.source, updated=excluded.updated').run(uid, n('late_payments'), n('collections'), n('inquiries_12m'), n('total_accounts'), `credit report${v('bureau') ? ' (' + v('bureau') + ')' : ''}`, now()); out.saved.push('credit factors'); }
    else if (type === 'student_loan' || type === 'auto_loan') { const dn = name || v('servicer') || v('lender') || (type === 'student_loan' ? 'Student loan' : 'Car loan'); const d = debtUpsert(dn, { balance: n('payoff') ?? n('balance'), apr: n('apr'), min_payment: n('payment'), due_day: v('due_date') ? Number(String(v('due_date')).slice(8, 10)) : null });
      if (v('loan_type')) setFact(uid, { area: 'debt', key: 'loan_type:' + d.id, label: `${dn}: federal or private`, value: v('loan_type'), linked_type: 'debt', linked_id: d.id, source: 'loan statement' });
      if (n('remaining_months') != null) setFact(uid, { area: 'debt', key: 'remaining_months:' + d.id, label: `${dn}: months remaining`, value: n('remaining_months'), linked_type: 'debt', linked_id: d.id, source: 'loan statement', effective_date: asOf }); }
    else if (type === 'lease') { if (n('rent') != null) { const b = db.prepare("SELECT * FROM bills WHERE user_id=? AND lower(name) IN ('rent','housing')").get(uid); if (b) { if (b.amount !== n('rent')) out.conflicts.push('rent (your Rent bill is ' + b.amount + ' - change it on Plan if the lease is current)'); } else { db.prepare("INSERT INTO bills(user_id,name,amount,due_day,frequency,prov) VALUES(?,?,?,?,'monthly','verified')").run(uid, 'Rent', n('rent'), n('due_day') || 1); out.saved.push('Rent bill'); } }
      if (v('end_date')) { setFact(uid, { area: 'housing', key: 'lease_end', label: 'Lease end date', value: v('end_date'), source: 'lease' }); db.prepare('INSERT INTO deadlines(user_id,name,date,kind) VALUES(?,?,?,?)').run(uid, 'Lease ends - renew or move?', v('end_date'), 'lease'); out.saved.push('lease end'); }
      if (n('deposit') != null) setFact(uid, { area: 'housing', key: 'security_deposit', label: 'Security deposit', value: n('deposit'), source: 'lease' }); }
    else if (type === 'insurance') { const per = v('premium_period'); const amt = n('premium'); if (amt != null && per) { const nm = `${(v('kind') || 'Insurance').replace(/^\w/, c => c.toUpperCase())} insurance`; const freq = per === 'monthly' ? 'monthly' : per === 'yearly' ? 'yearly' : null;
        if (!db.prepare('SELECT 1 FROM bills WHERE user_id=? AND lower(name)=lower(?)').get(uid, nm)) { if (freq) db.prepare("INSERT INTO bills(user_id,name,amount,due_day,frequency,due_month,prov) VALUES(?,?,?,?,?,?,'verified')").run(uid, nm, amt, v('renewal') ? Number(String(v('renewal')).slice(8, 10)) : 1, freq, freq === 'yearly' && v('renewal') ? Number(String(v('renewal')).slice(5, 7)) : null); else out.conflicts.push('premium period (every 6 months - add it as a bill on Plan)'); if (freq) out.saved.push(nm); } }
      if (v('renewal')) db.prepare('INSERT INTO deadlines(user_id,name,date,kind) VALUES(?,?,?,?)').run(uid, `${v('kind') || 'Insurance'} renewal`, v('renewal'), 'insurance');
      if (n('deductible') != null) setFact(uid, { area: 'obligations', key: 'deductible:' + (v('kind') || 'insurance'), label: `${v('kind') || 'Insurance'} deductible`, value: n('deductible'), source: 'insurance document' }); }
    else if (type === 'retirement') { if (n('balance') != null) { db.prepare("INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,'verified','retirement statement',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value, provenance='verified', source=excluded.source, updated=excluded.updated").run(uid, 'retirement_balance', String(n('balance')), now()); out.saved.push('retirement balance'); }
      if (n('contribution_pct') != null) { db.prepare("INSERT INTO profile(user_id,key,value,provenance,source,updated) VALUES(?,?,?,'verified','retirement statement',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value, provenance='verified', source=excluded.source, updated=excluded.updated").run(uid, 'k401_pct', String(n('contribution_pct')), now()); out.saved.push('contribution %'); } }
    else if (type === 'job_offer') { setFact(uid, { area: 'work', key: 'job_offer', label: `Job offer${v('title') ? ': ' + v('title') : ''}`, value: JSON.stringify({ salary: n('salary'), start: v('start_date'), bonus: n('bonus') }), kind: 'intention', effective_date: v('start_date'), source: 'offer letter' }); out.saved.push('job offer (as a possibility - not income until you accept and are paid)'); }
    else if (type === 'utility_bill') { const nm = v('provider') || 'Utilities'; if (n('amount') != null && !db.prepare('SELECT 1 FROM bills WHERE user_id=? AND lower(name)=lower(?)').get(uid, nm)) { db.prepare("INSERT INTO bills(user_id,name,amount,due_day,frequency,prov) VALUES(?,?,?,?,'monthly','verified')").run(uid, nm, n('amount'), v('due_date') ? Number(String(v('due_date')).slice(8, 10)) : 1); out.saved.push(nm + ' bill'); } }
    else if (type === 'paystub') { if (n('net') != null) { const r = P1.applyField(uid, 'profile', 0, 'paycheck_amount', n('net'), v('pay_date') || todayStr(), 'paystub confirmed by user'); if (r === 'conflict') out.conflicts.push('take-home pay'); else out.saved.push('take-home pay'); }
      for (const k of ['gross', 'federal_tax', 'state_tax', 'social_security', 'medicare', 'retirement', 'health']) if (n(k) != null) setFact(uid, { area: 'income', key: 'paystub_' + k, label: 'Paystub: ' + k.replace('_', ' '), value: n(k), source: 'paystub', effective_date: v('pay_date') }); out.saved.push('paystub breakdown'); }
    else throw new Error('Unknown document type.');
    D.audit(db, uid, 'reader_apply', type); return out;
  }

  // ---------- Financial DNA context: everything the assessment reads, from the engines ----------
  function factMap(uid) { const o = {}; for (const f of db.prepare('SELECT key,value FROM facts WHERE user_id=? ORDER BY updated').all(uid)) o[f.key] = f.value; return o; }
  function dnaCtx(uid) {
    const st = compute(db, uid); const txs = db.prepare('SELECT * FROM transactions WHERE user_id=?').all(uid); const accts = accountsOf(uid); const stm = db.prepare('SELECT * FROM statements WHERE user_id=?').all(uid);
    const mo = b => (b.frequency === 'yearly' ? b.amount / 12 : b.frequency === 'quarterly' ? b.amount / 3 : b.frequency === 'weekly' ? b.amount * 52 / 12 : b.frequency === 'biweekly' ? b.amount * 26 / 12 : b.frequency === 'semimonthly' ? b.amount * 2 : b.frequency === 'once' ? 0 : b.amount);
    const ESS = ['Groceries', 'Gas', 'Utilities', 'Housing', 'Phone/Internet', 'Insurance', 'Child care', 'Medical'];
    const billsM = st.bills.reduce((s, b) => s + mo(b), 0); const essCats = Object.entries(st.categoryMonthlyAvg || {}).filter(([k]) => ESS.includes(k)).reduce((s, [, v]) => s + v, 0);
    const disc = Object.entries(st.categoryMonthlyAvg || {}).filter(([k]) => !ESS.includes(k)).reduce((s, [, v]) => s + v, 0);
    const necessities = Math.round((billsM + essCats) * 100) / 100; const mins = st.debts.reduce((s, d) => s + (d.min_payment || 0), 0);
    const an = IN.analyses({ today: todayStr(), txs, accounts: accts, statements: stm, bills: st.bills, debts: st.debts, incomeMonthly: st.income.monthly || 0, cashOnHand: st.cashOnHand, essentialsMonthly: necessities });
    const a = Object.fromEntries(an.analyses.map(x => [x.key, x])); const fc = P1.run(uid, 30); const cv = creditView(uid);
    const q = db.prepare('SELECT overall FROM quiz_results WHERE user_id=? ORDER BY id DESC LIMIT 1').get(uid);
    const saved = st.savingsVerified ?? Number(st.profile.emergency_saved?.value ?? 0); const emergencyMonths = necessities > 0 ? Math.round((saved / necessities) * 10) / 10 : null;
    const own = t => ['auto', 'yes', 'mark'].includes(t.xfer); const months = st.picture && st.picture.monthsCovered.length ? st.picture.monthsCovered.slice(-6) : [...new Set(txs.map(t => t.date.slice(0, 7)))].sort().slice(-6); // re-engineering Phase 2: the picture's months
    const monthsNet = months.map(mm => txs.filter(t => t.date.startsWith(mm) && !own(t) && t.xfer !== 'maybe').reduce((s, t) => s + t.amount, 0));
    const surplus = st.flow ? st.flow.remaining : null; const goals = st.goals || []; const funded = goals.filter(g => g.target_date && surplus > 0 && ((g.target - (g.saved || 0)) / Math.max(1, (Date.parse(g.target_date) - Date.now()) / (30.4 * 864e5))) <= surplus / Math.max(1, goals.length)).length;
    const behaviour = [...(a.dependency && Array.isArray(a.dependency.value) && a.dependency.value.length ? [a.dependency.text] : []), ...(a.cycling && a.cycling.value && a.cycling.value.cardsCycling ? [a.cycling.text] : [])];
    return { st, an, a, facts: factMap(uid), incomeMonthly: st.income.monthly || 0, necessitiesMonthly: necessities, discretionaryMonthly: Math.round(disc * 100) / 100, debtMinimums: mins, emergencyMonths, utilization: cv.utilization.overall, noDebt: !st.debts.some(d => (d.balance || 0) > 0), arrears: fc.inp.events.some(e => e.kind === 'arrears'),
      hasShortage: !!fc.fc.firstShortage, quizOverall: q ? q.overall : null, goals: goals.length, goalsTotal: goals.length, goalsFunded: funded, budgets: db.prepare('SELECT count(*) n FROM budgets WHERE user_id=?').get(uid).n, monthsNet, monthlyNet: monthsNet.length ? monthsNet.reduce((x, y) => x + y, 0) / monthsNet.length : null,
      score: cv.history.latest ? cv.history.latest.score : null, scoreSource: cv.history.latest ? [cv.history.latest.bureau, cv.history.latest.model].filter(Boolean).join(' ') : null, behaviour,
      hasCarLoan: st.debts.some(d => /car|auto|vehicle|ally|vw credit|toyota|honda|ford credit|gm financial/i.test(d.name)), hasBill: re => st.bills.some(b => re.test(b.name)) || txs.some(t => t.amount < 0 && re.test(t.description)), coverage: IN.coverage({ today: todayStr(), accounts: accts, statements: stm, txs, debts: st.debts, profile: st.profile }) };
  }
  function assessment(uid) {
    const c = dnaCtx(uid); const decided = Object.fromEntries(db.prepare("SELECT key,value FROM facts WHERE user_id=? AND area='dna'").all(uid).map(f => [f.key.replace('profile:', ''), f.value]));
    const prof = DNA.profiles(c).map(pf => ({ ...pf, status: decided[pf.key] === 'confirmed' ? 'confirmed by you' : decided[pf.key] === 'disputed' ? 'you said this does not fit' : pf.status })).filter(pf => decided[pf.key] !== 'disputed').concat(DNA.profiles(c).filter(pf => decided[pf.key] === 'disputed').map(pf => ({ ...pf, status: 'you said this does not fit' })));
    const active = prof.filter(x => x.status !== 'you said this does not fit');
    return { confidence: c.coverage.level, monthsCovered: c.coverage.monthsCovered, skipped: c.facts.onboarding === 'skipped', profiles: prof, primary: active[0] || null, secondary: active[1] || null, strengths: DNA.strengths(c), mri: require('./mri').compute(c), rootCause: DNA.rootCause(c),
      note: 'Patterns in your records and things you told me - not a judgment of you, and not a diagnosis. Confirm what fits; anything that does not fit, say so and it is set aside.' };
  }

  async function handle(uid, p, m, url, req, res) {
    // ---------- P2-09/10 Financial DNA ----------
    if (p === '/api/dna' && m === 'GET') return json(res, 200, assessment(uid));
    if (p === '/api/dna/profile' && m === 'POST') { const b = await body(req); if (!DNA.PROFILES[b.key] || !['confirmed', 'disputed'].includes(b.decision)) return json(res, 400, { error: 'Choose confirm or does not fit.' }); setFact(uid, { area: 'dna', key: 'profile:' + b.key, value: b.decision, kind: 'preference', source: 'you' }); return json(res, 200, assessment(uid)); }
    if (p === '/api/onboarding' && m === 'POST') { const b = await body(req); if (!['skipped', 'started', 'done'].includes(b.status)) return json(res, 400, { error: 'Unknown status.' }); setFact(uid, { area: 'onboarding', key: 'onboarding', value: b.status, kind: 'preference', source: 'you' }); return json(res, 200, { ok: true }); }
    // ---------- P2-11 interview ----------
    if (p === '/api/interview' && m === 'GET') { const c = dnaCtx(uid); const qs = DNA.interview(c); return json(res, 200, { questions: qs, answered: Object.keys(c.facts).length, note: 'Questions come from what your records show. Skip anything - answers can be changed or deleted any time.' }); }
    if (p === '/api/interview' && m === 'POST') { const b = await body(req); const c = dnaCtx(uid); const qq = DNA.interview(c).find(x => x.id === b.id); if (!qq) return json(res, 404, { error: 'That question is not open.' }); if (b.value == null || String(b.value).trim() === '') return json(res, 400, { error: 'Type an answer or skip it.' });
      const cat = CATALOG.find(x => x.key === b.id); setFact(uid, { area: qq.area, key: b.id, label: cat ? cat.label : qq.text.slice(0, 80), value: String(b.value).slice(0, 500), kind: cat ? cat.kind : qq.blindSpot ? 'confirmed' : 'preference', source: 'interview' }); return json(res, 200, { ok: true, next: DNA.interview(dnaCtx(uid))[0] || null }); }
    // ---------- P2-12 income tools ----------
    if (p === '/api/income' && m === 'GET') { const c = dnaCtx(uid); const inc = db.prepare("SELECT substr(date,1,7) m, sum(amount) s FROM transactions WHERE user_id=? AND amount>0 AND category='Income' GROUP BY m ORDER BY m").all(uid);
      const streams = I.incomeStreams(db.prepare('SELECT * FROM income_entries WHERE user_id=?').all(uid), db.prepare('SELECT * FROM invoices WHERE user_id=?').all(uid), { today: todayStr(), primaryMonthly: c.incomeMonthly, taxRatePct: c.st.profile.tax_rate_pct?.value != null ? Number(c.st.profile.tax_rate_pct.value) : null });
      return json(res, 200, { monthlyTakeHome: c.incomeMonthly, paySchedule: c.st.profile.pay_schedule?.value || null, paycheck: c.st.profile.paycheck_amount?.value != null ? Number(c.st.profile.paycheck_amount.value) : null, byMonth: inc, smoothing: DNA.smoothing(inc.map(r => r.s)), streams, income: c.a.income, lifestyle: c.a.lifestyle, offer: c.facts.job_offer ? JSON.parse(c.facts.job_offer) : null,
        experiments: db.prepare('SELECT * FROM experiments WHERE user_id=? ORDER BY id DESC').all(uid) }); }
    if (p === '/api/income/raise' && m === 'POST') { const b = await body(req); const x0 = Number(b.extraMonthly); if (!(x0 > 0)) return json(res, 400, { error: 'Enter the extra take-home per month (from your new paystub, or an estimate you label as one).' }); const c = dnaCtx(uid); const hi = c.st.debts.filter(d => (d.apr || 0) >= 10 && d.balance > 0).sort((a1, b1) => b1.apr - a1.apr)[0];
      return json(res, 200, DNA.raiseAllocator({ extraMonthly: x0, emergencyGap: c.emergencyMonths != null && c.emergencyMonths < 3 ? 1 : 0, highAprDebt: hi ? hi.name : null, goals: (c.st.goals || []).map(g => g.name).slice(0, 3), lifestylePct: b.lifestylePct == null ? 20 : Number(b.lifestylePct) })); }
    if (p === '/api/income/offer' && m === 'POST') { const b = await body(req); const cur = Number(b.currentGross), off = Number(b.offerGross); if (!(cur > 0) || !(off > 0)) return json(res, 400, { error: 'Enter both annual gross salaries.' });
      const diff = off - cur; const pct = Math.round((diff / cur) * 1000) / 10; const net = b.currentNetMonthly != null && b.offerNetMonthly != null ? Number(b.offerNetMonthly) - Number(b.currentNetMonthly) : null; const extra = Number(b.offerMonthlyCosts || 0) - Number(b.currentMonthlyCosts || 0);
      return json(res, 200, { grossDifference: diff, grossPct: pct, monthlyGross: { current: Math.round(cur / 12 * 100) / 100, offer: Math.round(off / 12 * 100) / 100 }, netMonthlyDifference: net, afterCosts: net == null ? null : Math.round((net - extra) * 100) / 100,
        text: `Gross pay changes by $${Math.round(diff).toLocaleString()} a year (${pct > 0 ? '+' : ''}${pct}%). ${net == null ? 'Take-home depends on taxes, benefits and deductions - enter both take-home amounts (from a paystub or the offer\'s estimate) to compare what you would actually keep.' : `Take-home changes by $${net.toFixed(2)} a month${extra ? `, $${(net - extra).toFixed(2)} after the cost differences you entered` : ''}.`} An offer is not income until it is paid; plan for the gap between your last old paycheck and your first new one.` }); }
    if (p === '/api/experiments' && m === 'POST') { const b = await body(req); if (!b.name || !b.metric || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.end || ''))) return json(res, 400, { error: 'Name the change, what to measure and an end date.' });
      const c = dnaCtx(uid); const base0 = b.metric === 'convenience' ? c.a.convenience?.value?.monthly : b.metric === 'fees' ? c.a.leakage?.value?.monthly : b.metric === 'payday' ? c.a.payday?.value?.shareFirst3Days : null;
      db.prepare("INSERT INTO experiments(user_id,name,intervention,metric,start,end,baseline,status) VALUES(?,?,?,?,?,?,?,'running')").run(uid, String(b.name).slice(0, 60), String(b.intervention || '').slice(0, 200), b.metric, todayStr(), b.end, base0 ?? null); return json(res, 200, { ok: true, baseline: base0 ?? null }); }
    { const em = p.match(/^\/api\/experiments\/(\d+)$/); if (em && m === 'PUT') { const e = db.prepare('SELECT * FROM experiments WHERE id=? AND user_id=?').get(Number(em[1]), uid); if (!e) return json(res, 404, { error: 'Not found.' }); const c = dnaCtx(uid);
      const now0 = e.metric === 'convenience' ? c.a.convenience?.value?.monthly : e.metric === 'fees' ? c.a.leakage?.value?.monthly : e.metric === 'payday' ? c.a.payday?.value?.shareFirst3Days : null;
      db.prepare("UPDATE experiments SET result=?, status='done', note=? WHERE id=?").run(now0 ?? null, now0 == null || e.baseline == null ? 'not enough data to compare' : now0 < e.baseline ? 'improved' : 'no improvement yet', e.id); return json(res, 200, db.prepare('SELECT * FROM experiments WHERE id=?').get(e.id)); } }
    // ---------- P2-15 old retirement accounts ----------
    if (p === '/api/old-accounts' && m === 'GET') return json(res, 200, { checklist: AC.OLD401K, accounts: db.prepare('SELECT * FROM old_accounts WHERE user_id=? ORDER BY id').all(uid), note: 'A guided search, not advice. Ask about fees and taxes before moving anything.' });
    if (p === '/api/old-accounts' && m === 'POST') { const b = await body(req); if (!String(b.employer || '').trim()) return json(res, 400, { error: 'Which employer?' }); db.prepare('INSERT INTO old_accounts(user_id,employer,plan,status,balance,notes,updated) VALUES(?,?,?,?,?,?,?)').run(uid, String(b.employer).slice(0, 60), b.plan || null, 'searching', b.balance == null || b.balance === '' ? null : Number(b.balance), b.notes || null, now()); return json(res, 200, { ok: true }); }
    { const om = p.match(/^\/api\/old-accounts\/(\d+)$/); if (om) { const o = db.prepare('SELECT * FROM old_accounts WHERE id=? AND user_id=?').get(Number(om[1]), uid); if (!o) return json(res, 404, { error: 'Not found.' }); if (m === 'DELETE') { db.prepare('DELETE FROM old_accounts WHERE id=?').run(o.id); return json(res, 200, { ok: true }); }
      if (m === 'PUT') { const b = await body(req); if (b.status && !['searching', 'found', 'left in plan', 'moved to new plan', 'rolled to IRA'].includes(b.status)) return json(res, 400, { error: 'Unknown status.' }); db.prepare('UPDATE old_accounts SET status=coalesce(?,status), balance=coalesce(?,balance), notes=coalesce(?,notes), updated=? WHERE id=?').run(b.status || null, b.balance == null || b.balance === '' ? null : Number(b.balance), b.notes || null, now(), o.id); return json(res, 200, { ok: true }); } } }
    // ---------- P2-16 self-employment set-aside, P2-17 investing steps ----------
    if (p === '/api/setaside' && m === 'POST') { const b = await body(req); const r = DNA.seSetAside({ netProfit: Number(b.netProfit), federalPct: b.federalPct, statePct: b.statePct }); return json(res, r.error ? 400 : 200, r); }
    if (p === '/api/invest' && m === 'GET') { const c = dnaCtx(uid); const ret = xCtx(uid).retirement; const hi = c.st.debts.filter(d => (d.apr || 0) >= 10 && d.balance > 0).map(d => `${d.name} at ${d.apr}%`).join(', ');
      return json(res, 200, DNA.investSteps({ shortage: c.hasShortage, highAprDebt: hi || null, emergencyMonths: c.emergencyMonths, matchUnclaimed: ret && ret.unusedMatchYear > 0 ? ret.unusedMatchYear : 0, surplusMonthly: c.st.flow ? c.st.flow.remaining : 0 })); }
    // ---------- P2-13 academy with spaced review ----------
    if (p === '/api/academy' && m === 'GET') { const pr = Object.fromEntries(db.prepare('SELECT * FROM lesson_progress WHERE user_id=?').all(uid).map(r => [r.lesson, r])); const tdy = todayStr();
      const q = db.prepare('SELECT overall FROM quiz_results WHERE user_id=? ORDER BY id DESC LIMIT 1').get(uid);
      return json(res, 200, { lessons: AC.LESSONS.map(l => ({ ...l, progress: pr[l.id] || null, due: pr[l.id] && pr[l.id].next_review && pr[l.id].next_review <= tdy })), knowledge: q ? q.overall : null, decision: url.searchParams.get('for') ? AC.forDecision(url.searchParams.get('for')) : null,
        note: 'Concepts in plain words. Yearly numbers (tax brackets, contribution limits, rates) change - each lesson links the official source to check them.' }); }
    if (p === '/api/academy' && m === 'POST') { const b = await body(req); const l = AC.LESSONS.find(x => x.id === b.id); if (!l) return json(res, 404, { error: 'No such lesson.' }); const ex = db.prepare('SELECT * FROM lesson_progress WHERE user_id=? AND lesson=?').get(uid, l.id); const tdy = todayStr();
      if (b.action === 'read') { if (!ex) db.prepare('INSERT INTO lesson_progress(user_id,lesson,read_at,reviews,correct,next_review) VALUES(?,?,?,0,0,?)').run(uid, l.id, tdy, AC.nextReview(0, true, tdy)); return json(res, 200, { ok: true }); }
      if (b.action === 'review') { const ok = !!b.correct; const rv = ex ? ex.reviews + 1 : 1; db.prepare('INSERT INTO lesson_progress(user_id,lesson,read_at,reviews,correct,next_review) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,lesson) DO UPDATE SET reviews=excluded.reviews, correct=lesson_progress.correct+excluded.correct, next_review=excluded.next_review').run(uid, l.id, ex ? ex.read_at : tdy, rv, ok ? 1 : 0, AC.nextReview(rv, ok, tdy)); return json(res, 200, { ok: true, nextReview: AC.nextReview(rv, ok, tdy) }); }
      return json(res, 400, { error: 'read or review' }); }

    // P2-01 loan calculators
    if (p.startsWith('/api/loans/') && m === 'POST') { const b = await body(req); const k = p.slice(11);
      const r = k === 'amortize' ? LN.amortize({ principal: b.principal, apr: b.apr, payment: b.payment ?? LN.paymentFor(b.principal, b.apr, b.months), method: b.method || 'monthly', start: todayStr().slice(0, 7), extra: Number(b.extra) || 0, rates: Array.isArray(b.rates) ? b.rates.filter(r => r.month > 0 && Number.isFinite(Number(r.apr))) : [] }) : k === 'refinance' ? LN.refinance({ current: b.current, offer: b.offer }) : k === 'car' ? LN.carEquity(b) : k === 'payday' ? LN.paydayLoanCost(b) : k === 'bnpl' ? LN.bnplCost(b) : null;
      if (!r) return json(res, 404, { error: 'Unknown calculator.' }); if (r.schedule) r.schedule = r.schedule.slice(0, 120); return json(res, r.needs ? 400 : 200, r.needs ? { ...r, error: 'I need ' + r.needs.join(', ') + ' - I will not guess these.' } : r); }
    if (p === '/api/loans/student' && m === 'GET') return json(res, 200, LN.STUDENT);
    // P2-02 credit
    if (p === '/api/credit' && m === 'GET') return json(res, 200, creditView(uid));
    if (p === '/api/credit/scores' && m === 'POST') { const b = await body(req); const s = Number(b.score); if (!(s >= 300 && s <= 900) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return json(res, 400, { error: 'Enter the score (300-900) and the date it is from.' });
      db.prepare('INSERT INTO credit_scores(user_id,score,bureau,model,date,source,created) VALUES(?,?,?,?,?,?,?)').run(uid, s, b.bureau || null, b.model || null, b.date, String(b.source || 'typed by you').slice(0, 60), now()); return json(res, 200, creditView(uid)); }
    { const sm = p.match(/^\/api\/credit\/scores\/(\d+)$/); if (sm && m === 'DELETE') { db.prepare('DELETE FROM credit_scores WHERE id=? AND user_id=?').run(Number(sm[1]), uid); return json(res, 200, creditView(uid)); } }
    if (p === '/api/credit/factors' && m === 'PUT') { const b = await body(req); const iv = k => (b[k] == null || b[k] === '' ? null : Math.max(0, Math.round(Number(b[k])))); for (const k of ['late_payments', 'collections', 'inquiries_12m', 'oldest_account_months', 'total_accounts']) if (b[k] != null && b[k] !== '' && !Number.isFinite(Number(b[k]))) return json(res, 400, { error: 'Numbers only.' });
      db.prepare('INSERT INTO credit_factors(user_id,late_payments,last_late,collections,collections_amount,inquiries_12m,oldest_account_months,total_accounts,source,updated) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET late_payments=excluded.late_payments,last_late=excluded.last_late,collections=excluded.collections,collections_amount=excluded.collections_amount,inquiries_12m=excluded.inquiries_12m,oldest_account_months=excluded.oldest_account_months,total_accounts=excluded.total_accounts,source=excluded.source,updated=excluded.updated')
        .run(uid, iv('late_payments'), b.last_late || null, iv('collections'), b.collections_amount == null || b.collections_amount === '' ? null : Number(b.collections_amount), iv('inquiries_12m'), iv('oldest_account_months'), iv('total_accounts'), 'typed by you', now()); return json(res, 200, creditView(uid)); }
    // P2-03..06 Living Financial Profile
    if (p === '/api/facts/catalog' && m === 'GET') return json(res, 200, CATALOG);
    if (p === '/api/facts' && m === 'GET') return json(res, 200, { facts: facts(uid), note: 'Only what you chose to share. Confirmed facts, estimates, preferences and plans are kept apart - a plan to buy a car is not a loan.' });
    if (p === '/api/facts' && m === 'POST') { const b = await body(req); const cat = CATALOG.find(c => c.key === b.key); const area = String(b.area || (cat && cat.area) || '').slice(0, 20), key = String(b.key || '').slice(0, 60), kind = b.kind || (cat && cat.kind) || 'confirmed';
      if (!area || !key || b.value == null || String(b.value).trim() === '') return json(res, 400, { error: 'Say what this is and its value.' }); if (!KINDS.includes(kind)) return json(res, 400, { error: 'Kind is confirmed, estimate, preference or intention.' });
      if (b.effective_date && !/^\d{4}-\d{2}-\d{2}$/.test(b.effective_date)) return json(res, 400, { error: 'Date as YYYY-MM-DD.' });
      if (b.linked_type && !['debt', 'account', 'goal', 'bill'].includes(b.linked_type)) return json(res, 400, { error: 'Link to a debt, account, goal or bill.' });
      const id = setFact(uid, { ...b, area, key, kind, label: b.label || (cat && cat.label), value: String(b.value).slice(0, 500), source: 'you' }); D.audit(db, uid, 'fact_set', key); return json(res, 200, { id, facts: facts(uid) }); }
    { const fm = p.match(/^\/api\/facts\/(\d+)$/); if (fm) { const f = db.prepare('SELECT * FROM facts WHERE id=? AND user_id=?').get(Number(fm[1]), uid); if (!f) return json(res, 404, { error: 'Not found.' });
      if (m === 'DELETE') { db.prepare('DELETE FROM facts WHERE id=?').run(f.id); D.audit(db, uid, 'fact_deleted', f.key); return json(res, 200, { facts: facts(uid) }); }
      if (m === 'PUT') { const b = await body(req); if (b.kind && !KINDS.includes(b.kind)) return json(res, 400, { error: 'Unknown kind.' }); db.prepare('UPDATE facts SET value=coalesce(?,value), kind=coalesce(?,kind), effective_date=coalesce(?,effective_date), last_confirmed=?, updated=? WHERE id=?').run(b.value == null ? null : String(b.value).slice(0, 500), b.kind || null, b.effective_date || null, todayStr(), now(), f.id); return json(res, 200, { facts: facts(uid) }); } } }
    // P2-07 learned review
    if (p === '/api/profile/learned' && m === 'GET') return json(res, 200, learned(uid));
    // P2-08 readers: read (preview) and apply (after review)
    if (p === '/api/readers/read' && m === 'POST') { const b = await body(req); const r = RD.read(b.type, b.text); return json(res, r ? 200 : 400, r || { error: 'No reader for that document type.' }); }
    if (p === '/api/readers/apply' && m === 'POST') { const b = await body(req); if (!RD.TYPES.includes(b.type)) return json(res, 400, { error: 'Unknown document type.' }); const f = {}; for (const [k, v] of Object.entries(b.fields || {})) f[k] = v && typeof v === 'object' ? v.value : v;
      for (const [k, v] of Object.entries(f)) if (v != null && v !== '' && /(balance|amount|payment|rent|deposit|premium|deductible|salary|gross|net|tax|score|apr|pct)/.test(k) && !Number.isFinite(Number(v))) return json(res, 400, { error: `${k} must be a number.` });
      try { const out = applyReader(uid, b.type, f, b.name); return json(res, 200, { ...out, state: snapshot(uid) }); } catch (e) { return json(res, 400, { error: e.message }); } }
    return undefined;
  }
  return { handle, setFact, facts, factVal, learned, creditView, CATALOG, assessment, dnaCtx };
}
module.exports = { makePhase2, CATALOG };
