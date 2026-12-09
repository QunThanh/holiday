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
  const dates = new Set([...seed.days, ...additions.days].map((d) => d.date));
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

// Every distance names the exact hotel it was measured from (Amap, 2026-12-09)
const HOTEL_LABELS = ['KS Home Inn 四川北路 (Thượng Hải)', 'KS Wuzhen Guest House (Ô Trấn)', 'KS Home Inn 延安路 (Hàng Châu)'];

/** Every place in additions: Thanh's cards and the targets of the edits on the first list. */
function allAdditionPlaces() {
  const fromEdits = additions.edits.flatMap((e) => e.set?.places?.to ?? []);
  return [...additions.cards.flatMap((c) => c.places), ...fromEdits];
}

test('additions.json: places near a hotel are within 3 km, except stations and airports', () => {
  additions.cards.forEach((c) => c.places.forEach((p) => {
    if (p.distanceKm === null || c.category === 'transport') return;
    assert.ok(p.distanceKm >= 0 && p.distanceKm <= 3, `${p.name.vi}: ${p.distanceKm} km`);
  }));
});

test('additions.json: every distance names the hotel it was measured from', () => {
  allAdditionPlaces().forEach((p) => {
    if (p.distanceKm === null || p.distanceKm === undefined) return;
    assert.ok(HOTEL_LABELS.includes(p.distanceFrom), `${p.name.vi}: "${p.distanceFrom}"`);
  });
});

test('additions.json: no order collides with the first list on the same day', () => {
  const taken = new Set(seed.cards.map((c) => `${c.date}:${c.order}`));
  additions.cards.forEach((c) => assert.ok(!taken.has(`${c.date}:${c.order}`), `${c.date}:${c.order}`));
});

const EDITED = ['Ra sân bay', 'Khởi hành bay', 'Tới sân bay Thượng Hải', 'Tàu cao tốc về Thượng Hải'];

test('pendingImports adds every new card and day, warns on the first list and applies the ticket edits', () => {
  const before = seedCards();
  const { adds, patches, days, total } = pendingImports(additions, before, seed.days);
  assert.equal(adds.length, additions.cards.length);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-16']);
  // Problems spotted, ticket edits, and Amap addresses and distances for the first list
  assert.equal(patches.length, 28);
  assert.equal(total, adds.length + 28 + 1);
  patches.forEach(({ id, patch }) => {
    const card = before.find((c) => c.id === id);
    assert.equal(card.addedBy, 'Nhi-Thúy');
    // Only the cards corrected from the tickets change other content; the rest get places (Amap) and warnings
    if (EDITED.includes(card.title.vi)) return;
    Object.keys(patch).forEach((k) => assert.ok(['places', 'warnings'].includes(k), `${card.title.vi}: ${k}`));
  });
  const train = patches.find((p) => before.find((c) => c.id === p.id).title.vi === 'Tàu cao tốc về Thượng Hải').patch;
  assert.equal(train.timeStart, '17:37');
  assert.equal(train.timeEnd, null);
  assert.equal(train.title.vi, 'Tàu cao tốc G238 về Thượng Hải');
  assert.equal(train.warnings.length, 1);
  const checkin = patches.find((p) => before.find((c) => c.id === p.id).title.vi === 'Ra sân bay').patch;
  assert.equal(checkin.title.vi, 'Check-in sân bay');
  assert.deepEqual(checkin.codes, [{ label: 'Mã đặt chỗ', value: '3NZTN3' }]);
  const sh = patches.filter((p) => before.find((c) => c.id === p.id).places[0]?.amapQuery === HOTEL_SH);
  assert.equal(sh.length, 3);
  assert.match(sh[0].patch.warnings[0], /Hongkou/);
});

