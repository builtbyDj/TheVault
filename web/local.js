/* The Vault - browser edition runtime.
   Runs the SAME tested server code (src/server.js) inside the page on top of SQLite (sql.js).
   Each person gets their own database, encrypted with AES-256-GCM using a key derived from their password
   (PBKDF2-SHA256, 310,000 rounds) and kept in this browser's IndexedDB. Nothing is sent anywhere. */
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
const Dmod = require('../src/db.js');
const { createApp } = require('../src/server.js');

const IDB = 'vault-local', STORE = 'profiles';
const origFetch = window.fetch.bind(window);
let SQL = null, active = null, saveTimer = null;
window.VAULT_LOCAL = true;

// ---------- IndexedDB ----------
// Some browsers block storage for files opened from disk (or in private mode). Fail loudly instead of hanging.
const STORAGE_MSG = 'This browser will not let the app save data here (common for files opened from disk in Safari/Firefox, private windows, or previews). Open this file in Chrome or Edge, or use the website version.';
const idb = () => new Promise((ok, no) => { let r; try { if (!window.indexedDB) throw new Error(STORAGE_MSG); r = indexedDB.open(IDB, 1); } catch (e) { return no(new Error(STORAGE_MSG)); } const t = setTimeout(() => no(new Error(STORAGE_MSG)), 6000); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(new Error(STORAGE_MSG)); }; r.onblocked = () => { clearTimeout(t); no(new Error(STORAGE_MSG)); }; });
async function tx(mode, fn) { const db = await idb(); return new Promise((ok, no) => { const t = db.transaction(STORE, mode); const s = t.objectStore(STORE); let out; Promise.resolve(fn(s)).then(v => { out = v; }); t.oncomplete = () => ok(out); t.onerror = () => no(t.error); }); }
const req2p = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const allProfiles = () => tx('readonly', s => req2p(s.getAll()));
const getProfile = id => tx('readonly', s => req2p(s.get(id)));
const putProfile = p => tx('readwrite', s => req2p(s.put(p)));
const delProfile = id => tx('readwrite', s => req2p(s.delete(id)));

// ---------- encryption at rest ----------
async function deriveKey(password, salt) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function seal(key, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, data: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
async function open(key, iv, data) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)); }

// ---------- sql.js adapter with the node:sqlite API the server uses ----------
const norm = v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
function wrap(sdb) {
  return {
    sdb,
    exec(sql) { sdb.exec(sql); },
    prepare(sql) {
      return {
        run(...ps) { const st = sdb.prepare(sql); try { st.run(ps.map(norm)); } finally { st.free(); } const changes = sdb.getRowsModified(); const id = sdb.exec('SELECT last_insert_rowid()')[0].values[0][0]; return { changes, lastInsertRowid: id }; },
        get(...ps) { const st = sdb.prepare(sql); try { st.bind(ps.map(norm)); return st.step() ? st.getAsObject() : undefined; } finally { st.free(); } },
        all(...ps) { const st = sdb.prepare(sql); const out = []; try { st.bind(ps.map(norm)); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); } return out; }
      };
    }
  };
}
const b64bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// The single-file edition carries the database engine inline (window.VAULT_WASM) so it opens from a double-click with no server.
async function sqlReady() { if (!SQL) SQL = await initSqlJs(window.VAULT_WASM ? { wasmBinary: b64bytes(window.VAULT_WASM) } : { locateFile: f => new URL(f, document.baseURI).href }); return SQL; }

// ---------- call the server's handler without a network ----------
function call(app, method, path, body, token) {
  return new Promise(resolve => {
    const handlers = {}; const payload = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    const req = { method, url: path, headers: token ? { authorization: 'Bearer ' + token } : {}, destroy() {},
      on(ev, cb) { handlers[ev] = cb; if (ev === 'end') queueMicrotask(() => { if (payload && handlers.data) handlers.data(payload); handlers.end && handlers.end(); }); return req; } };
    let status = 200, headers = {}; const res = { headersSent: false, writeHead(c, h) { status = c; Object.assign(headers, h || {}); res.headersSent = true; }, setHeader(k, v) { headers[k] = v; }, end(d) { resolve({ status, headers, body: d == null ? '' : String(d) }); } };
    app.handle(req, res);
  });
}

// ---------- profiles ----------
function newDb() { return Dmod.schema(wrap(new SQL.Database())); }
async function persist() {
  if (!active) return; clearTimeout(saveTimer); saveTimer = null; const a = active;
  const { iv, data } = await seal(a.key, a.db.sdb.export()); const p = await getProfile(a.pid); if (!p) return;
  // Rollback safety: current data goes in its own slot (iv4/data4). The original slot (iv/data) is never rewritten, so an
  // older build (which only reads iv/data) sees the untouched pre-upgrade copy instead of misreading upgraded data.
  p.iv4 = iv; p.data4 = data; p.schema = Dmod.SCHEMA_VERSION; p.updated = new Date().toISOString(); await putProfile(p);
}
const persistSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 400); };
document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) persist(); });
window.addEventListener('pagehide', () => { if (saveTimer) persist(); });
function lock() { if (active && saveTimer) persist(); active = null; }

