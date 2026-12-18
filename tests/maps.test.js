import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapLink } from '../js/maps.js';
import { tripAuthors, authorSlot } from '../js/authors.js';

const g = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);

test('outside China the button opens Google Maps with name and address', () => {
  const day = { date: '2027-01-01', tz: 'Asia/Tokyo' };
  assert.deepEqual(mapLink({ name: { vi: 'Chùa Sensoji' }, address: '2-3-1 Asakusa' }, { day }), { url: g('Chùa Sensoji, 2-3-1 Asakusa'), label: 'Maps' });
  assert.equal(mapLink({ amapQuery: 'Sensoji', name: { vi: 'Chùa' } }, { day }).url, g('Sensoji'));
  assert.equal(mapLink({ name: { zh: '浅草寺' } }, { day }).url, g('浅草寺'));
  assert.equal(mapLink({ address: '2-3-1 Asakusa' }, { day }).url, g('2-3-1 Asakusa'));
  assert.equal(mapLink(null, { day }).url, g(''));
});

test('in China, or when the day is unknown, the button opens Amap', () => {
  const link = mapLink({ name: { zh: '外滩' } }, { day: { tz: 'Asia/Shanghai', label: 'Thượng Hải' }, android: false });
  assert.equal(link.label, 'Amap');
  assert.ok(link.url.startsWith('https://uri.amap.com/'));
  assert.equal(mapLink({ name: { zh: '外滩' } }).label, 'Amap');
});

test('tripAuthors lists each person once, sorted, without blanks', () => {
  const authors = tripAuthors([{ addedBy: 'Thanh' }, { addedBy: '' }, { addedBy: 'Nhi-Thúy' }, { addedBy: 'Thanh' }, null]);
  assert.deepEqual(authors, ['Nhi-Thúy', 'Thanh']);
  assert.equal(authorSlot('Thanh', authors), 1);
  assert.equal(authorSlot('Ai đó', authors), 2);
  assert.deepEqual(tripAuthors(undefined), []);
});
