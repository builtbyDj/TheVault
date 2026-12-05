'use strict';
/* Compares two f85-downstream.js outputs (before, after) value by value. Usage: node f85-downstream-compare.js before.json after.json [out.json] */
const fs = require('fs'); const [A, B] = [2, 3].map(i => JSON.parse(fs.readFileSync(process.argv[i], 'utf8')));
const res = { before: A.root, after: B.root, scenarios: [] };
for (const [name, ea] of Object.entries(A.scenarios)) { const eb = B.scenarios[name] || {}; const diffs = [];
  for (const [ep, fa] of Object.entries(ea)) { const fb = eb[ep] || {}; for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) { if (JSON.stringify(fa[k]) !== JSON.stringify(fb[k])) diffs.push({ endpoint: ep, field: k, before: fa[k], after: fb[k] }); } }
  res.scenarios.push({ scenario: name, valuesCompared: Object.values(ea).reduce((s, f) => s + Object.keys(f).length, 0), differences: diffs.length, diffs }); }
const txt = JSON.stringify(res, null, 1); if (process.argv[4]) fs.writeFileSync(process.argv[4], txt);
for (const s of res.scenarios) console.log(`${String(s.differences).padStart(4)} of ${s.valuesCompared}  ${s.scenario}`);
