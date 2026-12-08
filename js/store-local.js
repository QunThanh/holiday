// In-memory store built from seed.json. Used when Firebase is not configured; nothing is persisted.
import { normalizeCard, normalizeDay } from './model.js';

export function createLocalStore(seed) {
  let days = [];
  let cards = [];
  let nextId = 1;
  let editor = false;
  const dataListeners = new Set();
  const authListeners = new Set();

  const load = (data) => {
    days = (data?.days ?? []).map((d) => normalizeDay(d, d?.date));
    cards = (data?.cards ?? []).map((c) => normalizeCard(c, 'local-' + nextId++));
  };
  const emit = () => {
    const snapshot = { days: [...days], cards: [...cards], fromCache: false };
    dataListeners.forEach((fn) => fn(snapshot));
  };
  const setEditor = (value) => {
    editor = value;
    authListeners.forEach((fn) => fn(editor));
  };

  load(seed);

  return {
    kind: 'local',
    subscribe(onData) {
      dataListeners.add(onData);
      onData({ days: [...days], cards: [...cards], fromCache: false });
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
    async seed(data) {
      load(data);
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
