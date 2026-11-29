'use strict';
// P6-05 coverage reconciliation: counts by source family from the generated MASTER-REQUIREMENTS.csv. Coverage is reported per
// requirement row with its own evidence - never as a percentage of features built.
const fs = require('fs'), path = require('path');
const csv = fs.readFileSync(path.join(__dirname, 'MASTER-REQUIREMENTS.csv'), 'utf8');
const parse = l => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === ',') { o.push(c); c = ''; } else if (ch === '"') q = true; else c += ch; } o.push(c); return o; };
const lines = csv.split(/\r?\n/).filter(Boolean); const head = parse(lines[0]); const rows = lines.slice(1).map(parse).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
const S = ['DONE', 'PARTIAL', 'NOT BUILT', 'CONTAINED', 'NEEDS OWNER/INFRA'];
const groups = [['Young-adult problems (sections 1-6)', r => /^YA-[1-6]\./.test(r.id), 68], ['Young-adult headline features', r => /^YA-HF-/.test(r.id), 21], ['Audit questions (A, D, B, L, C, E, S)', r => /^AUD-[ABCDELS]\d/.test(r.id), null], ['Audit scenarios T01-T30', r => /^AUD-T\d\d/.test(r.id), 30],
  ['Build Guide v3', r => /^GD-/.test(r.id), null], ['Financial Life Intelligence add-on', r => /^FLI-/.test(r.id), null], ['Financial DNA and intake', r => /^(DNA|REQ-DNA)/.test(r.id), null], ['Build items (Phases 1-6)', r => /^P\d-/.test(r.id), null], ['Rules, decisions, existing features, defects, concerns', r => /^(RULE|DEC|EX|DEF|OC)-/.test(r.id), null]];
let md = '# Coverage reconciliation (P6-05)\n\nGenerated from `spec/MASTER-REQUIREMENTS.csv` by `node spec/coverage.js`. Each row is counted with its own status and evidence; nothing is inferred from a count of features.\n\n| Group | Rows | Expected | ' + S.join(' | ') + ' |\n|---|---|---|' + S.map(() => '---').join('|') + '|\n';
const counted = new Set();
for (const [name, f, expect] of groups) { const g = rows.filter(f); g.forEach(r => counted.add(r.id)); md += `| ${name} | ${g.length} | ${expect ?? '-'} | ${S.map(s => g.filter(r => r.status === s).length).join(' | ')} |\n`; }
const rest = rows.filter(r => !counted.has(r.id)); md += `| Other sources | ${rest.length} | - | ${S.map(s => rest.filter(r => r.status === s).length).join(' | ')} |\n| **All** | **${rows.length}** | | ${S.map(s => '**' + rows.filter(r => r.status === s).length + '**').join(' | ')} |\n\n`;
md += '## Not DONE\n\n| ID | Title | Status | Evidence |\n|---|---|---|---|\n'; for (const r of rows.filter(r => !['DONE', 'CONTAINED'].includes(r.status))) md += `| ${r.id} | ${String(r.title).replace(/\|/g, '/')} | ${r.status} | ${String(r.test_evidence).replace(/\|/g, '/').slice(0, 220)} |\n`;
md += '\nCONTAINED = replaced or made unnecessary by a later repair (see each row). NEEDS OWNER/INFRA = what remains needs the owner\'s decision or infrastructure this edition does not have (a server, a messaging provider, real statements, a person-run accessibility test, an authorized deployment).\n';
const out = path.join(__dirname, '..', 'phase6', 'COVERAGE-RECONCILIATION.md'); fs.writeFileSync(out, md); console.log('wrote', path.relative(process.cwd(), out));
