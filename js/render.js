// HTML string builders for the timeline. Pure: no DOM access.
import { escapeHtml as esc, highlightHtml, cardMatches } from './search.js';
import { parseDate, weekdayIndex, dayColor, WEEKDAY_SHORT, WEEKDAY_LONG } from './dates.js';
import { computeStatuses } from './status.js';
import { isAppLink } from './amap.js';
import { mapLink } from './maps.js';
import { authorSlot } from './authors.js';

const ICONS = {
  transport: '<path d="M6 16V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v9M6 12h12M8 20l1-3M16 20l-1-3M6 16h12"/>',
  food: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 4v4M12 3v5M16 4v4"/>',
  sight: '<path d="M3 20h18M5 20V10l7-5 7 5v10M10 20v-5h4v5"/>',
  hotel: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01"/>',
  shopping: '<path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2"/>',
  other: '<circle cx="12" cy="12" r="4"/>',
};
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/></svg>';
const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const GRIP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

const icon = (cat) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[cat] ?? ICONS.other}</svg>`;

export function sortByOrder(cards) {
  return [...(cards ?? [])].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));
}

export function dayTitle(date) {
  const { d, m } = parseDate(date);
  return `${WEEKDAY_LONG[weekdayIndex(date)]}, ${d}/${m}`;
}

export function shortDay(date) {
  const { d, m } = parseDate(date);
  return `${WEEKDAY_SHORT[weekdayIndex(date)]} ${d}/${m}`;
}

function copyButton(cardId, placeIndex) {
  return `<button class="btn-copy" type="button" data-act="copy" data-id="${esc(cardId)}" data-pi="${placeIndex}" aria-haspopup="menu" aria-expanded="false">Copy${CHEVRON}</button>`;
}

export function renderTabs(days, activeDate, today, editing) {
  const tabs = (days ?? []).map((d, i) => {
    if (!d?.date) return '';
    const { d: dayNum, m } = parseDate(d.date);
    const isToday = d.date === today;
    return `<button class="tab" role="tab" type="button" data-date="${esc(d.date)}" aria-selected="${d.date === activeDate}" style="--tab-color:${dayColor(i)}" aria-label="${WEEKDAY_LONG[weekdayIndex(d.date)]} ${dayNum}/${m}${isToday ? ', hôm nay' : ''}">${isToday ? '<span class="today-dot" aria-hidden="true"></span>' : ''}<span class="wd">${WEEKDAY_SHORT[weekdayIndex(d.date)]}</span><span class="dn">${dayNum}/${m}</span></button>`;
  }).join('');
  const add = `<button class="tab tab-add" type="button" data-act="add-day" aria-label="Thêm ngày"${editing ? '' : ' tabindex="-1"'}>+</button>`;
  return tabs + add;
}

/** "~1,2 km từ KS Thượng Hải", or the free text alone (e.g. "Trong Ô Trấn"); '' when unknown. */
export function distanceLabel(p) {
  const from = p?.distanceFrom ?? '';
  if (typeof p?.distanceKm === 'number') return `~${String(p.distanceKm).replace('.', ',')} km từ ${from || 'khách sạn'}`;
  return from;
}

function distanceChip(p) {
  const label = distanceLabel(p);
  if (!label) return '';
  return `<span class="chip dist" title="Khoảng cách đường chim bay">${esc(label)}</span>`;
}

function authorChip(card, tokens, authors) {
  if (!card?.addedBy) return '';
  return `<span class="chip who" data-slot="${authorSlot(card.addedBy, authors)}" title="Người thêm">${highlightHtml(card.addedBy, tokens)}</span>`;
}

function warningsHtml(card, tokens) {
  const list = (card?.warnings ?? []).filter(Boolean);
  if (!list.length) return '';
  return `<ul class="warns" aria-label="Cảnh báo">${list.map((w) => `<li><b class="warn-mark" aria-hidden="true">!</b><span>${highlightHtml(w, tokens)}</span></li>`).join('')}</ul>`;
}

function mapButton(p, day) {
  const { url, label } = mapLink(p, { day });
  const target = isAppLink(url) ? '' : ' target="_blank" rel="noopener"';
  return `<a class="amap" href="${esc(url)}"${target}>${PIN}${label}</a>`;
}

function renderPlace(card, p, pi, tokens, day) {
  return `<li class="place">
    <div class="place-info">
      <div class="place-name">${highlightHtml(p?.name?.vi || p?.name?.en || p?.name?.zh, tokens)}</div>
      ${distanceChip(p)}
      ${p?.name?.zh ? `<div class="place-alt zh" lang="zh">${highlightHtml(p.name.zh, tokens)}</div>` : ''}
      ${p?.address ? `<div class="place-addr">${highlightHtml(p.address, tokens)}</div>` : ''}
      ${p?.addressZh ? `<div class="place-addr zh" lang="zh">${highlightHtml(p.addressZh, tokens)}</div>` : ''}
    </div>
    <div class="place-actions">
      ${mapButton(p, day)}
      ${copyButton(card.id, pi)}
    </div>
  </li>`;
}

export function renderStop(card, status, opts) {
  if (!card?.id) return '';
  const tokens = opts?.tokens ?? [];
  const places = card?.places ?? [];
  const expanded = !!opts?.expanded || tokens.length > 0;
  const visible = expanded ? places : places.slice(0, 2);
  const hidden = places.length - visible.length;

  const time = card?.timeStart
    ? `<span class="t1">${esc(card.timeStart)}</span>${card?.timeEnd ? `<span class="t2">${esc(card.timeEnd)}</span>` : ''}`
    : '<span class="t0">Chưa<br>có giờ</span>';

  const placesHtml = places.length
    ? `<ul class="places">${visible.map((p, pi) => renderPlace(card, p, pi, tokens, opts?.day)).join('')}${hidden > 0 ? `<li><button class="more" type="button" data-act="more" data-id="${esc(card.id)}">Xem thêm ${hidden} lựa chọn</button></li>` : ''}</ul>`
    : '';

  const links = (card?.links ?? []).filter((l) => l?.url);
  const linksHtml = links.length
    ? `<div class="links">${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${highlightHtml(l?.label || l.url, tokens)}</a>`).join('')}</div>`
    : '';
  const codes = (card?.codes ?? []).filter((c) => c?.value);
  const codesHtml = codes.length
    ? `<div class="codes">${codes.map((c, ci) => `<button class="code" type="button" data-act="copy-code" data-id="${esc(card.id)}" data-ci="${ci}" aria-label="Copy ${esc(c?.label ? c.label + ' ' : '')}${esc(c.value)}">${c?.label ? `<span class="code-label">${highlightHtml(c.label, tokens)}</span>` : ''}<span class="code-val">${highlightHtml(c.value, tokens)}</span>${COPY_ICON}</button>`).join('')}</div>`
    : '';
  const statusClass = status === 'past' ? ' is-past' : status === 'now' ? ' is-now' : '';

  return `<li class="stop${statusClass}" data-id="${esc(card.id)}">
    <div class="stop-time">${time}<button class="handle" type="button" aria-label="Kéo để đổi chỗ">${GRIP}</button></div>
    <div class="stop-rail"><span class="dot"></span></div>
    <div class="stop-body">
      ${status === 'now' ? '<div class="now-tag">Đang diễn ra</div>' : ''}
      <h3 class="stop-title">${icon(card?.category)}<span>${highlightHtml(card?.title?.vi || card?.title?.en, tokens)}${authorChip(card, tokens, opts?.authors)}</span>${places.length ? '' : copyButton(card.id, -1)}</h3>
      ${card?.title?.zh ? `<p class="stop-sub zh" lang="zh">${highlightHtml(card.title.zh, tokens)}</p>` : ''}
      ${codesHtml}
      ${warningsHtml(card, tokens)}
      ${card?.orphan ? '<p class="note">Hoạt động này chưa có ngày hợp lệ, bấm Sửa để chọn ngày.</p>' : ''}
      ${placesHtml}
      ${card?.note ? `<p class="note">${highlightHtml(card.note, tokens)}</p>` : ''}
      ${linksHtml}
      <div class="tools">
        <button class="tool" type="button" data-act="edit" data-id="${esc(card.id)}">Sửa</button>
        <button class="tool danger" type="button" data-act="delete" data-id="${esc(card.id)}">Xoá</button>
      </div>
    </div>
  </li>`;
}

