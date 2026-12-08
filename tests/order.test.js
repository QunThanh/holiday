import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderBetween, orderAfterLast } from '../js/order.js';

test('orderBetween picks the midpoint or steps 1000 from one side', () => {
  assert.equal(orderBetween(1000, 2000), 1500);
  assert.equal(orderBetween(1000), 2000);
  assert.equal(orderBetween(undefined, 1000), 0);
  assert.equal(orderBetween(), 1000);
});

test('orderAfterLast is max order plus 1000', () => {
  assert.equal(orderAfterLast([]), 1000);
  assert.equal(orderAfterLast(undefined), 1000);
  assert.equal(orderAfterLast([{ order: 3000 }, { order: 1000 }]), 4000);
});
