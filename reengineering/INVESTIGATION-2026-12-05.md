# Investigation: test waiting, bill matching, outside CDN (2026-12-05)

**Asked by the owner on 2026-12-05.** The owner's instructions:
- "correct the browser test's fixed five-second waiting period so that it waits for actual processing completion"
- "Investigate the remaining bill-matching ambiguity and the external CDN dependency"

**The live build (1743ce6) is unchanged.** Nothing here was deployed. No financial calculation was changed. Requirement 8 is still not complete.

All data below is synthetic.

**Later the same day:** the owner approved the bill-matching correction and option A. Both are done on the work branch, not deployed. See `COMPLETION-FI-2026-12-05.md` and `docs/product-dna/COMPLETION-2026-12-05.md`. This document is kept as the investigation record.

## 1. The browser test's waiting (F-86): corrected

**What really failed.** The earlier report blamed the fixed 5-second pause after "File these". That was wrong. When the test was run under the same doubled load, the cause was this:

- After the second upload (held-out set 2), the script waited for `#upreport`.
- That report was still on screen from the first batch, so the wait returned at once.
- The script read the old report and found no "File these" button. It made 0 filing clicks.
- It checked the accounts before anything had been filed.

**The correction** (`reengineering/evidence/scripts/portfolio-ui.js`, test script only, no app change):

