'use strict';
// Starts the Vault on this computer using the ENCRYPTED browser edition (data stays in your browser, encrypted with your password).
const fs = require('fs'), path = require('path'), { execSync, spawn } = require('child_process');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist', 'index.html');
if (!fs.existsSync(dist)) {
  if (!fs.existsSync(path.join(root, 'node_modules', 'esbuild'))) { console.log('First run: installing the build tools (needs internet once)...'); execSync('npm install', { cwd: root, stdio: 'inherit' }); }
  console.log('Building the browser edition...'); execSync('npm run build:web', { cwd: root, stdio: 'inherit' });
}
spawn(process.execPath, [path.join(__dirname, 'serve-dist.js')], { stdio: 'inherit' });
