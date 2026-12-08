import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekdayIndex, toAbsMs, parseDate, todayDate, nextDate, dayColor } from '../js/dates.js';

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
