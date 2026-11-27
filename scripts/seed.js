// Loads the four Chime statements in fixtures/ into a local demo account (demo@vault.local / vault-demo-1234).
// Debt balances are ones you reported; APRs are NOT included because they were not provided.
const D = require('../src/db'), { createApp } = require('../src/server');
const db = D.open(); const { server } = createApp(db);
server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port, fs = require('fs');
  const call = async (p, m, b, t) => (await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined })).json();
  let r = await call('/api/signup', 'POST', { email: 'demo@vault.local', password: 'vault-demo-1234' });
  if (!r.token) r = await call('/api/login', 'POST', { email: 'demo@vault.local', password: 'vault-demo-1234' });
  for (const m of ['March', 'April', 'May', 'June']) console.log(m, await call('/api/paste', 'POST', { text: fs.readFileSync(__dirname + `/../fixtures/${m}.txt`, 'utf8') }, r.token).then(x => ({ found: x.found, added: x.added, reconciles: x.reconciles })));
  await call('/api/profile', 'POST', { key: 'checking_balance', value: -39.83, provenance: 'verified', source: 'June statement' }, r.token);
  await call('/api/profile', 'POST', { key: 'emergency_saved', value: 0.61, provenance: 'verified', source: 'Chime savings' }, r.token);
  for (const [name, balance, min, lim] of [['Credit One (1)', 662, null, null], ['Credit One (2)', 580, null, null], ['Capital One', 340, null, null], ['Lead Bank / Self Lender', 320, 37, null], ['VW Credit (car)', 21028, 292, null]])
    await call('/api/debts', 'POST', { name, balance, min_payment: min, card_limit: lim, prov_balance: 'verified', prov_apr: 'missing' }, r.token);
  console.log('Seeded. Run: npm start  -> http://127.0.0.1:3000  (demo@vault.local / vault-demo-1234)'); server.close();
});
