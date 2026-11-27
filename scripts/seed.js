// Creates a demo profile filled with made-up sample data: sign in as "Demo" (or demo@vault.local) / vault-demo-1234.
const D = require('../src/db'), { createApp } = require('../src/server');
const db = D.open(); const { server } = createApp(db);
server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (p, m, b, t) => (await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined })).json();
  let r = await call('/api/signup', 'POST', { name: 'Demo', email: 'demo@vault.local', password: 'vault-demo-1234', avatar: { species: 'fox', color: 'coral', eyes: 'happy', mouth: 'grin' } });
  if (!r.token) r = await call('/api/login', 'POST', { email: 'demo@vault.local', password: 'vault-demo-1234' });
  const d = await call('/api/demo', 'POST', null, r.token);
  console.log(d.ok ? 'Seeded sample data.' : 'Demo profile already has data.', 'Run: npm start  -> http://127.0.0.1:3000  (Demo / vault-demo-1234)'); server.close();
});
