// Turn the rows of an Excel/CSV itinerary into days and cards. Pure. The format is described in README.md.
import { normalizeCard, normalizeDay } from './model.js';
import { isValidTz, tzFromText, parseDate } from './dates.js';
import { normalize } from './search.js';
import { CATEGORIES } from './categories.js';

export const MAX_CARDS = 400;
export const MAX_DAYS = 60;

const ORDER_STEP = 1000;
const DAY_MS = 86400000;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);

// Header names without diacritics, for each field
const HEADERS = {
  date: ['date', 'ngay'],
  time: ['time', 'gio', 'thoi gian'],
  active: ['active', 'activity', 'hoat dong'],
  address: ['adress', 'address', 'dia chi'],
  note: ['note', 'notes', 'ghi chu'],
  category: ['loai', 'category', 'type'],
  nameEn: ['ten tieng anh'],
  nameZh: ['ten tieng trung'],
  addressZh: ['dia chi tieng trung'],
  link: ['link', 'links'],
  codes: ['ma', 'code', 'codes'],
  addedBy: ['nguoi them'],
  tz: ['mui gio', 'timezone'],
};

const word = (list) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, 'iu');
// First match wins, so "check-in sân bay" is transport and "check in khách sạn" is a hotel
const CATEGORY_GUESSES = [
  ['transport', word('sân bay|bay|chuyến bay|tàu|xe|bus|metro|maglev|taxi|ga|di chuyển|cao tốc|flight|train|airport|station')],
  ['hotel', word('khách sạn|ks|hotel|homestay|hostel|resort|check[ -]?in|check[ -]?out')],
  ['food', word('ăn|uống|quán|nhà hàng|lẩu|bánh|trà|chè|phở|cà phê|cafe|café|coffee|restaurant|hotpot|brunch|bistro|noodle|buffet')],
  ['shopping', word('mua|mua sắm|chợ|siêu thị|shopping|mall|outlet')],
  ['sight', word('tham quan|chùa|đền|bảo tàng|công viên|tháp|phố cổ|hồ|museum|temple|park|tower')],
];

const NOTE_LINE = /^[-•*+–]\s*/;
const URL_RE = /https?:\/\/\S+/gi;
const pad = (n) => String(n).padStart(2, '0');
const text = (cell) => String(cell ?? '').normalize('NFC').replace(/\r\n?/g, '\n').trim();
const linesOf = (cell) => text(cell).split('\n').map((l) => l.trim()).filter(Boolean);
const isChineseOnly = (line) => /\p{Script=Han}/u.test(line) && !/\p{Script=Latin}/u.test(line);
const headerKey = (cell) => normalize(text(cell)).replace(/\s+/g, ' ');

function findHeader(rows) {
  const fieldOf = (cell) => Object.keys(HEADERS).find((f) => HEADERS[f].includes(headerKey(cell)));
  for (let i = 0; i < rows.length; i += 1) {
    const columns = {};
    (rows[i] ?? []).forEach((cell, at) => {
      const field = fieldOf(cell);
      if (field && columns[field] === undefined) columns[field] = at;
    });
    if (columns.date !== undefined || columns.active !== undefined) return { at: i, columns };
  }
  return { at: -1, columns: {} };
}

