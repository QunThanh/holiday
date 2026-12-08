import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from '../js/timeout.js';

test('withTimeout rejects a promise that never settles', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'too slow'), /too slow/);
});

test('withTimeout passes a fast result through', async () => {
  assert.equal(await withTimeout(Promise.resolve(42), 1000, 'x'), 42);
});

test('singleFlight runs a task once while it is in flight', async () => {
  const { singleFlight } = await import('../js/timeout.js');
  let runs = 0;
  let release;
  const task = singleFlight(() => { runs++; return new Promise((r) => { release = r; }); });
  const a = task();
  const b = task();
  release('done');
  assert.equal(await a, 'done');
  assert.equal(await b, 'done');
  assert.equal(runs, 1);
  task();
  assert.equal(runs, 2);
  release();
});
