# Completion report: Product DNA (2026-12-05)

**Workstream:** Product DNA. It is reported separately from Financial Intelligence (`reengineering/COMPLETION-FI-2026-12-05.md`).

**Branch:** `claude/hopeful-bohr-ohz0ox`, commit `c8ddb81`. The earlier corrections are in `e9fe56f` and their verification in `c9f670d`.

**Live build:** 1743ce6, unchanged. Nothing was deployed.

**Data:** synthetic fixtures only.

## The owner's requirements (2026-12-05)

1. "For F-87, approve Option A: bundle the screenshot-reading component locally. Preserve screenshot-reading functionality while eliminating the external CDN dependency. Verify that it works offline without outside requests."
2. "Investigate the single-file security test failure. Do not classify it as machine load without evidence. Confirm the root cause, correct any defects and rerun the security suite."
3. "Complete all previously approved Product DNA requirements and preserve the existing design."

## 1. The security test failure: root cause confirmed (F-88)

### What failed

The single-file run of `security-ui.js` failed once with `page.click: Timeout 30000ms exceeded`. It happened at "Download encrypted backup", just after the interrupted password-change loop. It failed again in 1 of 3 reruns under the same load.

### Evidence, step by step

1. **Screenshot and screen state at the failure.** The test now records them when it crashes. The "Level 3!" celebration window covered the Privacy screen. The click was blocked by that window, not by slowness.
2. **Timeline.** The test now logs every opening and closing of the window, with times. In the failing run, after each sign-in the window was opened and replaced **50 to 130 times** within about two seconds. It was still reopening at the moment of the click: it opened 451 ms after the test's last close. That is a loop, not one late arrival.
3. **The mechanism, in the code.**
   - Every screen drawn while the game state is still loading calls `loadGM()`. Examples: `public/vault-ui.js` render and several tab screens.
   - `loadGM()` had no guard for a request already in flight.
   - Each draw started another `/api/game` request, and each answer opened the celebration again.
   - Pressing "Keep going" closed only the current window. The answers still on their way opened it again.
4. **Measured without the test harness** (`celebrate-repeat-probe.js`). A profile earns a level, signs in again and presses "Keep going" as soon as the window shows. Chrome's own CPU slowdown stands in for a slow phone.

| CPU | Celebrations opened per sign-in | Reopened after "Keep going" | Still covering the screen at the end |
|---|---|---|---|
| normal | 64 | 0 | no |
| 4x slower | 64 | 45 | yes (until about 14 s) |
| 8x slower | 64 | 56 | yes (until about 28 s) |

**Conclusion.** This is an app defect that a person on a slower phone would see. Machine load only made it visible to the test. **It is not machine load.**

### Correction

- `loadGM()` shares one request.
- One achievement is celebrated once per sign-in. A celebration already shown or dismissed is not reopened.
- Nothing visual changed. The same window still appears once.

### After the correction

| CPU | Celebrations opened per sign-in | Reopened after "Keep going" |
|---|---|---|
| normal | 1 | 0 |
| 4x slower | 1 | 0 |
| 8x slower | 1 | 0 |

**Five security runs under the same doubled load** (the portfolio script running at the same time): all completed with no crash.
- About 10 celebrations per run, one per sign-in. Before, it was hundreds.
- The portfolio load ran 74 of 74 each time.

In runs 2 to 5, one new privacy-text check failed. I added that check mid-run, while those runs still used the older build. The full suite on the final build is in §5.

Raw results (`reengineering/evidence/out/`):
- `celebrate-repeat-before.json`
- `celebrate-repeat-after.json`

## 2. F-87 option A: screenshot reading with no outside request

### What changed

**Single file.** The reader travels inside `the-vault.html`:

| Part | Size |
|---|---|
| Library | 63 KB |
| Worker | 111 KB |
| One engine build (the plain WebAssembly one, which runs in every browser with WebAssembly) | 3.9 MB |
| English data | 2.95 MB |

- The parts are stored as base64 blocks of a type the browser does not run. Nothing is decoded until a screenshot is read.
- The worker is built from one in-page blob: the engine, a small prelude that answers the English-data request from memory, then the worker.
- tesseract.js 7 cannot take the language data as an object (`initialize` uses `l.data` as the language name), so the data is served through the worker's own fetch instead.

**Website.** Serves its own `ocr/` copy, as before.