function isoDate(y, m, d) {
  const time = new Date(Date.UTC(y, m - 1, d));
  if (time.getUTCFullYear() !== y || time.getUTCMonth() !== m - 1 || time.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** "11/12/2026\n(Shanghai)" or an Excel date number. `date` is null when it cannot be read. */
function readDate(cell) {
  if (typeof cell === 'number') {
    const day = new Date(EXCEL_EPOCH_MS + Math.floor(cell) * DAY_MS);
    const valid = cell >= 1 && Number.isFinite(day.getTime());
    return { date: valid ? day.toISOString().slice(0, 10) : null, label: '' };
  }
  const raw = text(cell);
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  const dmy = iso ? null : /(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})(?!\d)/.exec(raw);
  const hit = iso ?? dmy;
  if (!hit) return { date: null, label: '' };
  const [a, b, c] = hit.slice(1).map(Number);
  const date = iso ? isoDate(a, b, c) : isoDate(c < 100 ? 2000 + c : c, b, a);
  const label = raw.replace(hit[0], ' ').replace(/[()]/g, ' ').replace(/\s*->\s*/g, ' → ')
    .replace(/\s+/g, ' ').replace(/^[\s,:;-]+|[\s,:;-]+$/g, '');
  return { date, label };
}

function readClock(part) {
  const hit = /^(\d{1,2})(?:\s*[:hg.]\s*(\d{2})?)?(?::\d{2})?\s*(am|pm)?$/i.exec(part);
  if (!hit) return null;
  const half = hit[3]?.toLowerCase();
  const minute = Number(hit[2] ?? 0);
  let hour = Number(hit[1]);
  if (half && (hour < 1 || hour > 12)) return null;
  if (half) hour = (hour % 12) + (half === 'pm' ? 12 : 0);
  if (hour > 23 || minute > 59) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

/** "6:00 - 7:00" or an Excel time (a fraction of a day). `ok` is false when the text is not a time. */
function readTime(cell) {
  if (typeof cell === 'number') {
    const wholeHour = Number.isInteger(cell) && cell >= 1 && cell < 24;
    const minutes = wholeHour ? cell * 60 : Math.round((cell - Math.floor(cell)) * 1440) % 1440;
    return { ok: true, start: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`, end: null };
  }
  const raw = text(cell);
  if (!raw) return { ok: true, start: null, end: null };
  const parts = raw.split(/\s*(?:->|→|-|–|—|~|đến)\s*/).map(readClock);
  if (parts.length > 2 || parts.some((p) => !p)) return { ok: false, start: null, end: null };
  return { ok: true, start: parts[0], end: parts[1] ?? null };
}

const newPlace = (vi, zh) => ({ name: { vi, en: '', zh }, address: '', addressZh: '' });

/** First line: title. "-" lines: note. Chinese-only line: name of the line above. Other lines: places. */
function readActive(cell) {
  const [first = '', ...rest] = linesOf(cell);
  const startsList = /[:：]$/.test(first);
  const title = { vi: first.replace(NOTE_LINE, '').replace(/\s*[:：]$/, '') || first, en: '', zh: '' };
  const places = [];
  const notes = [];
  let inNote = false;
  rest.forEach((line) => {
    if (NOTE_LINE.test(line)) {
      notes.push(line);
      inNote = true;
      return;
    }
    if (!isChineseOnly(line)) {
      places.push(newPlace(line, ''));
      inNote = false;
      return;
    }
    if (inNote) {
      notes.push(line);
      return;
    }
    const above = places[places.length - 1]?.name ?? (startsList ? null : title);
    if (above?.vi && !above.zh) {
      above.zh = line;
      return;
    }
    places.push(newPlace('', line));
  });
  return { title, places, notes };
}

/** Give each place its own line when the counts match, else put everything on the first place. */
function spread(lines, places, write) {
  if (!lines.length || !places.length) return;
  if (lines.length === places.length) {
    lines.forEach((line, i) => write(places[i], line));
    return;
  }
  write(places[0], lines.join(', '));
}

const setAddress = (place, line) => {
  place.address = line;
};
const setAddressZh = (place, line) => {
  place.addressZh = line;
};

function writeAddresses(lines, places) {
  if (lines.length === places.length) {
    lines.forEach((line, i) => (isChineseOnly(line) ? setAddressZh : setAddress)(places[i], line));
    return;
  }
  spread(lines.filter((l) => !isChineseOnly(l)), places, setAddress);
  spread(lines.filter(isChineseOnly), places, setAddressZh);
}

/** Links from text lines such as "Vé: https://...". */
function readLinks(lines) {
  return lines.flatMap((line) => {
    const urls = line.match(URL_RE) ?? [];
    const label = line.replace(URL_RE, ' ').replace(/[\s:：-]+$/, '').trim();
    return urls.map((url) => ({ label: label || 'Link', url }));
  });
}

function guessCategory(title) {
  return CATEGORY_GUESSES.find(([, re]) => re.test(title))?.[0] ?? 'other';
}

function readCategory(cell, title, warn) {
  const raw = text(cell);
  if (!raw) return guessCategory(title);
  const wanted = normalize(raw);
  const key = Object.keys(CATEGORIES).find((k) => k === wanted || normalize(CATEGORIES[k]) === wanted);
  if (key) return key;
  warn(`không có loại "${raw}", dùng một trong: ${Object.values(CATEGORIES).join(', ')}.`);
  return guessCategory(title);
}

function readCard(get, date, order, warn) {
  const { title, places, notes } = readActive(get('active'));
  const addressLines = linesOf(get('address'));
  const links = [...readLinks(addressLines.filter((l) => l.match(URL_RE))), ...readLinks(linesOf(get('link')))];
  if (text(get('link')) && !text(get('link')).match(URL_RE)) warn('cột Link phải bắt đầu bằng http:// hoặc https://.');
  const addresses = addressLines.map((l) => l.replace(URL_RE, '').trim()).filter(Boolean);
  const namesEn = linesOf(get('nameEn'));
  const namesZh = linesOf(get('nameZh'));
  const addressesZh = linesOf(get('addressZh'));

  const listed = places.length > 0;
  if (!listed) {
    title.en = namesEn.join(' ');
    title.zh = namesZh.join(' ') || title.zh;
    // Without an address or a Chinese name a map search would only find noise
    if (addresses.length || addressesZh.length || title.zh) places.push({ ...newPlace(title.vi, title.zh), name: { ...title } });
  }
  if (listed) {
    spread(namesEn, places, (p, line) => {
      p.name.en = line;
    });
    spread(namesZh, places, (p, line) => {
      p.name.zh = line;
    });
  }
  writeAddresses(addresses, places);
  spread(addressesZh, places, setAddressZh);

  const time = readTime(get('time'));
  if (!time.ok) warn(`không đọc được giờ "${text(get('time'))}", đã chuyển vào ghi chú (viết kiểu 16:05 hoặc 6:00 - 7:00).`);
  const note = [time.ok ? '' : `Giờ: ${text(get('time'))}`, ...notes, text(get('note'))].filter(Boolean).join('\n');

  const { id, ...card } = normalizeCard({
    date, order, title, places, note, links,
    timeStart: time.start, timeEnd: time.end,
    category: readCategory(get('category'), title.vi, warn),
    codes: text(get('codes')), addedBy: text(get('addedBy')),
  }, '');
  return card;
}

const showDate = (date) => {
  const { y, m, d } = parseDate(date);
  return `${d}/${m}/${y}`;
};

/**
 * @param {(string|number)[][]} rows
 * @param {{defaultTz: string}} opts timezone of days that do not name a known country or city
 * @returns {{errors: string[], warnings: string[], days: Array, cards: Array}}
 */
export function rowsToTrip(rows, { defaultTz } = {}) {
  const errors = [];
  const warnings = [];
  const table = rows ?? [];
  const { at, columns } = findHeader(table);
  if (columns.date === undefined) errors.push('Không thấy cột "Date" (Ngày) ở dòng tiêu đề.');
  if (columns.active === undefined) errors.push('Không thấy cột "Active" (Hoạt động) ở dòng tiêu đề.');
  if (errors.length) return { errors, warnings, days: [], cards: [] };

  const byDate = new Map();
  const cards = [];
  let current = null;
  // After one bad date the rows below it would only repeat the same error
  let reported = false;

  table.slice(at + 1).forEach((row, i) => {
    const line = at + i + 2;
    const get = (field) => (columns[field] === undefined ? '' : row?.[columns[field]] ?? '');
    const filled = Object.keys(columns).filter((field) => text(get(field)));
    if (!filled.length) return;
    const warn = (message) => warnings.push(`Dòng ${line}: ${message}`);

    if (filled.includes('date')) {
      const { date, label } = readDate(get('date'));
      if (!date) {
        errors.push(`Dòng ${line}: không đọc được ngày "${text(get('date')).replace(/\n/g, ' ')}" (viết kiểu 11/12/2026).`);
        current = null;
        reported = true;
        return;
      }
      if (current && date < current.date) warn(`ngày ${showDate(date)} đứng sau ngày ${showDate(current.date)}, kiểm tra lại tháng.`);
      current = byDate.get(date) ?? { date, label: '', tz: null };
      current.label = current.label || label;
      byDate.set(date, current);
      reported = false;
    }
    if (!current) {
      if (!reported) errors.push(`Dòng ${line}: chưa có ngày ở cột Date.`);
      reported = true;
      return;
    }

    const tzText = text(get('tz'));
    const tz = isValidTz(tzText) ? tzText : tzFromText(tzText);
    if (tzText && !tz) warn(`không biết múi giờ "${tzText}".`);
    current.tz = current.tz ?? tz;

    if (!filled.includes('active')) {
      if (filled.some((f) => f !== 'date' && f !== 'tz')) warn('bỏ qua vì cột Active đang trống.');
      return;
    }
    cards.push(readCard(get, current.date, (cards.length + 1) * ORDER_STEP, warn));
  });

  const days = [...byDate.values()]
    .map((d) => normalizeDay({ ...d, tz: d.tz ?? tzFromText(d.label) ?? defaultTz }, d.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!cards.length && !errors.length) errors.push('File không có hoạt động nào.');
  if (cards.length > MAX_CARDS) errors.push(`File có ${cards.length} hoạt động, tối đa ${MAX_CARDS}.`);
  if (days.length > MAX_DAYS) errors.push(`File có ${days.length} ngày, tối đa ${MAX_DAYS}.`);
  return { errors, warnings, days, cards };
}
