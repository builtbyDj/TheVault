// The browser loads every public script into one page. Two scripts declaring the same top-level name either crash the
// page ("already declared") or silently replace a working screen (a duplicate function). This guards against both.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
test('no two browser scripts declare the same top-level name', () => {
  const dir = path.join(__dirname, '..', 'public'); const files = ['vault-ui.js', 'vault-v3.js', 'vault-v4.js', 'vault-p1.js', 'vault-p2.js', 'vault-pigs.js', 'avatar.js', 'pigs.js', 'card.js'].filter(f => fs.existsSync(path.join(dir, f)));
  const inline = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/g) || [];
  const sources = [...files.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]), ...inline.map((s, i) => ['index.html#' + i, s])];
  // pre-existing, deliberate: vault-ui.js replaces the first-version sign-in and menu screens from index.html
  const INTENDED = new Set(['auth', 'doAuth', 'logout', 'more']);
  const seen = {}; const dup = [];
  for (const [f, src] of sources) for (const m of src.matchAll(/^(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)(?:\s*=|\s*,|;))/gm)) {
    const name = m[1] || m[2]; if (seen[name] && seen[name] !== f && !INTENDED.has(name)) dup.push(`${name}: ${seen[name]} and ${f}`); else seen[name] = f; }
  assert.deepEqual(dup, []);
});
