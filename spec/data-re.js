'use strict';
// Re-engineering after the real-world investigation (2026-12-01; owner decision D6). Sanitized: no personal data.
// 1) RE-01..RE-27 (reengineering/CORRECTIVE-PLAN.md) and the report's acceptance tests AT-01..AT-13, with their status after
//    Phase 0. DONE here means developer-tested on synthetic replica statements (test/reeng-phase0.test.js, reengineering/
//    evidence/out/p0-ui-*.json) - never real-world tested or independently verified.
// 2) OVERRIDES: existing requirements re-graded. DEFECTIVE = the real-world test showed the function failing and it is not
//    yet repaired; NOT INDEPENDENTLY VERIFIED = repaired in Phase 0 but only developer-tested, or supported only by
//    synthetic evidence that the real-world test showed to be insufficient.
const { R } = require('./data-core');
const S = 'Re-engineering (investigation 2026-12-01)', d = '2026-12-01'; const T0 = 'test/reeng-phase0.test.js', B0 = 'browser reengineering/evidence/out/p0-ui-hosted.json + p0-ui-single.json';
const re = (id, title, detail, finding, status, ev, depends = '') => R(id, S, finding, title, detail, 'see reengineering/CORRECTIVE-PLAN.md section 8', depends, 'R' + (/RE-0[1-9]|RE-2[14]/.test(id) ? '0' : ''), status, 'See the acceptance column of RE register', ev);
const T1 = 'test/reeng-phase1.test.js', B1 = 'browser reengineering/evidence/out/p1-ui-hosted.json + p1-ui-single.json';
const NB = 'Not built: planned for a later re-engineering phase (see CORRECTIVE-PLAN.md section 7).';
const rows = [
  re('RE-01', 'Imports never change an account\'s type', 'A card document resolves to a card account or a new one; an account with evidence never changes type', 'VLT-001', 'DONE', `${T0} P0-01, P0-02, P0-15 (invariant); ${B0}; src/server.js syncCardDebt/fillAccount`),
  re('RE-02', 'No silent commit of an uncertain match', 'Only a high-confidence, role-compatible match is used without asking; the untouched starting account may be claimed once', 'VLT-021 (found in code review)', 'DONE', `${T0} P0-01, P0-04; server.js ingestText`),
  re('RE-03', 'Role-aware account resolver', 'Institution + last four + role; a liability never matches a cash account; unsure -> new account with the reason', 'VLT-002', 'DONE', `${T0} P0-02, P0-03; src/accounts.js matchAccount`),
  re('RE-04', 'Obligations per card, named by issuer, with source', 'One debt per card account, issuer name, source document and statement date; never merged', 'VLT-003, VLT-023', 'DONE', `${T0} P0-05; reminders checked`),
  re('RE-05', 'Newest statement wins for card terms', 'Balance, APR, minimum, due day, limit from the newest statement; older never overwrites', 'VLT-011', 'DONE', `${T0} P0-05`),
  re('RE-06', 'Provenance follows the value', 'Null value -> missing, never verified', 'VLT-018', 'DONE', `${T0} P0-06; phase2.js and server.js inserts`),
  re('RE-07', 'No free-to-spend while obligations are unknown or unfunded; margins from one picture', 'Optional Payday lines held while bills are unknown, debt minimums unknown, data stale with an unknown or negative balance, or records contradictory; overdraft covered first', 'VLT-004, VLT-005', 'PARTIAL', `Guard built and tested (${T0} P0-07, P0-08, P0-10; ${B0}). Margins from a single financial picture: Phase 2 (RE-16).`),
  re('RE-08', 'Integrity error instead of "not enough history"', 'Rows on file with no cash account -> critical integrity issue; advice held', 'VLT-010', 'DONE', `${T0} P0-10; src/integrity.js`),
  re('RE-09', 'Stale-data banner after 21 days', 'Newest cash data older than 21 days -> banner, safe to spend withheld, ask for today\'s balances', 'VLT-019', 'DONE', `${T0} P0-09; ${B0}`),
  re('RE-10', 'Structure-first document identification', 'Kind, role, layout, institution, masked id from header and after-table text only; transaction rows never vote; ties and no structure -> unknown', 'VLT-009, ARC-1', 'DONE', `src/identify.js; statement reading and intake classification use it; ${T1} P1-01, P1-05..07; ${B1}. Replica layouts written by the developer - not held-out documents.`),
  re('RE-11', 'P2P wallet statement adapter', 'Balance-on lines, money in/out, fee column, signed credits; refused unless it reconciles', 'VLT-006', 'DONE', `src/wallet.js; ${T1} P1-02, P1-05; ${B1}. Built from the investigation\'s description of the layout, not from the real document; PDF text spacing untested.`),
  re('RE-12', 'Card adapters for other layouts', 'Month-name dates, credits as - $x, returned payments and past-due fees as fees, APR table, past due; an unreadable card layout is stored and reported, never read as bank rows', 'VLT-007', 'DONE', `src/card.js; ${T1} P1-03, P1-05; ${B1}.`),
  re('RE-13', 'Row detail from the row itself', 'Detail only when the next line is not another transaction', 'VLT-008', 'DONE', `src/parse.js; ${T1} P1-04.`),
  re('RE-14', 'Cross-document own-account transfer pairing', 'Pairs never spending or income; rules cannot override a pair', 'VLT-013, ARC-3', 'NOT BUILT', NB),
  re('RE-15', 'Recurring-obligation detector proposes bills', 'Payee, amount band, cadence; confirm in one pass', 'VLT-012', 'NOT BUILT', NB),
  re('RE-16', 'One financial picture with integrity checks', 'Rebuilt from evidence plus confirmed manual information and corrections; every engine reads it', 'ARC-4, ARC-5', 'PARTIAL', `Integrity checks built and wired into safe to spend, Payday, Coach, Future, Goal Architect, Debt, Before I Buy and challenges (${T0} P0-10). The picture itself: Phase 2.`),
  re('RE-17', 'Frequency-first income; payday anchor', 'Biweekly x 26 / 12; next payday on the observed weekday', 'VLT-015, VLT-016', 'NOT BUILT', NB),
  re('RE-18', 'One MRI module', 'Same scores everywhere', 'VLT-017', 'NOT BUILT', NB),
  re('RE-19', 'Overdraft, borrowing facilities, savings round-trips', 'Facility model and pattern analyses', 'VLT-014, ARC-6', 'PARTIAL', `A real overdraft is recognised as an obligation (not an error, not a card debt) and covered first on Payday (${T0} P0-08). Analyses: Phase 3.`),
  re('RE-20', 'Upload report and one confirmation pass', 'Each file: identified as, filed, waiting or not read and why; files grouped by issuer, last four or balances that carry over; one pre-filled account per group; one confirmation files them all', 'VLT-020, ARC-7', 'DONE', `/api/upload/plan, /api/upload/confirm, public/vault-re.js; ${T1} P1-05..07; ${B1} (15 files, one pass).`),
  re('RE-21', 'Before I Buy gate reads integrity', 'Contradictory records block consequences; unknown obligations or stale data limit them', 'VLT-024', 'DONE', `${T0} P0-10`),
  re('RE-22', 'Payday funds every confirmed goal contribution', 'By goal order, subject to affordability; shortfall stated', 'VLT-026', 'NOT BUILT', NB),
  re('RE-23', 'Coach claims checked by meaning', 'Account, period and basis of every figure', 'VLT-027', 'PARTIAL', `With contradictory records the Coach withholds advice and explains the fix (${T0} P0-10). Typed claim checks: Phase 3.`),
  re('RE-24', 'Profile repair and guided re-import', 'Dry run, encrypted backup required, audit log, undo; preserves goals, budgets, bills, preferences and typed data', 'damaged profiles', 'DONE', `${T0} P0-11, P0-12, P0-13, P0-17; ${B0}. Repair of a real damaged profile: pending the owner's own run on her device.`),
  re('RE-25', 'Testing methodology', 'Replica corpus, held-out corpus, workflow end-to-end, invariants, meaning-level assertions', 'section 4', 'PARTIAL', `Replica corpus, invariants and end-to-end workflow tests added (${T0}). Held-out (unseen) documents: pending owner decision D5 - not available, so not claimed.`),
  re('RE-26', 'Tracker re-graded', 'Real-world requirements graded on synthetic evidence corrected', 'section 4', 'DONE', 'spec/data-re.js OVERRIDES'),
  re('RE-27', 'Remaining investigations INV-1..INV-9', 'Settle each before closing its requirements', 'section 3', 'PARTIAL', 'INV-4 settled (hard-coded "verified" on two insert paths, fixed); INV-8 settled (repair built); INV-6 partly (Payday, Debt, Coach, Before I Buy and challenges checked under integrity). INV-1, 2, 3, 5, 9 open; INV-7 needs the owner.'),
];
const at = (id, title, status, ev, via) => R(id, S, 'report section 7 acceptance', title, title, 'replica end-to-end', '', 'R', status, title, ev, via);
rows.push(
  at('AT-01', '15 files -> 6 accounts (2 cash + 3 cards + 1 savings mentioned); no account changes type', 'PARTIAL', `15 files -> 2 cash + 3 card accounts, no account changes type (${T1} P1-05; ${B1}). The savings account only mentioned in transfers: Phase 2.`),
  at('AT-02', 'Every adapter reconciles its statements to +-$0.01', 'DONE', `All 15 replica statements (bank, wallet, numeric and month-name cards) reconcile (${T1} P1-05; ${B1}). Replica layouts only.`),
  at('AT-03', 'No reminder or debt is named after a cash account', 'DONE', `${T0} P0-05, P0-15; ${B0}`),
  at('AT-04', 'Card debts = 3, each with the newest statement\'s balance, APR, minimum, due date and limit', 'DONE', `${T1} P1-05 (three upload orders); ${B1}.`),
  at('AT-05', 'Checking -> wallet transfers pair 1:1; neither is spending or income', 'NOT BUILT', 'Phase 2 (RE-14).'),
  at('AT-06', 'Savings transfers never count as Income or Subscriptions', 'NOT BUILT', 'Phase 1-2 (RE-13, RE-14).'),
  at('AT-07', 'Biweekly pay detected; monthly = mean x 26 / 12 +-$5; next payday on the right weekday', 'NOT BUILT', 'Phase 2 (RE-17).'),
  at('AT-08', 'Rent and car payment proposed as monthly bills', 'NOT BUILT', 'Phase 2 (RE-15).'),
  at('AT-09', 'No free-to-spend while rent, car or a past-due minimum in the window is unfunded', 'PARTIAL', `Held while obligations are unknown or an overdraft is open (${T0} P0-07, P0-08); detecting rent, car and past-due minimums from statements: Phase 2.`),
  at('AT-10', 'Negative month-end -> "overdraft used"; borrow draws -> "short-term borrowing"', 'PARTIAL', `Overdraft recognised as an obligation (${T0} P0-08); the pattern analyses: Phase 3.`),
  at('AT-11', 'DNA and MRI read the same picture and agree; months covered = 3', 'NOT BUILT', 'Phase 2 (RE-16, RE-18).'),
  at('AT-12', 'Data older than 21 days shows the stale banner and asks for today\'s balances', 'DONE', `${T0} P0-09; ${B0}`),
  at('AT-13', 'Integrity check fails the run if cash transactions exist with zero cash accounts', 'DONE', `${T0} P0-10`));
