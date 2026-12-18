import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCard, normalizeDay, mergeDays, buildCardData, isFirebaseConfigured, CATEGORIES } from '../js/model.js';

test('normalizeCard fills defaults for an empty document', () => {
  assert.deepEqual(normalizeCard({}, 'x'), {
    id: 'x', date: '', order: 0, timeStart: null, timeEnd: null, category: 'other',
    title: { vi: '', en: '', zh: '' }, places: [], note: '', links: [], codes: [],
    addedBy: 'Nhi-Thúy', importKey: '', warnings: [],
  });
});

test('codes to copy come from an array or "label: value" lines, blanks and duplicates dropped', () => {
  const fromArray = normalizeCard({ codes: [{ label: ' Mã đặt chỗ ', value: ' ABC123 ' }, { value: '' }, { label: 'x', value: 'ABC123' }, null] }, 'x').codes;
  assert.deepEqual(fromArray, [{ label: 'Mã đặt chỗ', value: 'ABC123' }]);
  const fromText = buildCardData({ title: { vi: 'A' }, codes: 'Mã đặt chỗ: ABC123\n\nG238\nGhế:  04车01F号 \nTrống:' }).data.codes;
  assert.deepEqual(fromText, [
    { label: 'Mã đặt chỗ', value: 'ABC123' },
    { label: '', value: 'G238' },
    { label: 'Ghế', value: '04车01F号' },
  ]);
  assert.deepEqual(normalizeCard({ codes: 'oops' }, 'y').codes, [{ label: '', value: 'oops' }]);
  assert.deepEqual(normalizeCard({ codes: 42 }, 'z').codes, [{ label: '', value: '42' }]);
});

test('normalizeCard keeps the author and import key', () => {
  const card = normalizeCard({ addedBy: ' Thanh ', importKey: 'k1' }, 'x');
  assert.equal(card.addedBy, 'Thanh');
  assert.equal(card.importKey, 'k1');
  // A card saved before the field existed belongs to the first list; a blank author is really blank
  assert.equal(normalizeCard({}, 'y').addedBy, 'Nhi-Thúy');
  assert.equal(normalizeCard({ addedBy: '   ' }, 'y').addedBy, '');
});

test('normalizePlace reads the distance to the hotel', () => {
  const places = normalizeCard({ places: [
    { name: { vi: 'A' }, distanceKm: 1.26, distanceFrom: 'KS Thượng Hải' },
    { name: { vi: 'B' }, distanceKm: '2,5' },
    { name: { vi: 'C' }, distanceKm: -1 },
    { name: { vi: 'D' }, distanceKm: 'xa' },
    { name: { vi: 'E' } },
  ] }, 'x').places;
  assert.deepEqual(places.map((p) => p.distanceKm), [1.3, 2.5, null, null, null]);
  assert.equal(places[0].distanceFrom, 'KS Thượng Hải');
  assert.equal(places[4].distanceFrom, '');
});

test('normalizeCard coerces wrong types and drops unsafe links', () => {
  const card = normalizeCard({
    order: '5', timeStart: '9h', places: 'oops',
    links: [{ url: 'javascript:alert(1)' }, { label: 'T', url: 'https://a.b' }],
  }, 'y');
  assert.equal(card.order, 5);
  assert.equal(card.timeStart, null);
  assert.deepEqual(card.places, []);
  assert.deepEqual(card.links, [{ label: 'T', url: 'https://a.b' }]);
});

test('normalizeCard handles null input and unknown category', () => {
  const card = normalizeCard(null, 'z');
  assert.equal(card.id, 'z');
  assert.equal(normalizeCard({ category: 'spa' }, 'q').category, 'other');
});

test('normalizeDay defaults timezone and uses the id as date', () => {
  assert.deepEqual(normalizeDay({ label: 'A' }, '2026-12-11'), { date: '2026-12-11', label: 'A', alt: '', tz: 'Asia/Shanghai' });
  assert.equal(normalizeDay({ tz: 'Mars/Base' }, '2026-12-11').tz, 'Asia/Shanghai');
  assert.equal(normalizeDay({ tz: 'Asia/Tokyo' }, '2027-01-01').tz, 'Asia/Tokyo');
});

test('mergeDays adds days that only appear on cards, sorted by date', () => {
  const days = mergeDays([{ date: '2026-12-11', label: 'A', alt: '', tz: 'Asia/Shanghai' }], [{ date: '2026-12-16' }, { date: '' }]);
  assert.equal(days.length, 2);
  assert.equal(days[1].date, '2026-12-16');
  assert.equal(days[1].label, '');
  const jp = mergeDays([{ date: '2027-01-01', label: '', alt: '', tz: 'Asia/Tokyo' }], [{ date: '2027-01-02' }]);
  assert.equal(jp[1].tz, 'Asia/Tokyo');
});

test('buildCardData keeps the author and place distances', () => {
  const res = buildCardData({
    title: { vi: 'Ăn' }, addedBy: 'Thanh',
    places: [{ name: { vi: 'Quán' }, distanceKm: ' 0.8 ', distanceFrom: ' KS Hàng Châu ' }],
  });
  assert.equal(res.data.addedBy, 'Thanh');
  assert.equal(res.data.places[0].distanceKm, 0.8);
  assert.equal(res.data.places[0].distanceFrom, 'KS Hàng Châu');
});

