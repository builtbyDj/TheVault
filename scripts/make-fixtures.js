'use strict';
// Generates four SYNTHETIC Chime-format statements (March-June 2026) for tests and the demo account.
// Every name, address, merchant mix and amount here is made up. Real statements must never be committed:
// put your own in private-fixtures/ (git-ignored) if you want to test against them locally.
const fs = require('fs'), path = require('path');
const { month } = require('../src/sample');
if (require.main === module || process.env.MAKE_FIXTURES) {
  let bal = 212.4; const dir = path.join(__dirname, '..', 'fixtures'); fs.mkdirSync(dir, { recursive: true });
  for (const [i, m] of ['March', 'April', 'May', 'June'].entries()) { const r = month(2026, i + 3, bal); fs.writeFileSync(path.join(dir, m + '.txt'), r.text); console.log(m, r.count, 'transactions, ending', r.ending); bal = r.ending; }
}
module.exports = { month };