**Server edition** (off by default). It used to download from cdn.jsdelivr.net, and its CSP allowed that host and tessdata.projectnaptha.com.
- It now serves its own installed copy at `/ocr/`. Only the seven named files are served; `/ocr/../package.json` gives 404.
- Its CSP names no outside host.

**No CDN address remains in the app.** The build stops with an error if the single file names an outside host outside the reader's data blocks.

**The privacy statement now says:** "The text-reading program for screenshots comes with the app itself (inside the single file, or from the same website), so reading a screenshot downloads nothing from anywhere else; the picture is read on your device and is not sent."

The security test checks this sentence, and checks that no outside host is named.

### Verified offline (`ocr-offline.js`)

The test draws a synthetic checking-statement screenshot and reads it through the real upload screen. Every request outside the page's own origin is refused and recorded.

| Edition | Network | Outside requests | Rows read (3 expected, amounts exact) | Time |
|---|---|---|---|---|
| Single file | browser fully offline | 0 | 3 of 3 | 2.3 to 2.7 s |
| Website | own origin only | 0 | 3 of 3 | 1.3 to 1.5 s |
| Server edition | own origin only | 0 | 3 of 3 | 1.4 s |

Raw results: `reengineering/evidence/out/ocr-offline.json`

**Size.** The single file is now **14.9 MB** (was 5.5 MB), as estimated in the investigation.

## 3. Previously approved requirements

Every approved Product DNA item is implemented on the branch, with the evidence listed in `IMPLEMENTATION-2026-12-05.md`:
- PD-01 to PD-10
- OPT-1 to OPT-3
- password visibility toggles
- accessible validation
- auto-lock that never interrupts an import

This round found and fixed one more gap.

**F-89 (PD-06, keyboard).** Chips drawn as links with `role="button"`, such as the automatic-locking choices, took focus with Tab but did nothing on Enter or Space. Enter and Space now press them.

This is checked in `bill-match-ui.js`: the "No, it is not" chip is focused and pressed with Enter, on both builds.

## 4. Design preserved

**No change to colours, type, layout, navigation, avatars or components:**
- The celebration window is the same window, shown once.
- The bill-question buttons reuse the existing chip, the same as "This is mine - add it".
- The privacy statement changed text only.

**Screenshots:** `reengineering/evidence/screenshots/product-dna/` (earlier set). The bill-question card is in the regression shots `billmatch-*-01-question.png`.

## 5. Security suite and regression on the committed build

Run on `c8ddb81`. Both builds were made from it. Every suite ended with exit code 0.

### Security, celebration and screenshot reading

| Suite | Single file | Website |
|---|---|---|
| Security, recovery and accessibility (`security-ui.js`) | **83 of 83** | **84 of 84** |
| Page errors, outside requests, browser pop-ups | 0, 0, 0 | 0, 0, 0 |
| Celebration under normal, 4x and 8x CPU slowdown (`celebrate-repeat-probe.js`) | opened 1 time, reopened 0, closed at the end, at all three speeds | the same |

- **Security.** The website has one more check than the single file: the 404 page, which a file opened from disk does not have.
- **Single-file security.** This is the run that crashed before. It completed in 153 s with no crash.
- **Celebration.** The app still asks for the game state 64 times while it loads. Those requests now share one answer, and the window opens once.

**Screenshot reading with no outside requests** (`ocr-offline.js`):

| Edition | Outside requests | Rows read | Time |
|---|---|---|---|
| Single file, browser fully offline | 0 | 3 of 3 | 2.7 s |
| Website | 0 | 3 of 3 | 1.5 s |
| Server edition | 0 | 3 of 3 | 1.5 s |

### Unchanged behaviour (both builds)

| Suite | Single file | Website |
|---|---|---|
| Portfolio | 74 of 74 | 74 of 74 |
| Validation | 50 of 50 | 50 of 50 |
| Bill-question card, including Enter on the "No, it is not" chip (F-89) | 14 of 14 | 14 of 14 |

These scripts completed on both builds with 0 page errors and 0 outside requests:
- account management, reminders and delete (`acct-ui.js`)
- `p0-ui.js` to `p3-ui.js`
- `docs-ui.js`
- `inv6-ui.js`
- `pdf-batch-ui.js`

`acct-ui.js` results:
- The reminders file has 3 events and 3 alerts, with amounts hidden.
- A wrong name deletes nothing, and you stay signed in.
- The right name deletes and signs out.

