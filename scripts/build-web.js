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
  for (const f of fs.readdirSync(path.join(root, 'public'))) if (f !== 'index.html') fs.copyFileSync(path.join(root, 'public', f), path.join(dist, f));
  fs.copyFileSync(path.join(nm, 'sql.js', 'dist', 'sql-wasm-browser.wasm'), path.join(dist, 'sql-wasm-browser.wasm'));
  fs.copyFileSync(path.join(root, 'web', 'pdf.js'), path.join(dist, 'vault-pdf.js'));
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) fs.copyFileSync(path.join(nm, 'pdfjs-dist', 'legacy', 'build', f), path.join(dist, 'vendor', f));
  // Screenshot reader (OCR), self-hosted so it works offline and without a CDN. Loaded only when an image is uploaded.
  fs.mkdirSync(path.join(dist, 'ocr'), { recursive: true });
  for (const f of ['tesseract.min.js', 'worker.min.js']) fs.copyFileSync(path.join(nm, 'tesseract.js', 'dist', f), path.join(dist, 'ocr', f));
  for (const f of fs.readdirSync(path.join(nm, 'tesseract.js-core')).filter(f => /lstm\.wasm\.js$/.test(f))) fs.copyFileSync(path.join(nm, 'tesseract.js-core', f), path.join(dist, 'ocr', f));
  fs.copyFileSync(path.join(nm, '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), path.join(dist, 'ocr', 'eng.traineddata.gz'));
  let html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  html = html.replace('<script>', '<script>window.VAULT_OCR="ocr/"</script><script src="vault-local.js"></script><script src="vault-pdf.js"></script><script>');
  fs.writeFileSync(path.join(dist, 'index.html'), html);
  // Service worker: cache the whole app so it opens offline. Version = hash of the files.
  const files = fs.readdirSync(dist).filter(f => f !== 'sw.js' && f !== 'vendor' && f !== 'ocr').concat(fs.readdirSync(path.join(dist, 'vendor')).map(f => 'vendor/' + f));
  const h = crypto.createHash('sha256'); for (const f of files) h.update(fs.readFileSync(path.join(dist, f))); const ver = h.digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(dist, 'sw.js'), `const V='vault-${ver}',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
`);
  fs.writeFileSync(path.join(dist, '.nojekyll'), '');
  const size = files.reduce((s, f) => s + fs.statSync(path.join(dist, f)).size, 0);
  console.log(`Built dist/ (${files.length} files, ${(size / 1e6).toFixed(1)} MB, version ${ver})`);
})().catch(e => { console.error(e); process.exit(1); });
