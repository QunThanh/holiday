import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rowsToTrip, MAX_CARDS, MAX_DAYS } from '../js/trip-file.js';
import { parseCsv, decodeCsv } from '../js/table.js';

const o = { defaultTz: 'Asia/Ho_Chi_Minh' };
const H = ['Date', 'Time', 'Active', 'Adress', 'Note'];
const DAY = '11/12/2026\n(Shanghai)';
const result = ({ date = DAY, time = '', active = 'A', address = '', note = '' }) => rowsToTrip([H, [date, time, active, address, note]], o);
const one = (cells) => result(cells).cards[0];
const withColumn = (name, value, cells = {}) => rowsToTrip(
  [[...H, name], [DAY, '', cells.active ?? 'A', cells.address ?? '', '', value]], o);

test('date cell: day, name and timezone', () => {
  const res = result({});
  assert.deepEqual(res.errors, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(res.days, [{ date: '2026-12-11', label: 'Shanghai', alt: '', tz: 'Asia/Shanghai' }]);
  assert.deepEqual(result({ date: '13/12/2026 (Shanghai -> Wuzhen)' }).days[0].label, 'Shanghai → Wuzhen');
  assert.deepEqual(result({ date: '2027-01-05' }).days[0], { date: '2027-01-05', label: '', alt: '', tz: 'Asia/Ho_Chi_Minh' });
});

test('a blank date keeps the date above and order follows the file', () => {
  const res = rowsToTrip([H, [DAY, '', 'A', '', ''], ['', '', 'B', '', ''], ['', '', '', '', ''], ['12/12/2026', '', 'C', '', '']], o);
  assert.deepEqual(res.cards.map((c) => [c.date, c.title.vi, c.order]), [['2026-12-11', 'A', 1000], ['2026-12-11', 'B', 2000], ['2026-12-12', 'C', 3000]]);
  assert.equal(res.cards[0].id, undefined);
});

test('a row with only a date makes an empty day', () => {
  const res = rowsToTrip([H, [DAY, '', 'A', '', ''], ['12/12/2026 (Hangzhou)', '', '', '', '']], o);
  assert.deepEqual(res.days.map((d) => d.date), ['2026-12-11', '2026-12-12']);
  assert.deepEqual(res.warnings, []);
});

test('times: one, a range, 7h30, seconds, am/pm', () => {
  const t = (time) => [one({ time }).timeStart, one({ time }).timeEnd];
  assert.deepEqual(t('16:05'), ['16:05', null]);
  assert.deepEqual(t('1:00'), ['01:00', null]);
  assert.deepEqual(t('6:00 - 7:00'), ['06:00', '07:00']);
  assert.deepEqual(t('6:00–7:00'), ['06:00', '07:00']);
  assert.deepEqual(t('7h30'), ['07:30', null]);
  assert.deepEqual(t('7h - 8h'), ['07:00', '08:00']);
  assert.deepEqual(t('16:05:00'), ['16:05', null]);
  assert.deepEqual(t('7:30 PM'), ['19:30', null]);
  assert.deepEqual(t('12:15 AM'), ['00:15', null]);
  assert.deepEqual(t(''), [null, null]);
});

test('a time nobody can read is kept in the note with a warning', () => {
  for (const time of ['chiều', '25:00', '8:70']) {
    const res = result({ time, note: 'A' });
    assert.equal(res.cards[0].timeStart, null);
    assert.equal(res.cards[0].note, `Giờ: ${time}\nA`);
    assert.equal(res.warnings.length, 1);
    assert.match(res.warnings[0], /Dòng 2/);
  }
});

test('real Excel dates and times arrive as numbers', () => {
  const res = rowsToTrip([H, [46367, 0.25, 'A', '', ''], ['', 0.7291666666666666, 'B', '', ''], ['', 46367.5, 'C', '', '']], o);
  assert.equal(res.days[0].date, '2026-12-11');
  assert.deepEqual(res.cards.map((c) => c.timeStart), ['06:00', '17:30', '12:00']);
});

test('Active: the first line is the title, the other lines are places', () => {
  const card = one({ active: 'Ăn tối:\nYuNanNan\n卿庭·成都鲜货火锅 (Qīng Tíng)' });
  assert.equal(card.title.vi, 'Ăn tối');
  assert.deepEqual(card.places.map((p) => p.name.vi), ['YuNanNan', '卿庭·成都鲜货火锅 (Qīng Tíng)']);
  assert.equal(card.category, 'food');
});

test('a line in Chinese only names the line above', () => {
  const card = one({ active: 'Tới khách sạn Home Inn\n如家', address: 'No.818 Sichuan Road\n四川北路818号' });
  assert.deepEqual(card.title, { vi: 'Tới khách sạn Home Inn', en: '', zh: '如家' });
  assert.equal(card.places.length, 1);
  assert.deepEqual(card.places[0].name, { vi: 'Tới khách sạn Home Inn', en: '', zh: '如家' });
  assert.equal(card.places[0].address, 'No.818 Sichuan Road');
  assert.equal(card.places[0].addressZh, '四川北路818号');
  assert.equal(card.category, 'hotel');
  const dinner = one({ active: 'Ăn tối\nHaidilao\n海底捞' });
  assert.deepEqual(dinner.places.map((p) => p.name), [{ vi: 'Haidilao', en: '', zh: '海底捞' }]);
});

test('after a title ending with ":" Chinese lines are places, not the title', () => {
  const card = one({ active: 'Ăn tối:\n海底捞\n外婆家' });
  assert.equal(card.title.zh, '');
  assert.deepEqual(card.places.map((p) => p.name.zh), ['海底捞', '外婆家']);
});

test('lines starting with "-" become the note, before the Note column', () => {
  const card = one({ active: 'Di chuyển\n- Metro line 2\n- Maglev', note: 'Mua vé' });
  assert.deepEqual(card.places, []);
  assert.equal(card.note, '- Metro line 2\n- Maglev\nMua vé');
  assert.equal(card.category, 'transport');
});

test('addresses go to their place line by line, or all to the first place', () => {
  const both = one({ active: 'Ăn\nA\nB', address: 'đường A\nđường B' });
  assert.deepEqual(both.places.map((p) => p.address), ['đường A', 'đường B']);
  const zh = one({ active: 'Ăn\nA\nB', address: 'đường A\n福州路\nđường B\n四川路' });
  assert.deepEqual(zh.places.map((p) => [p.address, p.addressZh]), [['đường A', '福州路'], ['đường B', '四川路']]);
  const loose = one({ active: 'Ăn\nA\nB\nC', address: 'đường A\ntầng 2' });
  assert.deepEqual(loose.places.map((p) => p.address), ['đường A, tầng 2', '', '']);
});

test('a link in Adress goes to the links', () => {
  const card = one({ active: 'Tàu', address: 'https://trip.com/x?a=1&b=2' });
  assert.deepEqual(card.links, [{ label: 'Link', url: 'https://trip.com/x?a=1&b=2' }]);
  assert.deepEqual(card.places, []);
});

test('optional columns', () => {
  assert.equal(withColumn('Loại', 'Mua sắm').cards[0].category, 'shopping');
  const odd = withColumn('Loại', 'Spa', { active: 'Ăn trưa' });
  assert.equal(odd.cards[0].category, 'food');
  assert.match(odd.warnings[0], /Dòng 2.*Spa/);
  assert.equal(withColumn('Tên tiếng Anh', 'The Bund').cards[0].title.en, 'The Bund');
  const bund = withColumn('Tên tiếng Trung', '外滩').cards[0];
  assert.equal(bund.title.zh, '外滩');
  assert.equal(bund.places[0].name.zh, '外滩');
  const two = withColumn('Tên tiếng Trung', '甲\n乙', { active: 'Ăn\nA\nB' }).cards[0];
  assert.deepEqual(two.places.map((p) => p.name.zh), ['甲', '乙']);
  assert.equal(two.title.zh, '');
  assert.equal(withColumn('Địa chỉ tiếng Trung', '福州路19号').cards[0].places[0].addressZh, '福州路19号');
  assert.deepEqual(withColumn('Link', 'Vé: https://a.b/c\nhttps://d.e').cards[0].links, [{ label: 'Vé', url: 'https://a.b/c' }, { label: 'Link', url: 'https://d.e' }]);
  assert.deepEqual(withColumn('Mã', 'Mã đặt chỗ: ABC123').cards[0].codes, [{ label: 'Mã đặt chỗ', value: 'ABC123' }]);
  assert.equal(withColumn('Người thêm', 'Thanh').cards[0].addedBy, 'Thanh');
  assert.equal(one({}).addedBy, '');
  assert.equal(withColumn('Múi giờ', 'Nhật Bản').days[0].tz, 'Asia/Tokyo');
  assert.equal(withColumn('Múi giờ', 'Europe/Rome').days[0].tz, 'Europe/Rome');
  assert.match(withColumn('Múi giờ', 'sao Hoả').warnings[0], /Dòng 2.*sao Hoả/);
});

test('Vietnamese headers, any column order, rows above the header', () => {
  const res = rowsToTrip([['Lịch đi chơi'], ['Hoạt động', 'Ngày', 'Giờ', 'Địa chỉ', 'Ghi chú'], ['A', '11/12/2026', '8:00', 'đường', 'n']], o);
  assert.deepEqual(res.errors, []);
  assert.equal(res.cards[0].timeStart, '08:00');
  assert.equal(res.cards[0].places[0].address, 'đường');
  assert.equal(res.cards[0].note, 'n');
});

test('decomposed Vietnamese text (files made on a Mac) is read the same', () => {
  const nfd = (s) => s.normalize('NFD');
  const res = rowsToTrip([[nfd('Ngày'), nfd('Hoạt động')], ['11/12/2026', nfd('Ăn tối')]], o);
  assert.equal(res.cards[0].title.vi, 'Ăn tối'.normalize('NFC'));
  assert.equal(res.cards[0].category, 'food');
});

test('missing columns are named', () => {
  assert.match(rowsToTrip([['Date', 'Time'], ['11/12/2026', '8:00']], o).errors[0], /"Active"/);
  assert.match(rowsToTrip([['Time', 'Active'], ['8:00', 'A']], o).errors[0], /"Date"/);
  assert.equal(rowsToTrip([['x', 'y']], o).errors.length, 2);
  assert.ok(rowsToTrip([], o).errors.length > 0);
  assert.ok(rowsToTrip(null, o).errors.length > 0);
  assert.match(rowsToTrip([H], o).errors[0], /không có hoạt động/i);
});

test('wrong or missing dates are errors with the Excel row number, reported once', () => {
  const bad = rowsToTrip([H, ['31/02/2026', '', 'A', '', ''], ['', '', 'B', '', '']], o);
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0], /Dòng 2.*31\/02\/2026/);
  const none = rowsToTrip([H, ['', '', 'A', '', ''], ['', '', 'B', '', '']], o);
  assert.equal(none.errors.length, 1);
  assert.match(none.errors[0], /Dòng 2/);
});

