/* Feature overload (owner, 2026-11-29): at most three prioritized actions on Home, the menu organized by need, and tools
   shown progressively for the person's situation. Nothing is removed: the former Home is the "Full dashboard" screen,
   every action is on "All your next steps", and every menu item stays in its group (closed groups open with one tap). */

/* ---------- situation (from data the app already loaded) ---------- */
function foSituation() {
  const s = S || {}; const acts = (ACTS && ACTS.actions) || [];
  const hasData = !!((s.income && s.income.months) || (s.debts || []).length || (s.bills || []).length);
  const debts = (s.debts || []).filter(d => (d.balance || 0) > 0).length;
  const short = acts.some(a => a.kind === 'shortage' || a.kind === 'arrears') || !!(s.flow && s.flow.remaining < 0);
  return { hasData, debts, short, goals: (s.goals || []).length, questions: (QS || []).length, sideIncome: !!((s.incomeEntries || []).length || (s.profile && s.profile.side_income)), skipped: !!(FACTS && FACTS.facts && FACTS.facts.some(f => f.key === 'onboarding' && f.value === 'skipped')), dna: FACTS && FACTS.facts ? FACTS.facts.filter(f => f.area === 'dna' && f.value === 'confirmed').map(f => String(f.key).replace('profile:', '')) : [] };
}

const FO_MOVE_TAB = { cover_next: 'payday', close_gap: 'recovery', fill_data: 'plan', starter_fund: 'payday', attack_debt: 'debt', capture_match: 'future', grow_fund: 'payday', grow: 'architect' };
/* ---------- every candidate action, most urgent first (pure: data in, list out) ---------- */
function foActions(d) {
  const out = []; const seen = new Set(); const add = a => { const k = String(a.title).toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push(a); };
  if (!d.situation.hasData && !d.situation.skipped) add({ rank: 0.5, title: 'Start: add your statements', detail: 'Upload a month (or three) and I will organize it, ask only what I cannot find, and build your plan. Or skip straight to payday planning.', go: 'addmonth', fn: 'startAssess()' });
  for (const a of d.actions || []) add({ rank: a.rank, title: a.title, detail: a.detail, go: a.go });
  if (d.questions) add({ rank: 2.6, title: `Answer ${d.questions} quick question${d.questions === 1 ? '' : 's'}`, detail: 'One tap each - your answers make every plan more accurate.', go: 'questions' });
  if (d.nextMove && d.nextMove.title) add({ rank: 2.5, title: d.nextMove.title, detail: d.nextMove.what || '', go: FO_MOVE_TAB[d.nextMove.id] || 'payday' });
  for (const r of d.reminders || []) add({ rank: 3, title: r.title, detail: r.action || r.prep || '', go: r.link === 'calendar' ? 'lifecal' : (r.link || 'reminders') });
  for (const b of (d.budgetAlerts || []).filter(x => x.level === 'over')) add({ rank: 3.2, title: `Over budget: ${b.category}`, detail: b.text, go: 'spend' });
  return out.map((a, i) => ({ ...a, i })).sort((a, b) => a.rank - b.rank || a.i - b.i);
}
function foData() { return { situation: foSituation(), actions: (ACTS && ACTS.actions) || [], questions: (QS || []).length, nextMove: XD && XD.nextMove, reminders: (RMD && RMD.reminders) || [], budgetAlerts: (BUD && BUD.alerts) || [] }; }
const FO_PENDING = new Set();
function foLoad() {
  const again = () => { if (tab === 'home' || tab === 'todo') render(); };
  const once = (k, f) => { if (FO_PENDING.has(k)) return; FO_PENDING.add(k); Promise.resolve().then(f).catch(() => {}).finally(() => FO_PENDING.delete(k)); };
  if (!ACTS) once('acts', () => _api('/api/actions').then(r => { if (r.ok) { ACTS = r.j; again(); } }));
  if (!QS) once('qs', () => loadQS().then(again));
  if (!RMD) once('rmd', () => _api('/api/reminders').then(r => { if (r.ok) { RMD = r.j; again(); } }));
  if (!BUD) once('bud', () => _api('/api/budget').then(r => { BUD = r.j; again(); }));
  if (!XD) once('xd', () => loadXD());
  if (!FACTS) once('facts', () => _api('/api/facts').then(r => { if (r.ok) { FACTS = r.j; again(); } }));
}
const foRow = a => `<div class="row" role="button" tabindex="0" onclick="${a.fn ? a.fn : `tab='${esc(a.go)}';render()`}" style="cursor:pointer;align-items:flex-start"><div style="flex:1;min-width:0"><b>${esc(a.title)}</b>${a.detail ? `<div class="mut">${esc(a.detail)}</div>` : ''}</div><span>›</span></div>`;
function foTopThree() {
  foLoad(); const all = foActions(foData()); const top = all.slice(0, 3);
  const skip = !foSituation().hasData && !foSituation().skipped ? `<div class="mut" style="margin-top:6px"><a onclick="skipAssess()">Skip to payday planning</a></div>` : '';
  return `<div class="card" id="next3"><h3>Your next ${top.length > 1 ? top.length + ' moves' : 'move'}</h3><div class="mut">The most important first. Everything else waits on its own screen.</div>${top.length ? top.map(foRow).join('') : '<div class="mut" style="margin-top:8px">Nothing needs you right now.</div>'}${skip}${all.length > 3 ? `<button class="ghost" style="margin-top:8px" onclick="tab='todo';render()">See all ${all.length} next steps</button>` : ''}</div>`;
}
function todo() {
  foLoad(); const all = foActions(foData());
  return `<div class="card"><h2 style="font-size:22px">All your next steps</h2><div class="mut">Most urgent first. Home shows the top three.</div>${all.length ? all.map(foRow).join('') : '<div class="mut" style="margin-top:8px">Nothing needs you right now.</div>'}</div>
    <div class="card"><div class="row"><span>Reminders</span><a class="chip" onclick="tab='reminders';render()">Open ›</a></div><div class="row"><span>Questions for you</span><a class="chip" onclick="tab='questions';render()">Open ›</a></div><div class="row"><span>This week's quests</span><a class="chip" onclick="tab='me';render()">Open ›</a></div></div>`;
}

