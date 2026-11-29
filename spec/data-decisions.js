'use strict';
// Owner decisions of 2026-11-29 and the release-scope reclassification. Status meanings:
//   DONE                       completed and verified (automated tests and browser runs in this repository)
//   EXCLUDED                   intentionally excluded from the current release by an owner decision - not missing work
//   NEEDS OWNER                owner approval or decision required
//   NEEDS INFRA                external infrastructure required
//   NOT INDEPENDENTLY VERIFIED implemented, but the verification the requirement calls for needs real-world data or a person
const { R } = require('./data-core');
const OWN = 'Owner decisions'; const d = '2026-11-29';
const rows = [
  R('DEC-09', OWN, d, 'Notifications: in-app only for the current release', 'In-app reminders only. No SMS, email or external push notifications. The Financial Life Calendar, upcoming obligations, financial alerts, payday reminders and personalized in-app notifications stay. External notification requirements are out of scope for this release, not incomplete.', 'P4-04, P4-06', '', 'all', 'DONE', '-', 'In effect: in-app reminders and Life Calendar built (P4-04, P4-06); outside channels refused with an explanation'),
  R('DEC-10', OWN, d, 'No bank connectivity for the current release', 'No bank account connectivity; no Plaid, MX, Finicity or other aggregators. Upload-first, privacy-first: statements, screenshots, PDFs, CSV files, manual entries and automatic profile population. Never move money or initiate transactions.', 'RULE-01', '', 'all', 'DONE', '-', 'In effect: no code path contacts a bank or aggregator (RULE-01); upload and manual paths built'),
  R('DEC-11', OWN, d, 'External AI stays off until the owner reviews the AI Coach findings and explicitly authorizes it', 'Do not enable external AI. The deterministic coach stays the only coach.', 'P5-01, P5-05', '', 'all', 'DONE', '-', 'In effect: AI_ENABLED = false (src/server.js); findings in phase5/AI-COACH-REVIEW.md'),
  R('REFRESH-01', OWN, d, 'Users can easily refresh their financial information', 'Upload the latest statement, screenshot, PDF or CSV; type today\'s balance; add cash spending by hand; let readers fill the profile from documents; review conflicts when a document disagrees.', 'Add a month, quick balance, manual cash, readers, conflicts', 'P1-10, P1-11, P2-08', 'all', 'DONE', 'One place to add a new month; quick balance per account; freshness shown', 'Add a month (P1-10); quick balance and manual cash (P1-04/05); readers (P2-08); conflicts (P1-11); data freshness gate'),
];
const EX = 'EXCLUDED', O = 'NEEDS OWNER', I = 'NEEDS INFRA', U = 'NOT INDEPENDENTLY VERIFIED', D = 'DONE';
// explicit statuses (applied before status derivation; rows that refer to these follow them)
const OVERRIDES = {
  'P4-07': [EX, 'Excluded from the current release by DEC-09 (in-app reminders only). In-app reminders and the Life Calendar replace it (P4-04, P4-06)'],
  'FLI-7.05': [EX, 'Text replies need SMS, excluded by DEC-09'], 'FLI-7.06': [EX, 'SMS/email/push infrastructure excluded by DEC-09'], 'FLI-13.16': [EX, 'Outside reminder delivery excluded by DEC-09'],
  'FLI-13.17': [D, 'The app states outside reminders are unavailable and refuses to turn them on; in-app reminders and calendar export work (phase4.test P4-06 API; browser p4-ui)'],
  'GD-OTHER-04': [EX, 'Email reminders excluded (DEC-09); no mobile app or hosted server in this release (DEC-02), so no server MFA'],
  'GD-CARD-4.1': [EX, 'Reading bank or credit-site pages is bank connectivity, excluded by DEC-10; upload and screenshot import used instead'],
  'DEC-08': [O, 'Legal framing of instructions vs reasoning to decide before public launch'],
  'P5-05': [O, 'Controls built and tested with a local stub (phase5.test P5-05); enabling a live provider needs the owner\'s explicit authorization (DEC-11) and an API key; never tested against a real model'],
  'FLI-10.04': [O, 'Same as P5-05: built, off pending owner authorization'], 'AUD-C20': [O, 'Token, latency and cost logging only matter once AI is on (owner decision DEC-11)'],
  'P6-06': [O, 'Pilot gates and validation are the owner\'s business decision'], 'GD-OTHER-01': [O, 'Validation spending and kill criteria: owner decision'], 'GD-OTHER-03': [O, 'Compliance counsel review before public launch: owner decision'],
  'P6-12': [O, 'Freemium tier: owner decision'], 'GD-OTHER-02': [O, 'Freemium tier: owner decision'],
  'GD-ACC-12': [I, 'Live research of savings offers needs a network research service; sourced, dated suggestions work offline (RULE-18)'],
  'P6-09': [U, 'Parsers and readers built and tested on synthetic layouts; the owner\'s own statements reconcile in the private test (git-ignored); other banks\' layouts not yet tested with consent'],
  'OC-08': [U, 'See P6-09'], 'AUD-D01': [U, 'See P6-09'],
  'P6-10': [U, 'Automated checks report 0 findings on every screen; no person-run keyboard and screen-reader session yet'], 'OC-10': [U, 'See P6-10'], 'AUD-S08': [U, 'See P6-10'],
  'P6-11': [D, 'Live version.json reported the released commit (78ac550, owner screenshot 2026-11-29); after the update fix (190a832) the owner confirmed the new build loads; cache names rotate per build; publish from main works (runs 38, 40)'],
  'OC-11': [D, 'See P6-11'], 'AUD-A01-live': [D, 'See P6-11'], 'DEF-20': [D, 'main now matches the released branch and publishes (see P6-11)'], 'AUD-S09': [D, 'Reproducible build, version stamp, live deployment verified (P6-11)'],
  'P5-03': ['PARTIAL', 'Validation is built and blocks model text (phase5.test), but the AI Coach review (phase5/AI-COACH-REVIEW.md, F1) found that a failed check on the coach\'s own answer is only recorded: a multi-part question was answered with the wrong rent. Fix proposed, awaiting owner go-ahead'],
  'FLI-10.05': ['PARTIAL', 'Model text with unsupported figures is withheld and unknown topics are labelled, but the coach\'s own multi-part answers can still carry a misread number (review F1; see P5-03)'],
  'AUD-C17': ['PARTIAL', 'Single-topic questions in natural wording work; multi-part questions are misread (review F1) and a "that card" follow-up gets the all-debts date (F2). Fixes proposed, awaiting owner go-ahead'],
  'AUD-S02': [D, 'Browser edition: per-profile encryption, lockout after 5 failures, headers on the local server; the hosted server and its MFA are out of this release (DEC-02)'],
};
module.exports = { rows, OVERRIDES, STATUS_LABELS: { DONE: 'Completed and verified', EXCLUDED: 'Intentionally excluded from the current release', 'NEEDS OWNER': 'Owner approval required', 'NEEDS INFRA': 'External infrastructure required', 'NOT INDEPENDENTLY VERIFIED': 'Implemented but not independently verified', CONTAINED: 'Superseded by a later repair (resolved)', PARTIAL: 'Partial', 'NOT BUILT': 'Not built' } };
