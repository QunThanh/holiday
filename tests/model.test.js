import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCard, normalizeDay, mergeDays, buildCardData, isFirebaseConfigured, CATEGORIES } from '../js/model.js';

test('normalizeCard fills defaults for an empty document', () => {
  assert.deepEqual(normalizeCard({}, 'x'), {
    id: 'x', date: '', order: 0, timeStart: null, timeEnd: null, category: 'other',
    title: { vi: '', en: '', zh: '' }, places: [], note: '', links: [],
  });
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
});

test('mergeDays adds days that only appear on cards, sorted by date', () => {
  const days = mergeDays([{ date: '2026-12-11', label: 'A', alt: '', tz: 'Asia/Shanghai' }], [{ date: '2026-12-16' }, { date: '' }]);
  assert.equal(days.length, 2);
  assert.equal(days[1].date, '2026-12-16');
  assert.equal(days[1].label, '');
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

test('canEdit is off while sample data is shown', async () => {
  const { canEdit } = await import('../js/model.js');
  assert.equal(canEdit({ editing: true, showingSample: false }), true);
  assert.equal(canEdit({ editing: true, showingSample: true }), false);
  assert.equal(canEdit({ editing: false, showingSample: false }), false);
  assert.equal(canEdit(undefined), false);
});
