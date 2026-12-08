import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeCard } from '../js/model.js';

const seed = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
const days = seed?.days ?? [];
const cards = seed?.cards ?? [];

test('six trip days with the right timezones', () => {
  assert.deepEqual(days.map((d) => d.date), ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  assert.equal(days[0].tz, 'Asia/Ho_Chi_Minh');
  days.slice(1).forEach((d) => assert.equal(d.tz, 'Asia/Shanghai'));
});

test('28 cards spread over the days', () => {
  assert.equal(cards.length, 28);
  const per = {};
  cards.forEach((c) => { per[c.date.slice(-2)] = (per[c.date.slice(-2)] ?? 0) + 1; });
  assert.deepEqual(per, { 10: 2, 11: 10, 12: 11, 13: 3, 14: 1, 15: 1 });
});

test('every card is valid and ordered uniquely within its day', () => {
  const dates = new Set(days.map((d) => d.date));
  const orders = new Set();
  cards.forEach((c) => {
    assert.ok(dates.has(c.date), `unknown date ${c.date}`);
    assert.ok(c.title?.vi, 'missing title.vi');
    const key = `${c.date}:${c.order}`;
    assert.ok(!orders.has(key), `duplicate order ${key}`);
    orders.add(key);
    (c.places ?? []).forEach((p) => assert.ok(p.amapQuery || p.name?.zh, `place without amap keyword in ${c.title.vi}`));
  });
});

// Every field written in seed.json comes out of normalizeCard unchanged (normalizing may only add defaults)
const pick = (obj, like) => Object.fromEntries(Object.keys(like).map((k) => [k, obj?.[k]]));

test('seed survives normalizeCard unchanged', () => {
  cards.forEach((c) => {
    const { id, ...rest } = normalizeCard(c, 'x');
    assert.deepEqual(pick({ ...rest, places: rest.places.map((p, i) => pick(p, c.places[i])) }, c), c);
  });
});

test('every card of the first list is tagged Nhi-Thúy', () => {
  cards.forEach((c) => assert.equal(c.addedBy, 'Nhi-Thúy'));
});

test('no November dates remain', () => {
  assert.ok(!JSON.stringify(seed).includes('2026-11-'));
});
