import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderStop, renderTabs, renderResults, renderDay } from '../js/render.js';
import { normalizeCard, normalizeDay } from '../js/model.js';
import { queryTokens } from '../js/search.js';

const seed = JSON.parse(fs.readFileSync(new URL('./fixtures/trip.json', import.meta.url), 'utf8'));
const days = seed.days.map((d) => normalizeDay(d, d.date));
const cards = seed.cards.map((c, i) => normalizeCard(c, 'c' + i));
const authors = ['Nhi-Thúy', 'Thanh'];
const opts = { tokens: [], expanded: false, authors };
const place = (vi) => ({ name: { vi, en: '', zh: '' }, address: '', addressZh: '', amapQuery: '' });

test('renderStop escapes HTML in user data', () => {
  const html = renderStop(normalizeCard({ title: { vi: '<script>x</script>' } }, 'a'), 'upcoming', opts);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('renderStop collapses more than two places until expanded', () => {
  const card = normalizeCard({ title: { vi: 'Ăn tối' }, places: [place('A'), place('B'), place('C'), place('D')] }, 'a');
  const collapsed = renderStop(card, 'upcoming', opts);
  assert.equal(collapsed.match(/class="place"/g).length, 2);
  assert.ok(collapsed.includes('Xem thêm 2 lựa chọn'));
  const open = renderStop(card, 'upcoming', { tokens: [], expanded: true });
  assert.equal(open.match(/class="place"/g).length, 4);
});

test('renderStop marks now and untimed cards', () => {
  const now = renderStop(normalizeCard({ title: { vi: 'A' }, timeStart: '16:30' }, 'a'), 'now', opts);
  assert.ok(now.includes('class="stop is-now"'));
  assert.ok(now.includes('Đang diễn ra'));
  const untimed = renderStop(normalizeCard({ title: { vi: 'B' } }, 'b'), 'upcoming', opts);
  assert.ok(untimed.includes('Chưa<br>có giờ'));
});

test('renderStop puts the title copy button inside the title when there are no places', () => {
  const html = renderStop(normalizeCard({ title: { vi: 'Ăn khuya' } }, 'k'), 'upcoming', opts);
  const title = html.slice(html.indexOf('class="stop-title"'), html.indexOf('</h3>'));
  assert.ok(title.includes('data-act="copy"'));
  assert.ok(title.includes('data-pi="-1"'));
});

test('renderTabs marks the selected tab, today and the add-day tab', () => {
  const html = renderTabs(days, '2026-12-12', '2026-12-11', false);
  const tab12 = html.slice(html.indexOf('data-date="2026-12-12"'), html.indexOf('data-date="2026-12-13"'));
  assert.ok(tab12.includes('aria-selected="true"'));
  const tab11 = html.slice(html.indexOf('data-date="2026-12-11"'), html.indexOf('data-date="2026-12-12"'));
  assert.ok(tab11.includes('today-dot'));
  assert.ok(html.includes('data-act="add-day"'));
});

test('renderDay shows the empty state', () => {
  const html = renderDay({ day: days[0], dayIndex: 0, cards: [], statuses: new Map(), tokens: [], expandedIds: new Set() });
  assert.ok(html.includes('Chưa có hoạt động nào'));
});

test('renderResults groups matches by day', () => {
  const hit = renderResults({ days, cards, nowMs: 0, tokens: queryTokens('hotpot'), query: 'hotpot' });
  assert.equal(hit.total, 2);
  assert.equal(hit.dayCount, 2);
  const miss = renderResults({ days, cards, nowMs: 0, tokens: queryTokens('zzz'), query: 'zzz' });
  assert.equal(miss.total, 0);
  assert.ok(miss.html.includes('Không tìm thấy'));
});

test('renderStop tells the editor when a card has no valid date', () => {
  const html = renderStop({ ...normalizeCard({ title: { vi: 'Lạc' } }, 'o'), orphan: true }, 'upcoming', opts);
  assert.ok(html.includes('chưa có ngày hợp lệ'));
});

test('renderStop shows who added the card and how far each place is', () => {
  const card = normalizeCard({
    title: { vi: 'Ăn' }, addedBy: 'Thanh',
    places: [
      { name: { vi: 'A' }, distanceKm: 1.2, distanceFrom: 'KS Thượng Hải' },
      { name: { vi: 'B' }, distanceFrom: 'Trong Ô Trấn' },
      { name: { vi: 'C' } },
    ],
  }, 'a');
  const html = renderStop(card, 'upcoming', { tokens: [], expanded: true, authors });
  assert.match(html, /class="chip who" data-slot="1"[^>]*>Thanh</);
  assert.ok(html.includes('~1,2 km từ KS Thượng Hải'));
  assert.ok(html.includes('>Trong Ô Trấn<'));
  assert.equal(html.match(/class="chip dist"/g).length, 2);
});

test('cards without an author show the first list’s author', () => {
  const html = renderStop(normalizeCard({ title: { vi: 'A' } }, 'a'), 'upcoming', opts);
  assert.match(html, /data-slot="0"[^>]*>Nhi-Thúy</);
});

test('search finds cards by author without diacritics', () => {
  const thanh = normalizeCard({ title: { vi: 'A' }, date: days[1].date, addedBy: 'Thanh' }, 't');
  const res = renderResults({ days, cards: [...cards, thanh], nowMs: 0, tokens: queryTokens('thanh'), query: 'thanh' });
  // "Thành Đô" in a hotpot name also matches "thanh"
  assert.ok(res.html.includes('data-id="t"'));
  assert.ok(renderResults({ days, cards, nowMs: 0, tokens: queryTokens('nhi thuy'), query: 'nhi thuy' }).total === cards.length);
});

test('renderStop shows each warning with a "!" mark, escaped', () => {
  const html = renderStop(normalizeCard({ title: { vi: 'A' }, warnings: ['Chưa xác minh <b>', 'Hai'] }, 'a'), 'upcoming', opts);
  assert.equal(html.match(/class="warn-mark"[^>]*>!</g).length, 2);
  assert.ok(html.includes('Chưa xác minh &lt;b&gt;'));
  assert.ok(!renderStop(normalizeCard({ title: { vi: 'B' } }, 'b'), 'upcoming', opts).includes('class="warns"'));
});

test('the map button follows the country of the day', () => {
  const card = normalizeCard({ title: { vi: 'A' }, places: [place('Chùa')] }, 'a');
  const jp = renderDay({ day: { date: '2027-01-01', tz: 'Asia/Tokyo' }, cards: [card] });
  assert.ok(jp.includes('google.com/maps') && jp.includes('Maps</a>'));
  const cn = renderDay({ day: { date: '2027-01-01', tz: 'Asia/Shanghai' }, cards: [card] });
  assert.ok(cn.includes('amap.com') && cn.includes('Amap</a>'));
  const found = renderResults({ days: [{ date: '2027-01-01', tz: 'Asia/Tokyo' }], cards: [{ ...card, date: '2027-01-01' }], tokens: ['chua'], query: 'chua' });
  assert.ok(found.html.includes('google.com/maps'));
});

test('author colors come from the people of this trip', () => {
  const card = normalizeCard({ title: { vi: 'A' }, addedBy: 'Bình' }, 'a');
  const html = renderDay({ day: { date: '2027-01-01', tz: 'Asia/Tokyo' }, cards: [card], authors: ['An', 'Bình'] });
  assert.match(html, /data-slot="1"[^>]*>Bình</);
});
