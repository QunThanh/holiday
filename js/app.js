// Entry point: state, store selection, rendering and view interactions.
import { firebaseConfig, EDITOR_EMAIL } from './config.js';
import { isFirebaseConfigured, isProvisionalEmpty, mergeDays, placeOrphanCards, dateFromHash, canEdit, normalizeCard } from './model.js';
import { withTimeout, singleFlight } from './timeout.js';
import { createLocalStore } from './store-local.js';
import { renderTabs, renderDay, renderResults, sortByOrder, shortDay } from './render.js';
import { todayDate, dayColor } from './dates.js';
import { computeStatuses } from './status.js';
import { queryTokens, escapeHtml as esc } from './search.js';
import { copyItems } from './copy-items.js';
import { initCopyMenu, copyText } from './copy-menu.js';
import { initEditor } from './editor.js';
import { initDrag } from './drag.js';
import { pendingImports, applyImports } from './imports.js';

const TICK_MS = 60000;
const SEARCH_DEBOUNCE_MS = 150;
const SWIPE_MIN_PX = 60;
const SWIPE_RATIO = 1.5;
const FIRST_DATA_TIMEOUT_MS = 8000;
const SDK_IMPORT_TIMEOUT_MS = 5000;
const BANNER_NO_FIREBASE = 'Chưa kết nối được Firebase, đang hiện lịch mẫu. Kiểm tra mạng hoặc cấu hình.';
const BANNER_LOCAL = 'Chưa kết nối Firebase: đang xem dữ liệu mẫu, chỉnh sửa sẽ không được lưu.';

/** @type {{days: Array, cards: Array, activeDate: string|null, query: string, editing: boolean, nowMs: number, expandedIds: Set<string>, dragging: boolean, storeKind: 'local'|'firestore', offline: boolean, loaded: boolean}} */
const state = {
  days: [],
  cards: [],
  activeDate: null,
  query: '',
  editing: false,
  nowMs: Date.now(),
  expandedIds: new Set(),
  dragging: false,
  storeKind: 'local',
  offline: typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  loaded: false,
  pendingRender: false,
  showingSample: false,
  serverConfirmed: false,
  additions: null,
};

const $ = (sel) => document.querySelector(sel);
let store = null;
let copyMenu = null;
let editor = null;


// ---------- Helpers ----------
function cardsOfDay(date) {
  return sortByOrder((state.cards ?? []).filter((c) => c?.date === date));
}

function dayIndex(date) {
  return state.days?.findIndex((d) => d?.date === date) ?? -1;
}

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message ?? '';
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2400);
}

function updateBanner(errorMessage) {
  const el = $('#banner');
  if (!el) return;
  const message = errorMessage
    || (state.showingSample ? BANNER_NO_FIREBASE : '')
    || (state.storeKind === 'local' ? BANNER_LOCAL : '')
    || (state.offline ? 'Đang offline: hiển thị dữ liệu đã lưu.' : '');
  el.textContent = message;
  el.hidden = !message;
}

// ---------- Rendering ----------
function render(direction) {
  state.pendingRender = false;
  document.body.classList.toggle('editing', canEdit(state));
  document.body.classList.toggle('searching', !!state.query);
  $('#searchBox')?.classList.toggle('has-q', !!state.query);
  const editText = $('#btnEditText');
  if (editText) editText.textContent = state.editing ? 'Thoát' : 'Sửa';
  const editBtn = $('#btnEdit');
  if (editBtn) editBtn.disabled = state.storeKind === 'firestore' && state.offline && !state.editing;

  const tabs = $('#tabs');
  if (tabs) tabs.innerHTML = renderTabs(state.days, state.activeDate, todayDate(state.days, state.nowMs), canEdit(state));
  closeMenus();

  const main = $('#main');
  if (!main) return;
  if (!state.loaded) {
    main.innerHTML = '<p class="empty">Đang tải lịch trình…</p>';
    return;
  }

  if (state.query) {
    const res = renderResults({ days: state.days, cards: state.cards, nowMs: state.nowMs, tokens: queryTokens(state.query), query: state.query });
    const bar = $('#resultsBar');
    if (bar) bar.textContent = res.total ? `${res.total} kết quả trong ${res.dayCount} ngày. Bấm tên ngày để mở ngày đó.` : '';
    main.innerHTML = `<div class="view">${res.html}</div>`;
    return;
  }

  const day = state.days?.find((d) => d?.date === state.activeDate);
  if (!day) {
    main.innerHTML = `<p class="empty">Chưa có ngày nào trong lịch.</p>${seedBox()}`;
    return;
  }
  const cards = cardsOfDay(day.date);
  const html = renderDay({
    day,
    dayIndex: dayIndex(day.date),
    cards,
    statuses: computeStatuses(cards, day, state.nowMs),
    tokens: [],
    expandedIds: state.expandedIds,
  });
  main.innerHTML = `<div class="view${direction ? ' enter-' + direction : ''}" style="--line:${dayColor(dayIndex(day.date))}">${importBox()}${html}${seedBox()}</div>`;
}