test('a row without Active is skipped with a warning', () => {
  const res = rowsToTrip([H, [DAY, '', 'A', '', ''], ['', '9:00', '', '', 'quên tên']], o);
  assert.equal(res.cards.length, 1);
  assert.match(res.warnings[0], /Dòng 3.*Active/);
});

test('a date going backwards is flagged as a likely typo', () => {
  const res = rowsToTrip([H, ['12/12/2026', '', 'A', '', ''], ['13/11/2026', '', 'B', '', ''], ['14/11/2026', '', 'C', '', '']], o);
  assert.deepEqual(res.errors, []);
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /Dòng 3.*13\/11\/2026/);
});

test('limits', () => {
  const many = Array.from({ length: MAX_CARDS + 1 }, () => [DAY, '', 'A', '', '']);
  assert.match(rowsToTrip([H, ...many], o).errors[0], /400/);
  assert.deepEqual(rowsToTrip([H, ...many.slice(1)], o).errors, []);
  const long = Array.from({ length: MAX_DAYS + 1 }, (_, i) => [46367 + i, '', 'A', '', '']);
  assert.match(rowsToTrip([H, ...long], o).errors[0], /60/);
});

test('the template linked from the README reads without errors or warnings', () => {
  const bytes = fs.readFileSync(new URL('../data/trip-template.csv', import.meta.url));
  const res = rowsToTrip(parseCsv(decodeCsv(bytes)), o);
  assert.deepEqual(res.errors, []);
  assert.deepEqual(res.warnings, []);
  assert.equal(res.days.length, 2);
  assert.ok(res.cards.some((c) => c.places.length > 1));
  assert.ok(res.cards.some((c) => c.links.length > 0));
});
