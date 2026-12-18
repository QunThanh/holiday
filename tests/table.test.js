import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, decodeCsv } from '../js/table.js';

test('quoted cells keep commas, quotes and line breaks', () => {
  assert.deepEqual(parseCsv('a,b\n"x\ny","say ""hi"", ok"\n'), [['a', 'b'], ['x\ny', 'say "hi", ok']]);
});

test('CSV saved by Vietnamese Excel: BOM, semicolons, CRLF', () => {
  assert.deepEqual(parseCsv('\uFEFFDate;Time\r\n"1/1/2027";"a,b"\r\n'), [['Date', 'Time'], ['1/1/2027', 'a,b']]);
  // A line break inside a cell is always a plain \n
  assert.deepEqual(parseCsv('a;b\r\n"x\r\ny";1'), [['a', 'b'], ['x\ny', '1']]);
});

test('tab separated text', () => {
  assert.deepEqual(parseCsv('Date\tTime\n1\t2'), [['Date', 'Time'], ['1', '2']]);
});

test('a separator inside quotes does not decide the separator', () => {
  assert.deepEqual(parseCsv('"a,b,c";d\n1;2'), [['a,b,c', 'd'], ['1', '2']]);
});

test('blank lines keep their place so row numbers match the file', () => {
  assert.deepEqual(parseCsv('a,b\n\n1,2'), [['a', 'b'], [''], ['1', '2']]);
});

test('empty and missing text', () => {
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv(null), []);
});

test('decodeCsv reads UTF-8 and refuses other encodings with advice', () => {
  assert.equal(decodeCsv(new TextEncoder().encode('Đà Lạt')), 'Đà Lạt');
  assert.equal(decodeCsv(new TextEncoder().encode('Đà Lạt').buffer), 'Đà Lạt');
  assert.throws(() => decodeCsv(new Uint8Array([0x44, 0xE0, 0x20, 0x4C])), /CSV UTF-8/);
});
