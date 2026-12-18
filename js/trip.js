// The trip as a whole: its title, date range and backup file. Pure.
import { normalizeCard, normalizeDay } from './model.js';
import { parseDate } from './dates.js';

const BACKUP_FORMAT = 'trip-backup';

/** The trip's own name, else the places named by its days: "Việt Nam → Thượng Hải" gives two places. */
export function tripTitle(name, days) {
  if (name) return name;
  const places = (days ?? []).flatMap((d) => String(d?.label ?? '').split(/→|->/)).map((p) => p.trim()).filter(Boolean);
  return [...new Set(places)].join(', ') || 'Lịch trình';
}

/** "10 – 16/12/2026"; the month and year are repeated only when they differ. */
export function tripRange(days) {
  const dates = (days ?? []).map((d) => d?.date).filter(Boolean).sort();
  if (!dates.length) return '';
  const a = parseDate(dates[0]);
  const b = parseDate(dates[dates.length - 1]);
  const end = `${b.d}/${b.m}/${b.y}`;
  if (dates[0] === dates[dates.length - 1]) return end;
  if (a.y !== b.y) return `${a.d}/${a.m}/${a.y} – ${end}`;
  if (a.m !== b.m) return `${a.d}/${a.m} – ${end}`;
  return `${a.d} – ${end}`;
}

/** A trip from raw data: normalized days and cards, without document ids. */
export function cleanTrip(raw) {
  return {
    name: typeof raw?.name === 'string' ? raw.name.trim() : '',
    days: (raw?.days ?? []).map((d) => normalizeDay(d, d?.date)).filter((d) => d.date),
    cards: (raw?.cards ?? []).map((c) => {
      const { id, ...rest } = normalizeCard(c, '');
      return rest;
    }),
  };
}

export function toBackup(trip) {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, ...cleanTrip(trip) }, null, 1);
}

export function fromBackup(text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Handled below like any other foreign file
  }
  if (data?.format !== BACKUP_FORMAT || !Array.isArray(data?.days) || !Array.isArray(data?.cards)) {
    throw new Error('File .json này không phải file backup của trang.');
  }
  const trip = cleanTrip(data);
  if (!trip.days.length && !trip.cards.length) throw new Error('File backup này trống.');
  return trip;
}

export function backupFileName(trip) {
  const first = (trip?.days ?? []).map((d) => d?.date).filter(Boolean).sort()[0];
  return first ? `trip-${first}.json` : 'trip.json';
}

/** True when every day and card of `trip` is already in `backup`, as it is. */
export function isCovered(trip, backup) {
  if (!backup) return false;
  const a = cleanTrip(trip);
  const b = cleanTrip(backup);
  return ['days', 'cards'].every((key) => {
    const saved = new Set(b[key].map((x) => JSON.stringify(x)));
    return a[key].every((x) => saved.has(JSON.stringify(x)));
  });
}
