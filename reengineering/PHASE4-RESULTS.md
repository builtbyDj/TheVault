# Phase 4 real-world acceptance test: FAILED

**Date:** 2026-12-04
**Build tested:** f561bf3
**Test:** the owner's 15 real documents, reviewed by Claude in Chrome
**Result:** **FAILED.**
- 15 documents were stored. 1 was read into an account, with a single transaction. 14 were read into nothing.
- No consolidated financial picture was built.
- Financial DNA, the MRI and the plan were correctly held, because there was no data.
- The application gave no reason for any of the 14 files.

**Tracker:** reopened as DEFECTIVE: RE-10, RE-16, RE-20, AT-01 and FRE-RW. P2-07, DNA2-F02, GD-SYS-01 and GD-CARD-4.2 stay DEFECTIVE. Totals: 1,044 requirements, 9 DEFECTIVE.

This is not a declaration that anything is fixed. Developer tests pass (436); they do not show that the product works on real documents, and this test shows that it does not.

## 0. Your decision and the second investigation (2026-12-04)

**Decision:**
- External AI stays off.
- The engineering failures are corrected first: persistence, processing states, retry, layout-aware reading, account identity and building the portfolio from the batch.
- Whether a semantic layer is needed is decided afterwards, on evidence.
- Sections 3 to 5 below are kept as the option for that later decision. They are not the plan.

**Is the code different between e7b6c8e and f561bf3? Not where it matters.** None of the document-reading, identification, account-matching, PDF or upload code changed. f561bf3 changed the Coach, time periods, obligation confirmation, Financial DNA thresholds and the "NSF" rule. Every reading failure below was already in e7b6c8e.

**Since your test:** 630f1c7 was published at 19:22Z, after your answer "Publish when done". That answer covered the Delete my account button and calendar reminders; I also included the F-62 persistence fix. You tested f561bf3. Nothing further will be deployed without your approval.

**Claude in Chrome's defects, checked against the source so far:**

| ID | Defect | Verified in code | State |
|---|---|---|---|
| A1 | Pending uploads lost on reload | Confirmed: waiting files and values for review were held only on the report screen | Partly corrected in 630f1c7 (document outcomes kept; re-read rebuilds the waiting list). Not yet a persistent import session. |
| A2 | Onboarding reports completion despite failed processing | Confirmed: step 1 was done when any document was stored | Corrected in 630f1c7. Explicit per-document states still to do. |
| A3 | Failed documents cannot be uploaded again | Confirmed: the same file is refused as "already uploaded" by its fingerprint, even when nothing was read from it | Open. 630f1c7's "Read again" is a workaround, not the fix. |
| A4 | Statement year taken as the account number | Confirmed: "Account statement ... 2026", "Card Account........ 2026" and "Account ending 2026" all give the last four digits "2026" | Open |
| B1 to B5 | Cash App zero rows; amounts missed through column spacing; most card transactions missed; institutions and identifiers misread; cards possibly merged | Needs the report's reproductions and source references | Open |

**Missing:** your message includes the summary and your prompt but not Claude in Chrome's report itself (Parts A, B and C, the source references and the acceptance tests). Your authorisation is to implement after reading it, so I have not started the repairs.

**Testing standard, from now on:**
- Readers are tested on real PDF files: synthetic PDFs with realistic columns, spacing, wrapped descriptions and several pages, put through the production pdf.js reader and the browser upload screen.
- Results are checked against independently calculated figures.
- "Stored", "read", "extracted", "reconciled", "confirmed" and "filed" are never treated as the same thing.
- Nothing is called fixed because tests pass. Only the customer workflow passing closes a real-world finding.

## 1. What actually happens to a batch today

This is traced through the deployed code, not taken from the specification.

