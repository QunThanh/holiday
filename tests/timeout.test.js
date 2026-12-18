import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from '../js/timeout.js';

test('withTimeout rejects a promise that never settles', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'too slow'), /too slow/);
});

test('withTimeout passes a fast result through', async () => {
  assert.equal(await withTimeout(Promise.resolve(42), 1000, 'x'), 42);
});
