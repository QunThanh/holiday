// Fractional ordering of cards inside a day. Pure.
const STEP = 1000;

export function orderBetween(prev, next) {
  const hasPrev = Number.isFinite(prev);
  const hasNext = Number.isFinite(next);
  if (hasPrev && hasNext) return (prev + next) / 2;
  if (hasPrev) return prev + STEP;
  if (hasNext) return next - STEP;
  return STEP;
}

export function orderAfterLast(cards) {
  const orders = (cards ?? []).map((c) => Number(c?.order)).filter(Number.isFinite);
  if (!orders.length) return STEP;
  return Math.max(...orders) + STEP;
}
