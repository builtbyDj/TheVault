'use strict';
// Phase 2 routes: loan calculators, credit intelligence, the Living Financial Profile (facts), "what we've learned"
// review with value statuses, and the document readers' apply step. Engines: loans.js, credit.js, readers.js.
const LN = require('./loans'), CR = require('./credit'), RD = require('./readers');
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
    const st = compute(db, uid); const cards = st.debts.filter(d => d.card_limit != null || /card|visa|master|amex|discover/i.test(d.name)).map(d => ({ name: d.name, balance: d.balance || 0, limit: d.card_limit, apr: d.apr, closingDay: d.closing_day, dueDay: d.due_day }));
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
      if (!d) { db.prepare("INSERT INTO debts(user_id,name,balance,apr,min_payment,due_day,prov_balance,prov_apr,balance_date) VALUES(?,?,?,?,?,?,'verified',?,?)").run(uid, dname, vals.balance, vals.apr, vals.min_payment, vals.due_day, vals.apr != null ? 'verified' : 'missing', asOf); d = db.prepare('SELECT * FROM debts WHERE user_id=? AND lower(name)=lower(?)').get(uid, dname); for (const k of Object.keys(vals)) if (vals[k] != null) P1.logField(uid, 'debt', d.id, k, vals[k], asOf, type.replace('_', ' ')); rebaseDiscovered(uid, d.id); out.saved.push(`new debt ${dname}`); return d; }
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

  async function handle(uid, p, m, url, req, res) {
    // P2-01 loan calculators
    if (p.startsWith('/api/loans/') && m === 'POST') { const b = await body(req); const k = p.slice(11);
      const r = k === 'amortize' ? LN.amortize({ principal: b.principal, apr: b.apr, payment: b.payment ?? LN.paymentFor(b.principal, b.apr, b.months), method: b.method || 'monthly', start: todayStr().slice(0, 7), extra: Number(b.extra) || 0 }) : k === 'refinance' ? LN.refinance({ current: b.current, offer: b.offer }) : k === 'car' ? LN.carEquity(b) : k === 'payday' ? LN.paydayLoanCost(b) : k === 'bnpl' ? LN.bnplCost(b) : null;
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
  return { handle, setFact, facts, factVal, learned, creditView, CATALOG };
}
module.exports = { makePhase2, CATALOG };