const DEF = 'DEFECTIVE', NIV = 'NOT INDEPENDENTLY VERIFIED';
const OVERRIDES = {
  'EX-03': [NIV, 'repaired in Phases 0-1 (no account corruption; wallet and month-name card layouts read; identification first) - developer-tested on replica text only, not on real PDFs'], 'R-V3-1': [NIV, 'same as EX-03'],
  'P2-07': [DEF, 'profile auto-fill from documents produced a wrong profile (VLT-001..005)'], 'DNA2-F02': [DEF, 'same as P2-07'], 'GD-SYS-01': [DEF, 'document ingestion and the unified profile failed on a real mixed upload'], 'GD-CARD-4.2': [DEF, '0 of 15 real documents ended on the right account type with correct balances'],
  'DNA2-U9': [DEF, 'no reconciliation across documents (ARC-3)'], 'DNA2-D05': [NIV, 'card statements: attachment fixed in Phase 0, month-name layouts read in Phase 1 - developer-tested on replica text only'], 'DNA2-D01': [NIV, 'the next-line detail defect is fixed (Phase 1); developer-tested only'],
  'DNA1-S02': [DEF, '90-day intake reported 0 months with 3 months stored (VLT-010; integrity error added in Phase 0, coverage itself Phase 2)'], 'DNA1-S03': [DEF, 'transfers and income not reconciled (VLT-013, VLT-015)'], 'DNA1-S04': [DEF, 'spending intelligence ran on misread rows'],
  'DNA1-A06': [DEF, 'overdraft and short-term borrowing not detected (VLT-014)'], 'DNA1-A08': [DEF, 'recurring obligations never proposed as bills (VLT-012)'], 'YA-2.09': [DEF, 'overdraft dependency not detected (VLT-014)'],
  'P2-09': [DEF, 'Financial DNA: confidence none, 0 months, a profile from one balance'], 'DNA2-F06': [DEF, 'same as P2-09'], 'RISK-3.02': [DEF, 'same as P2-09'], 'RISK-7.02': [DEF, 'same as P2-09'], 'DNA1-P03': [DEF, 'profile assigned from a single card balance movement'],
  'P1-12': [DEF, 'intake coverage and data confidence wrong after the account was retyped (VLT-010)'], 'P1-10': [NIV, 'statements are now identified from their structure (Phase 1); developer-tested only'], 'GD-CARD-1.3': [DEF, 'spending review from statements misread transfers (VLT-008, VLT-013)'],
  'EX-04': [DEF, 'transfers to the person\'s own wallet filed as Housing (VLT-013)'], 'R-MA-2': [DEF, 'same as EX-04'], 'EX-10': [DEF, 'two MRIs with different formulas (VLT-017)'], 'GD-FORGOT-02': [DEF, 'same as EX-10'], 'DNA1-M02': [DEF, 'cash-flow score differs between the two MRIs'], 'DNA1-M03': [DEF, 'debt score differs between the two MRIs'],
  'EX-05': [DEF, 'Payday allocated nothing to rent or the car (obligations never detected, VLT-012); the free-to-spend guard is fixed in Phase 0'], 'R-MA-1': [NIV, 'per-account import repaired in Phase 0 (no retyping, role-aware matching); developer-tested only'],
  'AUD-B11': [NIV, 'personal allowance now held while obligations are unknown (Phase 0); developer-tested only'], 'P1-05': [NIV, 'stale data now withholds safe to spend after 21 days (Phase 0); developer-tested only'], 'DNA2-F09': [NIV, 'freshness banner added in Phase 0; developer-tested only'],
  'RULE-03': [NIV, '"verified" was set on missing values on two paths (fixed in Phase 0); developer-tested only'], 'AUD-A05': [NIV, 'same as RULE-03'], 'P2-04': [NIV, 'same as RULE-03'],
  'COACH-B01': [NIV, 'the coach repeated wrong facts from the broken profile; it now withholds advice when records contradict themselves'], 'FRE-T09': [NIV, 'the quarantine missed a retyped account (VLT-024, fixed in Phase 0)'], 'FRE-18': [NIV, 'evidence gating now reads the integrity checks; developer-tested only'],
};
module.exports = { rows, OVERRIDES };
