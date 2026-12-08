import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amapUrl } from '../js/amap.js';

const base = 'https://uri.amap.com/search?keyword=';

test('amapUrl falls back to the Chinese name', () => {
  assert.equal(amapUrl({ amapQuery: '', name: { zh: '外滩' } }), 'https://uri.amap.com/search?keyword=%E5%A4%96%E6%BB%A9&src=trip-itinerary');
});

test('amapUrl keyword priority', () => {
  const p = { amapQuery: 'Q', name: { zh: 'Z', en: 'E', vi: 'V' }, address: 'A', addressZh: 'AZ' };
  assert.ok(amapUrl(p).startsWith(base + 'Q&'));
  assert.ok(amapUrl({ ...p, amapQuery: '' }).startsWith(base + 'Z&'));
  assert.ok(amapUrl({ ...p, amapQuery: '', name: { en: 'E', vi: 'V' } }).startsWith(base + 'AZ&'));
  assert.ok(amapUrl({ address: 'A', name: { en: 'E' } }).startsWith(base + 'A&'));
  assert.ok(amapUrl({ name: { en: 'E', vi: 'V' } }).startsWith(base + 'E&'));
  assert.ok(amapUrl({ name: { vi: 'V' } }).startsWith(base + 'V&'));
  assert.ok(amapUrl(undefined).startsWith(base + '&'));
});
