'use strict';
/* Shared upload waits for the browser scripts (F-86, owner request 2026-12-05). A step ends when the app says it has ended, never
   after a fixed pause:
   - an upload (or "Read the stored ...") ends when a NEW upload report exists (not the previous batch's, which stays on screen),
     it lists every file of this batch when the names are known, and no upload or request is still running (the app's own counters);
   - "File these" ends when its filing call has returned and no request is still running. A filing that fails or files nothing is
     reported, not hidden.
   Each step's time is recorded in res.uploads / res.filing. Builds without the counters (older builds) fall back to the report alone. */
module.exports = function uploadWaits(p, res) {
  const quiet = key => p.waitForFunction(k => { const q = typeof AL === 'undefined' || (!AL.inflight && !AL.busy); if (!q) { window[k] = 0; return false; } window[k] = (window[k] || 0) + 1; return window[k] >= 5; }, key, { timeout: 120000, polling: 100 });
  /* click something that starts an upload, then wait for its own report */
  const uploadVia = async (label, click, names = null) => { const t0 = Date.now();
    await p.evaluate(() => { window.__uprPrev = typeof UPR === 'undefined' ? undefined : UPR; window.__upQuiet = 0; }); await click();
    await p.waitForFunction(ns => typeof UPR !== 'undefined' && UPR && UPR !== window.__uprPrev && Array.isArray(UPR.lines) && (!ns || ns.every(n => UPR.lines.some(l => l.name === n))) && !!document.querySelector('#upreport'), names, { timeout: 300000, polling: 100 });
    await quiet('__upQuiet'); const r = await p.evaluate(() => ({ lines: UPR.lines.length, pending: (UPR.pending || []).length }));
    (res.uploads = res.uploads || []).push({ label, files: names ? names.length : null, ms: Date.now() - t0, ...r }); return r; };
  const uploadAndWait = (label, names) => uploadVia(label, () => p.click('button:has-text("Upload")'), names);
  const fileThese = async label => { const t0 = Date.now(); let clicks = 0;
    await p.evaluate(() => { if (window.__ftWrapped) return; const f = window.reUploadConfirm; window.__ft = { running: 0, done: 0, failed: 0 }; window.reUploadConfirm = function () { __ft.running++; return Promise.resolve().then(() => f.apply(this, arguments)).then(() => { if (!(UPR && UPR.results)) __ft.failed++; }, e => { __ft.failed++; throw e; }).finally(() => { __ft.running--; __ft.done++; }); }; window.__ftWrapped = 1; });
    for (; clicks < 3 && await p.locator('button:has-text("File these")').count(); clicks++) { const n = await p.evaluate(() => __ft.done); await p.click('button:has-text("File these")');
      await p.waitForFunction(k => __ft.done > k && !__ft.running, n, { timeout: 300000, polling: 100 }); await p.evaluate(() => { window.__ftQuiet = 0; }); await quiet('__ftQuiet'); }
    const r = await p.evaluate(() => ({ failed: __ft.failed, filed: !!(UPR && UPR.results), results: UPR && UPR.results ? UPR.results.length : 0 })); (res.filing = res.filing || []).push({ label, clicks, ms: Date.now() - t0, ...r }); return r; };
  return { uploadVia, uploadAndWait, fileThese };
};
