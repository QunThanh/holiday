import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekdayIndex, toAbsMs, parseDate, todayDate, nextDate, dayColor, isValidTz, tzFromText, TIMEZONES } from '../js/dates.js';

const days = [
  { date: '2026-12-10', tz: 'Asia/Ho_Chi_Minh' },
  { date: '2026-12-11', tz: 'Asia/Shanghai' },
  { date: '2026-12-12', tz: 'Asia/Shanghai' },
];

test('weekdayIndex returns 0..6 with Sunday as 0', () => {
  assert.equal(weekdayIndex('2026-12-10'), 4);
  assert.equal(weekdayIndex('2026-12-13'), 0);
});

test('toAbsMs converts local wall time to UTC epoch by timezone', () => {
  assert.equal(toAbsMs('2026-12-11', '16:45', 'Asia/Shanghai'), Date.UTC(2026, 11, 11, 8, 45));
  assert.equal(toAbsMs('2026-12-10', '16:05', 'Asia/Ho_Chi_Minh'), Date.UTC(2026, 11, 10, 9, 5));
});

test('parseDate falls back to 1970-01-01 on bad input', () => {
  assert.deepEqual(parseDate('bad'), { y: 1970, m: 1, d: 1 });
});

test('todayDate finds the trip day containing now', () => {
  assert.equal(todayDate(days, Date.UTC(2026, 11, 11, 2, 0)), '2026-12-11');
  assert.equal(todayDate(days, Date.UTC(2026, 0, 1)), null);
});

test('nextDate and dayColor', () => {
  assert.equal(nextDate('2026-12-31'), '2027-01-01');
  assert.equal(dayColor(7), '#7A8594');
});

test('toAbsMs follows daylight saving time', () => {
  assert.equal(toAbsMs('2026-07-01', '12:00', 'Europe/Paris'), Date.UTC(2026, 6, 1, 10));
  assert.equal(toAbsMs('2026-12-01', '12:00', 'Europe/Paris'), Date.UTC(2026, 11, 1, 11));
  // Clocks go from +1 to +2 at 02:00 on 29 March 2026
  assert.equal(toAbsMs('2026-03-29', '01:30', 'Europe/Paris'), Date.UTC(2026, 2, 29, 0, 30));
  assert.equal(toAbsMs('2026-03-29', '03:30', 'Europe/Paris'), Date.UTC(2026, 2, 29, 1, 30));
});

test('toAbsMs treats an unknown timezone as GMT+8', () => {
  assert.equal(toAbsMs('2026-12-11', '08:00', 'Mars/Base'), Date.UTC(2026, 11, 11, 0));
});

test('isValidTz accepts real zones only', () => {
  assert.equal(isValidTz('Asia/Tokyo'), true);
  assert.equal(isValidTz('Mars/Base'), false);
  assert.equal(isValidTz(''), false);
  assert.equal(isValidTz(undefined), false);
  TIMEZONES.forEach((z) => assert.ok(isValidTz(z.tz), z.tz));
});

test('tzFromText reads a country or city, the earliest one wins', () => {
  assert.equal(tzFromText('Vietnam -> Shanghai'), 'Asia/Ho_Chi_Minh');
  assert.equal(tzFromText('Shanghai → Vietnam'), 'Asia/Shanghai');
  assert.equal(tzFromText('Đà Lạt'), 'Asia/Ho_Chi_Minh');
  assert.equal(tzFromText('Nhật Bản'), 'Asia/Tokyo');
  assert.equal(tzFromText('Atlantis'), null);
  assert.equal(tzFromText(null), null);
  // Whole words only: "Huế" must not be found inside another word
  assert.equal(tzFromText('Huesca'), null);
});

test('tzFromText is not fooled by Vietnamese words that look alike without accents', () => {
  assert.equal(tzFromText('Chủ nhật'), null);
  assert.equal(tzFromText('Ngày nhất'), null);
  assert.equal(tzFromText('Sinh nhật Thanh'), null);
  assert.equal(tzFromText('ăn đồ nướng'), null);
  assert.equal(tzFromText('con mình đi học'), null);
  assert.equal(tzFromText('Chủ nhật, Thượng Hải'), 'Asia/Shanghai');
  assert.equal(tzFromText('Ấn Độ'), 'Asia/Kolkata');
  assert.equal(tzFromText('an do'), 'Asia/Kolkata');
  assert.equal(tzFromText('Huế'.normalize('NFD')), 'Asia/Ho_Chi_Minh');
});
