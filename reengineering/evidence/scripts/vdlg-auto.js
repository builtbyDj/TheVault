'use strict';
/* The Vault's own dialogs (Product DNA PD-09) replaced the browser's confirm/prompt/alert. Scripts that used to answer those
   with page.on('dialog') call autoDialogs(page) instead: when a Vault dialog opens it is answered the way the old handler
   answered (OK, with the given text in every field; or { text, password } for name and password fields), through the real buttons and fields. setAnswer(page, text) changes the
   text, setAnswer(page, null, false) stops answering so a step can drive the dialog itself. */
async function autoDialogs(page, answer = '') {
  await page.addInitScript(a => {
    window.__vdlgAnswer = a; window.__vdlgAuto = true;
    new MutationObserver(() => { const d = document.getElementById('vdlg'); if (!d || !window.__vdlgAuto || d.__answered) return; d.__answered = true;
      setTimeout(() => { for (const i of d.querySelectorAll('input')) { if (i.type === 'checkbox') i.checked = true; else { const a = window.__vdlgAnswer; i.value = a == null ? '' : typeof a === 'object' ? (i.type === 'password' ? a.password : a.text) || '' : a; } }
        const ok = d.querySelector('#vdlg-ok'); if (ok) ok.click(); }, 50); }).observe(document, { childList: true, subtree: true });
  }, answer);
}
const setAnswer = (page, a, auto = true) => page.evaluate(([x, y]) => { window.__vdlgAnswer = x; window.__vdlgAuto = y; }, [a, auto]);
module.exports = { autoDialogs, setAnswer };