// Feature hooks, filled in by later features (copy menu, editor)
function closeMenus() {
  copyMenu?.close(false);
}

function seedBox() {
  // Only offer seeding when the server confirmed the trip is empty, never on a cache-only result
  if (!state.editing || !state.serverConfirmed || state.showingSample || (state.cards?.length ?? 0) > 0) return '';
  return '<div class="seed-box"><button class="tool" type="button" data-act="seed">Nạp lịch trình ban đầu</button></div>';
}

function pendingAdditions() {
  return pendingImports(state.additions, state.cards, state.days);
}

function importBox() {
  // Same guard as seeding: a cache-only snapshot may be missing cards that the server has
  if (!canEdit(state) || !state.additions) return '';
  if (state.storeKind === 'firestore' && !state.serverConfirmed) return '';
  if ((state.cards?.length ?? 0) === 0) return '';
  const { adds, patches, days, total } = pendingAdditions();
  if (!total) return '';
  const parts = [
    days.length ? `${days.length} ngày mới` : '',
    adds.length ? `${adds.length} hoạt động mới` : '',
    patches.length ? `cập nhật cho ${patches.length} hoạt động` : '',
  ].filter(Boolean);
  return `<div class="seed-box import-box"><p>Có ${esc(parts.join(', '))} chưa nạp lên lịch.</p><button class="tool" type="button" data-act="import">Nạp ${total} mục</button></div>`;
}

function setActiveDate(date, direction) {
  if (!state.days?.some((d) => d?.date === date)) return;
  state.activeDate = date;
  history.replaceState(null, '', '#' + date);
  render(direction);
  window.scrollTo({ top: 0 });
  document.querySelector(`.tab[data-date="${CSS.escape(date)}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function stepDay(delta) {
  const next = state.days?.[dayIndex(state.activeDate) + delta];
  if (!next) return;
  setActiveDate(next.date, delta > 0 ? 'next' : 'prev');
}

function scrollToCard(id, flash) {
  if (!id) return;
  const el = document.querySelector(`.stop[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const headerH = $('.top')?.offsetHeight ?? 0;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - headerH - 16 });
  if (!flash) return;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1500);
}

// ---------- Data ----------
function pickInitialDate() {
  const fromHash = dateFromHash(location.hash);
  if (state.days?.some((d) => d?.date === fromHash)) return fromHash;
  return todayDate(state.days, state.nowMs) ?? state.days?.[0]?.date ?? null;
}

function onData(data) {
  const cards = data?.cards ?? [];
  state.days = mergeDays(data?.days ?? [], cards);
  state.cards = placeOrphanCards(cards, state.days);
  const first = !state.loaded;
  state.loaded = true;

  if (first) {
    state.activeDate = pickInitialDate();
    render();
    const activeTab = document.querySelector('.tab[aria-selected="true"]');
    activeTab?.scrollIntoView({ inline: 'center', block: 'nearest' });
    if (state.activeDate !== todayDate(state.days, state.nowMs)) return;
    scrollToCard(document.querySelector('.stop.is-now')?.dataset?.id, false);
    return;
  }

  if (!state.days.some((d) => d?.date === state.activeDate)) state.activeDate = state.days?.[0]?.date ?? null;
  if (state.dragging || document.querySelector('dialog[open]')) {
    state.pendingRender = true;
    return;
  }
  render();
}

// Never re-render under an active drag or open sheet: it would detach the dragged card / form
function renderUnlessBusy() {
  if (state.dragging || document.querySelector('dialog[open]')) {
    state.pendingRender = true;
    return;
  }
  render();
}

// Re-render once a dialog closes or a drag ends if data arrived meanwhile
function flushPendingRender() {
  if (!state.pendingRender) return;
  state.pendingRender = false;
  render();
}

async function fetchJson(url, fallback) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()) ?? fallback;
  } catch (err) {
    console.warn(url + ' not available', err);
    return fallback;
  }
}

async function loadAdditions() {
  if (state.additions) return state.additions;
  const additions = await fetchJson('data/additions.json', null);
  state.additions = additions;
  return additions;
}

