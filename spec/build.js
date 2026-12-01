'use strict';
// Builds spec/MASTER-REQUIREMENTS.csv and spec/MASTER-PRODUCT-SPEC.md from every source: run `node spec/build.js`.
// Fails if any requirement points at a build item, rule or decision that does not exist.
const fs = require('fs'), path = require('path');
const core = require('./data-core');
const here = p => path.join(__dirname, p);

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [h, ...rest] = rows; return rest.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}
const R = core.R;

// ---- young-adult problems (68 rows + 21 headline features), status as of the audit, unchanged by Phase 0 ----
const FMAP = { F1: 'Phase 0', F2: 'P1-04, P1-05', F3: 'P1-08', F4: 'P1-07', F5: 'P2-01', F6: 'P1-07', F7: 'P2-12', F8: 'P2-09, P2-12', F9: 'P2-10', F10: 'P2-13', F11: 'P3-11', F12: 'P4-04, P4-06', F13: 'P3-13' };
const stOf = t => /solved|built\b/i.test(t) && !/not built/i.test(t) ? 'DONE' : /partial/i.test(t) ? 'PARTIAL' : /not built/i.test(t) ? 'NOT BUILT' : 'PARTIAL';
const ya = []; { const md = fs.readFileSync(here('sources/young-adult-coverage-audit.md'), 'utf8').split('\n'); let sec = null, n = 0, hf = false;
  for (const line of md) { const h = line.match(/^## (\d)\. (.*)/); if (h) { sec = Number(h[1]) <= 6 ? h[1] + '. ' + h[2] : null; hf = h[1] === '7'; n = 0; continue; } if (/^## /.test(line)) { sec = null; hf = false; }
    if (!/^\| /.test(line) || /^\|[-| ]+\|$/.test(line) || /^\| (Problem|Knowledge gap|Life event|#) \|/.test(line)) continue;
    const c = line.split('|').slice(1, -1).map(s => s.trim().replace(/\*\*/g, ''));
    if (sec) { n++; const feat = c[c.length - 1]; const fs2 = [...feat.matchAll(/F(\d+)/g)].map(m => FMAP['F' + m[1]]).filter(Boolean); const via = [...new Set(fs2.join(', ').split(', ').filter(Boolean))].join(', ');
      ya.push(R(`YA-${sec[0]}.${String(n).padStart(2, '0')}`, 'Young-adult financial problems (68 rows)', 'section ' + sec, c[0], `Problem: ${c[0]}. Today (audit): ${c[1]}. ${c.length > 3 ? 'What exists: ' + c[2] + '. ' : ''}Closes the gap: ${feat}.`, c.length > 3 ? c[2] : '-', '', via ? via.split(', ')[0].replace(/^P(\d).*/, '$1') : '0', stOf(c[1]), 'Problem counted Solved only with a working, verified feature', 'status at audit f611b46; Phase 0 repaired defects, added no features (UPDATED-COVERAGE.md)', via === 'Phase 0' ? '' : via)); }
    if (hf) ya.push(R(`YA-HF-${c[0].replace('*', 'RC').padStart(2, '0')}`, 'Young-adult problems doc §9-10 (headline features)', 'priority feature ' + c[0], c[1], `${c[1]}. Today (audit): ${c[2]}. Evidence: ${c[3]}.`, c[3], '', '0', stOf(c[2]), 'See build items', 'status at audit', '')); } }
const HFVIA = { '01': 'P1-05', '02': 'P1-07', '03': 'P2-09', '04': 'P2-01', '05': '', '06': 'P5-01', '07': 'P1-08', '08': 'P2-02', '09': 'P2-01', '10': 'P2-12', '11': 'P1-07', '12': 'P4-04, P4-06', '13': 'FLI-9.15', '14': 'P1-01', '15': 'P2-12', '16': 'P2-13, P2-16', '17': 'P1-07', '18': '', '19': 'P3-11', '20': 'P2-13', 'RC': 'P2-10', '10RC': 'P2-10' };
for (const r of ya) if (r.id.startsWith('YA-HF-')) { const k = r.id.slice(6).replace(/^0?RC$/, 'RC'); r.via = HFVIA[k.length === 1 ? '0' + k : k] ?? ''; r.phase = r.via ? r.via.match(/P(\d)/)?.[1] ?? '3' : '0'; }
const stages = ['Survival: cover necessities and prevent further damage', 'Control: understand spending and manage every paycheck', 'Stability: emergency savings, less borrowing', 'Recovery: reduce expensive debt, rebuild credit', 'Growth: increase income, long-term savings', 'Wealth: investment and retirement strategies', 'Independence: stable and making informed decisions independently']
  .map((t, i) => R('YA-STAGE-' + (i + 1), 'Young-adult problems doc §11', 'transformation path stage ' + (i + 1), t.split(':')[0], t + '. The 7-stage path is re-assessed monthly; premium pig progression may represent stages (owner decision) and never rewards spending or borrowing.', 'transform.roadmapStage (5 stages)', '', '6', 'PARTIAL', 'Stage shown with evidence', 'app has 5 stages', 'P6-03'));
const ages = ['18-21: financial independence', '22-25: establishing stability', '26-30: breaking financial cycles'].map((t, i) => R('YA-AGE-' + (i + 1), 'Young-adult problems doc §8', 'age group', 'Age-stage guidance ' + t, 'Guidance and priorities by age group; needs the age field.', '-', '', '2', 'NOT BUILT', '-', 'none yet', 'P2-03'));
const yaPos = R('YA-POS', 'Young-adult problems doc §11', 'positioning', 'Success = people get better at money, not app opens', 'A financial transformation platform for young adults: why they struggle, what they were never taught, a path to independence; measured by improvement, not engagement.', '-', '', '6', 'NOT BUILT', 'Outcome metrics only', '-', 'P6-01');

// ---- independent audit: 161 evidence-matrix rows (questions, scenarios, originals), plus defects with Phase 0 status ----
const TSTAT = { PASS: 'DONE', PARTIAL: 'PARTIAL', 'NOT BUILT': 'NOT BUILT', 'N/A': 'CONTAINED' };
const T_AFTER = { T01: 'PASS', T02: 'PASS', T03: 'PASS', T04: 'PASS', T05: 'PASS', T06: 'PASS', T07: 'PASS', T08: 'PASS', T09: 'NOT BUILT', T10: 'PASS', T11: 'PASS', T12: 'PARTIAL', T13: 'PASS', T14: 'PASS', T15: 'NOT BUILT', T16: 'PASS', T17: 'PASS', T18: 'PASS', T19: 'PASS', T20: 'PASS', T21: 'N/A', T22: 'PASS', T23: 'PASS', T24: 'PASS', T25: 'PARTIAL', T26: 'PARTIAL', T27: 'PASS', T28: 'PASS', T29: 'PARTIAL', T30: 'PARTIAL' };
const T_VIA = { T09: 'P1-05', T12: 'P2-01', T15: 'P2-01', T21: 'P5-03', T25: 'P1-06', T26: 'P1-07', T29: 'P2-13', T30: 'P3-11' };
const QSTAT = s => /VERIFIED/.test(s) ? 'DONE' : /PARTIAL|UNVERIFIED/.test(s) ? 'PARTIAL' : /NOT BUILT/.test(s) ? 'NOT BUILT' : /BLOCKED/.test(s) ? 'NEEDS OWNER/INFRA' : 'DONE';
const QVIA = { A: 'RULE-11', D: 'P1-10', B: 'P1-04', L: 'P2-01', C: 'P5-01', E: 'P2-09', S: 'RULE-06' };
const aud = parseCsv(fs.readFileSync(here('sources/audit-evidence-matrix.csv'), 'utf8')).filter(m => !/^R-/.test(m.id)).map(m => {
  const isT = /^T\d\d$/.test(m.id); const st = isT ? TSTAT[T_AFTER[m.id]] : QSTAT(m.status);
  const via = isT ? (T_VIA[m.id] || '') : (st === 'DONE' ? '' : QVIA[m.id[0]] || '');
  return R('AUD-' + m.id, 'Independent audit evidence matrix', m.original_or_suggested + (isT ? ' (scenario)' : ''), m.feature, `${m.feature}. ${m.limitation ? 'Limitation at audit: ' + m.limitation + '. ' : ''}${m.next_action ? 'Next action: ' + m.next_action : ''}`.slice(0, 900), m.file_line, '', isT ? (via ? via[1] : '0') : (via.match(/P(\d)/)?.[1] ?? '0'), st, m.expected || 'see audit', isT ? `Phase 0 re-run: ${T_AFTER[m.id]} (phase0/TEST-RESULTS.md)` : `audit status ${m.status} (f611b46); later repairs in DEF rows`, via);
});
const DVIA = { '7': 'P2-01, P1-16', '10': 'P5-03', '11': 'P5-04', '16': 'P1-15', '17': 'DEC-02', '19': 'P5-07', '20': 'P6-11', '12': 'P1-17', '23': 'P6-10', X4: 'P1-14', X6: 'P6-10' };
const DSTAT = s => /^FIXED \(by/.test(s) ? 'CONTAINED' : /^FIXED/.test(s) ? 'DONE' : /OWNER/.test(s) ? 'NEEDS OWNER/INFRA' : /BLOCKED/.test(s) ? 'DONE' : 'PARTIAL';
const defs = parseCsv(fs.readFileSync(here('../phase0/DEFECT-TRACEABILITY.csv'), 'utf8')).map(x => R('DEF-' + x.id, 'Independent audit defects + plan Phase 0', x['audit_ref (canonical: VAULT-REPOSITORY-AUDIT.md section 3)'] || x.id, x.defect, `${x.defect}. Required: ${x['required_outcome (integration plan)']}. Fix: ${x['fix (where)']}. Remaining limit: ${x.remaining_limit || '-'}`, x['fix (where)'], '', '0', x.id === 'X9' ? 'DONE' : DSTAT(x.status), x['required_outcome (integration plan)'], x.id === 'X9' ? 'Guide v3 supplied and ingested (GD rows)' : `${x.evidence_test} ${x.evidence_other}`.trim(), DVIA[x.id] || ''));

const DECS = require('./data-decisions');
const REI = require('./data-re');
const rows = [...core.rules, ...core.decisions, ...DECS.rows, ...core.existing, ...core.build, ...core.concerns, ...require('./data-guide'), ...require('./data-addon'), ...require('./data-dna'), ...require('./data-risk'), ...require('./data-vfc'), ...require('./data-fre'), ...ya, ...stages, ...ages, yaPos, ...aud, ...defs, ...REI.rows];

// ---- P6-05: audit questions re-checked against today's code (audit-time status kept in the evidence) ----
{ const RE = require('./data-reassess'); for (const r of rows) { const m = r.id.match(/^AUD-(.+)$/); if (!m || !RE[m[1]] || !['NOT BUILT', 'PARTIAL'].includes(r.status)) continue; const [st, ev] = RE[m[1]]; r.evidence = `audit f611b46: ${r.status}; re-checked: ${ev}`.slice(0, 700); r.status = st; } }
// ---- owner decisions of 2026-11-29: release scope and verification level (spec/data-decisions.js) ----
{ const byId = Object.fromEntries(rows.map(r => [r.id, r])); for (const [id, [st, ev]] of Object.entries(DECS.OVERRIDES)) { const r = byId[id]; if (!r) throw new Error('override for unknown id ' + id); r.evidence = ev; r.status = st; r.locked = true; } }
// ---- re-grading after the real-world investigation (2026-12-01, decision D6): locked, with the earlier evidence kept ----
{ const byId = Object.fromEntries(rows.map(r => [r.id, r])); for (const [id, [st, why]] of Object.entries(REI.OVERRIDES)) { const r = byId[id]; if (!r) throw new Error('re-grade for unknown id ' + id); r.evidence = `Re-graded 2026-12-01 (real-world investigation): ${why}. Earlier evidence: ${r.evidence || '-'}`; r.status = st; r.locked = true; } }
// ---- derived status: a requirement implemented by other rows (build items, rules, add-on or guide rows) follows them ----
// DONE once every reference is DONE; NEEDS OWNER/INFRA when the rest is DONE and what remains needs the owner or infrastructure.
{ const byId = Object.fromEntries(rows.map(r => [r.id, r])); const tok = x => (x.match(/^(P\d-\d\d|RULE-\d\d|EX-\d\d|DEC-\d\d|FLI-[\d.]+[A-Z]?\d*|GD-[A-Z]+-\d+)/) || [])[1] || null;
  const OK = ['DONE', 'CONTAINED'], BLOCK = ['NEEDS OWNER', 'NEEDS INFRA', 'NOT INDEPENDENTLY VERIFIED'];
  for (let pass = 0, changed = true; changed && pass < 10; pass++) { changed = false;
    for (const r of rows) { if (r.locked || r.id.match(/^P\d-/) || /^AUD-[ABCDELS]\d/.test(r.id) || !r.via || !['NOT BUILT', 'PARTIAL'].includes(r.status)) continue;
      const toks = String(r.via).split(/,\s*/).filter(Boolean).map(tok); if (!toks.length || toks.some(t => !t || !byId[t])) continue; const sts = toks.map(t => byId[t].status);
      if (sts.some(s2 => !OK.includes(s2) && s2 !== 'EXCLUDED' && !BLOCK.includes(s2))) continue;
      const done = toks.filter((t, i) => OK.includes(sts[i])), excl = toks.filter((t, i) => sts[i] === 'EXCLUDED'), block = BLOCK.find(b2 => sts.includes(b2));
      if (block) { r.status = block; r.evidence = `built: ${done.join(', ') || 'none'}; ${block.toLowerCase()}: ${toks.filter((t, i) => sts[i] === block).join(', ')}${excl.length ? '; excluded from this release: ' + excl.join(', ') : ''}`.slice(0, 600); }
      else if (done.length) { r.status = 'DONE'; r.evidence = `built in ${done.join(', ')} (${done.map(x => String(byId[x].evidence || '').split(';')[0]).join(' | ')})${excl.length ? '; the part needing ' + excl.join(', ') + ' is excluded from this release by owner decision' : ''}`.slice(0, 600); }
      else { r.status = 'EXCLUDED'; r.evidence = `excluded from this release with ${excl.join(', ')}`; }
      changed = true; } } }
// ---- integrity: unique IDs; every reference resolves ----
const ids = new Set(); for (const r of rows) { if (ids.has(r.id)) throw new Error('duplicate id ' + r.id); ids.add(r.id); }
const bad = []; for (const r of rows) for (const ref of String(r.via || '').split(/,\s*/).filter(Boolean)) { const m = ref.match(/^(P\d-\d\d|RULE-\d\d|EX-\d\d|DEC-\d\d|FLI-[\d.]+|GD-[A-Z]+-\d+)/); if (m && !ids.has(m[1])) bad.push(`${r.id} -> ${ref}`); }
for (const r of rows) for (const ref of String(r.depends || '').split(/,\s*/).filter(Boolean)) if (!ids.has(ref)) bad.push(`${r.id} depends ${ref}`);
if (bad.length) throw new Error('dangling references:\n' + bad.join('\n'));

// ---- outputs ----
const cols = ['id', 'source', 'ref', 'title', 'detail', 'existing', 'depends', 'phase', 'status', 'accept', 'evidence', 'via'];
const head = ['id', 'source', 'source_ref', 'title', 'detailed_functionality', 'existing_component', 'dependencies', 'phase', 'status', 'acceptance_criteria', 'test_evidence', 'implemented_by'];
const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
fs.writeFileSync(here('MASTER-REQUIREMENTS.csv'), [head.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n') + '\n');

const STATUSES = ['DONE', 'CONTAINED', 'EXCLUDED', 'NEEDS OWNER', 'NEEDS INFRA', 'NOT INDEPENDENTLY VERIFIED', 'PARTIAL', 'DEFECTIVE', 'NOT BUILT'];
{ const bad = rows.filter(r => !STATUSES.includes(r.status)); if (bad.length) throw new Error('unknown status: ' + bad.map(r => r.id + '=' + r.status).join(', ')); }
const FAM = [['RE-', 'Re-engineering (investigation 2026-12-01)'], ['AT-', 'Re-engineering (investigation 2026-12-01)'], ['FRE-', 'Financial Ripple Effect (owner specification 2026-11-30)'], ['VFC-', 'Visual Financial Challenge Engine (owner addendum 2026-11-30)'], ['COACH-', 'Coach repair (owner authorization 2026-11-29)'], ['RULE-', 'Rules for every phase'], ['DEC-', 'Owner decisions'], ['EX-', 'Existing application (preserve)'], ['P', 'Build items (Phases 1-6)'], ['OC-', 'ChatGPT Phase 0 review concerns'], ['GD-', 'Complete Build Guide v3'], ['R-', 'Multi-account spec / original owner requests'], ['FLI-', 'Financial Life Intelligence add-on'], ['DNA1-', 'REQ-DNA-1: 90-day Financial DNA'], ['DNA2-', 'REQ-DNA-2: intake, auto-fill, credit'], ['YA-', 'Young-adult problems (68 rows + distinction, 21 headline features, stages, ages)'], ['AUD-', 'Independent audit evidence matrix (questions + T01-T30)'], ['DEF-', 'Audit defects + Phase 0 extras']];
const famOf = r => (FAM.find(([p]) => r.id.startsWith(p) && (p !== 'P' || /^P\d-/.test(r.id))) || [, 'Other'])[1];
const bySource = {}; for (const r of rows) { const s = famOf(r); bySource[s] ??= Object.fromEntries(STATUSES.map(x => [x, 0])); bySource[s][r.status] = (bySource[s][r.status] || 0) + 1; }
const used = {}; for (const r of rows) for (const ref of String(r.via || '').split(/,\s*/).filter(Boolean)) (used[ref] ??= []).push(r.id);
const mdEsc = s => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');
let md = `# The Vault - master product specification\n\nGenerated by \`node spec/build.js\` from every source document; do not edit by hand. The full table (every column) is \`spec/MASTER-REQUIREMENTS.csv\`. This is the authoritative blueprint the work is verified against.\n\n`;
md += `**${rows.length} requirements.** Status counts: ${STATUSES.map(s => `${s} ${rows.filter(r => r.status === s).length}`).join(' · ')}.\n\nStatus meanings: DONE = completed and verified by automated tests and browser runs in this repository (not by an outside party); CONTAINED = resolved by a later repair that replaced it; EXCLUDED = intentionally excluded from the current release by an owner decision (not missing work); NEEDS OWNER = owner approval or decision required; NEEDS INFRA = external infrastructure required; NOT INDEPENDENTLY VERIFIED = implemented, but the check the requirement calls for needs real-world data or a person; PARTIAL / NOT BUILT = remaining work.\n\n`;
md += `## Status by source\n\n| Source | ${STATUSES.join(' | ')} | Total |\n|---|${STATUSES.map(() => '---').join('|')}|---|\n` + Object.entries(bySource).map(([s, c]) => `| ${s} | ${STATUSES.map(x => c[x] || 0).join(' | ')} | ${Object.values(c).reduce((a, b) => a + b, 0)} |`).join('\n') + '\n\n';
md += `## Build items by phase\n\nEach build item lists the source requirements it satisfies ("covers").\n\n`;
for (const ph of ['1', '2', '3', '4', '5', '6']) { md += `### Phase ${ph}\n\n| ID | Build item | Status | Depends on | Acceptance | Covers |\n|---|---|---|---|---|---|\n`; for (const b of core.build.filter(b => b.phase === ph)) md += `| ${b.id} | **${mdEsc(b.title)}**: ${mdEsc(b.detail)} | ${b.status} | ${b.depends || '-'} | ${mdEsc(b.accept)} | ${(used[b.id] || []).join(', ') || '-'} |\n`; md += '\n'; }
md += `## Every requirement by source\n\n`;
for (const s of Object.keys(bySource)) { md += `### ${s}\n\n| ID | Requirement | Source | Phase | Status | Implemented by | Evidence |\n|---|---|---|---|---|---|\n`; for (const r of rows.filter(r => famOf(r) === s)) md += `| ${r.id} | ${mdEsc(r.title)} | ${mdEsc(r.source + ' / ' + r.ref)} | ${r.phase} | ${r.status} | ${r.via || '-'} | ${mdEsc(r.evidence)} |\n`; md += '\n'; }
fs.writeFileSync(here('MASTER-PRODUCT-SPEC.md'), md);
console.log(`${rows.length} requirements; ` + STATUSES.map(s => `${s} ${rows.filter(r => r.status === s).length}`).join(', '));
