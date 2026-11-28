// run the phase-0 tests under a pinned clock (month boundary days) to make sure date math is not day-dependent
const REAL = Date; const FIXED = REAL.parse(process.env.AUDIT_NOW);
class FakeDate extends REAL { constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); } static now() { return FIXED; } }
global.Date = FakeDate; require((process.env.VAULT_REPO || '/home/user/TheVault') + '/test/phase0.test.js');
