// Bring data/additions.json into a trip without duplicates. Pure.
// Additions only ever add: new cards, and "!" warnings on existing cards. They never change what someone wrote.
import { normalizeCard } from './model.js';

function matches(card, match) {
  if (!match?.amapQuery && !match?.importKey) return false;
  if (match?.importKey && card?.importKey !== match.importKey) return false;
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

/**
 * What is still missing from `cards`: new cards (by importKey) and warnings to add to existing cards (by id).
 * @returns {{adds: Array, patches: Array<{id: string, patch: {warnings: string[]}}>, total: number}}
 */
export function pendingImports(additions, cards) {
  const list = cards ?? [];
  const known = new Set(list.map((c) => c?.importKey).filter(Boolean));
  const adds = (additions?.cards ?? [])
    .filter((c) => c?.importKey && !known.has(c.importKey))
    .map((c) => {
      const { id, ...rest } = normalizeCard(c, '');
      return rest;
    });

  const rules = warningRules(additions);
  const patches = [];
  list.forEach((card) => {
    if (!card?.id) return;
    const current = card?.warnings ?? [];
    const missing = rules
      .filter((r) => matches(card, r.match))
      .flatMap((r) => r.warnings ?? [])
      .filter((w, i, all) => w && !current.includes(w) && all.indexOf(w) === i);
    if (!missing.length) return;
    patches.push({ id: card.id, patch: { warnings: [...current, ...missing] } });
  });

  return { adds, patches, total: adds.length + patches.length };
}

/** Seed data with the additions applied, for the in-memory store and the sample view. */
export function applyImports(data, additions) {
  const tagged = (data?.cards ?? []).map((c, i) => normalizeCard(c, '__seed' + i));
  const { adds, patches } = pendingImports(additions, tagged);
  const byId = new Map(patches.map((p) => [p.id, p.patch]));
  const cards = tagged.map(({ id, ...rest }) => ({ ...rest, ...(byId.get(id) ?? {}) }));
  return { ...(data ?? {}), days: data?.days ?? [], cards: [...cards, ...adds] };
}
