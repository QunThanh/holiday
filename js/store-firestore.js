// Firestore + Firebase Auth store: realtime sync, offline cache, single editor account.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, updateDoc, deleteDoc, setDoc, runTransaction, serverTimestamp,
  getDocsFromServer, getDocFromServer,
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { normalizeCard, normalizeDay } from './model.js';
import { sha256Hex } from './auth-hash.js';
import { createTripOps } from './trip-firestore.js';

export const FIREBASE_SDK_VERSION = '13.2.0';

const WRONG_PASSWORD_CODES = new Set(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials']);

/**
 * Writes resolve as soon as Firestore applies them locally (they sync when the network allows);
 * server rejections are reported through onWriteError instead of blocking the UI.
 */
export function createFirestoreStore(config, editorEmail, { onWriteError } = {}) {
  const app = initializeApp(config);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const auth = getAuth(app);
  const cardsCol = collection(db, 'cards');
  const daysCol = collection(db, 'days');
  const tripOps = createTripOps(db, { collection, doc, getDocsFromServer, getDocFromServer, runTransaction, serverTimestamp });
  const report = (err) => {
    console.error(err);
    onWriteError?.(err);
  };

  return {
    kind: 'firestore',
    ...tripOps,

    subscribe(onData, onError) {
      let days = null;
      let cards = null;
      // Not waited for: a missing document can take seconds to be confirmed while offline
      let trip = { name: '' };
      let daysFromCache = true;
      let cardsFromCache = true;
      const emit = () => {
        if (!days || !cards) return;
        onData({ trip, days, cards, fromCache: daysFromCache || cardsFromCache });
      };
      const fail = (err) => onError?.(err);
      // Metadata changes let us notice when cache-only data gets confirmed by the server
      const opts = { includeMetadataChanges: true };
      const stopDays = onSnapshot(daysCol, opts, (snap) => {
        days = (snap?.docs ?? []).map((d) => normalizeDay(d.data(), d.id));
        daysFromCache = !!snap?.metadata?.fromCache;
        emit();
      }, fail);
      const stopCards = onSnapshot(cardsCol, opts, (snap) => {
        cards = (snap?.docs ?? []).map((d) => normalizeCard(d.data(), d.id));
        cardsFromCache = !!snap?.metadata?.fromCache;
        emit();
      }, fail);
      // The name is only a title: failing to read it must not hide the itinerary
      const stopTrip = onSnapshot(doc(db, 'trip', 'current'), (snap) => {
        trip = { name: String(snap?.data()?.name ?? '') };
        emit();
      }, (err) => {
        console.warn('Trip name not available', err);
      });
      return () => {
        stopTrip();
        stopDays();
        stopCards();
      };
    },

    async addCard(data) {
      const ref = doc(cardsCol);
      setDoc(ref, { ...data, updatedAt: serverTimestamp() }).catch(report);
      return ref.id;
    },

    async updateCard(id, patch) {
      if (!id) return;
      updateDoc(doc(db, 'cards', id), { ...patch, updatedAt: serverTimestamp() }).catch(report);
    },

    async deleteCard(id) {
      if (!id) return;
      deleteDoc(doc(db, 'cards', id)).catch(report);
    },

    async saveDay(day) {
      if (!day?.date) return;
      setDoc(doc(db, 'days', day.date), { label: day?.label ?? '', alt: day?.alt ?? '', tz: day?.tz ?? 'Asia/Shanghai' }, { merge: true }).catch(report);
    },

    async signIn(password) {
      if (!String(password ?? '')) return false;
      const hashed = await sha256Hex(password);
      if (!hashed) throw new Error('Trình duyệt không hỗ trợ kiểm tra mật khẩu.');
      try {
        await signInWithEmailAndPassword(auth, editorEmail, hashed);
        return true;
      } catch (err) {
        if (WRONG_PASSWORD_CODES.has(err?.code)) return false;
        if (err?.code === 'auth/too-many-requests') throw new Error('Thử sai quá nhiều lần, đợi vài phút rồi thử lại.');
        if (err?.code === 'auth/network-request-failed') throw new Error('Không có mạng.');
        throw err;
      }
    },

    async signOut() {
      await signOut(auth);
    },

    onAuthChange(cb) {
      return onAuthStateChanged(auth, (user) => cb(!!user && user?.email === editorEmail));
    },
  };
}