test('pendingImports finds nothing left once everything is applied, and seed content outside places is untouched', () => {
  const applied = applyImports(seed, additions);
  const merged = applied.cards.map((c, i) => normalizeCard(c, 'm' + i));
  assert.equal(merged.length, seed.cards.length + additions.cards.length);
  assert.equal(pendingImports(additions, merged, applied.days).total, 0);
  assert.equal(applied.days.at(-1).label, 'Thượng Hải → Việt Nam');
  seedCards().forEach((c, i) => {
    if (EDITED.includes(c.title.vi)) return;
    const { id: a, warnings: wa, places: pa, ...before } = c;
    const { id: b, warnings: wb, places: pb, ...after } = merged[i];
    assert.deepEqual(after, before);
  });
});

test('no warning still says a place was not checked on Amap', () => {
  const all = [...additions.patches.flatMap((p) => p.warnings), ...additions.cards.flatMap((c) => c.warnings ?? [])];
  all.forEach((w) => assert.doesNotMatch(w, /chưa đối chiếu (với tên trên )?Amap/, w));
});

test('a card that already took the old places or warnings gets the Amap version too', () => {
  // Simulate Firestore after the earlier import: the old additions.json fully applied
  const old = read('./fixtures/additions-before-amap.json');
  const applied = applyImports(seed, old);
  const cards = applied.cards.map((c, i) => normalizeCard(c, 'o' + i));
  const { patches } = pendingImports(additions, cards, applied.days);
  const after = cards.map((c) => ({ ...c, ...(patches.find((p) => p.id === c.id)?.patch ?? {}) }));
  const fresh = applyImports(seed, additions).cards.map((c, i) => normalizeCard(c, 'o' + i));
  // Seed cards keep their position; added cards are compared by import key (new ones may sit in between)
  const keyOf = (c, i) => c.importKey || 'seed' + i;
  const freshByKey = new Map(fresh.map((c, i) => [keyOf(c, i), c]));
  after.forEach((c, i) => {
    const want = freshByKey.get(keyOf(c, i));
    assert.ok(want, c.title.vi);
    assert.deepEqual(c.title, want.title, c.title.vi);
    assert.deepEqual(c.note, want.note, c.title.vi);
    assert.deepEqual(c.places, want.places, c.title.vi);
    assert.deepEqual(c.warnings, want.warnings, c.title.vi);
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
  assert.deepEqual(pendingImports(null, null), { adds: [], patches: [], days: [], total: 0 });
  assert.equal(applyImports(null, null).cards.length, 0);
});

test('an edit applies only while the field still holds the old value', () => {
  const edits = [{ match: { titleVi: 'Tàu', date: '2026-12-15' }, set: {
    timeStart: { from: '18:00', to: '17:37' },
    note: { from: 'cũ', to: 'mới' },
    order: { from: 0, to: 5 },
    places: { from: [], to: [{ name: { vi: 'Ga' }, amapQuery: '杭州东站' }] },
  } }];
  const card = normalizeCard({ date: '2026-12-15', title: { vi: 'Tàu' }, timeStart: '18:00', note: 'sửa tay' }, 'a');
  const { patches } = pendingImports({ edits }, [card]);
  // note was changed by hand and order is not editable: both stay
  assert.deepEqual(Object.keys(patches[0].patch).sort(), ['places', 'timeStart']);
  assert.equal(patches[0].patch.places[0].distanceKm, null);

  const done = normalizeCard({ ...card, ...patches[0].patch }, 'a');
  assert.equal(pendingImports({ edits }, [done]).total, 0);
  const otherDay = normalizeCard({ ...card, date: '2026-12-14' }, 'b');
  assert.equal(pendingImports({ edits }, [otherDay]).total, 0);
});

test('a day from additions counts as missing only when the trip has no named day on that date', () => {
  const additionsDays = { days: [{ date: '2026-12-16', label: 'Về', tz: 'Asia/Shanghai' }] };
  assert.equal(pendingImports(additionsDays, [], [{ date: '2026-12-16', label: '' }]).days.length, 1);
  assert.equal(pendingImports(additionsDays, [], [{ date: '2026-12-16', label: 'Đã có' }]).days.length, 0);
  assert.equal(pendingImports({ days: [{ date: 'x' }] }, [], []).days.length, 0);
});
