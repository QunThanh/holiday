// Date and time helpers. Pure functions, no DOM.

export const TZ_OFFSET_HOURS = { 'Asia/Shanghai': 8, 'Asia/Ho_Chi_Minh': 7 };
export const DAY_COLORS = ['#7A8594', '#1F6FB2', '#4E8F2F', '#C97700', '#7B4FA8', '#0E8A83', '#B5446E'];
export const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const WEEKDAY_LONG = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const DAY_MS = 86400000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse 'YYYY-MM-DD'; invalid input falls back to 1970-01-01. */
export function parseDate(date) {
  const match = DATE_RE.exec(String(date ?? ''));
  if (!match) return { y: 1970, m: 1, d: 1 };
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayIndex(date) {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Convert a wall-clock date + 'HH:mm' in a timezone to epoch ms. Unknown tz uses +8. */
export function toAbsMs(date, hhmm, tz) {
  const { y, m, d } = parseDate(date);
  const [h, mi] = String(hhmm ?? '00:00').split(':').map(Number);
  const offset = TZ_OFFSET_HOURS[tz] ?? 8;
  return Date.UTC(y, m - 1, d, h || 0, mi || 0) - offset * 3600000;
}

/** The trip day (in its own timezone) that contains nowMs, or null. */
export function todayDate(days, nowMs) {
  const found = (days ?? []).find((day) => {
    if (!day?.date) return false;
    const start = toAbsMs(day.date, '00:00', day?.tz);
    return nowMs >= start && nowMs < start + DAY_MS;
  });
  return found?.date ?? null;
}

export function dayColor(index) {
  const i = Number.isInteger(index) && index >= 0 ? index : 0;
  return DAY_COLORS[i % DAY_COLORS.length];
}

/** 'YYYY-MM-DD' plus one day. */
export function nextDate(date) {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
