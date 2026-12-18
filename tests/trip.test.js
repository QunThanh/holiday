import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripTitle, tripRange, toBackup, fromBackup, backupFileName, isCovered } from '../js/trip.js';
import { normalizeCard, normalizeDay } from '../js/model.js';

const d = (...dates) => dates.map((date) => ({ date }));

test('tripTitle uses the name, else the places of the days', () => {
  assert.equal(tripTitle('Đi Nhật', [{ label: 'Tokyo' }]), 'Đi Nhật');
  assert.equal(tripTitle('', [{ label: 'Việt Nam → Thượng Hải' }, { label: 'Thượng Hải → Ô Trấn' }]), 'Việt Nam, Thượng Hải, Ô Trấn');
  assert.equal(tripTitle('', []), 'Lịch trình');
  assert.equal(tripTitle(undefined, undefined), 'Lịch trình');
});

test('tripRange shortens the shared month and year', () => {
  assert.equal(tripRange(d('2026-12-10', '2026-12-16')), '10 – 16/12/2026');
  assert.equal(tripRange(d('2026-11-28', '2026-12-02')), '28/11 – 2/12/2026');
  assert.equal(tripRange(d('2026-12-28', '2027-01-02')), '28/12/2026 – 2/1/2027');
  assert.equal(tripRange(d('2026-12-10')), '10/12/2026');
  assert.equal(tripRange([]), '');
});

const { id, ...card } = normalizeCard({
  date: '2026-12-11', order: 1500, timeStart: '08:00', title: { vi: 'Ăn', zh: '吃' }, note: 'n', addedBy: '', importKey: 'k',
  places: [{ name: { vi: 'A' }, distanceKm: 1.2, distanceFrom: 'KS' }], codes: [{ label: 'Mã', value: 'X' }], warnings: ['!'], links: [{ label: 'l', url: 'https://a.b' }],
}, 'x');
const trip = { name: 'Đi chơi', days: [normalizeDay({ label: 'A', tz: 'Asia/Tokyo' }, '2026-12-11')], cards: [card] };

test('a backup brings back the whole trip', () => {
  assert.deepEqual(fromBackup(toBackup(trip)), trip);
  assert.deepEqual(fromBackup(toBackup({ ...trip, cards: [{ ...card, id: 'doc1' }] })), trip);
});

test('a foreign or broken file is refused', () => {
  assert.throws(() => fromBackup('{"a":1}'), /backup/);
  assert.throws(() => fromBackup('không phải json'), /backup/);
  assert.throws(() => fromBackup('null'), /backup/);
  assert.throws(() => fromBackup(toBackup({ name: 'x', days: [], cards: [] })), /trống/);
});

test('backupFileName carries the first day', () => {
  assert.equal(backupFileName(trip), 'trip-2026-12-11.json');
  assert.equal(backupFileName({ days: [] }), 'trip.json');
});

test('isCovered: leftovers of a half-deleted trip need no second backup, anything new does', () => {
  const other = { ...card, title: { vi: 'Khác', en: '', zh: '' } };
  const full = { ...trip, cards: [card, other] };
  assert.equal(isCovered({ ...full, cards: [other] }, full), true);
  assert.equal(isCovered({ name: '', days: [], cards: [] }, full), true);
  assert.equal(isCovered({ ...full, cards: [{ ...card, note: 'sửa sau' }] }, full), false);
  assert.equal(isCovered({ ...full, days: [{ ...trip.days[0], label: 'B' }] }, full), false);
  assert.equal(isCovered(full, null), false);
});