| # | Intended stage | What the deployed code does | Where | Gap |
|---|---|---|---|---|
| 1 | Accept the batch as one evidence set | The browser sends the files one at a time. Each file is stored, read and either filed or stopped before the next one starts. The server has no batch: it sees 15 unrelated uploads. | `public/vault-re.js` upload, `src/server.js` /api/upload | No evidence set. The files are never treated as one person's financial life. |
| 2 | Read every page | PDFs are read in the browser (pdf.js, rebuilt into columns) and screenshots by OCR. A PDF is stored only as the original, not as text. | `web/pdf.js`, `public/vault-ui.js` fileText | Works for the developer's documents. Unknown for yours. |
| 3 | Understand what each document is | Rules read the header: kind, institution, last four. The rules know a few layouts: one bank, wallets, a generic statement, CSV. Card statements and paystubs give "values to review", not transactions. | `src/identify.js`, `src/statement.js`, `src/wallet.js`, `src/extract.js` | **Structural pattern matching, not understanding.** The rules were written against developer-made copies of one person's document types. |
| 4 | File into accounts | Each file is filed as soon as it is read. By approved rule P0-04, the first readable file takes over the empty starting account. A file with no confident account match stops and "waits for your confirmation". Until 630f1c7 that waiting state lived only on the open report screen. | `src/server.js` ingestText, `src/accounts.js` matchAccount | **Orchestration defect (confirmed).** A batch stops file by file at a gate, and the gate was lost when the screen closed. |
| 5 | Relate documents to each other | Waiting files are grouped by issuer, last four and balances that carry over. Transfers are paired and accounts mentioned only in transfers are found. All of this works only on rows already filed. | `/api/upload/plan`, `src/reconcile.js`, `src/transfers.js` | Runs after filing, so it never saw your 14 files. |
| 6 | Consolidate into one picture | The picture is rebuilt from filed rows plus confirmed information. | `src/picture.js` | Correct, but downstream of every gate above. 14 unfiled files mean an empty picture. |
| 7 | Analyse | Financial DNA, the MRI, behaviour, priorities and Payday all read the picture. | `src/dna.js`, `src/mri.js`, `src/payday.js`, `src/journey.js` | Correctly held on empty data. |
| 8 | Ask only what is missing | Questions come from the picture's gaps. | `src/integrity.js`, `src/questions.js` | Asked nothing, because there was nothing to see. |

## 2. Which stage failed this time

| Area | Finding | Status |
|---|---|---|
| Batch orchestration | Per-file commit; waiting files held only on screen; no batch object; step 1 marked done | **Confirmed defect.** The audit's observations match the code exactly (F-62). The persistence part is live in 630f1c7; the missing batch is architectural. |
| Document processing (reading) | One multi-page statement gave **1 transaction**, and its card had no last four digits. Three files had unhelpful names and were not identified. | **Probable, not confirmed.** The per-file reasons were lost. 630f1c7 now shows them on your device. |
| Semantic interpretation | The app recognises layouts; it does not understand documents. | **Architectural limit.** See section 3. |
| Reconciliation | Never reached the 14 files. | Not tested by this run. |
| Data mapping | The first readable file, a card statement, became "Main account (credit card)" (F-63, approved rule P0-04). | Observation; your decision. |
| Profile construction, DNA, MRI | Behaved correctly on empty data. | Not tested by this run. |
| Onboarding | Marked step 1 done with 14 files unread. | Confirmed defect; fixed live in 630f1c7. |

## 3. Can the current architecture deliver the intended experience?

**No, not for "different customers uploading different documents."**

**The deterministic half is sound, and I recommend keeping it:**
- the money arithmetic
- statement reconciliation
- transfer pairing
- the single picture with its integrity holds
- Payday, Debt, Financial DNA, the MRI and priorities

These are tested against hand-computed baselines, and they hold advice back when the data is not there.

**The document-understanding half cannot meet the requirement:**
- **Narrow:** it is a set of rules for a handful of layouts, and every new bank, card issuer, wallet or paystub format needs new rules.
- **Fails quietly:** on a layout the rules do not expect, it reads nothing, or worse, reads part of a document (one transaction out of a statement).
- **Unproven on real files:** the rules were developed on replicas of your document types, never on held-out real files, and this test is the first real ones they have seen.

Fixing your 15 files would not fix the next customer's. This is the "blind parser fixes" route, and I recommend stopping it.

**A semantic document-understanding layer is needed.** It does not replace the deterministic engines. It sits in front of them, and they check everything it produces. The app already has the place for it: `src/extract.js` can call a language model, but external AI is switched off (`AI_ENABLED = false`, your decision).

## 4. Proposed architecture: evidence set, semantic reader, deterministic verifier

