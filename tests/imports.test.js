import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pendingImports, applyImports } from '../js/imports.js';
import { normalizeCard } from '../js/model.js';

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const seed = read('../data/seed.json');
const additions = read('../data/additions.json');
const seedCards = () => seed.cards.map((c, i) => normalizeCard(c, 'c' + i));

const HOTEL_SH = '如家上海外滩外白渡桥四川北路店';

test('additions.json: every card is Thanh’s, on a trip day, with a unique import key', () => {
  const dates = new Set(seed.days.map((d) => d.date));
  const keys = new Set();
  additions.cards.forEach((c) => {
    assert.equal(c.addedBy, 'Thanh');
    assert.ok(dates.has(c.date), `unknown date ${c.date}`);
    assert.ok(c.title?.vi, 'missing title.vi');
    assert.ok(c.importKey && !keys.has(c.importKey), `duplicate key ${c.importKey}`);
    keys.add(c.importKey);
    (c.places ?? []).forEach((p) => assert.ok(p.amapQuery || p.name?.zh, `place without amap keyword in ${c.title.vi}`));
  });
});

test('additions.json: places near a hotel are within 3 km', () => {
  additions.cards.flatMap((c) => c.places).forEach((p) => {
    if (p.distanceKm === null) return;
    assert.ok(p.distanceKm >= 0 && p.distanceKm <= 3, `${p.name.vi}: ${p.distanceKm} km`);
    assert.match(p.distanceFrom, /^KS /);
  });
});

test('additions.json: no order collides with the first list on the same day', () => {
  const taken = new Set(seed.cards.map((c) => `${c.date}:${c.order}`));
  additions.cards.forEach((c) => assert.ok(!taken.has(`${c.date}:${c.order}`), `${c.date}:${c.order}`));
});

test('pendingImports adds every new card and only warns on the first list', () => {
  const before = seedCards();
  const { adds, patches, total } = pendingImports(additions, before);
  assert.equal(adds.length, additions.cards.length);
  // Problems spotted (hotel address, Wuzhen, Fengyu) plus addresses for places that had none
  assert.equal(patches.length, 14);
  assert.equal(total, adds.length + 14);
  patches.forEach(({ id, patch }) => {
    // A patch may only add warnings, never touch the content
    assert.deepEqual(Object.keys(patch), ['warnings']);
    assert.equal(before.find((c) => c.id === id).addedBy, 'Nhi-Thúy');
  });
  const sh = patches.filter((p) => before.find((c) => c.id === p.id).places[0]?.amapQuery === HOTEL_SH);
  assert.equal(sh.length, 3);
  assert.match(sh[0].patch.warnings[0], /Hongkou/);
});

test('pendingImports finds nothing left once everything is applied, and seed content is untouched', () => {
  const merged = applyImports(seed, additions).cards.map((c, i) => normalizeCard(c, 'm' + i));
  assert.equal(merged.length, seed.cards.length + additions.cards.length);
  assert.equal(pendingImports(additions, merged).total, 0);
  seedCards().forEach((c, i) => {
    const { id: a, warnings: wa, ...before } = c;
    const { id: b, warnings: wb, ...after } = merged[i];
    assert.deepEqual(after, before);
  });
});

test('address warnings for the first list name a source and say they were not checked on Amap', () => {
  additions.patches.filter((p) => /^Địa chỉ:/.test(p.warnings?.[0] ?? '')).forEach((p) => {
    assert.match(p.warnings[0], /nguồn .+chưa đối chiếu Amap/);
  });
});

test('pendingImports keeps warnings someone already has and adds only the missing ones', () => {
  const card = normalizeCard({ category: 'hotel', warnings: ['Riêng'], places: [{ name: { vi: 'Ô Trấn' }, amapQuery: '乌镇' }] }, 'w');
  const { patches } = pendingImports({ patches: additions.patches }, [card]);
  assert.equal(patches.length, 1);
  assert.equal(patches[0].patch.warnings[0], 'Riêng');
  assert.equal(patches[0].patch.warnings.length, 2);
});

test('warnings of an already imported card are added later too', () => {
  const src = additions.cards.find((c) => c.warnings.length);
  const imported = normalizeCard({ ...src, warnings: [] }, 'i');
  const { adds, patches } = pendingImports(additions, [imported]);
  assert.ok(!adds.some((c) => c.importKey === src.importKey));
  assert.deepEqual(patches.find((p) => p.id === 'i').patch.warnings, src.warnings);
});

test('pendingImports respects category and author filters and tolerates missing data', () => {
  const sight = normalizeCard({ category: 'sight', places: [{ name: { vi: 'Ô Trấn' }, amapQuery: '乌镇' }] }, 's');
  assert.equal(pendingImports({ patches: additions.patches }, [sight]).patches.length, 0);
  const thanhHotel = normalizeCard({ addedBy: 'Thanh', places: [{ name: { vi: 'KS' }, amapQuery: HOTEL_SH }] }, 't');
  assert.equal(pendingImports({ patches: additions.patches }, [thanhHotel]).patches.length, 0);
  assert.deepEqual(pendingImports(null, null), { adds: [], patches: [], total: 0 });
  assert.equal(applyImports(null, null).cards.length, 0);
});
