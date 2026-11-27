// Optional: if you put your own real statements in private-fixtures/ (git-ignored), check they reconcile.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'), path = require('path');
const { parseStatement } = require('../src/parse.js'); const dir = path.join(__dirname, '..', 'private-fixtures');
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.txt')) : [];
test('your private statements reconcile (skipped when none are present)', { skip: !files.length }, () => {
  for (const f of files) assert.equal(parseStatement(fs.readFileSync(path.join(dir, f), 'utf8')).reconciles, true, f);
});