1. **Evidence set (new):** one server-side batch for the whole upload, with a status for every file and page at every stage. Nothing is analysed until every file has reached a final status. A file can end as read and verified, read but failed a check (with the reason), not a financial document, or unreadable (with the reason).
2. **Read (existing):** text from every page, plus page images for documents whose text layer is poor.
3. **Understand (new semantic layer):** a language model reads each document into a strict schema:
   - the document's kind, institution, account type, last four and statement period
   - the opening and closing balances
   - every transaction (date, description, amount, direction)
   - card terms (APR, minimum, due date, limit)
   - paystub fields

   Every value cites its page and line. The existing rule-based readers stay as a fast path for known layouts and as a second opinion.
4. **Verify (existing, made mandatory):**
   - every statement must reconcile to the cent (opening balance plus transactions equals closing balance, and the printed totals match)
   - dates must fall inside the period
   - the last four digits must agree across pages

   Anything that fails is not used, and it is reported with the reason. This gate is what stops a model's mistake from reaching the money engines.
5. **Relate across the set (existing, extended):**
   - group statements into accounts by institution, last four and balances that continue
   - order the periods and remove overlaps
   - pair transfers
   - find income, recurring obligations and accounts mentioned only in transfers

   The model may propose relationships; the rules accept only those the numbers support.
6. **One portfolio proposal (changed):** one screen shows the whole proposed portfolio: accounts, debts, income, bills and savings. Items that passed verification are accepted together. You are asked only about conflicts, ambiguities and missing values. This replaces filing file by file.
7. **Analyse and plan (existing):** the picture feeds Financial DNA, the MRI, behaviour, priorities, Payday and the roadmap.

**What this changes for you:** instead of 15 uploads each stopping at its own question, there is one "Building your financial picture" step with a per-file progress list, then one review of a complete portfolio.

## 5. The decision this needs: privacy

A semantic reader means statement text is read by a language model, and today nothing leaves your device. These are the options:

| Option | How | Privacy | Fit |
|---|---|---|---|
| A. A small server you control calls Claude | The browser sends the batch to your server, which calls the Claude API and returns the structured result. | Statement text goes to your server and to Anthropic under its API data terms, which we would review together before turning it on. Explicit consent per batch. | Best quality and control. Needs a server, since the app is a static site today. |
| B. Your own API key, from the browser | The browser calls the API directly with a key you hold. | Text goes only to the model provider. The key is stored encrypted in your Vault. | No server. Fine for you; awkward for other customers. |
| C. A model on the device | A small model runs in the browser. | Nothing leaves the device. | Not reliable enough today to extract every transaction from 15 statements exactly. Not recommended as the main reader. |
| D. No AI | Rules only, plus CSV exports from banks for unsupported layouts. | Nothing leaves the device. | Does not meet the vision; supported documents only. |

**Recommendation:** A, or B for your own use first, always behind the verifier and with consent per batch.

## 6. How it would be proven before it touches the live app

1. **Synthetic set:** a batch of documents in layouts the code has never seen (several banks, wallets, card issuers and a paystub), made separately from the reader. Each must reach the end with a logged status at every stage, and the final portfolio must match a hand-computed answer.
2. **Your 15 documents:** on your device, with the same stage-by-stage status list and the same portfolio check, compared against the original 25-page investigation.
3. **Then deploy, with your approval.** Nothing is marked done on developer tests alone.

## 7. What I needed from you (first draft; see section 0 for your decision)

1. **Which stage failed for your files.** On the live build (630f1c7), open **Add statements** and tap **"Read the 14 unread documents again"**. For each file, send me the status and the reason only, no amounts. This settles whether reading or only orchestration failed.
   - This step is not look-only: a file that clearly matches an existing account is filed straight away.
   - To keep the Dejae Vault untouched, do it in a new test Vault instead, with all 15 files.
2. **The semantic layer:** whether to build it, and with which privacy option (section 5).
3. **F-63:** should a card statement ever take over the starting account, or should it always wait?

## Already live in 630f1c7 (published 2026-12-04, as approved)

- The server keeps how each document was read and why. **Add statements** lists every document and can read the unread ones again.
- Step 1 of "Your first look" stays open while any document is unread.
- **Delete my account** at the bottom of Me.
- Reminders by email or phone through your own calendar.

These make the failure visible and recoverable. They do not make the batch become a financial picture. That is the architectural work in section 4, and it waits for your decision.
