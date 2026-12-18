import { test } from 'node:test';
import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readTripFile } from '../js/read-file.js';
import { toBackup } from '../js/trip.js';

const o = { defaultTz: 'Asia/Tokyo' };
const csv = 'Date,Active\n1/1/2027,A\n';

test('csv file, extension in any case', async () => {
  const res = await readTripFile(new File([csv], 'Lich.CSV'), o);
  assert.deepEqual(res.errors, []);
  assert.equal(res.days[0].tz, 'Asia/Tokyo');
  assert.equal(res.cards.length, 1);
});

test('backup file brings its name', async () => {
  const text = toBackup({ name: 'Cũ', days: [{ date: '2027-01-01' }], cards: [] });
  const res = await readTripFile(new File([text], 'trip.json'), o);
  assert.equal(res.name, 'Cũ');
  assert.deepEqual(res.errors, []);
  assert.equal(res.days.length, 1);
});

test('problems come back as errors, never as exceptions', async () => {
  const first = async (file, deps) => (await readTripFile(file, o, deps)).errors[0];
  assert.match(await first(new File(['x'], 'a.xls')), /\.xlsx, \.csv/);
  assert.match(await first(new File(['{}'], 'a.json')), /backup/);
  assert.match(await first(new File([new Uint8Array([0xE0, 0x20])], 'a.csv')), /CSV UTF-8/);
  assert.match(await first(null), /Chọn file/);
  assert.match(await first(new File(['x'], 'a.xlsx'), { loadXlsx: async () => { throw new Error('net'); } }), /Excel.*mạng/);
  const changed = { name: 'a.csv', arrayBuffer: async () => { throw Object.assign(new Error('x'), { name: 'NotReadableError' }); } };
  assert.match(await first(changed), /chọn lại file/);
  const broken = { read: () => { throw new Error('bad zip'); } };
  assert.match(await first(new File(['x'], 'a.xlsx'), { loadXlsx: async () => broken }), /Không mở được/);
});

test('xlsx uses the first sheet that holds an itinerary', async () => {
  const sheets = { Nháp: [['mua sim']], Sheet8: [['Date', 'Active'], [46367, 'A']] };
  const fake = {
    read: () => ({ SheetNames: ['Trống', 'Nháp', 'Sheet8'], Sheets: sheets }),
    utils: { sheet_to_json: (ws) => ws ?? [] },
  };
  const res = await readTripFile(new File(['x'], 'a.xlsx'), o, { loadXlsx: async () => fake });
  assert.deepEqual(res.errors, []);
  assert.equal(res.days[0].date, '2026-12-11');
  const none = { ...fake, read: () => ({ SheetNames: ['Nháp'], Sheets: sheets }) };
  assert.match((await readTripFile(new File(['x'], 'a.xlsx'), o, { loadXlsx: async () => none })).errors[0], /"Date"/);
});