/* ---------- Home: status, three actions, tools for now; the full former Home one tap away ---------- */
const _homeP7 = window.homeV3;
function dashboard() { return `<div class="card"><h2 style="font-size:22px">Full dashboard</h2><div class="mut">Everything that used to be on Home: quests, reminders, your transformation, debt and savings charts, achievements and the weekly briefing.</div></div>` + _homeP7(); }
function foGreeting() {
  const hr = new Date().getHours(); const hi = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; const name = GM ? GM.me.name : '';
  const wx = GM ? ` · Money weather: <b>${esc(GM.weather.label)}</b>` : '';
  return `<div style="padding:6px 4px 0"><div class="mut">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}${wx}</div><h1 style="font-size:26px">${hi}${name ? ', ' + esc(name) : ''}</h1></div>`;
}
window.homeV3 = function () {
  if (!GM) loadGM();
  const sample = S && S.profile && S.profile.sample_data ? `<div class="card" style="border:2px dashed var(--warn)"><b>You're exploring sample data.</b> <span class="mut">Nothing here is real.</span><br><button class="ghost" style="margin-top:8px" onclick="clearSample()">Clear sample data</button></div>` : '';
  const stage = PATHV ? `<div class="mut">Stage ${PATHV.stage} of 7: ${esc(PATHV.name)} · <a onclick="tab='progress';render()">Your path</a></div>` : '';
  if (!PATHV) _api('/api/path').then(r => { if (r.ok) { PATHV = r.j; if (tab === 'home') render(); } });
  const tools = foForYou(foSituation()).slice(0, 4);
  return foGreeting() + sample + (foSituation().hasData ? safeCard() : '') + foTopThree()
    + `<div class="card"><h3>Tools for where you are</h3>${stage}<div class="lifechips" style="margin-top:8px">${tools.map(t => `<a onclick="tab='${t.k}';render()">${esc(t.l)}</a>`).join('')}</div><div style="margin-top:10px"><button class="ghost" onclick="tab='dashboard';render()">Full dashboard</button> <button class="ghost" onclick="tab='tools';render()">All tools</button></div></div>`;
};