| Other suite | Result |
|---|---|
| Node tests | 493 of 493 |
| PDF sets | all 5 passed (345 checks, 48 documents) |
| Multi-account end to end | pass |
| Backup compatibility with live 1743ce6 | pass, both on schema 15 |
| Rollback, this build to 1743ce6 | 16 of 16 |
| Upgrade, 1743ce6 to this build | 15 of 15 |

### Design check

No stylesheet changed after `e9fe56f` (`git diff e9fe56f..c8ddb81 -- public/*.css` is empty), so colours, type and layout are as approved. The regression screenshots are in the session's working folder and are not committed: they hold only synthetic data, but they are large.

## 6. Outstanding

1. **No deployment.**
2. **Safari and iPhone are not tested.** Only Chromium is installed here; there is no WebKit. The embedded reader starts its worker from an in-page blob, and that has not been run in Safari. The same applies to VoiceOver (limitation 1 of the implementation record).
3. **The single file is 14.9 MB.** It opens from disk as before. On a slow phone it takes longer to open than the 5.5 MB file did. This was not measured on a phone.
4. **One engine build only** (the plain one), for size. Screenshot reading in the single file does not use the faster SIMD build that the website picks when the browser supports it. Measured: 2.3 to 2.7 s against 1.3 to 1.5 s on the website for one statement screenshot.
5. **`security-ui.js` still uses short fixed pauses around dialogs.** After the app fix it passed under load, five out of five. Its waits were not the cause and were not changed.
6. Requirement 8 is not complete. RE-10, RE-16, RE-20, AT-01 and FRE-RW stay DEFECTIVE.

## 7. Awaiting real-world verification

- **Screenshot reading in the single file on the owner's own phone** (iPhone Safari if that is what is used), with the network off.
- **The celebration on a real slower device.** It should appear once and stay closed after "Keep going".
- **Keyboard use of the chips** (Enter or Space) with a real keyboard.

## Evidence files

**Scripts** (`reengineering/evidence/scripts/`):
- `celebrate-repeat-probe.js`
- `ocr-offline.js`
- `security-ui.js` (now with the crash timeline)

**Results** (`reengineering/evidence/out/`):
- `celebrate-repeat-*.json`
- `ocr-offline.json`
- `regression-c8ddb81-summary.txt` (one line per suite, §5)

**Register:** `reengineering/FINDINGS-REGISTER.md` (F-87, F-88, F-89)

## 8. Addendum 2026-12-06: regression on the release candidate `03108db`

The owner accepted this report as developer-tested evidence and approved release for controlled real-world testing once the Financial Intelligence amount-only rule (F-90) was corrected and regression-tested. **No Product DNA code changed** between `c8ddb81` and `03108db`:
- No stylesheet changed (`git diff c8ddb81..03108db -- public/*.css` is empty).
- No dialog, security, celebration or screenshot-reading code changed.

The F-90 change does affect the money picture. It adds:
- one sentence to the spending line;
- one sentence to the margin line;
- one new reason in the existing "held" box.

These use the existing components and wording style. They add no new screen, button style or colour. See the screenshots in `reengineering/evidence/screenshots/f90-hold/`.

Both builds were made from `03108db`. Every suite ended with exit code 0.

| Suite | Single file | Website |
|---|---|---|
| Security, recovery and accessibility (`security-ui.js`) | **83 of 83** | **84 of 84** |
| Page errors, outside requests, browser pop-ups | 0, 0, 0 | 0, 0, 0 |
| Celebration at normal, 4x and 8x CPU slowdown | opened once, reopened 0 times, closed at the end, at all three speeds | the same |
| Bill-question card, including Enter on the chips (F-89) | 14 of 14 | 14 of 14 |
| Account management, reminders, delete (`acct-ui.js`) | exit 0, 0 errors | exit 0, 0 errors |

**Screenshot reading with no outside requests** (`ocr-offline.js`):

| Edition | Outside requests | Rows read | Time |
|---|---|---|---|
| Single file, browser fully offline | 0 | 3 of 3 | 2.1 s |
| Website | 0 | 3 of 3 | 1.3 s |
| Server edition | 0 | 3 of 3 | 1.3 s |

Backup compatibility with live `1743ce6` passed, and rollback works both ways (16 of 16 down, 15 of 15 up). The full list is in `reengineering/evidence/out/regression-03108db-summary.txt`.

The items in sections 6 and 7 stay open, except that item 6.1 ("No deployment") is replaced by the deployment record `reengineering/DEPLOY-2026-12-06.md`.
