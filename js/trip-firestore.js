// Read, create and delete a whole trip in Firestore. The SDK functions are passed in so this can be tested.
// Writes use transactions, not batches: a batch made offline is queued and sent hours later, after the person
// was told it failed. A transaction needs the server now, or it fails.
import { withTimeout } from './timeout.js';
import { cleanTrip } from './trip.js';

const WRITE_LIMIT = 400;
const SERVER_TIMEOUT_MS = 15000;
const SLOW = 'Mạng chậm, chưa rõ máy chủ đã làm xong chưa. Đợi một chút rồi xem lại lịch.';
const MESSAGES = {
  unavailable: 'Không có mạng hoặc không tới được máy chủ.',
  'permission-denied': 'Máy chủ từ chối. Thoát mode Sửa rồi đăng nhập lại.',
};

export const TRIP_EXISTS = 'Trên máy chủ đã có trip. Xoá trip đó trước khi thêm trip mới.';

/**
 * @param {object} db Firestore instance
 * @param {object} sdk { collection, doc, getDocsFromServer, getDocFromServer, runTransaction, serverTimestamp }
 */
export function createTripOps(db, sdk, { timeoutMs = SERVER_TIMEOUT_MS } = {}) {
  const ask = async (promise) => {
    try {
      return await withTimeout(promise, timeoutMs, SLOW);
    } catch (err) {
      const message = MESSAGES[err?.code];
      if (!message) throw err;
      throw new Error(message, { cause: err });
    }
  };
  const tripRef = () => sdk.doc(db, 'trip', 'current');
  const readAll = async () => {
    const [days, cards] = await ask(Promise.all(['days', 'cards'].map((name) => sdk.getDocsFromServer(sdk.collection(db, name)))));
    return { days: days?.docs ?? [], cards: cards?.docs ?? [] };
  };

  return {
    async readTrip() {
      const { days, cards } = await readAll();
      const trip = await ask(sdk.getDocFromServer(tripRef()));
      return cleanTrip({
        name: trip?.data()?.name,
        days: days.map((d) => ({ ...d.data(), date: d.id })),
        cards: cards.map((d) => d.data()),
      });
    },

    /** All in one transaction: the trip is either complete or not there at all, and only one phone can win. */
    async createTrip(raw) {
      const trip = cleanTrip(raw);
      if (!trip.days.length && !trip.cards.length) throw new Error('Trip đang trống, không có gì để tạo.');
      const existing = await readAll();
      if (existing.days.length || existing.cards.length) throw new Error(TRIP_EXISTS);

      const cardsCol = sdk.collection(db, 'cards');
      await ask(sdk.runTransaction(db, async (tx) => {
        const current = await tx.get(tripRef());
        if (current?.exists()) throw new Error(TRIP_EXISTS);
        trip.days.forEach(({ date, ...day }) => tx.set(sdk.doc(db, 'days', date), day));
        trip.cards.forEach((card) => tx.set(sdk.doc(cardsCol), { ...card, updatedAt: sdk.serverTimestamp() }));
        tx.set(tripRef(), { name: trip.name });
      }));
    },

    /** Safe to run again after a failure: it deletes whatever the server still has. */
    async deleteTrip() {
      const { days, cards } = await readAll();
      // trip/current goes first: left behind alone it would make createTrip refuse forever
      const refs = [tripRef(), ...cards.map((d) => d.ref), ...days.map((d) => d.ref)];
      for (let i = 0; i < refs.length; i += WRITE_LIMIT) {
        const part = refs.slice(i, i + WRITE_LIMIT);
        // One attempt only, so nothing is still being deleted after the person was told it failed
        await ask(sdk.runTransaction(db, async (tx) => part.forEach((ref) => tx.delete(ref)), { maxAttempts: 1 }));
      }
    },
  };
}