/* ---------- menu by need; groups open for your situation; nothing removed ---------- */
const FO_GROUPS = [
  ['update', 'Update my numbers', ['Add a month', 'Add statements', 'Financial Evidence Center', 'Plan & numbers', 'Accounts', 'Cash & pending', 'Questions', 'A few questions', 'What I\'ve learned', 'Your financial assessment', 'Categories & rules']],
  ['daily', 'Day to day and payday', ['Before I Buy', 'My financial agreement', 'Decisions I made', 'The Vault Challenges', 'Forecast & safe to spend', 'Can I afford it?', 'Reminders', 'Life Calendar', 'Where my paycheck goes', 'Spending & budget', 'Subscriptions']],
  ['short', 'When money is short', ['Recovery plan', 'Income center', 'Insights', 'Invoices']],
  ['debt', 'Debt and credit', ['Balance transfer check', 'Credit', 'Loan math']],
  ['decide', 'Big decisions and goals', ['Simulate a decision', 'Goal Architect', 'Something changed?', 'Financial inbox', 'Money tools', 'Your roadmap']],
  ['grow', 'Grow over time', ['Start investing', 'Old retirement accounts', 'Your path', 'Monthly review', 'Decision Journal']],
  ['me', 'Understand myself', ['Your Financial DNA', 'Your living profile', 'Learn', 'My operating manual']],
  ['help', 'Coach, privacy and help', ['How The Vault works', 'Your Financial Memory', 'AI and your data', 'Privacy, backup & account']],
];
function foOpenGroups(s) {
  const open = new Set(); if (!s.hasData) open.add('update'); else open.add('daily');
  if (s.short) open.add('short'); if (s.debts) open.add('debt'); if (s.questions) open.add('update'); if (s.hasData && !s.short) open.add('decide'); return open;
}
/* a confirmed Financial DNA pattern brings its own tool forward (the same interventions as Your Financial DNA) */
const FO_DNA_TOOL = { impulsive: ['afford', 'Can I afford it?'], survivor: ['recovery', 'Recovery plan'], cycler: ['credit', 'Credit'], expander: ['income', 'Income center'], avoider: ['reminders', 'Reminders'], builder: ['architect', 'Goal Architect'], security: ['forecast', 'Safe to spend'], planner: ['invest', 'Start investing'], beginner: ['academy', 'Learn'], cashflow: ['forecast', 'Safe to spend'] };
function foForYou(s) {
  const t = []; const add = (k, l) => { if (!t.some(x => x.k === k)) t.push({ k, l }); };
  if (!s.hasData) { add('addmonth', 'Add a month'); add('plan', 'Plan & numbers'); add('payday', 'Payday'); }
  if (s.short) { add('recovery', 'Recovery plan'); add('payday', 'Payday'); }
  for (const k of s.dna || []) if (FO_DNA_TOOL[k]) add(FO_DNA_TOOL[k][0], FO_DNA_TOOL[k][1]);
  if (s.questions) add('questions', 'Questions');
  if (s.hasData) { add('forecast', 'Safe to spend'); add('afford', 'Can I afford it?'); }
  if (s.debts) add('debt', 'Debt');
  if (s.hasData) add('ripple', 'Before I Buy');
  if (s.hasData) add('challenges', 'Challenges');
  if (s.hasData && !s.short) add(s.goals ? 'architect' : 'sim', s.goals ? 'Goal Architect' : 'Simulate a decision');
  add('coach', 'Ask the coach'); return t;
}
// items: [{ html, label }] as the existing menu renders them; returns groups with every item placed exactly once
function foGroupMenu(items, s) {
  const open = foOpenGroups(s); const used = new Set();
  const groups = FO_GROUPS.map(([k, title, labels]) => ({ k, title, open: open.has(k), items: items.filter((it, i) => { const ok = !used.has(i) && labels.some(l => it.label.startsWith(l)); if (ok) used.add(i); return ok; }) }));
  const rest = items.filter((_, i) => !used.has(i)); if (rest.length) groups.push({ k: 'other', title: 'Other tools', open: false, items: rest });
  return groups.filter(g => g.items.length);
}
const _moreP7 = moreMenu;
moreMenu = function () {
  const h = _moreP7().replace('<div class="card more">', '<div class="card more"><a onclick="tab=\'ripple\';render()"><span>Before I Buy<div class="mut" style="font-weight:400">The ripple of a purchase on bills, payday and goals - before you decide</div></span><span>›</span></a><a onclick="tab=\'ragree\';render()"><span>My financial agreement<div class="mut" style="font-weight:400">Your own spending rules, shown when they matter</div></span><span>›</span></a><a onclick="tab=\'rdec\';render()"><span>Decisions I made<div class="mut" style="font-weight:400">What you previewed, waited on, chose - and what really happened</div></span><span>›</span></a><a onclick="tab=\'challenges\';render()"><span>The Vault Challenges<div class="mut" style="font-weight:400">Visual savings, debt and no-spend trackers, challenges and money skills</div></span><span>›</span></a>'); const box = document.createElement('div'); box.innerHTML = h; const card = box.querySelector('.card.more'); if (!card) return h;
  const items = [...card.querySelectorAll(':scope > a')].map(a => ({ html: a.outerHTML, label: (a.querySelector('span') ? a.querySelector('span').childNodes[0].textContent : a.textContent).trim() }));
  const s = foSituation(); const groups = foGroupMenu(items, s); const fy = foForYou(s);
  return `<div class="card"><h3>For you now</h3><div class="mut">Picked from your situation. Every tool is still below, grouped by what you need.</div><div class="lifechips" style="margin-top:8px">${fy.map(t => `<a onclick="tab='${t.k}';render()">${esc(t.l)}</a>`).join('')}</div></div>`
    + groups.map(g => `<details class="card more fo-group" data-group="${g.k}" ${g.open ? 'open' : ''}><summary style="cursor:pointer;font-weight:600;padding:4px 0">${esc(g.title)} <span class="mut" style="font-weight:400">· ${g.items.length}</span></summary>${g.items.map(it => it.html).join('')}</details>`).join('');
};

SUB2.push('todo', 'dashboard'); window.SCREENS3 = { ...(window.SCREENS3 || {}), todo, dashboard };

/* ---------- the grouped menu comes right after the profile header on Me (quests, trophies and notes follow, unchanged) ---------- */
const _meP7 = me;
me = function () { const full = _meP7(); const m = moreMenu(); if (!full.endsWith(m)) return full; const body = full.slice(0, full.length - m.length); const at = body.indexOf('<div class="card"'); return at < 0 ? full : body.slice(0, at) + m + body.slice(at); };
function tools() { return `<div class="card"><h2 style="font-size:22px">All tools</h2><div class="mut">Grouped by what you need. Groups that fit your situation are open; tap any other group to see its tools.</div></div>` + moreMenu(); }
SUB2.push('tools'); window.SCREENS3 = { ...window.SCREENS3, tools };
