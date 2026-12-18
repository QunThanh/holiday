// Edit mode sheets: login, card form, delete confirm and day form.
import { escapeHtml as esc } from './search.js';
import { buildCardData, saveMode, CATEGORIES } from './model.js';
import { orderAfterLast } from './order.js';
import { nextDate, TIMEZONES, isValidTz } from './dates.js';
import { shortDay } from './render.js';
import { tripAuthors } from './authors.js';

const $ = (sel) => document.querySelector(sel);
const AUTHOR_STORAGE_KEY = 'trip.lastAuthor';

// The person who adds a new card is usually the one who added the previous one
function lastAuthor() {
  try {
    return localStorage.getItem(AUTHOR_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberAuthor(name) {
  try {
    if (name) localStorage.setItem(AUTHOR_STORAGE_KEY, name);
  } catch {
    // Private mode: nothing to remember
  }
}

function authorOptions(cards) {
  return tripAuthors(cards).map((n) => `<option value="${esc(n)}"></option>`).join('');
}

/** Options of a timezone select; a zone outside the list (set by hand) is kept as is. */
export function tzOptions(selected) {
  const known = TIMEZONES.some((z) => z.tz === selected);
  const extra = !known && isValidTz(selected) ? [{ tz: selected, label: selected }] : [];
  return [...TIMEZONES, ...extra]
    .map((z) => `<option value="${esc(z.tz)}"${z.tz === selected ? ' selected' : ''}>${esc(z.label)}</option>`).join('');
}

function placeFieldset(p, index) {
  return `<fieldset class="group place-fs">
    <legend>Địa điểm ${index + 1}</legend>
    <label class="field"><span>Tên tiếng Việt</span><input data-f="vi" value="${esc(p?.name?.vi)}"></label>
    <label class="field"><span>Tên tiếng Anh</span><input data-f="en" value="${esc(p?.name?.en)}"></label>
    <label class="field"><span>Tên tiếng Trung</span><input data-f="zh" lang="zh" value="${esc(p?.name?.zh)}"></label>
    <label class="field"><span>Địa chỉ</span><input data-f="address" value="${esc(p?.address)}"></label>
    <label class="field"><span>Địa chỉ tiếng Trung</span><input data-f="addressZh" lang="zh" value="${esc(p?.addressZh)}"></label>
    <label class="field"><span>Từ khoá tìm trên bản đồ (ở Trung Quốc nên dùng tiếng Trung)</span><input data-f="amapQuery" lang="zh" value="${esc(p?.amapQuery)}"></label>
    <div class="row2">
      <label class="field"><span>Cách KS (km)</span><input data-f="distanceKm" inputmode="decimal" value="${esc(p?.distanceKm ?? '')}"></label>
      <label class="field"><span>Tính từ</span><input data-f="distanceFrom" placeholder="KS Thượng Hải" value="${esc(p?.distanceFrom)}"></label>
    </div>
    <button class="link-btn danger" type="button" data-act="remove-fs">Bỏ địa điểm này</button>
  </fieldset>`;
}

function linkFieldset(l, index) {
  return `<fieldset class="group link-fs">
    <legend>Link ${index + 1}</legend>
    <label class="field"><span>Tên hiển thị</span><input data-f="label" value="${esc(l?.label)}"></label>
    <label class="field"><span>Địa chỉ link</span><input data-f="url" type="url" inputmode="url" value="${esc(l?.url)}"></label>
    <button class="link-btn danger" type="button" data-act="remove-fs">Bỏ link này</button>
  </fieldset>`;
}

const readField = (fs, key) => fs?.querySelector?.(`[data-f="${key}"]`)?.value ?? '';

function readCardForm() {
  return {
    date: $('#fDate')?.value ?? '',
    timeStart: $('#fStart')?.value ?? '',
    timeEnd: $('#fEnd')?.value ?? '',
    category: $('#fCat')?.value ?? 'other',
    title: { vi: $('#fVi')?.value ?? '', en: $('#fEn')?.value ?? '', zh: $('#fZh')?.value ?? '' },
    places: Array.from(document.querySelectorAll('#fPlaces .place-fs')).map((fs) => ({
      name: { vi: readField(fs, 'vi'), en: readField(fs, 'en'), zh: readField(fs, 'zh') },
      address: readField(fs, 'address'),
      addressZh: readField(fs, 'addressZh'),
      amapQuery: readField(fs, 'amapQuery'),
      distanceKm: readField(fs, 'distanceKm'),
      distanceFrom: readField(fs, 'distanceFrom'),
    })),
    note: $('#fNote')?.value ?? '',
    addedBy: $('#fBy')?.value ?? '',
    warnings: $('#fWarn')?.value ?? '',
    codes: $('#fCodes')?.value ?? '',
    links: Array.from(document.querySelectorAll('#fLinks .link-fs')).map((fs) => ({
      label: readField(fs, 'label'),
      url: readField(fs, 'url'),
    })),
  };
}

/**
 * @param {{store: object, getState: () => object, toast: (msg: string) => void, onOpenDay: (date: string, cardId?: string) => void}} opts
 */
export function initEditor({ store, getState, toast, onOpenDay }) {
  let editingCardId = null;
  let deletingId = null;
  let dayMode = 'add';
  let busy = false;

  const cardsOfDay = (date) => (getState()?.cards ?? []).filter((c) => c?.date === date);

  // ---------- Login ----------
  function openLogin() {
    const pw = $('#pw');
    if (pw) pw.value = '';
    const err = $('#pwError');
    if (err) err.textContent = '';
    $('#dlgLogin')?.showModal();
  }

  $('#formLogin')?.addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (busy) return;
    busy = true;
    const err = $('#pwError');
    try {
      const ok = await store.signIn($('#pw')?.value ?? '');
      if (!ok) {
        if (err) err.textContent = 'Sai mật khẩu. Kiểm tra lại rồi thử lần nữa.';
        return;
      }
      $('#dlgLogin')?.close();
      toast('Đã vào chế độ chỉnh sửa');
    } catch (error) {
      if (err) err.textContent = 'Không đăng nhập được: ' + (error?.message ?? 'lỗi không rõ');
    } finally {
      busy = false;
    }
  });

  // ---------- Card form ----------
  function openCardForm(id, date) {
    const state = getState();
    const card = id ? state?.cards?.find((c) => c?.id === id) : null;
    editingCardId = card?.id ?? null;
    const targetDate = card?.date ?? date ?? state?.activeDate ?? '';
    $('#cardFormTitle').textContent = card ? 'Sửa hoạt động' : 'Thêm hoạt động';
    $('#cardSubmit').textContent = card ? 'Lưu thay đổi' : 'Thêm hoạt động';

    const dayOptions = (state?.days ?? []).map((d) => `<option value="${esc(d?.date)}"${d?.date === targetDate ? ' selected' : ''}>${esc(shortDay(d?.date))}${d?.label ? ', ' + esc(d.label) : ''}</option>`).join('');
    const catOptions = Object.entries(CATEGORIES)
      .map(([k, v]) => `<option value="${k}"${(card?.category ?? 'sight') === k ? ' selected' : ''}>${v}</option>`).join('');

    $('#cardFormBody').innerHTML = `
      <label class="field"><span>Ngày</span><select id="fDate">${dayOptions}</select></label>
      <div class="row2">
        <label class="field"><span>Bắt đầu</span><input id="fStart" type="time" value="${esc(card?.timeStart ?? '')}"></label>
        <label class="field"><span>Kết thúc</span><input id="fEnd" type="time" value="${esc(card?.timeEnd ?? '')}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Loại</span><select id="fCat">${catOptions}</select></label>
        <label class="field"><span>Người thêm</span><input id="fBy" list="authorList" autocomplete="off" value="${esc(card?.addedBy ?? lastAuthor())}"><datalist id="authorList">${authorOptions(state?.cards)}</datalist></label>
      </div>
      <label class="field"><span>Tên tiếng Việt (bắt buộc)</span><input id="fVi" value="${esc(card?.title?.vi)}"></label>
      <label class="field"><span>Tên tiếng Anh</span><input id="fEn" value="${esc(card?.title?.en)}"></label>
      <label class="field"><span>Tên tiếng Trung</span><input id="fZh" lang="zh" value="${esc(card?.title?.zh)}"></label>
      <div id="fPlaces">${(card?.places ?? []).map(placeFieldset).join('')}</div>
      <button class="link-btn" type="button" data-act="add-place">+ Thêm địa điểm</button>
      <label class="field" style="margin-top:8px"><span>Ghi chú</span><textarea id="fNote">${esc(card?.note)}</textarea></label>
      <label class="field"><span>Mã để copy (mỗi dòng "tên: mã", ví dụ "Mã đặt chỗ: ABC123")</span><textarea id="fCodes">${esc((card?.codes ?? []).map((c) => (c?.label ? c.label + ': ' : '') + (c?.value ?? '')).join('\n'))}</textarea></label>
      <label class="field"><span>Cảnh báo ! (mỗi dòng một ý, xoá dòng khi đã kiểm tra xong)</span><textarea id="fWarn">${esc((card?.warnings ?? []).join('\n'))}</textarea></label>
      <div id="fLinks">${(card?.links ?? []).map(linkFieldset).join('')}</div>
      <button class="link-btn" type="button" data-act="add-link">+ Thêm link</button>
      <p class="error" id="cardError" aria-live="polite"></p>`;
    $('#dlgCard')?.showModal();
  }

  $('#cardFormBody')?.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-act]');
    if (!btn) return;
    const act = btn.dataset?.act;
    if (act === 'add-place' || act === 'add-link') {
      const box = $(act === 'add-place' ? '#fPlaces' : '#fLinks');
      if (!box) return;
      const html = act === 'add-place' ? placeFieldset(null, box.children.length) : linkFieldset(null, box.children.length);
      box.insertAdjacentHTML('beforeend', html);
      box.lastElementChild?.querySelector('input')?.focus();
      return;
    }
    if (act === 'remove-fs') btn.closest('fieldset')?.remove();
  });

  $('#formCard')?.addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (busy) return;
    const err = $('#cardError');
    const result = buildCardData(readCardForm());
    if (!result.ok) {
      if (err) err.textContent = result.error;
      $('#fVi')?.focus();
      return;
    }

    const data = result.data;
    rememberAuthor(data.addedBy);
    const existing = getState()?.cards?.find((c) => c?.id === editingCardId);
    if (saveMode(editingCardId, existing) === 'gone') {
      if (err) err.textContent = 'Hoạt động này vừa bị người khác xoá. Đóng form để xem lịch mới.';
      return;
    }
    busy = true;
    try {
      if (existing) {
        const patch = { ...data };
        if (existing.date !== data.date || existing.orphan) patch.order = orderAfterLast(cardsOfDay(data.date));
        await store.updateCard(existing.id, patch);
        $('#dlgCard')?.close();
        toast('Đã lưu thay đổi');
        if (existing.date !== data.date) onOpenDay(data.date, existing.id);
        return;
      }
      const newId = await store.addCard({ ...data, order: orderAfterLast(cardsOfDay(data.date)) });
      $('#dlgCard')?.close();
      toast('Đã thêm hoạt động');
      onOpenDay(data.date, newId);
    } catch (error) {
      if (err) err.textContent = 'Không lưu được: ' + (error?.message ?? 'lỗi không rõ');
    } finally {
      busy = false;
    }
  });

  // ---------- Delete ----------
  function askDelete(id) {
    const card = getState()?.cards?.find((c) => c?.id === id);
    if (!card) return;
    deletingId = id;
    $('#confirmText').textContent = `"${card?.title?.vi ?? ''}" sẽ bị xoá khỏi lịch của cả nhóm. Không hoàn tác được.`;
    const dlg = $('#dlgConfirm');
    if (!dlg) return;
    dlg.returnValue = '';
    dlg.showModal();
  }

  $('#dlgConfirm')?.addEventListener('close', async () => {
    const id = deletingId;
    deletingId = null;
    if ($('#dlgConfirm')?.returnValue !== 'ok' || !id) return;
    try {
      await store.deleteCard(id);
      toast('Đã xoá hoạt động');
    } catch (error) {
      toast('Không xoá được: ' + (error?.message ?? 'lỗi không rõ'));
    }
  });

  // ---------- Day form ----------
  function openDayForm(date) {
    const state = getState();
    const day = date ? state?.days?.find((d) => d?.date === date) : null;
    dayMode = day ? 'edit' : 'add';
    const lastDay = state?.days?.[(state?.days?.length ?? 0) - 1];
    const lastDate = lastDay?.date;
    $('#dayFormTitle').textContent = day ? 'Đổi tên ngày' : 'Thêm ngày';
    const dateInput = $('#dDate');
    if (dateInput) {
      dateInput.value = day?.date ?? (lastDate ? nextDate(lastDate) : '');
      dateInput.disabled = !!day;
    }
    const label = $('#dLabel');
    if (label) label.value = day?.label ?? '';
    const tz = $('#dTz');
    if (tz) tz.innerHTML = tzOptions(day?.tz ?? lastDay?.tz ?? 'Asia/Ho_Chi_Minh');
    const err = $('#dayError');
    if (err) err.textContent = '';
    $('#dlgDay')?.showModal();
  }

  $('#formDay')?.addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    if (busy) return;
    const err = $('#dayError');
    const date = $('#dDate')?.value ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (err) err.textContent = 'Chọn ngày hợp lệ.';
      return;
    }
    const existing = getState()?.days?.find((d) => d?.date === date);
    if (dayMode === 'add' && existing) {
      if (err) err.textContent = 'Ngày này đã có trong lịch.';
      return;
    }
    busy = true;
    try {
      await store.saveDay({ date, label: ($('#dLabel')?.value ?? '').trim(), alt: existing?.alt ?? '', tz: $('#dTz')?.value || 'Asia/Ho_Chi_Minh' });
      $('#dlgDay')?.close();
      toast(dayMode === 'add' ? 'Đã thêm ngày' : 'Đã đổi tên ngày');
      onOpenDay(date);
    } catch (error) {
      if (err) err.textContent = 'Không lưu được: ' + (error?.message ?? 'lỗi không rõ');
    } finally {
      busy = false;
    }
  });

  return { openLogin, openCardForm, askDelete, openDayForm };
}