// profile names are unique on a device (case and extra spaces ignored), so nobody picks the wrong profile
const nameKey = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
const nameTaken = async (name, exceptPid) => (await allProfiles()).some(p => p.id !== exceptPid && nameKey(p.name) === nameKey(name));
const takenMsg = NM => `Someone on this device already uses the name "${NM}". Add a last initial or a nickname so you can tell the profiles apart.`;
const json = (status, obj) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) });
async function local(method, path, bodyText, token) {
  await sqlReady(); const body = bodyText ? JSON.parse(bodyText) : {};
  if (path === '/api/profiles/any' && method === 'GET') return json(200, { any: (await allProfiles()).length > 0 });
  if (path === '/api/profiles' && method === 'GET') return json(200, (await allProfiles()).filter(p => !p.hidden).sort((a, b) => a.id - b.id).map(p => ({ id: p.id, name: p.name, avatar: p.avatar, level: p.level || 1 })));
  if (path === '/api/signup' && method === 'POST') {
    if (String(body.password || '').length < 10) return json(400, { error: 'Enter your name and a password of 10+ characters.' });
    if (body.name && await nameTaken(body.name)) return json(409, { error: takenMsg(String(body.name).trim()) });
    const db = newDb(); const app = createApp(db); const r = await call(app, 'POST', '/api/signup', body); if (r.status !== 200) return r;
    const pid = Date.now(), salt = crypto.getRandomValues(new Uint8Array(16)), key = await deriveKey(body.password, salt);
    const u = db.prepare('SELECT display_name, avatar FROM users LIMIT 1').get();
    await putProfile({ id: pid, name: u.display_name, avatar: JSON.parse(u.avatar || 'null'), hidden: !!body.hidden, email: body.email ? String(body.email).toLowerCase().trim() : null, level: 1, salt, fails: 0, lockUntil: 0, created: new Date().toISOString() });
    active = { pid, key, db, app, token: JSON.parse(r.body).token }; await persist();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return r;
  }
  if (path === '/api/login' && method === 'POST') {
    const ps = await allProfiles(); const p = body.id != null ? ps.find(x => x.id === Number(body.id)) : body.name != null ? ps.find(x => nameKey(x.name) === nameKey(body.name)) : ps.find(x => x.email && x.email === String(body.email || '').toLowerCase().trim());
    if (!p) return json(401, { error: body.name != null ? 'No Vault with that name in this browser. Check the spelling, or create one.' : 'No such profile on this device.' });
    if (p.lockUntil > Date.now()) return json(429, { error: 'Too many attempts. Try again in a few minutes.' });
    let bytes; try { const key = await deriveKey(String(body.password || ''), p.salt); bytes = p.data4 ? await open(key, p.iv4, p.data4) : await open(key, p.iv, p.data); var k2 = key; }
    catch { p.fails = (p.fails || 0) + 1; if (p.fails >= 5) { p.fails = 0; p.lockUntil = Date.now() + 3e5; } await putProfile(p); return json(401, { error: 'Wrong password.' }); }
    p.fails = 0; await putProfile(p);
    let db; try { db = Dmod.schema(wrap(new SQL.Database(bytes))); } catch (e) { if (e && e.code === 'NEWER_SCHEMA') return json(409, { error: e.message }); throw e; } const app = createApp(db); const uid = db.prepare('SELECT id FROM users LIMIT 1').get().id;
    const r = await call(app, 'POST', '/api/login', { id: uid, password: body.password }); if (r.status !== 200) return r;
    active = { pid: p.id, key: k2, db, app, token: JSON.parse(r.body).token }; persistSoon(); return r;
  }
  if (!active || token !== active.token) return json(401, { error: 'Sign in required.' });
  if (path === '/api/me' && method === 'PUT' && body.name != null && await nameTaken(body.name, active.pid)) return json(409, { error: takenMsg(String(body.name).trim()) });
  if (path === '/api/logout') { await persist(); lock(); return json(200, { ok: true }); }
  const r = await call(active.app, method, path, bodyText || null, token);
  if (path === '/api/account' && method === 'DELETE' && r.status === 200) { await delProfile(active.pid); active = null; clearTimeout(saveTimer); return r; }
  // uploads and document reads are saved before the answer returns, whatever the answer: a document stored and waiting for
  // your confirmation (409) must survive a refresh or a closed tab (A1)
  if (/^\/api\/(?:upload|documents)\b/.test(path) && method !== 'GET') await persist();
  if (r.status < 400) {
    persistSoon();
    if ((path === '/api/game' && method === 'GET') || path === '/api/me') { try { const j = JSON.parse(r.body); const p = await getProfile(active.pid); if (p) { if (j.me) { p.name = j.me.name; p.avatar = j.me.avatar; } if (j.level) p.level = j.level.level; if (j.name) p.name = j.name; if (j.avatar) p.avatar = j.avatar; if (typeof j.hidden === 'boolean') p.hidden = j.hidden; await putProfile(p); } } catch {} }
  }
  return r;
}

// ---------- route /api/* calls to the in-page server ----------
window.fetch = async function (input, init = {}) {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (url.origin !== location.origin || !url.pathname.includes('/api/')) return origFetch(input, init);
  const path = url.pathname.slice(url.pathname.indexOf('/api/')) + url.search;
  const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || ''; const token = auth.replace('Bearer ', '');
  try { const r = await local((init.method || 'GET').toUpperCase(), path, init.body || '', token); return new Response(r.body, { status: r.status, headers: r.headers }); }
  catch (e) { console.error(e); return new Response(JSON.stringify({ error: e.message === STORAGE_MSG ? STORAGE_MSG : 'Something went wrong on this device: ' + e.message }), { status: 500, headers: { 'content-type': 'application/json' } }); }
};
window.VaultLocal = { lock, persist };

// ---------- offline + install ----------
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) window.addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; let done = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } }); navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {}); });
