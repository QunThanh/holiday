// Diacritic-insensitive search and safe highlighting. Pure.
import { CATEGORIES } from './categories.js';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

function normChar(ch) {
  return ch.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

/** Lowercase, strip Vietnamese diacritics, map đ to d. */
export function normalize(text) {
  let out = '';
  for (const ch of String(text ?? '')) out += normChar(ch);
  return out;
}

export function queryTokens(query) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

export function cardHaystack(card, day) {
  const parts = [
    card?.title?.vi, card?.title?.en, card?.title?.zh, card?.note, CATEGORIES[card?.category], card?.addedBy,
    day?.label, day?.alt,
    ...(card?.places ?? []).flatMap((p) => [p?.name?.vi, p?.name?.en, p?.name?.zh, p?.address, p?.addressZh]),
    ...(card?.links ?? []).map((l) => l?.label),
    ...(card?.codes ?? []).flatMap((c) => [c?.label, c?.value]),
    ...(card?.warnings ?? []),
  ];
  return normalize(parts.filter(Boolean).join(' '));
}

/** Every token must appear (AND). No tokens always matches. */
export function cardMatches(card, day, tokens) {
  if (!tokens?.length) return true;
  const hay = cardHaystack(card, day);
  return tokens.every((t) => hay.includes(t));
}

/** Escape text and wrap token matches in <mark>, mapping normalized indexes back to the original. */
export function highlightHtml(text, tokens) {
  const raw = String(text ?? '');
  if (!tokens?.length || !raw) return escapeHtml(raw);

  const chars = Array.from(raw);
  let norm = '';
  const map = [];
  chars.forEach((ch, i) => {
    for (const n of normChar(ch)) {
      norm += n;
      map.push(i);
    }
  });

  const ranges = [];
  tokens.forEach((t) => {
    if (!t) return;
    let from = norm.indexOf(t);
    while (from !== -1) {
      ranges.push([map[from], map[from + t.length - 1] + 1]);
      from = norm.indexOf(t, from + 1);
    }
  });
  if (!ranges.length) return escapeHtml(raw);

  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  ranges.forEach((r) => {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) {
      last[1] = Math.max(last[1], r[1]);
      return;
    }
    merged.push([...r]);
  });

  let out = '';
  let pos = 0;
  merged.forEach(([s, e]) => {
    out += escapeHtml(chars.slice(pos, s).join('')) + '<mark>' + escapeHtml(chars.slice(s, e).join('')) + '</mark>';
    pos = e;
  });
  return out + escapeHtml(chars.slice(pos).join(''));
}
