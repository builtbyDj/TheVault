# Phase 4: corrective work after the failed real-world test

**Date:** 2026-12-04. **Branch:** `claude/hopeful-bohr-ohz0ox`. **Not deployed:** the live site is still 630f1c7, and nothing goes to `main` without your approval.

**Status of the real-world test:** it stays **FAILED**. RE-10, RE-16, RE-20, AT-01 and FRE-RW stay DEFECTIVE in the tracker. Everything below is developer testing on invented documents. Your own documents, read on your own device, are the test that decides it.

**External AI** stayed off. There is no bank connectivity and no hosted infrastructure, and no private document or figure is in GitHub.

## What I worked from

Your Claude in Chrome report was not attached. I worked from three sources:
- the defect list in your message: A1 to A4 and B1 to B5
- the eight mandatory requirements
- the stage trace in `PHASE4-RESULTS.md`

The B defects were reproduced first with realistic PDF files, before any reader was changed (section 2).

## 1. Defect by defect

| ID | Defect | Result on the branch | Evidence |
|---|---|---|---|
| **A1** | Pending uploads disappear | **Fixed.** Two causes found:<br>(1) The browser edition saved only after a successful answer. A statement waiting for its account answers 409, so it was not saved (F-64).<br>(2) Files never sent were unknown.<br>Uploads now save before answering. Each batch is recorded first, so after a refresh the Vault lists what arrived and what never did. | IS-01. Browser: reload after 4 of 10 PDFs, then 4 stored and 6 listed "never arrived". Choosing them again settles the list. |
| **A2** | Onboarding reports completion | **Fixed.** First-look step 1 stays open while any document is unread or any file of a batch never arrived. | P4-07, IS-01. Browser: the journey step stays open. |
| **A3** | A failed document cannot be uploaded again | **Fixed.** The same file was refused as "already uploaded" (F-65). The same file is now a retry:<br>- an unread document is read again<br>- a document already read is reported<br>- no second copy, no second set of rows<br>Filing is all or nothing. | IS-02, IS-04. Browser: the duplicate added 0 rows (290 before and after). |
| **A4** | A year read as an account number | **Fixed.** An account number is read only from an account-number field: digits and masking ending in four digits. A year, a date or a phone number is never one, and a file name like `Statement_2026-10.pdf` gives none. | PDF-L4 |
| **B1** | Wallet (Cash App-style) read 0 rows | **Fixed in general.** Rows written with "+ $60.00" and "- $42.17", fee columns, type columns and typographic minus signs are now read. No provider is named in the logic. | wallet-a 21/21, wallet-b 14/14, breezepay (held-out) 14/14 |
| **B2** | Amounts missed because of PDF column spacing | **Fixed in general.** Labels take their value by position: the same cell, the next cell on the row, or the cell under it, with leader dots skipped. Table amounts go by their column heading. No regex gap was widened. | Card limit, minimum, new balance, paystub gross and net: all correct on 10 + 7 PDFs. PDF-L2. |
| **B3** | Most card transactions missed | **Fixed in general.** Card tables are read by columns. Credits are recognised from "-", "CR", parentheses, sections and the statement's own convention. A merchant called "AUTOPAY" is a charge. | card-numeric 38/38, card-monthname 18/18, orchard 15/15, card-paren 13/13; all reconcile. PDF-L7. |
| **B4** | Institutions and identifiers misidentified | **Fixed in general.** The institution is read from the document header, with no list of banks needed: "NORTHWIND BANK", "Northfield Digital Banking", "Riverbend Savings Bank, N.A.". A person's name or a paystub heading is not an institution. Unmasked numbers ("0004 5512 6609") and "Member Number ******2207" give the last four. | All 15 statements; PDF-L6 |
| **B5** | Cards possibly merged | **Protected.** In the browser run, four cards from four issuers became four accounts and four debts, each with its own terms. A document that names two accounts is not read into one account: it is held with the reason, and splitting it is not built yet. | cu-two-accounts; PDF-L5 |

## 2. PDF ingestion evidence (requirements 2 and 6)

**How the test documents are made:** `test/pdfcorpus/`.
- Each document is drawn at absolute positions in a proportional font: right-aligned amount columns, summary boxes, two columns side by side, wrapped descriptions, several pages, repeated headers and footers.
- Chromium prints it to a real PDF.
- The PDF is read inside the built single-file app by `web/pdf.js`, the same code your browser runs.
- Expected values come from the data used to draw each page, never from reading it back.
- Every institution and number is invented.

| Set | Documents | Before the fix | After |
|---|---|---|---|
| Corpus | bank ledger (3 pages, wraps), bank with sections and a daily-balance grid, two wallets, two card layouts, credit-union savings, paystub, letter, scanned page | **36 of 65 checks; 2 of 10 fully read** | 65 of 65; 10 of 10 |
| Held-out (written after the first fix) | separate debit and credit columns; card crossing December into January with labels above values; wallet with U+2212 minus signs; one statement holding two accounts; paystub with net pay in a box; utility bill; card with leader dots and parentheses | **First run 37 of 45; 3 of 7** | 45 of 45; 7 of 7 |

**How the held-out failures were fixed:** each one was fixed with a general rule, not a rule for that document:
- a value under its label
- leader dots
- typographic minus signs
- "Trans" and "Post" column headings
- a statement that calls itself a wallet statement
- two accounts in one document

**One check I could not do at the time:** a second held-out set to confirm those rules. (Update 2026-12-05: done, see `REQ8-PORTFOLIO-EVIDENCE.md`.)

