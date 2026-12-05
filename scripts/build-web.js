'use strict';
// Builds the browser edition into dist/: a static site (GitHub Pages, any web host, or a USB stick + local server).
// The same src/ engine runs in the page; data is encrypted in the browser and never leaves the device.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const esbuild = require('esbuild');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), nm = path.join(root, 'node_modules');
const shim = f => path.join(root, 'web', 'shims', f);
(async () => {
  fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(root, 'web', 'local.js')], bundle: true, format: 'iife', platform: 'browser', target: ['es2020'], minify: true, outfile: path.join(dist, 'vault-local.js'), legalComments: 'none',
    alias: { 'node:crypto': shim('crypto.js'), crypto: shim('crypto.js'), 'node:http': shim('http.js'), 'node:fs': shim('empty.js'), fs: shim('empty.js'), 'node:path': shim('empty.js'), path: shim('empty.js'), os: shim('empty.js'), 'node:os': shim('empty.js'), 'node:child_process': shim('empty.js'), 'node:sqlite': shim('empty.js') },
    inject: [shim('buffer-inject.js')], define: { 'process.env': '{}', global: 'globalThis' }, logLevel: 'warning'
  });
  for (const f of fs.readdirSync(path.join(root, 'public'))) { if (f === 'index.html') continue; const src = path.join(root, 'public', f); if (fs.statSync(src).isDirectory()) fs.cpSync(src, path.join(dist, f), { recursive: true }); else fs.copyFileSync(src, path.join(dist, f)); }
  fs.copyFileSync(path.join(nm, 'sql.js', 'dist', 'sql-wasm-browser.wasm'), path.join(dist, 'sql-wasm-browser.wasm'));
  fs.copyFileSync(path.join(root, 'web', 'pdf.js'), path.join(dist, 'vault-pdf.js'));
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) fs.copyFileSync(path.join(nm, 'pdfjs-dist', 'legacy', 'build', f), path.join(dist, 'vendor', f));
  // Screenshot reader (OCR), self-hosted so it works offline and without a CDN. Loaded only when an image is uploaded.
  fs.mkdirSync(path.join(dist, 'ocr'), { recursive: true });
  for (const f of ['tesseract.min.js', 'worker.min.js']) fs.copyFileSync(path.join(nm, 'tesseract.js', 'dist', f), path.join(dist, 'ocr', f));
  for (const f of fs.readdirSync(path.join(nm, 'tesseract.js-core')).filter(f => /lstm\.wasm\.js$/.test(f))) fs.copyFileSync(path.join(nm, 'tesseract.js-core', f), path.join(dist, 'ocr', f));
  fs.copyFileSync(path.join(nm, '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), path.join(dist, 'ocr', 'eng.traineddata.gz'));
  let html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  // version stamp: which commit this build came from (shown in Me > Privacy, and in version.json for checking what is live)
  let commit = 'unknown'; try { commit = require('child_process').execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch {}
  const VERSION = { commit, built: new Date().toISOString().slice(0, 10) };
  html = html.replace('<script>', () => `<script>window.VAULT_VERSION=${JSON.stringify(VERSION)}</script><script>`);
  html = html.replace('<script>', '<script>window.VAULT_OCR="ocr/"</script><script src="vault-local.js"></script><script src="vault-pdf.js"></script><script>');
  // the hosted copy gets a Content-Security-Policy (GitHub Pages cannot send headers); nothing loads from other sites
  const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
  fs.writeFileSync(path.join(dist, 'index.html'), html.replace('<head>', () => `<head><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer">`));
  fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify(VERSION));
  // Service worker: cache the whole app so it opens offline. Version = hash of the files.
  const files = fs.readdirSync(dist).filter(f => f !== 'sw.js' && f !== 'vendor' && f !== 'ocr' && f !== 'pigs').concat(fs.readdirSync(path.join(dist, 'vendor')).map(f => 'vendor/' + f)).concat(fs.existsSync(path.join(dist, 'pigs')) ? fs.readdirSync(path.join(dist, 'pigs')).map(f => 'pigs/' + f) : []);
  const h = crypto.createHash('sha256'); for (const f of files) h.update(fs.readFileSync(path.join(dist, f))); const ver = h.digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(dist, 'sw.js'), `const V='vault-${ver}',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r&&r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c)).catch(()=>{});}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
`);
  fs.writeFileSync(path.join(dist, '.nojekyll'), '');
  // Single-file edition: everything inlined so it opens by double-click (file://) with no server and no internet.
  // Screenshot reading (OCR) travels inside it too (F-87), so nothing is downloaded.
  const b64 = f => fs.readFileSync(f).toString('base64'); const js = f => fs.readFileSync(path.join(dist, f), 'utf8').replace(/<\/script/gi, '<\\/script');
  let one = fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace('<link rel="stylesheet" href="vault.css">', () => `<style>${fs.readFileSync(path.join(dist, 'vault.css'), 'utf8')}</style>`)
    .replace('<link rel="stylesheet" href="noir.css">', () => `<style>${fs.readFileSync(path.join(dist, 'noir.css'), 'utf8')}</style>`)
    .replace('<link rel="manifest" href="manifest.webmanifest">', '').replace('<link rel="apple-touch-icon" href="icon-180.png">', '')
    .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', () => `<link rel="icon" href="data:image/svg+xml;base64,${b64(path.join(dist, 'icon.svg'))}">`)
    .replace('<script>window.VAULT_OCR="ocr/"</script>', () => `<script>window.VAULT_STANDALONE=true;window.VAULT_WASM="${b64(path.join(dist, 'sql-wasm-browser.wasm'))}";window.VAULT_PDFJS="${b64(path.join(dist, 'vendor', 'pdf.min.mjs'))}";window.VAULT_PDFWORKER="${b64(path.join(dist, 'vendor', 'pdf.worker.min.mjs'))}"</script>`);
  { // pigs travel inside the single file as data URIs
    const pg = path.join(dist, 'pigs'); const list = fs.existsSync(pg) ? fs.readdirSync(pg).filter(f => /\.webp$/.test(f)).sort().map(f => f.replace('.webp', '')) : [];
    const inline = list.length ? `window.VAULT_PIGS=${JSON.stringify({ list, urls: Object.fromEntries(list.map(k => [k, 'data:image/webp;base64,' + b64(path.join(pg, k + '.webp'))])) })};` : 'window.VAULT_PIGS=null;';
    if (!one.includes('<script src="card.js"></script>')) throw new Error('missing card.js tag'); one = one.replace('<script src="card.js"></script>', () => `<script>window.VAULT_CARD="data:image/webp;base64,${b64(path.join(dist, 'card.webp'))}";</script>`);
    if (!one.includes('<script src="pigs.js"></script>')) throw new Error('missing pigs.js tag'); one = one.replace('<script src="pigs.js"></script>', () => `<script>${inline}</script>`); }
  for (const f of ['vault-local.js', 'vault-pdf.js', 'avatar.js', 'vault-ui.js', 'vault-v3.js', 'vault-v4.js', 'vault-p1.js', 'vault-p2.js', 'vault-p3.js', 'vault-p4.js', 'vault-p5.js', 'vault-p6.js', 'vault-p7.js', 'vault-p8.js', 'vault-p9.js', 'vault-re.js', 'vault-pic.js', 'vault-evidence.js', 'vault-pigs.js', 'vault-sec.js']) { const tag = `<script src="${f}"></script>`; if (!one.includes(tag)) throw new Error('missing ' + tag); one = one.replace(tag, () => `<script>${js(f)}</script>`); }
  { /* F-87 (owner approval 2026-12-05, option A): the screenshot reader travels inside the single file, so it never reaches a CDN.
       Base64 blocks of a type the browser does not run: nothing is decoded until a screenshot is read. One engine build: the
       plain one (no SIMD), which runs in every browser with WebAssembly. */
    const blk = (id, f) => `<script type="application/octet-stream" id="${id}">${b64(f)}</script>`; const o = path.join(dist, 'ocr');
    const ocrBlocks = '<script>window.VAULT_OCR_INLINE=true</script>' + blk('vocr-main', path.join(o, 'tesseract.min.js')) + blk('vocr-worker', path.join(o, 'worker.min.js')) + blk('vocr-core', path.join(o, 'tesseract-core-lstm.wasm.js')) + blk('vocr-eng', path.join(o, 'eng.traineddata.gz'));
    if (!one.includes('</body>')) throw new Error('missing </body>'); one = one.replace('</body>', () => ocrBlocks + '</body>');
    if (/cdn\.jsdelivr|projectnaptha|unpkg\.com/.test(one.replace(/<script type="application\/octet-stream"[^>]*>[^<]*<\/script>/g, ''))) throw new Error('the single file still names an outside host'); }
  fs.writeFileSync(path.join(dist, 'the-vault.html'), one);
  console.log(`Single-file edition: dist/the-vault.html (${(one.length / 1e6).toFixed(1)} MB)`);
  const size = files.reduce((s, f) => s + fs.statSync(path.join(dist, f)).size, 0);
  console.log(`Built dist/ (${files.length} files, ${(size / 1e6).toFixed(1)} MB, version ${ver})`);
})().catch(e => { console.error(e); process.exit(1); });