export function renderDay(opts) {
  const day = opts?.day;
  if (!day?.date) return '';
  const cards = opts?.cards ?? [];
  const statuses = opts?.statuses ?? new Map();
  const expandedIds = opts?.expandedIds ?? new Set();
  const { d: dayNum } = parseDate(day.date);
  const meta = [day?.label, cards.length ? `${cards.length} hoạt động` : ''].filter(Boolean).join(', ');

  const list = cards.length
    ? `<ol class="stops" data-date="${esc(day.date)}">${cards.map((c) => renderStop(c, statuses.get(c?.id), { tokens: opts?.tokens ?? [], expanded: expandedIds.has(c?.id), day, authors: opts?.authors })).join('')}</ol>`
    : '<p class="empty">Chưa có hoạt động nào cho ngày này.</p>';

  return `<div class="day-head">
      <div class="day-num" aria-hidden="true">${dayNum}</div>
      <div class="day-meta"><h2>${esc(dayTitle(day.date))}</h2>${meta ? `<p>${esc(meta)}</p>` : ''}</div>
      <button class="tool rename-day" type="button" data-act="rename-day" data-date="${esc(day.date)}">Đổi tên</button>
    </div>
    ${list}
    <button class="add-stop" type="button" data-act="add" data-date="${esc(day.date)}">+ Thêm hoạt động</button>`;
}

export function renderResults(opts) {
  const days = opts?.days ?? [];
  const tokens = opts?.tokens ?? [];
  let total = 0;
  let dayCount = 0;

  const groups = days.map((day, i) => {
    const dayCards = sortByOrder((opts?.cards ?? []).filter((c) => c?.date === day?.date));
    const hits = dayCards.filter((c) => cardMatches(c, day, tokens));
    if (!hits.length) return '';
    total += hits.length;
    dayCount += 1;
    const statuses = computeStatuses(dayCards, day, opts?.nowMs ?? 0);
    return `<section class="result-group" style="--line:${dayColor(i)}">
      <button class="result-day" type="button" data-act="goto-day" data-date="${esc(day.date)}" data-id="${esc(hits[0]?.id ?? '')}"><b>${esc(dayTitle(day.date))}</b><span>${esc(day?.label)}</span></button>
      <ol class="stops">${hits.map((c) => renderStop(c, statuses.get(c.id), { tokens, expanded: true, day, authors: opts?.authors })).join('')}</ol>
    </section>`;
  }).join('');

  if (!total) {
    return { html: `<p class="empty">Không tìm thấy "${esc(opts?.query ?? '')}". Thử từ khác, không cần gõ dấu.</p>`, total, dayCount };
  }
  return { html: groups, total, dayCount };
}
