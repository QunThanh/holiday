// In-memory store. Used when Firebase is not configured (development); nothing is persisted.
import { normalizeCard, normalizeDay } from './model.js';
import { cleanTrip } from './trip.js';
import { TRIP_EXISTS } from './trip-firestore.js';

export function createLocalStore(initial) {
  let days = [];
  let cards = [];
  let trip = { name: '' };
  let nextId = 1;
  let editor = false;
  const dataListeners = new Set();
  const authListeners = new Set();

  const load = (data) => {
    trip = { name: data?.name ?? '' };
    days = (data?.days ?? []).map((d) => normalizeDay(d, d?.date));
    cards = (data?.cards ?? []).map((c) => normalizeCard(c, 'local-' + nextId++));
  };
  const snapshot = () => ({ trip: { ...trip }, days: [...days], cards: [...cards], fromCache: false });
  const emit = () => {
    dataListeners.forEach((fn) => fn(snapshot()));
  };
  const setEditor = (value) => {
    editor = value;
    authListeners.forEach((fn) => fn(editor));
  };

  load(initial);

  return {
    kind: 'local',
    subscribe(onData) {
      dataListeners.add(onData);
      onData(snapshot());
      return () => dataListeners.delete(onData);
    },
    async addCard(data) {
      const card = normalizeCard(data, 'local-' + nextId++);
      cards = [...cards, card];
      emit();
      return card.id;
    },
    async updateCard(id, patch) {
      cards = cards.map((c) => (c.id === id ? normalizeCard({ ...c, ...patch }, id) : c));
      emit();
    },
    async deleteCard(id) {
      cards = cards.filter((c) => c.id !== id);
      emit();
    },
    async saveDay(day) {
      const clean = normalizeDay(day, day?.date);
      if (!clean.date) return;
      days = [...days.filter((d) => d.date !== clean.date), clean];
      emit();
    },
    async readTrip() {
      return cleanTrip({ name: trip.name, days, cards });
    },
    async createTrip(data) {
      if (days.length || cards.length) throw new Error(TRIP_EXISTS);
      load(data);
      emit();
    },
    async deleteTrip() {
      load(null);
      emit();
    },
    async signIn(password) {
      if (!String(password ?? '')) return false;
      setEditor(true);
      return true;
    },
    async signOut() {
      setEditor(false);
    },
    onAuthChange(cb) {
      authListeners.add(cb);
      cb(editor);
      return () => authListeners.delete(cb);
    },
  };
}