test('warnings come from an array or one line each, without blanks or duplicates', () => {
  assert.deepEqual(normalizeCard({ warnings: [' a ', '', 'a', 5, 'b'] }, 'x').warnings, ['a', 'b']);
  assert.deepEqual(buildCardData({ title: { vi: 'A' }, warnings: 'x\n\n y \n' }).data.warnings, ['x', 'y']);
  assert.deepEqual(normalizeCard({ warnings: null }, 'x').warnings, []);
});

test('buildCardData requires a Vietnamese title', () => {
  assert.deepEqual(buildCardData({ title: { vi: '  ' } }), { ok: false, error: 'Cần nhập tên tiếng Việt.' });
});

test('buildCardData trims and drops empty places, links and times', () => {
  const res = buildCardData({
    date: '2026-12-11', timeStart: '', timeEnd: ' 08:00 ', category: 'food',
    title: { vi: ' Ăn sáng ', en: '', zh: '' },
    places: [
      { name: { vi: '', en: '', zh: '' }, address: '', addressZh: '', amapQuery: 'x' },
      { name: { vi: ' Quán ', en: '', zh: '' }, address: '', addressZh: '', amapQuery: '' },
    ],
    note: ' n ',
    links: [{ label: 'a', url: '' }, { label: ' b ', url: ' https://x.y ' }],
  });
  assert.equal(res.ok, true);
  assert.equal(res.data.timeStart, null);
  assert.equal(res.data.timeEnd, '08:00');
  assert.equal(res.data.title.vi, 'Ăn sáng');
  assert.equal(res.data.places.length, 1);
  assert.equal(res.data.addedBy, '');
  assert.equal(res.data.places[0].name.vi, 'Quán');
  assert.deepEqual(res.data.links, [{ label: 'b', url: 'https://x.y' }]);
  assert.equal(res.data.note, 'n');
});

test('isFirebaseConfigured rejects placeholders and missing config', () => {
  assert.equal(isFirebaseConfigured({ apiKey: 'YOUR_API_KEY', projectId: 'YOUR_PROJECT_ID' }), false);
  assert.equal(isFirebaseConfigured(undefined), false);
  assert.equal(isFirebaseConfigured({ apiKey: 'AIza123', projectId: 'trip-1' }), true);
});

test('CATEGORIES is re-exported', () => {
  assert.equal(CATEGORIES.food, 'Ăn uống');
});

test('isProvisionalEmpty flags an empty snapshot that only came from the local cache', async () => {
  const { isProvisionalEmpty } = await import('../js/model.js');
  assert.equal(isProvisionalEmpty({ days: [], cards: [], fromCache: true }), true);
  assert.equal(isProvisionalEmpty({ days: [], cards: [], fromCache: false }), false);
  assert.equal(isProvisionalEmpty({ days: [{ date: '2026-12-11' }], cards: [], fromCache: true }), false);
  assert.equal(isProvisionalEmpty(undefined), false);
});

test('normalizeDay also accepts the spec field name `timezone`', async () => {
  const { normalizeDay: nd } = await import('../js/model.js');
  assert.equal(nd({ timezone: 'Asia/Ho_Chi_Minh' }, '2026-12-10').tz, 'Asia/Ho_Chi_Minh');
  assert.equal(nd({ tz: 'Asia/Shanghai', timezone: 'Asia/Ho_Chi_Minh' }, '2026-12-10').tz, 'Asia/Shanghai');
});

test('placeOrphanCards shows cards without a valid date under the first day', async () => {
  const { placeOrphanCards } = await import('../js/model.js');
  const days = [{ date: '2026-12-10' }, { date: '2026-12-11' }];
  const out = placeOrphanCards([{ id: 'a', date: '' }, { id: 'b', date: '2026-12-11' }], days);
  assert.equal(out[0].date, '2026-12-10');
  assert.equal(out[0].orphan, true);
  assert.equal(out[1].date, '2026-12-11');
  assert.equal(out[1].orphan, undefined);
  assert.deepEqual(placeOrphanCards([{ id: 'a', date: '' }], []), [{ id: 'a', date: '' }]);
});

test('dateFromHash survives malformed escapes', async () => {
  const { dateFromHash } = await import('../js/model.js');
  assert.equal(dateFromHash('#2026-12-12'), '2026-12-12');
  assert.equal(dateFromHash('#%'), '');
  assert.equal(dateFromHash(''), '');
});

test('saveMode detects a card deleted while its form was open', async () => {
  const { saveMode } = await import('../js/model.js');
  assert.equal(saveMode(null, undefined), 'add');
  assert.equal(saveMode('a', { id: 'a' }), 'update');
  assert.equal(saveMode('a', undefined), 'gone');
});

test('canEdit is off while the page has no real data', async () => {
  const { canEdit } = await import('../js/model.js');
  assert.equal(canEdit({ editing: true, disconnected: false }), true);
  assert.equal(canEdit({ editing: true, disconnected: true }), false);
  assert.equal(canEdit({ editing: false, disconnected: false }), false);
  assert.equal(canEdit(undefined), false);
});
