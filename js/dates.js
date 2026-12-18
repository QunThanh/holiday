// Date and time helpers. Pure functions, no DOM.
import { normalize } from './search.js';

// Countries offered in the forms. Aliases are matched as whole words; see aliasAt for diacritics.
export const TIMEZONES = [
  { tz: 'Asia/Ho_Chi_Minh', label: 'Việt Nam', aliases: ['vietnam', 'việt nam', 'hà nội', 'hanoi', 'sài gòn', 'saigon', 'hồ chí minh', 'tphcm', 'đà nẵng', 'đà lạt', 'dalat', 'hội an', 'nha trang', 'phú quốc', 'huế', 'sapa', 'sa pa', 'hạ long', 'vũng tàu', 'quy nhơn', 'hà giang', 'cần thơ', 'ninh bình', 'hải phòng'] },
  { tz: 'Asia/Shanghai', label: 'Trung Quốc', aliases: ['china', 'trung quốc', 'shanghai', 'thượng hải', 'beijing', 'bắc kinh', 'hangzhou', 'hàng châu', 'wuzhen', 'ô trấn', 'suzhou', 'tô châu', 'nanjing', 'nam kinh', 'guangzhou', 'quảng châu', 'shenzhen', 'thâm quyến', 'chengdu', 'thành đô', 'chongqing', 'trùng khánh', 'xian', 'tây an', 'zhangjiajie', 'trương gia giới', 'lijiang', 'lệ giang', 'kunming', 'côn minh', 'guilin', 'quế lâm'] },
  { tz: 'Asia/Hong_Kong', label: 'Hồng Kông', aliases: ['hong kong', 'hongkong', 'macau', 'macao', 'ma cao'] },
  { tz: 'Asia/Taipei', label: 'Đài Loan', aliases: ['taiwan', 'đài loan', 'taipei', 'đài bắc', 'kaohsiung', 'cao hùng', 'taichung', 'đài trung'] },
  { tz: 'Asia/Tokyo', label: 'Nhật Bản', aliases: ['japan', 'nhật bản', 'tokyo', 'osaka', 'kyoto', 'nara', 'kobe', 'fukuoka', 'sapporo', 'hokkaido', 'nagoya', 'okinawa'] },
  { tz: 'Asia/Seoul', label: 'Hàn Quốc', aliases: ['korea', 'hàn quốc', 'seoul', 'busan', 'jeju'] },
  { tz: 'Asia/Bangkok', label: 'Thái Lan', aliases: ['thailand', 'thái lan', 'bangkok', 'phuket', 'chiang mai', 'pattaya', 'krabi'] },
  { tz: 'Asia/Singapore', label: 'Singapore', aliases: ['singapore'] },
  { tz: 'Asia/Kuala_Lumpur', label: 'Malaysia', aliases: ['malaysia', 'kuala lumpur', 'penang', 'langkawi'] },
  { tz: 'Asia/Makassar', label: 'Indonesia (Bali)', aliases: ['bali', 'ubud', 'lombok'] },
  { tz: 'Asia/Jakarta', label: 'Indonesia (Jakarta)', aliases: ['indonesia', 'jakarta', 'yogyakarta'] },
  { tz: 'Asia/Kolkata', label: 'Ấn Độ', aliases: ['india', 'ấn độ', 'delhi', 'mumbai'] },
  { tz: 'Asia/Dubai', label: 'UAE (Dubai)', aliases: ['uae', 'dubai', 'abu dhabi'] },
  { tz: 'Europe/Paris', label: 'Pháp, Ý, Đức, Tây Âu', aliases: ['france', 'pháp', 'paris', 'italy', 'rome', 'milan', 'venice', 'germany', 'berlin', 'munich', 'spain', 'barcelona', 'madrid', 'switzerland', 'thuỵ sĩ', 'zurich', 'netherlands', 'hà lan', 'amsterdam', 'vienna', 'prague', 'praha'] },
  { tz: 'Europe/London', label: 'Anh', aliases: ['england', 'anh quốc', 'nước anh', 'london', 'scotland', 'edinburgh'] },
  { tz: 'America/New_York', label: 'Mỹ (bờ Đông)', aliases: ['new york', 'washington', 'boston', 'miami', 'orlando'] },
  { tz: 'America/Los_Angeles', label: 'Mỹ (bờ Tây)', aliases: ['los angeles', 'san francisco', 'california', 'las vegas', 'seattle', 'san diego'] },
  { tz: 'Australia/Sydney', label: 'Úc (Sydney, Melbourne)', aliases: ['australia', 'nước úc', 'sydney', 'melbourne'] },
];

const FALLBACK_OFFSET_MS = 8 * 3600000;
const formatters = new Map();

function zoneFormatter(tz) {
  if (!tz || typeof tz !== 'string') return null;
  if (formatters.has(tz)) return formatters.get(tz);
  let formatter = null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
  } catch {
    // Unknown timezone name
  }
  formatters.set(tz, formatter);
  return formatter;
}

export function isValidTz(tz) {
  return !!zoneFormatter(tz);
}

/** How far a timezone is ahead of UTC at a given moment, daylight saving included. */
function zoneOffsetMs(tz, utcMs) {
  const formatter = zoneFormatter(tz);
  if (!formatter) return FALLBACK_OFFSET_MS;
  const part = Object.fromEntries(formatter.formatToParts(new Date(utcMs)).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - utcMs;
}

/**
 * Where an alias appears in a text, or -1. It may be typed with its own accents or with none ("Ấn Độ", "an do"),
 * but other accents make it another word: "ăn đồ" is not India, "con mình" is not Kunming.
 */
function aliasAt(text, plain, alias) {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${normalize(alias)}(?![\\p{L}\\p{N}])`, 'gu');
  const hit = [...plain.matchAll(re)].find((m) => {
    const typed = text.slice(m.index, m.index + m[0].length);
    return typed === alias || typed === m[0];
  });
  return hit?.index ?? -1;
}

/** Timezone of the first country or city named in a text, or null. */
export function tzFromText(raw) {
  const text = String(raw ?? '').normalize('NFC').toLowerCase();
  const plain = normalize(text);
  const hits = TIMEZONES
    .flatMap((zone) => zone.aliases.map((alias) => ({ tz: zone.tz, at: aliasAt(text, plain, alias) })))
    .filter((hit) => hit.at >= 0)
    .sort((a, b) => a.at - b.at);
  return hits[0]?.tz ?? null;
}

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

/** Convert a wall-clock date + 'HH:mm' in a timezone to epoch ms. Unknown tz uses GMT+8. */
export function toAbsMs(date, hhmm, tz) {
  const { y, m, d } = parseDate(date);
  const [h, mi] = String(hhmm ?? '00:00').split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h || 0, mi || 0);
  // The offset is read again at the corrected moment, so days next to a clock change are right
  const guess = wall - zoneOffsetMs(tz, wall);
  return wall - zoneOffsetMs(tz, guess);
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
