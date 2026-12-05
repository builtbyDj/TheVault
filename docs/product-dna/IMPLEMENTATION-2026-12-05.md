# Product DNA corrections: implementation report

**Approved by the owner:** 2026-12-05. S1 to S7, OPT-1 to OPT-3, automatic locking on by default (10 minutes; Off, 5, 10, 15, 30), and the keyboard-only focus ring. Classified as foundational security, recovery, accessibility and usability corrections, exempt from the feature freeze.
**Audit:** `AUDIT-2026-12-05.md` (same folder).
**Status: code complete on the work branch. NOT deployed.** Deployment waits for the owner's explicit approval.
**Requirement 8 is untouched and still not complete.** RE-10, RE-16, RE-20, AT-01 and FRE-RW stay DEFECTIVE. No document reader or financial calculation was changed.

## 1. Traceability: PD-01 to PD-10

| ID | Finding | What was done | Where | Verified by |
|---|---|---|---|---|
| PD-01 | Backup password typed once, visible, in a browser prompt | The backup opens a Vault dialog with two masked fields and Show buttons. A mismatch or a short password is refused inline, and nothing is downloaded. Before the file is offered, it is decrypted again with the typed password, so a backup that cannot be restored is never saved. Restore uses a masked field. A wrong password is refused inline, and a red confirmation states that everything in the profile is replaced. The backup file format is unchanged (v1, PBKDF2-SHA256 310,000, AES-256-GCM). | `public/vault-ui.js` `bkSeal`, `backup`, `restore` | security-ui: mismatch refused, no download, Show toggles, file confirmed; backups made before and after a password change both restore every record; F-83 |
| PD-02 | No path for a forgotten password; a locked profile can never be removed | "Forgot your password?" sits under the sign-in password, both on the profile picker and on "Log in with your name". It says the password cannot be reset or recovered by anyone. It names the only real recovery: a new Vault plus an encrypted backup and its backup password. Escape just closes it. A separate red button removes the locked profile. That flow needs the profile's exact name and a ticked acknowledgement, and it warns "If this is not your profile, stop". It states that other Vaults and backup files are untouched. A profile that is open cannot be removed this way. | `public/vault-sec.js` `forgotPw`, `removeLocked`; `web/local.js` `POST /api/profiles/remove` | security-ui: Escape removes nothing; another person's name removes nothing; no acknowledgement removes nothing; the exact name and the acknowledgement remove only that profile; an open profile is refused (409) |
| PD-03 | No way to change a password | "Change password" is on Privacy, backup & account. It asks for the current password, the new one twice (10+ characters, different) and offers Show buttons. Errors appear inline. A wrong current password never signs you out (F-84). Five wrong tries pause changes for 5 minutes. **Atomic:** the in-page server re-wraps the document key with the new password, so documents stay readable. Both stored copies (current and the pre-upgrade copy kept for rollback) are sealed again under a new salt. Both are opened again with the new password before anything is written. Then the profile is saved in one IndexedDB write. An interruption before that write leaves the old password working with everything intact. After it, the new password works. Changes go through the same queue as saves, so a save can never overwrite a change half-way. | `src/db.js` `rewrapUserKeys`; `src/server.js` `POST /api/password`; `web/local.js` `changePassword`, save queue | test/product-dna.test.js (node); security-ui: wrong, short and mismatched refused, still signed in; old fails, new works; records and a stored document intact; both copies open with the new password only; **page closed at 7 moments during a change: exactly one password works and every record is intact each time**; rollback to 1743ce6 opens with the changed password |
| PD-04 | The app never locks when idle | Automatic locking is on by default after 10 minutes, saved per profile. The chips offer Off, 5, 10, 15 and 30 minutes. A notice (role=status) appears a minute before, and any tap, key or scroll keeps the Vault open. It never locks while a request or an import (upload, re-read, paste) is running: it waits until the work finishes. Locking uses the normal sign-out, which saves first. The sign-in screen then says "Locked after N minutes without activity. Your work was saved." | `public/vault-sec.js` (AL), `src/server.js` `GET/PUT /api/security` | test/product-dna.test.js; security-ui: default 10, the five choices, saved choice, warning, activity clears it, no lock during an import, lock afterwards with the notice, the work added just before is there after signing in |
| PD-05 | Sign out four levels deep; duplicate buttons | "Lock & sign out" is on Me, in the Help card above "Delete my account". The Privacy screen has one "Lock & sign out" button, with a note on how to switch person. "Switch person" is gone. | `public/vault-sec.js` `helpCard`; `public/vault-ui.js` `privX` | security-ui: present on Me; exactly one on Privacy, no "Switch person" |
| PD-06 | Keyboard focus invisible on white buttons | A 2px ink-coloured ring with a 3px offset, shown only for keyboard focus (`:focus-visible`). It never appears on tap or click. Inputs keep their white border. | `public/noir.css` | security-ui: Tab gives `solid 2px`, offset `3px`; a mouse click gives no ring; screenshot `03-keyboard-focus-ring`; the re-taken baseline focus shot (`after/phone-08-keyboard-focus.png`) shows the ring on "Start" |
| PD-07 | The two delete buttons differ; neither asks for the password | Both buttons ("Delete my account" on Me, "Delete my Vault…" on Privacy) open one dialog. It lists what is deleted (documents, accounts, transactions, bills, debts, goals, plans, reports, history, avatar, level, keys) and what is not (other people's Vaults on this device, downloaded backup files). It asks for the name and the password. The server requires the password. Sign-out happens only after the delete succeeded. Both cards state the same scope next to the button. | `public/vault-sec.js` `delAcct`; `src/server.js` `DELETE /api/account`; `public/vault-pic.js` `delCard`; `public/vault-ui.js` `privX` | test/product-dna.test.js; security-ui: wrong name and wrong password delete nothing and keep you signed in; the right ones delete only this Vault; validation-ui and acct-ui (both builds) |
| PD-08 | Readable export with no warning | A confirmation says the file is NOT encrypted, says who can read it, and points to the encrypted backup. Cancel downloads nothing. | `public/vault-sec.js` `expReadable` | security-ui |
| PD-09 | 24 browser prompts and 36 browser confirmations (56 call sites in total) | Every one now uses the Vault's own dialog, built from the existing card, inputs and pill buttons. It is `role="dialog"` with `aria-modal`, labelled and described. Escape cancels, Enter submits, and Tab stays inside. Focus returns to the button that opened it. Errors appear inline in a `role="alert"` area, and the field gets `aria-invalid`. Confirmations that erase something get the red outlined button named for the action. Two two-way questions get named buttons ("Remember for all / Just this one", "Same: keep one / Separate: keep both"). | `public/vault-sec.js` `vDialog`; 14 files | test/product-dna.test.js (no `confirm(`, `prompt(` or `alert(` left in any screen); security-ui (Tab trap, Escape, focus return, 0 browser pop-ups in the whole run) |
| PD-10 | No 404 page; no page description | `404.html` in the app's colours, with a button back to the app (the correct `/TheVault/` path on GitHub Pages). A page description. | `public/404.html`, `public/index.html` | test/product-dna.test.js; security-ui (hosted) |
| OPT-1 | Privacy statement before sign-up | "How your data is handled" is on the create, picker and log-in screens and in Help. Every statement was checked against the code: what is encrypted and how; what is not encrypted (the picker's name, avatar, level, optional email, hidden flag, last-backup date); nothing sent; GitHub Pages serves only the app files; the single-file build downloads its OCR program from cdn.jsdelivr.net when reading a screenshot; no bank, AI, ads, analytics or tracking; reminders are a calendar file; the readable export is not encrypted; nobody can recover a password; deleting or clearing site data erases the Vault. | `public/vault-sec.js` `privacyText` | security-ui: 8 statement checks |
| OPT-2 | Help on Me | A Help card on Me with four entries: How The Vault works; How your data is handled; Privacy, backup & account; Passwords and recovery. | `public/vault-sec.js` `helpCard` | security-ui |
| OPT-3 | Browser prompts replaced | = PD-09 | | |

**Other safeguards the owner asked for:**
- **Password visibility toggles:** on every password field (create, sign in, log in, email sign-in, backup, restore, change password, delete). Each is a button with `aria-controls` and `aria-pressed`.
- **Accessible validation:** errors in a `role="alert"` area, the field marked `aria-invalid` and focused.
- **Auto-lock never interrupts an import or corrupts saved work:** see PD-04.

## 2. Defects found during this work

| ID | Defect | Fix |
|---|---|---|
| F-83 | Restoring a backup into a profile also took the backup's name, so two profiles on one device could share a name. This was pre-existing. | `web/local.js` keeps the receiving profile's name when the name is taken |
| F-84 | A wrong confirming password returned 401, which signs the app out | 403, with the message shown in the dialog |
| (not released) | Escape did not close information-only dialogs; in the forgot-password dialog it would have opened the removal step | Escape always closes. Removal is its own red button. |
| (not released) | On a phone, a long dialog (the privacy statement) was taller than the screen and could not be scrolled to its button | The Vault's own dialog scrolls inside the screen |

## 3. Design preservation

No colour, font, size, spacing, layout, navigation, avatar or existing component was changed. New pieces reuse what exists:
- the overlay box
- cards
- 16px inputs
- white and outlined pill buttons
- the red outlined danger button
- chips
- the `.more` list rows

Before-and-after screenshots: `baseline/` and `after/`, taken by the same script on the single-file build.

| Screen | Change |
|---|---|
| First run, create | "Show" pills beside the two password fields; "How your data is handled" link |
| Sign-in picker | "How your data is handled" link; when a profile is chosen: Show and "Forgot your password?" |
| Home, Upload | Unchanged. The pixel differences are the randomly drawn test avatar in the header and the date-based greeting. |
| Me / More | Help card added above "Delete my account"; delete card states the full scope |
| Keyboard focus | The ring is now visible on "Start" (PD-06) |

## 4. Verification

All runs used the code commit **e9fe56f**, built into both editions, with synthetic data only. Raw results are in `reengineering/evidence/out/` (`dna-*.json`, `rollback-*1743ce6*.json`). Screenshots are in `reengineering/evidence/screenshots/product-dna/` (grayscale, half size).

| Suite | Website build | Single-file build |
|---|---|---|
| `npm test` (node) | 486 of 486 | |
| `security-ui.js`: PD-01 to PD-10, OPT-1, OPT-2 | **83 of 83** | **82 of 82** (the 404 page exists only on the website) |
| Browser pop-ups during the security run | 0 | 0 |
| `portfolio-ui.js`: Requirement 8 figures against independent values | 74 of 74 | 74 of 74 |
| `validation-ui.js`: real-world validation steps, including deletion with name and password | 50 of 50 | 50 of 50 |
| `acct-ui.js`, `p0`/`p1`/`p2`/`p3`, `docs`, `inv6`, `pdf-batch` | finished, 0 page errors, 0 outside requests | same |
| `scripts/e2e-accounts.js` | passed, no console or page errors | |
| PDF sets through the production reader | corpus 65/65, held-out 45/45, held-out 2 62/62, household 152/152, scenarios 21/21: **345 of 345 checks; 48 of 48 documents fully read** | |
| Backup compatibility with the live build 1743ce6 | schema 15 both; an old export restores equal; a new export round-trips equal; the old database opens unchanged | |
| Rollback: new build, then 1743ce6 at the same address | **16 of 16**, including "the password changed on the new build opens the profile on 1743ce6" | |
| Rollback: 1743ce6, then the new build | **15 of 15** | |

**Unchanged behaviour.** The runs that record what they see were compared with the evidence committed for 1743ce6's work (`*-req8.json`):
- `p1`, `p2` and `p3`: identical.
- `pdf-batch`: the documents, accounts, money picture, debts, journey and duplicate handling are identical on both builds.
- The only differences are the intended ones:
  - the Help card now sits above "Delete my account" on Me (OPT-2);
  - the "name did not match" message now appears in the Vault's dialog instead of a toast (PD-09);
  - the Evidence Center link, which 1743ce6 already had.

**Every browser run:** 0 page errors and 0 outside requests.

**One run is reported, not hidden.**
- The first single-file security run stopped with a click timeout. That was after every check up to and including the interruption test had passed. A second browser test was running at the same time on the same machine.
- Run alone, it passed 82 of 82.
- The security script now records the screen and a screenshot if it stops, so a repeat would show the cause.
- This is the same class of weakness as F-86: fixed pauses in test scripts under load. It is not an app error. No page error was recorded.

**Interruption test (PD-03).** In the single-file run alone, the page was closed during a password change at 0, 30, 120, 400, 900, 1600 and 3000 ms. Each time exactly one password worked, the old or the new, and every record was intact. Which one depended on whether the single save had happened before the close.

## 5. Remaining limitations

1. **Not tested on iPhone Safari or with a person using a screen reader.** All browser checks ran in desktop Chromium at phone and desktop sizes. The ARIA roles and attributes are checked automatically. VoiceOver behaviour is not.
2. **A forgotten password still means the data is gone** unless an encrypted backup exists. This is by design (no server, no key escrow), and the app now says it plainly.
3. **Auto-lock depends on the page running.** If the browser suspends a background tab, the lock happens when the tab is shown again (a visibility check runs then), not at the exact minute. A reload always locks.
4. **The lock waits indefinitely for running work.** A stuck import would keep the Vault open until it ends or the tab is closed.
5. **Changing the password does not re-encrypt backups already downloaded.** They keep their own backup password (stated in the dialog).
6. **The profile list stays unencrypted** (name, avatar, level, optional email, hidden flag), so the picker can show it. This is now disclosed (OPT-1).
7. **Removing a locked profile needs no password**, by design: the person has lost it. The protections are the exact name, the acknowledgement, the warnings, and the fact that an open profile cannot be removed this way. Anyone with access to the device and the profile's name can still remove it. They could do the same by clearing the browser's site data.
8. **The server edition** (off by default) gets the same password, deletion and auto-lock rules through the same routes. Its profile-removal route does not exist: a server profile is removed by its owner, signed in.
9. **Requirement 8 is unchanged and still not complete.**
10. **Some browser test scripts still use fixed pauses.** `portfolio-ui.js` now waits for real completion (F-86). `pdf-batch-ui.js`, `docs`, `p1`, `p2`, `p3`, `inv6` and `security-ui.js` still pause for fixed times and can fail or read a previous screen under heavy load. This is a weakness of the tests, not of the app.
11. **Open, not part of this work:** bill matching by shared words (F-85) and the single-file edition's outside CDN for screenshot reading (F-87). Both are investigated in `reengineering/INVESTIGATION-2026-12-05.md` and wait for the owner's decision.
