// Who added a card. Cards saved before the field existed came from the first list, made by Nhi-Thúy.
export const LEGACY_AUTHOR = 'Nhi-Thúy';

/** The people who added cards to this trip: unique, sorted, without blanks. */
export function tripAuthors(cards) {
  const names = (cards ?? []).map((c) => c?.addedBy).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'vi'));
}

/** Stable color slot for an author name, so each person keeps one chip color. */
export function authorSlot(name, authors) {
  const index = authors?.indexOf(name ?? '') ?? -1;
  if (index >= 0) return index;
  return authors?.length ?? 0;
}