The PDFs, their pdf.js text and the scores are in:
- `reengineering/evidence/pdfcorpus/`
- `reengineering/evidence/pdfcorpus-heldout/`

`test/reeng-pdf-layout.test.js` checks the stored pdf.js texts on every test run.

## 3. Browser demonstration: the real upload screen, both builds

**Script:** `reengineering/evidence/scripts/pdf-batch-ui.js`.

**Results:** `evidence/out/pdf-batch-single.json` and `pdf-batch-hosted.json`.

**Screenshots:** `evidence/screenshots/pdfbatch/`.

1. **Ten PDFs chosen at once; the page reloaded mid-batch.**
   - Single file: 4 stored and 6 listed "never arrived".
   - Hosted: 5 stored and 5 listed "never arrived".
   - Every stored document shows its stages and where it stopped.
2. **The same ten chosen again.**
   - The stored ones are not stored twice ("already in your Vault"), and the missing ones arrive.
   - One confirmation pass makes six new accounts, each named after its institution and last four.
3. **The seven held-out PDFs.**
   - The four statements are filed.
   - The two-account statement is held with its reason.
   - The utility bill is stored, not read, with the reason.
   - The paystub's values wait for review.
4. **A duplicate:** 0 rows added.
5. **The portfolio:** 11 accounts and 4 card debts.
   - **11 of 11 statements match the independent figures:** closing balance, number of rows, and for cards the balance, minimum, APR and limit.
   - The picture shows the 11 accounts and the 4 debts. Its monthly income figure ($3,507.63) was **not** independently checked: this test was not built to compare income, DNA, MRI, Payday or the Coach with independent figures. That full-portfolio comparison (requirement 8) is still to do.
6. **On both builds:** 0 page errors and 0 outside requests.

## 4. Processing states (requirement 5)

Every document now shows these stages, each on its own:

> Received › Stored › Read › Extracted › Reconciled › Confirmed › Filed

It also shows where it stopped, why, and **Try again**. A scanned page with no text is stored and stops at **Read**: "no text layer; add its numbers by hand". IS-03 checks that stored, read, extracted, reconciled, confirmed and filed are never reported as each other.

## 5. Regression

**Automated tests:** 448 pass, made of the 436 before plus 12 new:
- PDF-L1 to PDF-L7
- IS-01 to IS-04

One existing assertion changed. "style A" expected the bank to be unknown, but its header prints "SAMPLE NATIONAL BANK", which is now read. No other expectation was loosened.

**Browser scripts, single-file build, all with 0 page errors and 0 outside requests:**
- p1-ui
- p2-ui: still matches the hand-computed baseline on all 8 figures, and the MRI is the same on both screens
- p3-ui
- docs-ui
- acct-ui

**Readers kept:** the older readers still run first. The layout reader is used only when an older one cannot read or reconcile a document, so documents that worked before are read the same way.

## 6. Files changed (since 5223d46)

**New:**
- `src/layout.js` and `src/tableread.js`: the layout reader
- `test/pdfcorpus/` (corpus, held-out set, harness, scoring)
- `test/reeng-pdf-layout.test.js` and `test/reeng-import-session.test.js`
- `reengineering/evidence/scripts/pdf-batch-ui.js`

**Changed:**
- `src/identify.js`: institution, account number, multiple accounts, wallet signals
- `src/statement.js`: reader choice, two-account hold
- `src/extract.js`: values by position
- `src/accounts.js`: account number from the field; no years
- `src/server.js`: import sessions, stages, duplicate-safe retry, atomic filing, scanned pages stored, account names
- `web/local.js`: save uploads before answering
- `public/vault-re.js` and `public/vault-pic.js`: batch announce, stages, missing files, Try again
- `test/statement.test.js`: the one assertion above

## 7. Remaining limitations (honest)

- **Your documents are untested by me.** The corpus imitates common layouts; it is not your institutions' layouts. The original failures stay open until your own batch passes on your device.
- **One document with several accounts** is held, not split.
- **Scanned PDFs and photos without a text layer** are not read. There is no OCR for PDFs.
- **Not yet covered:** transaction tables with no column headings, two tables side by side, and amounts on a different line from their date. They fall back to the older readers.
- **Institutions:** when the institution's name is only in a logo image, it stays unknown and you are asked.
- **Requirement 8** (update 2026-12-05: done on the work branch, see `REQ8-PORTFOLIO-EVIDENCE.md`). At the time of this report, the downstream engines (income, recurring obligations, DNA, MRI, Payday, Coach) ran on the PDF-built portfolio without errors, but only accounts, balances, rows and card debts were checked against independent figures. The earlier replica baseline (p2-ui) still matches in every figure.
- **Held-out rules:** (update 2026-12-05) tried on a second, fresh held-out set of nine layouts: first run 39 of 62, now 62 of 62 (`REQ8-PORTFOLIO-EVIDENCE.md` section 6).
- **F-63:** (update 2026-12-05) decided by you: a card statement never takes over the starting or a checking account (`REQ8-PORTFOLIO-EVIDENCE.md` section 4).
- **The semantic layer** stays a later option, as you decided ("Not yet").

## 8. What I need from you

1. Approval to publish this branch for your re-test, or a request for changes first.
2. After publishing: the same batch as before, on a fresh Vault. On **Add statements**, each document's stages and reasons will show what happened without anything leaving your device.
3. A decision on F-63.
