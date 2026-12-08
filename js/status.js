// Past / now / upcoming status of the cards of one day. Pure.
import { toAbsMs } from './dates.js';

const HOUR_MS = 3600000;
const DAY_MS = 86400000;

/**
 * @param {Array} cards cards of one day, already sorted by order
 * @param {{date: string, tz: string}} day
 * @param {number} nowMs
 * @returns {Map<string, 'past'|'now'|'upcoming'>}
 */
export function computeStatuses(cards, day, nowMs) {
  const result = new Map();
  const list = cards ?? [];
  if (!day?.date) return result;

  const dayEnd = toAbsMs(day.date, '00:00', day?.tz) + DAY_MS;
  const starts = list.map((card) => (card?.timeStart ? toAbsMs(day.date, card.timeStart, day?.tz) : null));

  list.forEach((card, i) => {
    if (!card?.id) return;
    const start = starts[i];
    const later = starts.slice(i + 1);

    if (start === null) {
      // Untimed: past once any later timed card has started, or once the day is over
      const laterStarted = later.some((s) => s !== null && s <= nowMs);
      result.set(card.id, laterStarted || nowMs >= dayEnd ? 'past' : 'upcoming');
      return;
    }

    const end = endOf(card, day, start, later);
    if (nowMs < start) {
      result.set(card.id, 'upcoming');
      return;
    }
    result.set(card.id, nowMs < end ? 'now' : 'past');
  });
  return result;
}

function endOf(card, day, start, laterStarts) {
  if (card?.timeEnd) {
    const end = toAbsMs(day.date, card.timeEnd, day?.tz);
    return end <= start ? end + DAY_MS : end;
  }
  const next = laterStarts.find((s) => s !== null && s > start);
  return next ?? start + HOUR_MS;
}
