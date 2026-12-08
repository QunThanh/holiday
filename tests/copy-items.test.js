import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyItems } from '../js/copy-items.js';

const card = {
  title: { vi: 'Bến Thượng Hải', en: 'The Bund', zh: '外滩' },
  places: [{
    name: { vi: 'Khách sạn Hoà Bình', en: 'Fairmont Peace Hotel', zh: '和平饭店' },
    address: '20 Nanjing Road East', addressZh: '南京东路20号', amapQuery: '和平饭店',
  }],
};

test('copyItems for a place in fixed order', () => {
  const items = copyItems(card, 0);
  assert.deepEqual(items.map((i) => i.label), [
    'Tên tiếng Trung', 'Địa chỉ tiếng Trung', 'Tên và địa chỉ tiếng Trung (đưa tài xế)',
    'Tên tiếng Anh', 'Địa chỉ', 'Tên tiếng Việt',
  ]);
  assert.equal(items[2].value, '和平饭店\n南京东路20号');
});

test('copyItems for the card title skips empty and duplicate values', () => {
  const items = copyItems({ title: { vi: 'Ăn khuya', en: 'Ăn khuya', zh: '' } }, -1);
  assert.deepEqual(items, [{ label: 'Tên tiếng Anh', value: 'Ăn khuya' }]);
});

test('copyItems returns [] for a missing card or place', () => {
  assert.deepEqual(copyItems(undefined, 0), []);
  assert.deepEqual(copyItems(card, 5), []);
});
