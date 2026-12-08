import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amapUrl, amapWebUrl, isAppLink, placeCity } from '../js/amap.js';

const base = 'https://uri.amap.com/search?keyword=';
const web = (p, date) => amapUrl(p, { date, android: false });

test('web link searches the Chinese name inside the trip city', () => {
  assert.equal(web({ amapQuery: '', name: { zh: '外滩' } }), base + '%E5%A4%96%E6%BB%A9&city=310000&src=trip-itinerary');
});

test('keyword priority', () => {
  const p = { amapQuery: 'Q', name: { zh: 'Z', en: 'E', vi: 'V' }, address: 'A', addressZh: 'AZ' };
  assert.ok(web(p).startsWith(base + 'Q&'));
  assert.ok(web({ ...p, amapQuery: '' }).startsWith(base + 'Z&'));
  assert.ok(web({ ...p, amapQuery: '', name: { en: 'E', vi: 'V' } }).startsWith(base + 'AZ&'));
  assert.ok(web({ address: 'A', name: { en: 'E' } }).startsWith(base + 'A&'));
  assert.ok(web({ name: { en: 'E', vi: 'V' } }).startsWith(base + 'E&'));
  assert.ok(web({ name: { vi: 'V' } }).startsWith(base + 'V&'));
  assert.ok(web(undefined).startsWith(base + '&'));
});

test('placeCity reads the place first, then the day, else Shanghai', () => {
  assert.equal(placeCity({ amapQuery: '乌镇 书生羊肉面' }), 'wuzhen');
  assert.equal(placeCity({ name: { vi: 'Đoạn Kiều' }, distanceFrom: 'KS Hàng Châu' }), 'hangzhou');
  assert.equal(placeCity({ address: "Yan'an Road No.385, Hangzhou Kerry Centre" }), 'hangzhou');
  assert.equal(placeCity({ amapQuery: '如家上海外滩外白渡桥四川北路店' }, '2026-12-15'), 'shanghai');
  assert.equal(placeCity({ amapQuery: '清河坊' }, '2026-12-15'), 'hangzhou');
  assert.equal(placeCity({ amapQuery: '外滩' }, '2026-12-11'), 'shanghai');
  assert.equal(placeCity(null), 'shanghai');
});

test('Android link opens the Amap app around the city, with the web page as fallback', () => {
  const place = { amapQuery: '佳家汤包' };
  const url = amapUrl(place, { android: true });
  assert.ok(url.startsWith('intent://arroundpoi?sourceApplication=trip-itinerary&keywords=%E4%BD%B3%E5%AE%B6%E6%B1%A4%E5%8C%85&lat=31.2304&lon=121.4737&dev=0#Intent;'));
  assert.ok(url.includes(';scheme=androidamap;package=com.autonavi.minimap;'));
  assert.ok(url.endsWith(';S.browser_fallback_url=' + encodeURIComponent(amapWebUrl(place)) + ';end'));
  assert.ok(isAppLink(url));
  assert.ok(!isAppLink(web(place)));
  assert.ok(amapUrl({ amapQuery: '断桥残雪' }, { date: '2026-12-14', android: true }).includes('&lat=30.259&lon=120.16&'));
});

test('Android keyword with reserved characters stays inside the query', () => {
  assert.ok(amapUrl({ amapQuery: 'A&B #1;x' }, { android: true }).includes('keywords=A%26B%20%231%3Bx&lat='));
});
