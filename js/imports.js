// Bring data/additions.json into a trip without duplicates. Pure.
// Additions add new cards, new days and "!" warnings. `edits` may also correct an existing card, but only
// field by field, and only while that field still holds the exact old value (compare-and-set): a later
// manual change in the app is never overwritten, and an applied edit never runs twice.
import { normalizeCard, normalizeDay } from './model.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Card fields an edit may change
const EDITABLE = ['title', 'timeStart', 'timeEnd', 'category', 'places', 'note', 'links', 'codes', 'warnings'];

function matches(card, match) {
  if (!match?.amapQuery && !match?.importKey && !match?.titleVi) return false;
  if (match?.importKey && card?.importKey !== match.importKey) return false;
  if (match?.titleVi && card?.title?.vi !== match.titleVi) return false;
  if (match?.date && card?.date !== match.date) return false;
  if (match?.category && card?.category !== match.category) return false;
  if (match?.addedBy && card?.addedBy !== match.addedBy) return false;
  if (match?.amapQuery && !(card?.places ?? []).some((p) => p?.amapQuery === match.amapQuery)) return false;
  return true;
}

/** Warning rules: the ones in additions.patches plus each added card's own warnings (if it was imported earlier). */
function warningRules(additions) {
  const fromPatches = (additions?.patches ?? []).map((p) => ({ match: p?.match, warnings: p?.warnings ?? [] }));
  const fromCards = (additions?.cards ?? [])
    .filter((c) => c?.importKey && (c?.warnings?.length ?? 0) > 0)
    .map((c) => ({ match: { importKey: c.importKey }, warnings: c.warnings }));
  return [...fromPatches, ...fromCards];
}

/** One field of a card in its normalized form, so seed data and Firestore data compare equal. */
function normalizedField(field, value) {
  return JSON.stringify(normalizeCard({ [field]: value }, '')?.[field] ?? null);
}

/** Fields of `card` that `set` would change: each only when the card still holds the old value. */
function editPatch(card, set) {
  const patch = {};
  Object.entries(set ?? {}).forEach(([field, change]) => {
    if (!EDITABLE.includes(field) || !change || typeof change !== 'object') return;
    if (!Object.hasOwn(change, 'from') || !Object.hasOwn(change, 'to')) return;
    const current = JSON.stringify(card?.[field] ?? null);
    if (current !== normalizedField(field, change.from)) return;
    if (current === normalizedField(field, change.to)) return;
    patch[field] = normalizeCard({ [field]: change.to }, '')?.[field] ?? null;
  });
  return patch;
}

/** Days from additions that the trip does not have yet (a day with no name counts as missing). */
function pendingDays(additions, days) {
  const named = new Set((days ?? []).filter((d) => d?.date && d?.label).map((d) => d.date));
  return (additions?.days ?? [])
    .map((d) => normalizeDay(d, d?.date))
    .filter((d, i, all) => DATE_RE.test(d.date) && !named.has(d.date) && all.findIndex((x) => x.date === d.date) === i);
}

/**
 * What is still missing from the trip: new cards (by importKey), changes to existing cards (by id) and new days.
 * @returns {{adds: Array, patches: Array<{id: string, patch: object}>, days: Array, total: number}}
 */
export function pendingImports(additions, cards, days) {
  const list = cards ?? [];
  const known = new Set(list.map((c) => c?.importKey).filter(Boolean));
  const adds = (additions?.cards ?? [])
    .filter((c) => c?.importKey && !known.has(c.importKey))
    .map((c) => {
      const { id, ...rest } = normalizeCard(c, '');
      return rest;
    });

  const rules = warningRules(additions);
  const edits = additions?.edits ?? [];
  const patches = [];
  list.forEach((card) => {
    if (!card?.id) return;
    const patch = {};
    edits.filter((e) => matches(card, e?.match)).forEach((e) => Object.assign(patch, editPatch(card, e?.set)));

    const current = patch.warnings ?? card?.warnings ?? [];
    const missing = rules
      .filter((r) => matches(card, r.match))
      .flatMap((r) => r.warnings ?? [])
      .filter((w, i, all) => w && !current.includes(w) && all.indexOf(w) === i);
    if (missing.length) patch.warnings = [...current, ...missing];

    if (!Object.keys(patch).length) return;
    patches.push({ id: card.id, patch });
  });

  const newDays = pendingDays(additions, days);
  return { adds, patches, days: newDays, total: adds.length + patches.length + newDays.length };
}

/** Seed data with the additions applied, for the in-memory store and the sample view. */
export function applyImports(data, additions) {
  const tagged = (data?.cards ?? []).map((c, i) => normalizeCard(c, '__seed' + i));
  const baseDays = data?.days ?? [];
  const { adds, patches, days: newDays } = pendingImports(additions, tagged, baseDays);
  const byId = new Map(patches.map((p) => [p.id, p.patch]));
  const cards = tagged.map(({ id, ...rest }) => ({ ...rest, ...(byId.get(id) ?? {}) }));
  const newDates = new Set(newDays.map((d) => d.date));
  const days = [...baseDays.filter((d) => !newDates.has(d?.date)), ...newDays].sort((a, b) => String(a?.date).localeCompare(String(b?.date)));
  return { ...(data ?? {}), days, cards: [...cards, ...adds] };
}
