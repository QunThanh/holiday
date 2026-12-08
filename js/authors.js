// Who added a card. Cards saved before the field existed came from the first list, made by Nhi-Thúy.
export const AUTHORS = ['Nhi-Thúy', 'Thanh'];
export const DEFAULT_AUTHOR = AUTHORS[0];

/** Stable color slot (0..n) for an author name, so each person keeps one chip color. */
export function authorSlot(name) {
  const index = AUTHORS.indexOf(name ?? '');
  if (index >= 0) return index;
  return AUTHORS.length;
}