// The initial list (seed.json) with later additions already applied
async function loadSeed() {
  const [seed, additions] = await Promise.all([fetchJson('data/seed.json', { days: [], cards: [] }), loadAdditions()]);
  return applyImports(seed, additions);
}

// Show the bundled itinerary instead of an endless loading state; real data replaces it when it arrives
async function showSampleData(message) {
  updateBanner(message);
  if (state.loaded) return;
  const seed = await loadSeed();
  if (state.loaded) return;
  state.showingSample = true;
  onData({ days: seed?.days ?? [], cards: (seed?.cards ?? []).map((c, i) => normalizeCard(c, 'sample-' + i)) });
}

async function createStore() {
  if (isFirebaseConfigured(firebaseConfig)) {
    try {
      const mod = await withTimeout(import('./store-firestore.js'), SDK_IMPORT_TIMEOUT_MS, 'Firebase SDK load timed out');
      const firestoreStore = mod.createFirestoreStore(firebaseConfig, EDITOR_EMAIL, {
        onWriteError: (err) => toast('Không lưu được lên máy chủ: ' + (err?.message ?? 'lỗi không rõ')),
      });
      state.storeKind = 'firestore';
      return firestoreStore;
    } catch (err) {
      console.error('Firebase unavailable, falling back to sample data', err);
    }
  }
  state.storeKind = 'local';
  return createLocalStore(await loadSeed());
}

// Guarded so a double tap cannot seed the trip twice
const seedInitialData = singleFlight(async () => {
  const seed = await loadSeed();
  if (!(seed?.cards?.length)) {
    toast('Không đọc được dữ liệu ban đầu');
    return;
  }
  try {
    await store?.seed(seed);
    toast('Đã nạp lịch trình ban đầu');
  } catch (err) {
    toast('Không nạp được: ' + (err?.message ?? 'lỗi không rõ'));
  }
});

// Guarded so a double tap cannot add the same cards twice
const importAdditions = singleFlight(async () => {
  const { adds, patches, days, total } = pendingAdditions();
  if (!total) return;
  try {
    for (const day of days) await store?.saveDay(day);
    for (const card of adds) await store?.addCard(card);
    for (const { id, patch } of patches) await store?.updateCard(id, patch);
    toast(`Đã nạp ${total} mục`);
  } catch (err) {
    toast('Không nạp được: ' + (err?.message ?? 'lỗi không rõ'));
  }
});

async function moveCard(id, patch) {
  try {
    await store?.updateCard(id, patch);
    if (!patch?.date) return;
    const day = state.days?.find((d) => d?.date === patch.date);
    toast(`Đã chuyển sang ${shortDay(patch.date)}${day?.label ? ', ' + day.label : ''}`);
  } catch (err) {
    toast('Không lưu được: ' + (err?.message ?? 'lỗi không rõ'));
  }
}

function openDayAndCard(date, cardId) {
  if (date) setActiveDate(date);
  if (cardId) scrollToCard(cardId, true);
}

async function copyCode(cardId, codeIndex) {
  const card = state.cards?.find((c) => c?.id === cardId);
  const value = card?.codes?.[codeIndex]?.value ?? '';
  if (!value) return;
  const ok = await copyText(value);
  if (!ok) {
    toast('Không copy được. Hãy giữ tay lên chữ để copy thủ công.');
    return;
  }
  toast('Đã copy: ' + value);
}

function clearSearch() {
  state.query = '';
  const input = $('#q');
  if (input) input.value = '';
}

