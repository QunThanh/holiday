// Entry point: state, store selection, rendering and view interactions.
import { firebaseConfig, EDITOR_EMAIL } from './config.js';
import { isFirebaseConfigured, isProvisionalEmpty, mergeDays, placeOrphanCards, dateFromHash, canEdit } from './model.js';
import { withTimeout } from './timeout.js';
import { createLocalStore } from './store-local.js';
import { renderTabs, renderDay, renderResults, sortByOrder, shortDay } from './render.js';
import { todayDate, dayColor } from './dates.js';
import { computeStatuses } from './status.js';
import { queryTokens } from './search.js';
import { copyItems } from './copy-items.js';
import { initCopyMenu, copyText } from './copy-menu.js';
import { initEditor } from './editor.js';
import { initDrag } from './drag.js';
import { tripAuthors } from './authors.js';
import { initTripForms } from './trip-forms.js';
import { tripTitle, tripRange } from './trip.js';
import { rowsToTrip } from './trip-file.js';
import { parseCsv, decodeCsv } from './table.js';

const TICK_MS = 60000;
const SEARCH_DEBOUNCE_MS = 150;
const SWIPE_MIN_PX = 60;
const SWIPE_RATIO = 1.5;
const FIRST_DATA_TIMEOUT_MS = 8000;
const SDK_IMPORT_TIMEOUT_MS = 5000;
const BANNER_DISCONNECTED = 'Chưa kết nối được Firebase. Kiểm tra mạng hoặc cấu hình.';
const BANNER_LOCAL = 'Chưa kết nối Firebase: đang xem dữ liệu mẫu, chỉnh sửa sẽ không được lưu.';

/** @type {{days: Array, cards: Array, activeDate: string|null, query: string, editing: boolean, nowMs: number, expandedIds: Set<string>, dragging: boolean, storeKind: 'local'|'firestore', offline: boolean, loaded: boolean, tripName: string, disconnected: boolean}} */
const state = {
  days: [],
  cards: [],
  tripName: '',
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
  disconnected: false,
  serverConfirmed: false,
};

const $ = (sel) => document.querySelector(sel);
let store = null;
let copyMenu = null;
let editor = null;
let tripForms = null;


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
    || (state.disconnected ? BANNER_DISCONNECTED : '')
    || (state.storeKind === 'local' ? BANNER_LOCAL : '')
    || (state.offline ? 'Đang offline: hiển thị dữ liệu đã lưu.' : '');
  el.textContent = message;
  el.hidden = !message;
}

// ---------- Rendering ----------
function renderTitle() {
  const title = tripTitle(state.tripName, state.days);
  document.title = title;
  const name = $('#tripTitle');
  if (name) name.textContent = title;
  const range = $('#tripRange');
  if (range) range.textContent = tripRange(state.days);
}

function render(direction) {
  state.pendingRender = false;
  renderTitle();
  document.body.classList.toggle('editing', canEdit(state));
  document.body.classList.toggle('searching', !!state.query);
  $('#searchBox')?.classList.toggle('has-q', !!state.query);
  const editText = $('#btnEditText');
  if (editText) editText.textContent = state.editing ? 'Thoát' : 'Sửa';
  const editBtn = $('#btnEdit');
  if (editBtn) editBtn.disabled = state.disconnected || (state.storeKind === 'firestore' && state.offline && !state.editing);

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
    const res = renderResults({ days: state.days, cards: state.cards, nowMs: state.nowMs, tokens: queryTokens(state.query), query: state.query, authors: tripAuthors(state.cards) });
    const bar = $('#resultsBar');
    if (bar) bar.textContent = res.total ? `${res.total} kết quả trong ${res.dayCount} ngày. Bấm tên ngày để mở ngày đó.` : '';
    main.innerHTML = `<div class="view">${res.html}</div>`;
    return;
  }

  const day = state.days?.find((d) => d?.date === state.activeDate);
  if (!day) {
    const message = state.disconnected ? 'Chưa tải được lịch. Kiểm tra mạng rồi mở lại trang.' : 'Chưa có ngày nào trong lịch.';
    main.innerHTML = `<p class="empty">${message}</p>${tripBox()}`;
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
    authors: tripAuthors(state.cards),
  });
  main.innerHTML = `<div class="view${direction ? ' enter-' + direction : ''}" style="--line:${dayColor(dayIndex(day.date))}">${html}${tripBox()}</div>`;
}

// Feature hooks, filled in by later features (copy menu, editor)
function closeMenus() {
  copyMenu?.close(false);
}

function tripIsEmpty() {
  return !(state.days?.length) && !(state.cards?.length);
}

/** Delete the trip, or add one when there is none. Never offered on a cache-only result. */
function tripBox() {
  if (!canEdit(state) || !state.serverConfirmed) return '';
  if (tripIsEmpty()) return '<div class="trip-tools"><button class="tool" type="button" data-act="new-trip">Thêm trip mới</button></div>';
  return '<div class="trip-tools trip-box"><button class="tool danger" type="button" data-act="delete-trip">Xoá trip</button></div>';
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
  state.tripName = data?.trip?.name ?? '';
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

/** Nothing to show and no server: say so instead of loading forever; real data replaces it when it arrives. */
function showDisconnected(errorMessage) {
  if (!state.loaded) {
    state.disconnected = true;
    onData({ days: [], cards: [] });
  }
  updateBanner(errorMessage);
}

/** Development data for a page without a Firebase config: the template linked from the README. */
async function loadTemplate() {
  try {
    const res = await fetch('data/trip-template.csv');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return rowsToTrip(parseCsv(decodeCsv(await res.arrayBuffer())), { defaultTz: 'Asia/Ho_Chi_Minh' });
  } catch (err) {
    console.warn('Template not available', err);
    return { days: [], cards: [] };
  }
}

async function createStore() {
  if (!isFirebaseConfigured(firebaseConfig)) return createLocalStore(await loadTemplate());
  state.storeKind = 'firestore';
  try {
    const mod = await withTimeout(import('./store-firestore.js'), SDK_IMPORT_TIMEOUT_MS, 'Firebase SDK load timed out');
    return mod.createFirestoreStore(firebaseConfig, EDITOR_EMAIL, {
      onWriteError: (err) => toast('Không lưu được lên máy chủ: ' + (err?.message ?? 'lỗi không rõ')),
    });
  } catch (err) {
    console.error('Firebase unavailable', err);
    return null;
  }
}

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
    if (act === 'delete-trip') {
      tripForms?.openDelete();
      return;
    }
    if (act === 'new-trip') tripForms?.openNewTrip();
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
  setTimeout(() => {
    if (!state.loaded) showDisconnected();
  }, FIRST_DATA_TIMEOUT_MS);

  store = await createStore();
  if (!store) {
    showDisconnected();
    return;
  }
  updateBanner();
  editor = initEditor({ store, getState: () => state, toast, onOpenDay: openDayAndCard });
  tripForms = initTripForms({ store, getState: () => state, toast });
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
      showDisconnected();
      return;
    }
    state.serverConfirmed = !data?.fromCache;
    if (state.disconnected) {
      state.disconnected = false;
      // Open on today, as on a normal first load
      state.loaded = false;
      updateBanner();
    }
    onData(data);
  }, (err) => {
    console.error(err);
    showDisconnected('Không tải được dữ liệu từ Firebase: ' + (err?.message ?? 'lỗi không rõ'));
  });
}

boot();
