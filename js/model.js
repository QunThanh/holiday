// Normalize data coming from Firestore / seed.json and build card data from form values. Pure.
import { CATEGORIES } from './categories.js';
import { TZ_OFFSET_HOURS } from './dates.js';

export { CATEGORIES };

const TIME_RE = /^\d{2}:\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v) => (typeof v === 'string' ? v : '');
const trimmed = (v) => str(v).trim();
const timeOrNull = (v) => (TIME_RE.test(trimmed(v)) ? trimmed(v) : null);
const safeUrl = (v) => (/^https?:\/\//i.test(trimmed(v)) ? trimmed(v) : '');

function names(raw) {
  return { vi: str(raw?.vi), en: str(raw?.en), zh: str(raw?.zh) };
}

export function normalizePlace(raw) {
  return {
    name: names(raw?.name),
    address: str(raw?.address),
    addressZh: str(raw?.addressZh),
    amapQuery: str(raw?.amapQuery),
  };
}

function normalizeLinks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((l) => ({ label: str(l?.label), url: safeUrl(l?.url) }))
    .filter((l) => l.url);
}

export function normalizeCard(raw, id) {
  const order = Number(raw?.order);
  return {
    id: String(id ?? ''),
    date: DATE_RE.test(str(raw?.date)) ? raw.date : '',
    order: Number.isFinite(order) ? order : 0,
    timeStart: timeOrNull(raw?.timeStart),
    timeEnd: timeOrNull(raw?.timeEnd),
    category: Object.hasOwn(CATEGORIES, raw?.category ?? '') ? raw.category : 'other',
    title: names(raw?.title),
    places: Array.isArray(raw?.places) ? raw.places.map(normalizePlace) : [],
    note: str(raw?.note),
    links: normalizeLinks(raw?.links),
  };
}

// `tz` is what the app writes; `timezone` is the spec's name, accepted for hand-edited documents
function pickTimezone(raw) {
  const candidates = [raw?.tz, raw?.timezone];
  return candidates.find((tz) => Object.hasOwn(TZ_OFFSET_HOURS, tz ?? '')) ?? 'Asia/Shanghai';
}

export function normalizeDay(raw, id) {
  const date = DATE_RE.test(str(id)) ? id : str(raw?.date);
  return {
    date,
    label: str(raw?.label),
    alt: str(raw?.alt),
    tz: pickTimezone(raw),
  };
}

/** Days sorted by date, plus implicit days for card dates that have no day document. */
export function mergeDays(days, cards) {
  const byDate = new Map();
  (days ?? []).forEach((d) => {
    if (d?.date) byDate.set(d.date, d);
  });
  (cards ?? []).forEach((c) => {
    if (!c?.date || byDate.has(c.date)) return;
    byDate.set(c.date, { date: c.date, label: '', alt: '', tz: 'Asia/Shanghai' });
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Validate and clean card form values. */
export function buildCardData(values) {
  const vi = trimmed(values?.title?.vi);
  if (!vi) return { ok: false, error: 'Cần nhập tên tiếng Việt.' };

  const places = (values?.places ?? [])
    .map((p) => ({
      name: { vi: trimmed(p?.name?.vi), en: trimmed(p?.name?.en), zh: trimmed(p?.name?.zh) },
      address: trimmed(p?.address),
      addressZh: trimmed(p?.addressZh),
      amapQuery: trimmed(p?.amapQuery),
    }))
    .filter((p) => p.name.vi || p.name.en || p.name.zh || p.address || p.addressZh);

  const links = (values?.links ?? [])
    .map((l) => ({ label: trimmed(l?.label), url: safeUrl(l?.url) }))
    .filter((l) => l.url);

  return {
    ok: true,
    data: {
      date: trimmed(values?.date),
      timeStart: timeOrNull(values?.timeStart),
      timeEnd: timeOrNull(values?.timeEnd),
      category: Object.hasOwn(CATEGORIES, values?.category ?? '') ? values.category : 'other',
      title: { vi, en: trimmed(values?.title?.en), zh: trimmed(values?.title?.zh) },
      places,
      note: trimmed(values?.note),
      links,
    },
  };
}

export function isFirebaseConfigured(config) {
  const apiKey = str(config?.apiKey);
  const projectId = str(config?.projectId);
  if (!apiKey || !projectId) return false;
  return !apiKey.startsWith('YOUR_') && !projectId.startsWith('YOUR_');
}

/** An empty result served only from the local cache means "no data yet", not "the trip is empty". */
export function isProvisionalEmpty(data) {
  if (!data?.fromCache) return false;
  return !(data?.days?.length) && !(data?.cards?.length);
}

/** Cards without a valid date are shown under the first day (flagged) so an editor can fix them. */
export function placeOrphanCards(cards, days) {
  const firstDate = days?.[0]?.date;
  if (!firstDate) return cards ?? [];
  return (cards ?? []).map((c) => (DATE_RE.test(c?.date ?? '') ? c : { ...c, date: firstDate, orphan: true }));
}

/** Date from a location hash; malformed escapes give ''. */
export function dateFromHash(hash) {
  try {
    return decodeURIComponent(String(hash ?? '').replace(/^#/, ''));
  } catch {
    return '';
  }
}

/** How to save the card form: a new card, an update, or the card was deleted meanwhile. */
export function saveMode(editingCardId, existingCard) {
  if (!editingCardId) return 'add';
  return existingCard ? 'update' : 'gone';
}

/** Edit tools are live only for a signed-in editor looking at real (not sample) data. */
export function canEdit(state) {
  return !!state?.editing && !state?.showingSample;
}
