const assert = require('assert');
const d = require('../.test-build/domain/dates.js');
const s = require('../.test-build/domain/schedules.js');
const { mergeRecords } = require('../.test-build/sync/merge.js');
const h = require('../.test-build/sync/hlc.js');
let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log('ok -', name);
};

t('dates add/diff/age', () => {
  assert.equal(d.addDays('2027-01-30', 3), '2027-02-02');
  assert.equal(d.daysBetween('2027-01-01', '2027-03-01'), 59);
  assert.equal(d.relativeDue('2027-01-05', '2027-01-07'), '2 days overdue');
  assert.equal(d.formatAge('2026-11-01', '2026-12-07'), '5 wk');
  assert.equal(d.formatAge('2025-06-10', '2026-12-07'), '17 mo');
  assert.equal(d.formatAge('1990-12-08', '2026-12-07'), '35 yr');
  assert.equal(d.monthRange('2027-02').end, '2027-02-28');
  assert.equal(d.shiftMonth('2027-01', -1), '2026-12');
});

t('immunization: newborn given birth doses -> 6 weeks', () => {
  const r = s.nextImmunizationDue('2026-12-01', new Set(['BCG', 'OPV0']), '2026-12-01');
  assert.equal(r.due, '2027-01-12');
  assert.deepEqual(r.vaccines.map((v) => v.code), ['OPV1', 'PENTA1', 'PCV1', 'ROTA1']);
});

t('immunization: late child catches up no sooner than 4 weeks', () => {
  const given = new Set(['BCG', 'OPV0', 'OPV1', 'PENTA1', 'PCV1', 'ROTA1']);
  assert.equal(s.nextImmunizationDue('2026-07-20', given, '2026-12-07').due, '2027-01-04');
});

t('immunization: complete schedule -> null (YF ignored)', () => {
  const all = new Set(s.VACCINES.map((v) => v.code).filter((c) => c !== 'YF'));
  assert.equal(s.nextImmunizationDue('2024-01-01', all, '2026-12-07'), null);
});

t('ANC: next contact from LMP', () => {
  assert.equal(s.nextAncDue('2026-09-01', '2026-12-08'), d.addDays('2026-09-01', 140));
  assert.equal(s.nextAncDue('2026-01-01', '2026-12-07'), null);
  assert.equal(s.nextAncDue(null, '2026-12-07'), '2027-01-04');
  assert.equal(s.eddFromLmp('2026-09-01'), '2027-06-08');
});

t('TB: 2 weeks intensive, 4 weeks continuation', () => {
  assert.equal(s.nextTbDue('intensive', '2026-12-07'), '2026-12-21');
  assert.equal(s.nextTbDue('continuation', '2026-12-07'), '2027-01-04');
});

t('HLC is monotonic even if the clock goes backwards', () => {
  const a = h.nextHlc('dev1', 1000);
  const b = h.nextHlc('dev1', 500);
  assert.ok(b > a);
  h.observeHlc(h.nextHlc('dev2', 999999));
  assert.ok(h.nextHlc('dev1', 2000) > '000000000999999');
});

t('merge: different fields on two phones both survive, no conflicts', () => {
  const phoneA = { id: 'p', phone: '2', village: 'A', field_hlc: { phone: '05', village: '01' } };
  const server = { id: 'p', phone: '1', village: 'B', field_hlc: { phone: '01', village: '06' } };
  const { merged, conflicts } = mergeRecords(phoneA, server, ['phone', 'village'], { phone: '1' });
  assert.equal(merged.phone, '2');
  assert.equal(merged.village, 'B');
  assert.equal(conflicts.length, 0);
});

t('merge: plain update of a field nobody else touched is not a conflict', () => {
  const local = { id: 'p', phone: 'NEW', field_hlc: { phone: '09' } };
  const server = { id: 'p', phone: 'OLD', field_hlc: { phone: '01' } };
  assert.equal(mergeRecords(local, server, ['phone'], { phone: 'OLD' }).conflicts.length, 0);
});

t('merge: both phones changed the same field -> newer kept, other reported', () => {
  const local = { id: 'p', phone: 'A', field_hlc: { phone: '05' } };
  const server = { id: 'p', phone: 'B', field_hlc: { phone: '09' } };
  const { merged, conflicts } = mergeRecords(local, server, ['phone'], { phone: 'OLD' });
  assert.equal(merged.phone, 'B');
  assert.deepEqual(conflicts, [{ field: 'phone', kept: 'B', lost: 'A' }]);
  const r2 = mergeRecords({ ...local, field_hlc: { phone: '10' } }, server, ['phone'], { phone: 'OLD' });
  assert.equal(r2.merged.phone, 'A');
  assert.deepEqual(r2.conflicts, [{ field: 'phone', kept: 'A', lost: 'B' }]);
});

t('merge: pull (no base) never reports conflicts', () => {
  const local = { id: 'p', phone: 'A', field_hlc: { phone: '05' } };
  const server = { id: 'p', phone: 'B', field_hlc: { phone: '09' } };
  const r = mergeRecords(local, server, ['phone']);
  assert.equal(r.merged.phone, 'B');
  assert.equal(r.conflicts.length, 0);
});

