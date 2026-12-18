// Edit mode sheets for the whole trip: delete it (password asked again) and create a new one from a file.
import { escapeHtml as esc } from './search.js';
import { tzOptions } from './editor.js';
import { readTripFile } from './read-file.js';
import { tripRange } from './trip.js';
import { createDeleteFlow } from './delete-flow.js';

const $ = (sel) => document.querySelector(sel);
const MAX_LINES = 8;
const URL_LIFETIME_MS = 60000;

function setText(sel, text) {
  const el = $(sel);
  if (el) el.textContent = text ?? '';
}

function download(text, fileName) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), URL_LIFETIME_MS);
}

function linesHtml(lines, className) {
  if (!lines?.length) return '';
  const rest = lines.length - MAX_LINES;
  const shown = [...lines.slice(0, MAX_LINES), ...(rest > 0 ? [`và ${rest} dòng nữa`] : [])];
  return `<ul class="${className}">${shown.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
}

function previewHtml(trip) {
  if (!trip) return '';
  const range = trip.days?.length ? ` (${tripRange(trip.days)})` : '';
  const summary = trip.errors?.length
    ? '<p class="hint">File chưa dùng được, sửa các dòng sau rồi chọn lại:</p>'
    : `<p class="hint"><b>${trip.days.length} ngày, ${trip.cards.length} hoạt động</b>${esc(range)}</p>`;
  return summary + linesHtml(trip.errors, 'file-errors') + linesHtml(trip.warnings, 'file-warnings');
}

/**
 * @param {{store: object, getState: () => object, toast: (msg: string) => void}} opts
 */
export function initTripForms({ store, getState, toast }) {
  let busy = false;
  let picked = null;
  let readId = 0;

  const setBusy = (value, button) => {
    busy = value;
    if (button) button.disabled = value;
  };

  // ---------- Delete ----------
  const flow = createDeleteFlow({ store, saveFile: download });
  let deleting = false;

  /** Once the delete itself runs it cannot be stopped, so the sheet must not look as if it could. */
  function lockDelete(value) {
    deleting = value;
    document.querySelectorAll('#dlgDeleteTrip [data-close]').forEach((btn) => {
      btn.disabled = value;
    });
  }

  function openDelete() {
    const state = getState();
    const days = state?.days?.length ?? 0;
    const cards = state?.cards?.length ?? 0;
    const pw = $('#delPw');
    if (pw) pw.value = '';
    setText('#delError', '');
    setText('#delText', `Xoá ${days} ngày, ${cards} hoạt động khỏi lịch của cả nhóm. Bước đầu máy tải file backup về.`);
    setText('#delSubmit', 'Tải backup');
    flow.start();
    $('#dlgDeleteTrip')?.showModal();
  }

  function showDeleteStep({ step, fileName }) {
    if (step === 'wrong-password') {
      setText('#delError', 'Sai mật khẩu. Kiểm tra lại rồi thử lần nữa.');
      return;
    }
    if (step === 'saved') {
      setText('#delText', `Mở mục tải về kiểm tra đã có file ${fileName} chưa, có rồi mới bấm Xoá hết. Không thấy file thì mở trang bằng Chrome hoặc Safari: Zalo, Messenger có thể chặn tải file.`);
      setText('#delSubmit', 'Đã có file, xoá hết');
      return;
    }
    if (step !== 'deleted') return;
    $('#dlgDeleteTrip')?.close();
    toast('Đã xoá trip');
  }

  $('#dlgDeleteTrip')?.addEventListener('close', () => flow.cancel());
  $('#dlgDeleteTrip')?.addEventListener('cancel', (e) => {
    if (deleting) e.preventDefault();
  });

  $('#formDeleteTrip')?.addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (busy) return;
    setBusy(true, $('#delSubmit'));
    setText('#delError', '');
    try {
      const result = await flow.press($('#delPw')?.value ?? '', () => lockDelete(true));
      lockDelete(false);
      showDeleteStep(result);
    } catch (error) {
      setText('#delError', (deleting ? 'Chưa xoá xong: ' : 'Chưa xoá gì: ') + (error?.message ?? 'lỗi không rõ'));
    } finally {
      lockDelete(false);
      setBusy(false, $('#delSubmit'));
    }
  });

  // ---------- New trip ----------
  function showPicked(trip) {
    picked = trip;
    const preview = $('#newPreview');
    if (preview) preview.innerHTML = previewHtml(trip);
    const submit = $('#newSubmit');
    if (submit) submit.disabled = !trip || (trip.errors?.length ?? 0) > 0;
  }

  function openNewTrip() {
    $('#formNewTrip')?.reset();
    const tz = $('#newTz');
    if (tz) tz.innerHTML = tzOptions('Asia/Ho_Chi_Minh');
    setText('#newError', '');
    showPicked(null);
    $('#dlgNewTrip')?.showModal();
  }

  async function readPicked() {
    const file = $('#newFile')?.files?.[0];
    const id = readId + 1;
    readId = id;
    setText('#newError', '');
    showPicked(null);
    if (!file) return;
    setText('#newPreview', 'Đang đọc file…');
    const trip = await readTripFile(file, { defaultTz: $('#newTz')?.value || 'Asia/Ho_Chi_Minh' });
    // A newer file or timezone was picked meanwhile
    if (id !== readId) return;
    showPicked(trip);
    const name = $('#newName');
    if (name && !name.value.trim() && trip?.name) name.value = trip.name;
  }

  // Cleared first, or picking the same file again after fixing it would not fire a change event
  $('#newFile')?.addEventListener('click', (e) => {
    e.target.value = '';
    readPicked();
  });
  $('#newFile')?.addEventListener('change', readPicked);
  $('#newTz')?.addEventListener('change', readPicked);

  $('#formNewTrip')?.addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (busy || !picked || picked.errors?.length) return;
    setBusy(true, $('#newSubmit'));
    setText('#newError', '');
    try {
      await store.createTrip({ name: ($('#newName')?.value ?? '').trim(), days: picked.days, cards: picked.cards });
      $('#dlgNewTrip')?.close();
      toast(`Đã tạo trip: ${picked.days.length} ngày, ${picked.cards.length} hoạt động`);
    } catch (error) {
      setText('#newError', 'Chưa tạo được: ' + (error?.message ?? 'lỗi không rõ'));
    } finally {
      setBusy(false, $('#newSubmit'));
    }
  });

  return { openDelete, openNewTrip };
}
