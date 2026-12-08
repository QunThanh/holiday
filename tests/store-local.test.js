import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLocalStore } from '../js/store-local.js';

const seed = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));

test('local store emits data and applies card changes', async () => {
  const store = createLocalStore(seed);
  let last = null;
  store.subscribe((d) => { last = d; }, () => {});
  assert.equal(last.cards.length, 28);
  assert.equal(last.days.length, 6);

  const id = await store.addCard({ date: '2026-12-11', order: 99000, title: { vi: 'Mới' } });
  assert.equal(last.cards.length, 29);

  await store.updateCard(id, { date: '2026-12-15' });
  assert.equal(last.cards.find((c) => c.id === id).date, '2026-12-15');

  await store.deleteCard(id);
  assert.equal(last.cards.length, 28);

  await store.saveDay({ date: '2026-12-16', label: 'Về', alt: '', tz: 'Asia/Shanghai' });
  assert.equal(last.days.length, 7);
  assert.equal(store.kind, 'local');
});

test('local store sign-in accepts any non-empty password', async () => {
  const store = createLocalStore(seed);
  let editor = null;
  store.onAuthChange((v) => { editor = v; });
  assert.equal(editor, false);
  assert.equal(await store.signIn(''), false);
  assert.equal(await store.signIn('x'), true);
  assert.equal(editor, true);
  await store.signOut();
  assert.equal(editor, false);
});

test('local store seed replaces the data', async () => {
  const store = createLocalStore({ days: [], cards: [] });
  let last = null;
  store.subscribe((d) => { last = d; }, () => {});
  assert.equal(last.cards.length, 0);
  await store.seed(seed);
  assert.equal(last.cards.length, 28);
});