// ---------- View events ----------
function bindViewEvents() {
  document.addEventListener('click', (e) => {
    const tab = e.target?.closest?.('.tab[data-date]');
    if (tab) {
      const from = dayIndex(state.activeDate);
      const to = dayIndex(tab.dataset.date);
      setActiveDate(tab.dataset.date, to > from ? 'next' : to < from ? 'prev' : null);
      return;
    }
    const btn = e.target?.closest?.('#main [data-act]');
    if (!btn) return;
    const { act, id, date } = btn.dataset ?? {};
    if (act === 'more' && id) {
      state.expandedIds.add(id);
      render();
      return;
    }
    if (act === 'copy') {
      copyMenu?.open(btn, e.detail === 0);
      return;
    }
    if (act === 'copy-code') {
      copyCode(id, Number(btn.dataset?.ci ?? -1));
      return;
    }
    if (act === 'goto-day' && date) {
      clearSearch();
      setActiveDate(date);
      scrollToCard(id, true);
      return;
    }
    if (!canEdit(state)) return;
    if (act === 'edit' && id) {
      editor?.openCardForm(id);
      return;
    }
    if (act === 'delete' && id) {
      editor?.askDelete(id);
      return;
    }
    if (act === 'add') {
      editor?.openCardForm(null, date ?? state.activeDate);
      return;
    }
    if (act === 'rename-day' && date) {
      editor?.openDayForm(date);
      return;
    }
    if (act === 'import') {
      importAdditions();
      return;
    }
    if (act === 'seed') seedInitialData();
  });

  // Cancel buttons are type="button" so the keyboard Enter/Go key submits the primary action
  document.addEventListener('click', (e) => {
    const closer = e.target?.closest?.('[data-close]');
    if (!closer) return;
    closer.closest('dialog')?.close('cancel');
  });

  $('#tabs')?.addEventListener('click', (e) => {
    if (!canEdit(state) || !e.target?.closest?.('[data-act="add-day"]')) return;
    editor?.openDayForm(null);
  });

  $('#btnEdit')?.addEventListener('click', async () => {
    if (!state.editing) {
      editor?.openLogin();
      return;
    }
    await store?.signOut();
    toast('Đã thoát chế độ chỉnh sửa');
  });

  let searchTimer = null;
  $('#q')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = e.target?.value?.trim() ?? '';
      render();
      if (!state.query) window.scrollTo({ top: 0 });
    }, SEARCH_DEBOUNCE_MS);
  });
  $('#clearQ')?.addEventListener('click', () => {
    clearSearch();
    render();
    $('#q')?.focus();
  });

  let touchStart = null;
  const main = $('#main');
  main?.addEventListener('touchstart', (e) => {
    const t = e.touches?.[0];
    if (!t || (e.touches?.length ?? 0) > 1 || e.target?.closest?.('.handle')) {
      touchStart = null;
      return;
    }
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  main?.addEventListener('touchend', (e) => {
    const t = e.changedTouches?.[0];
    const start = touchStart;
    touchStart = null;
    if (!t || !start || state.query || state.dragging) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return;
    stepDay(dx < 0 ? 1 : -1);
  }, { passive: true });

  document.querySelectorAll('dialog').forEach((dlg) => dlg.addEventListener('close', flushPendingRender));

  const onNetworkChange = () => {
    state.offline = navigator.onLine === false;
    updateBanner();
    renderUnlessBusy();
  };
  window.addEventListener('online', onNetworkChange);
  window.addEventListener('offline', onNetworkChange);

  if ('serviceWorker' in navigator) {
    // Reload once when a new deploy's worker takes over, so the page runs the new file set
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered', err));
  }

  setInterval(() => {
    state.nowMs = Date.now();
    // Keep an open copy menu (and any text selection) alive; the next tick catches up
    if (copyMenu?.isOpen()) return;
    renderUnlessBusy();
  }, TICK_MS);
}

// ---------- Boot ----------
async function boot() {
  render();
  // Everything that works on sample data is ready before the store, which may be slow to load
  copyMenu = initCopyMenu({
    menuEl: $('#copyMenu'),
    getItems: (cardId, placeIndex) => copyItems(state.cards?.find((c) => c?.id === cardId), placeIndex),
    toast,
  });
  bindViewEvents();
  // Needed for the "import new items" box in edit mode; harmless if it is missing
  loadAdditions().then(() => renderUnlessBusy());
  setTimeout(() => {
    if (state.loaded) return;
    showSampleData(BANNER_NO_FIREBASE);
  }, FIRST_DATA_TIMEOUT_MS);

  store = await createStore();
  updateBanner(state.showingSample ? BANNER_NO_FIREBASE : '');
  editor = initEditor({ store, getState: () => state, toast, onOpenDay: openDayAndCard });
  initDrag({
    rootEl: $('#main'),
    isEnabled: () => canEdit(state) && !state.query,
    getCard: (id) => state.cards?.find((c) => c?.id === id),
    getCardsOfDay: cardsOfDay,
    onDrop: moveCard,
    onDragStateChange: (dragging) => {
      state.dragging = dragging;
      if (!dragging) render();
    },
  });
  store.onAuthChange((isEditor) => {
    state.editing = !!isEditor;
    renderUnlessBusy();
  });
  store.subscribe((data) => {
    // An empty cache-only result is "not connected yet", not an empty trip
    if (isProvisionalEmpty(data)) {
      showSampleData(BANNER_NO_FIREBASE);
      return;
    }
    state.serverConfirmed = !data?.fromCache;
    if (state.showingSample) {
      state.showingSample = false;
      updateBanner();
    }
    onData(data);
  }, (err) => {
    console.error(err);
    showSampleData('Không tải được dữ liệu từ Firebase: ' + (err?.message ?? 'lỗi không rõ'));
  });
}

boot();