| Step | Before | Now |
|---|---|---|
| Upload | wait for `#upreport`, then 1.5 s | wait until the report lists every file of the batch just uploaded, then until no upload or request is running (read from the app's own counters) |
| "File these" | click, then 5 s | wait until the filing call has returned, then until no request is running. A filing that fails or files nothing is now a failed check |

The time each step took is written to the results (`uploads`, `filing`).

**Result under the doubled load that failed before:** 74 of 74. The household upload took 5.7 s and its filing 1.9 s. Held-out set 2 took 2.1 s and 0.3 s, filing 7 documents. The full regression's own run also passed 74 of 74.

**Still open.** Other scripts upload a second batch with the old `#upreport` wait: `pdf-batch-ui.js` (three batches), and `docs-ui.js`, `p1`, `p2`, `p3` and `inv6`. They pass when run alone. They have the same weakness under load. Each can get the same wait; this was not asked, so it is listed here instead.

## 2. Bill matching (F-85): investigated, not changed

### How a payment is taken as a bill today (`src/picture.js:58-60`)

A withdrawal counts as a bill, and leaves flexible spending, when either rule matches:

1. **By name.** Its description contains **any one word** of 4+ letters from the bill's name. The match is a substring, so it can be inside another word. Only "bill", "payment", "monthly", "auto" and "card" are ignored.
2. **By amount.** It is within 2% of the bill's amount, within 3 days of the due day, and not in a discretionary category. This applies only in a month when the bill was not already paid under its own name (F-81).

The same name rule appears twice more:
- `src/obligations.js:41,55`: a payee is not proposed as a regular payment when any bill word matches it. A wrong match hides a real regular payment.
- `src/brain.js:68-69`: an older copy. It has no due-day window, no category protection and no F-81 check. It feeds `flexAvg`, used by the income tools (`src/server.js:868`) and as a fallback when the picture has no flexible figure.

### Reproduction (`reengineering/evidence/scripts/bill-match-probe.js`)

The probe uses the production server in memory, one synthetic September checking statement and a fresh profile per case. It adds one bill a person could plausibly enter and compares flexible spending with the no-bill baseline (2,025.91). Raw output: `reengineering/evidence/out/bill-match-probe.json`.

| Bill entered | Flexible spending fell by | Should fall by | What was claimed |
|---|---|---|---|
| City Power and Water (control) | 92.18 | 92.18 | the water and power bill: right |
| Netwave Internet (control) | 64.99 | 64.99 | the internet bill: right |
| Market Street Parking | **320.35** | 0 | four GREENLEAF MARKET grocery purchases |
| Harbor Electric | 0 | 0 | HARBOR GOODS purchase. Its refund is now "not matched" and goes to the owner to confirm |
| Depot Self Storage | **37.49** | 0 | HOMEWARE DEPOT and OFFICE DEPOT SUPPLIES. The office-supplies reimbursement is now "not matched" |
| Home Insurance | **168.74** | 0 | HOMEWARE DEPOT ("home" inside "HOMEWARE") and the car insurance |
| Pronto Gym | **86.05** | 0 | three PRONTO FUEL purchases. Their reversal is now "not matched" |
| Water Softener Rental | **92.18** | 0 | CITY POWER AND WATER |
| Kestrel Lawn Care, 86.00 due the 10th | 0 | 0 | OFFICE DEPOT 86.50 on the 10th, by amount. Its reimbursement is now "not matched" |
| Kestrel Lawn Care, 41.50 due the 7th | 0 | 0 | nothing: fuel is protected as discretionary. Right |

**Seven of the ten bills changed a figure or the evidence wrongly.** Understated spending makes the margin, safe-to-spend and Payday look better than they are. That is the unsafe direction.

The household and scenario statements pass because their bills are named as the statements name them. A person's own bills are often named differently.

### Proposed fix (needs the owner's approval: it changes financial figures)

1. **Whole words only.** "home" must not match "HOMEWARE". This is the rule debts already use (F-73, `src/transfers.js:21`).
2. **Distinctive words only.** A word that appears in more than one different payee in the person's own statements is not used to match. For example "market", "depot", "water" and "insurance" become shared words in this statement.
3. **Remember the payee.** When a bill comes from a confirmed regular payment, keep that payee's key and match on it first.
4. **Ask instead of guessing.** When a bill's name could match two or more payees, nothing is matched by name. The Evidence Center lists it under "Figures to confirm by hand", with a question: "Is GREENLEAF MARKET your Market Street Parking bill?"
5. **One rule everywhere.** `src/obligations.js` and `src/brain.js` use the same function, so the income tools use the same figure.
6. **The amount rule stays,** with F-70 and F-81. The two cases where it wrongly matched also leave their reimbursement unmatched. Those reimbursements appear under "Money back to confirm"; they do not disappear.

**Tests that would come with it:** each probe row as a node test, plus the full household, held-out and scenario sets (no figure may change).

**Recommendation:** keep this until the owner's real-world test. If the owner's own bills show the problem in the Evidence Center, that confirms the fix is needed. The fix touches the figures Requirement 8 is judged on, so it should not land during the test.

## 3. The outside CDN in the single-file edition (F-87): investigated, not changed

### What happens today

| Edition | Where the screenshot reader comes from | Outside requests |
|---|---|---|
| Website (GitHub Pages) | its own `ocr/` folder, from the same site | none. The CSP allows only the site itself |
| Single file (`the-vault.html`) | **cdn.jsdelivr.net**, the first time a screenshot or photo is read | `tesseract.js@7.0.0` program (63 KB), its worker (111 KB), one 3.9 MB core, and the 2.95 MB English data |

The single-file edition reaches no other host. PDFs never use it: the PDF reader is inside the file. The image is read in the browser and is not sent anywhere. Only the program and its data are downloaded. If the download is blocked, the app says it cannot read the image and asks for the numbers by hand.

**The owner's test uses the website, which never reaches the CDN.**

### Options

| Option | Single file size | Outside requests | Work | Notes |
|---|---|---|---|---|
| A. Embed the reader in the file | about 15 MB (now 5.3 MB) | none | medium. The library's loader must be given in-file copies; needs testing in Chrome and Safari | Offline screenshot reading. One core variant to keep the size down |
| B. Turn screenshot reading off in the single file | 5.3 MB | none | small | PDFs still read. Screenshots: use the website, or type the numbers |
| C. Ask first | 5.3 MB | only after the person agrees | small | A dialog names the host and the size. A pinned integrity check is possible for the first file only |
| D. Keep as it is | 5.3 MB | when a screenshot is read | none | Disclosed in the privacy statement (OPT-1) |

**Recommendation:** B now, because it is small, it removes the only outside host, and the PDF path is unaffected. Then A, if the owner wants offline screenshot reading in the single file. Either option only touches the single-file edition, and none touches the financial figures. Each needs the owner's approval.

## 4. What changed in the repository

- `reengineering/evidence/scripts/portfolio-ui.js`: the waiting correction (test only).
- `reengineering/evidence/scripts/security-ui.js`: on a crash, it records the screen state and a screenshot (test only).
- `reengineering/evidence/scripts/bill-match-probe.js`: new, read-only probe.
- `reengineering/FINDINGS-REGISTER.md`: F-85, F-86, F-87.

No file under `src/`, `public/` or `web/` was changed for this investigation.
