// Serves the built browser edition (dist/) at http://127.0.0.1:8080 - for testing the GitHub Pages build locally.
const http = require('http'), fs = require('fs'), path = require('path'); const dist = path.join(__dirname, '..', 'dist'); const port = process.env.PORT || 8080;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', wasm: 'application/wasm', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', json: 'application/json' };
http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(dist, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); })
  .listen(port, '127.0.0.1', () => console.log(`Browser edition at http://127.0.0.1:${port}`));
