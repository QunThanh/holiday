import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTripOps } from '../js/trip-firestore.js';
import { normalizeCard, normalizeDay } from '../js/model.js';

/** In-memory stand-in for the few Firestore SDK functions used; keeps documents by path. */
function fakeFirestore(initial = {}) {
  const docs = new Map(Object.entries(initial));
  const commits = [];
  let autoId = 0;
  const fake = { docs, commits, offline: false, failCommitAt: 0 };
  const online = () => {
    if (!fake.offline) return;
    throw Object.assign(new Error('client is offline'), { code: 'unavailable' });
  };
  const snap = (path) => ({ id: path.split('/').pop(), ref: { path }, exists: () => docs.has(path), data: () => docs.get(path) });
  fake.sdk = {
    collection: (_db, name) => ({ name }),
    doc: (parent, coll, id) => ({ path: parent?.name ? `${parent.name}/auto${autoId += 1}` : `${coll}/${id}` }),
    getDocsFromServer: async (col) => {
      online();
      return { docs: [...docs.keys()].filter((k) => k.startsWith(col.name + '/')).map(snap) };
    },
    getDocFromServer: async (ref) => {
      online();
      return snap(ref.path);
    },
    serverTimestamp: () => 'now',
    // Like the real one: nothing is queued offline, and it runs again when a document it read has changed
    runTransaction: async (_db, run, options) => {
      for (let attempt = 1; attempt <= (options?.maxAttempts ?? 5); attempt += 1) {
        const reads = new Map();
        const writes = [];
        await run({
          get: async (ref) => {
            online();
            reads.set(ref.path, docs.get(ref.path));
            return snap(ref.path);
          },
          set: (ref, data) => writes.push([ref.path, data]),
          delete: (ref) => writes.push([ref.path, null]),
        });
        if (fake.hang) await new Promise(() => {});
        await Promise.resolve();
        online();
        if (fake.failCommitAt && commits.length + 1 === fake.failCommitAt) {
          fake.failCommitAt = 0;
          throw Object.assign(new Error('network'), { code: 'unavailable' });
        }
        if ([...reads].some(([path, seen]) => docs.get(path) !== seen)) continue;
        commits.push(writes);
        writes.forEach(([path, data]) => (data ? docs.set(path, data) : docs.delete(path)));
        return;
      }
      throw Object.assign(new Error('contention'), { code: 'aborted' });
    },
  };
  return fake;
}

function bigTrip(cardCount) {
  const docs = { 'trip/current': { name: 'Cũ' } };
  for (let i = 1; i <= 7; i += 1) docs[`days/2026-12-1${i}`] = { label: 'D' + i, tz: 'Asia/Shanghai' };
  for (let i = 0; i < cardCount; i += 1) docs['cards/c' + i] = { date: '2026-12-11', order: i, title: { vi: 'A' + i } };
  return docs;
}

const { id, ...card } = normalizeCard({ date: '2027-01-01', order: 1000, title: { vi: 'Ăn' }, addedBy: '' }, '');
const trip = { name: 'Đi Nhật', days: [normalizeDay({ label: 'Tokyo', tz: 'Asia/Tokyo' }, '2027-01-01')], cards: [card] };

test('deleteTrip removes every document, in steps of at most 400, the trip name first', async () => {
  const fake = fakeFirestore(bigTrip(900));
  await createTripOps({}, fake.sdk).deleteTrip();
  assert.equal(fake.docs.size, 0);
  fake.commits.forEach((writes) => assert.ok(writes.length <= 400, String(writes.length)));
  // A delete that stops halfway must not leave a name without a trip: that would block the next one
  assert.equal(fake.commits[0][0][0], 'trip/current');
});

test('deleteTrip that fails midway says so, and a second try finishes', async () => {
  const fake = fakeFirestore(bigTrip(900));
  fake.failCommitAt = 2;
  const ops = createTripOps({}, fake.sdk);
  await assert.rejects(ops.deleteTrip(), /Không có mạng/);
  assert.ok(fake.docs.size > 0);
  await ops.deleteTrip();
  assert.equal(fake.docs.size, 0);
});

test('deleteTrip offline stops before writing anything', async () => {
  const fake = fakeFirestore(bigTrip(3));
  fake.offline = true;
  await assert.rejects(createTripOps({}, fake.sdk).deleteTrip(), /Không có mạng/);
  assert.equal(fake.commits.length, 0);
  assert.equal(fake.docs.size, 11);
});

test('createTrip writes everything in one commit', async () => {
  const fake = fakeFirestore();
  await createTripOps({}, fake.sdk).createTrip(trip);
  assert.equal(fake.commits.length, 1);
  assert.deepEqual(fake.docs.get('trip/current'), { name: 'Đi Nhật' });
  assert.deepEqual(fake.docs.get('days/2027-01-01'), { label: 'Tokyo', alt: '', tz: 'Asia/Tokyo' });
  const saved = [...fake.docs.entries()].filter(([k]) => k.startsWith('cards/'));
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0][1], { ...card, updatedAt: 'now' });
});

test('createTrip refuses when someone else already created a trip', async () => {
  for (const existing of [{ 'days/2026-12-11': { label: 'A' } }, { 'cards/x': { title: { vi: 'A' } } }]) {
    const fake = fakeFirestore(existing);
    await assert.rejects(createTripOps({}, fake.sdk).createTrip(trip), /đã có trip/i);
    assert.equal(fake.commits.length, 0);
  }
});

test('createTrip refuses an empty trip', async () => {
  const fake = fakeFirestore();
  await assert.rejects(createTripOps({}, fake.sdk).createTrip({ name: 'x', days: [], cards: [] }), /trống/);
  assert.equal(fake.commits.length, 0);
});

test('readTrip returns clean data without ids, even when the trip has no name yet', async () => {
  const docs = bigTrip(2);
  delete docs['trip/current'];
  const read = await createTripOps({}, fakeFirestore(docs).sdk).readTrip();
  assert.equal(read.name, '');
  assert.equal(read.days.length, 7);
  assert.equal(read.days[0].date, '2026-12-11');
  assert.equal(read.cards.length, 2);
  assert.equal('id' in read.cards[0], false);
  assert.equal(read.cards[0].addedBy, 'Nhi-Thúy');
});

test('what createTrip wrote, readTrip gives back', async () => {
  const ops = createTripOps({}, fakeFirestore().sdk);
  await ops.createTrip(trip);
  assert.deepEqual(await ops.readTrip(), trip);
});

test('two phones creating at the same moment: one wins, the trips never mix', async () => {
  const fake = fakeFirestore();
  const other = { ...trip, name: 'Khác', cards: [card, card] };
  const results = await Promise.allSettled([trip, other].map((t) => createTripOps({}, fake.sdk).createTrip(t)));
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.match(results.find((r) => r.status === 'rejected').reason.message, /đã có trip/i);
  const cards = [...fake.docs.keys()].filter((k) => k.startsWith('cards/')).length;
  assert.equal(cards, fake.docs.get('trip/current').name === 'Khác' ? 2 : 1);
});

test('no answer from the server: the message says the outcome is unknown', async () => {
  const fake = fakeFirestore(bigTrip(1));
  fake.hang = true;
  await assert.rejects(createTripOps({}, fake.sdk, { timeoutMs: 20 }).deleteTrip(), /chưa rõ/);
});
