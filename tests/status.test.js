import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAbsMs } from '../js/dates.js';
import { computeStatuses } from '../js/status.js';

const SH = { date: '2026-12-11', tz: 'Asia/Shanghai' };
const sh = (date, hhmm) => toAbsMs(date, hhmm, 'Asia/Shanghai');
const c = (id, timeStart = null, timeEnd = null) => ({ id, timeStart, timeEnd });

test('now_until_next_timed_card', () => {
  const st = computeStatuses([c('a', '16:30'), c('b', '19:00', '19:30')], SH, sh('2026-12-11', '16:45'));
  assert.equal(st.get('a'), 'now');
  assert.equal(st.get('b'), 'upcoming');
});

test('explicit_end_passed', () => {
  const st = computeStatuses([c('a', '07:30', '08:00')], SH, sh('2026-12-11', '09:00'));
  assert.equal(st.get('a'), 'past');
});

test('default_one_hour', () => {
  const cards = [c('a', '21:00')];
  assert.equal(computeStatuses(cards, SH, sh('2026-12-11', '21:59')).get('a'), 'now');
  assert.equal(computeStatuses(cards, SH, sh('2026-12-11', '22:00')).get('a'), 'past');
});

test('overnight_end', () => {
  const st = computeStatuses([c('a', '23:00', '01:00')], SH, sh('2026-12-12', '00:30'));
  assert.equal(st.get('a'), 'now');
});

test('untimed_card', () => {
  const cards = [c('x', '14:00'), c('u'), c('y', '16:30')];
  assert.equal(computeStatuses(cards, SH, sh('2026-12-11', '15:00')).get('u'), 'upcoming');
  assert.equal(computeStatuses(cards, SH, sh('2026-12-11', '16:40')).get('u'), 'past');
});

test('vietnam_timezone', () => {
  const st = computeStatuses([c('a', '16:05')], { date: '2026-12-10', tz: 'Asia/Ho_Chi_Minh' }, Date.UTC(2026, 11, 10, 9, 30));
  assert.equal(st.get('a'), 'now');
});

test('missing input returns empty map', () => {
  assert.equal(computeStatuses(undefined, undefined, 0).size, 0);
});

test('untimed card dims once its day is over', () => {
  const cards = [c('x', '21:00'), c('late')];
  assert.equal(computeStatuses(cards, SH, sh('2026-12-11', '23:30')).get('late'), 'upcoming');
  assert.equal(computeStatuses(cards, SH, sh('2026-12-12', '00:00')).get('late'), 'past');
});
