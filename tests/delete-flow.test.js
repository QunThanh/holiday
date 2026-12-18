import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeleteFlow } from '../js/delete-flow.js';

const card = (vi) => ({ date: '2026-12-11', order: 1, title: { vi } });
const full = () => ({ name: 'Cũ', days: [{ date: '2026-12-11', label: 'A' }], cards: [card('A'), card('B')] });

function setup(overrides = {}) {
  const log = { files: [], deletes: 0 };
  const server = { trip: full() };
  const store = {
    signIn: async (pw) => pw === 'đúng',
    readTrip: async () => server.trip,
    deleteTrip: async () => {
      log.deletes += 1;
      server.trip = { name: '', days: [], cards: [] };
    },
    ...overrides,
  };
  const flow = createDeleteFlow({ store, saveFile: (text, name) => log.files.push({ name, cards: JSON.parse(text).cards.length }) });
  flow.start();
  return { flow, log, server, store };
}

test('a wrong password reads, saves and deletes nothing', async () => {
  const { flow, log } = setup({ readTrip: async () => assert.fail('must not read') });
  assert.equal((await flow.press('sai')).step, 'wrong-password');
  assert.deepEqual(log, { files: [], deletes: 0 });
});

test('the first press only saves the backup, the second one deletes', async () => {
  const { flow, log } = setup();
  assert.deepEqual(await flow.press('đúng'), { step: 'saved', fileName: 'trip-2026-12-11.json' });
  assert.equal(log.deletes, 0);
  assert.equal((await flow.press('đúng')).step, 'deleted');
  assert.deepEqual(log, { files: [{ name: 'trip-2026-12-11.json', cards: 2 }], deletes: 1 });
});

test('the second press asks for the password too', async () => {
  const { flow, log } = setup();
  await flow.press('đúng');
  assert.equal((await flow.press('sai')).step, 'wrong-password');
  assert.equal(log.deletes, 0);
});

test('"Giữ lại" while a press is still working stops it before anything is deleted', async () => {
  let release;
  const { flow, log, store } = setup();
  await flow.press('đúng');
  store.readTrip = () => new Promise((resolve) => { release = () => resolve(full()); });
  const pending = flow.press('đúng');
  await new Promise((r) => setTimeout(r, 5));
  flow.cancel();
  // Reopening the sheet must not revive the old press
  flow.start();
  release();
  assert.equal((await pending).step, 'cancelled');
  assert.equal(log.deletes, 0);
});

test('reopening the sheet starts again from the backup step', async () => {
  const { flow, log } = setup();
  await flow.press('đúng');
  flow.cancel();
  flow.start();
  assert.equal((await flow.press('đúng')).step, 'saved');
  assert.equal(log.deletes, 0);
  assert.equal(log.files.length, 2);
});

test('a card added after the backup is saved again before deleting', async () => {
  const { flow, log, server } = setup();
  await flow.press('đúng');
  server.trip = { ...full(), cards: [card('A'), card('B'), card('C')] };
  assert.equal((await flow.press('đúng')).step, 'saved');
  assert.equal(log.files.at(-1).cards, 3);
  assert.equal(log.deletes, 0);
  assert.equal((await flow.press('đúng')).step, 'deleted');
});

test('after a half-finished delete the full backup is kept, not the leftovers', async () => {
  const { flow, log, server, store } = setup();
  const realDelete = store.deleteTrip;
  store.deleteTrip = async () => {
    server.trip = { name: '', days: full().days, cards: [card('B')] };
    throw new Error('mất mạng');
  };
  await flow.press('đúng');
  await assert.rejects(flow.press('đúng'), /mất mạng/);
  store.deleteTrip = realDelete;
  flow.cancel();
  flow.start();
  assert.equal((await flow.press('đúng')).step, 'saved');
  assert.equal(log.files.at(-1).cards, 2);
  assert.equal((await flow.press('đúng')).step, 'deleted');
});

test('a trip that is already gone counts as deleted, without an empty backup', async () => {
  const { flow, log, server } = setup();
  server.trip = { name: '', days: [], cards: [] };
  assert.equal((await flow.press('đúng')).step, 'deleted');
  assert.equal(log.files.length, 0);
});

test('onDeleting runs right before the delete and only then', async () => {
  const { flow, log } = setup();
  const seen = [];
  await flow.press('đúng', () => seen.push(log.deletes));
  assert.deepEqual(seen, []);
  await flow.press('đúng', () => seen.push(log.deletes));
  assert.deepEqual(seen, [0]);
});
