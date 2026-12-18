import { RECYCLE_INPUT_COUNT, RECYCLE_KEEP_COPIES, RECYCLE_NEW_CARD_CHANCE } from "../config/campaignConfig";
import { baseKey, foilKey } from "./cardKey";
import type { CardCatalog, CatalogCard } from "./deck";
import { ownedCopies } from "./deck";
import { addCards } from "./inventory";
import { nextTier, rarityTier } from "./rarity";
import { createRng, hashSeed, nextFloat, pickOne } from "./rng";
import type { CampaignSave, WildcardRarity } from "./types";

export type RecycleRefusal =
  | "wrong-count"
  | "unknown-card"
  | "mixed"
  | "mythic"
  | "not-owned"
  | "in-deck"
  | "no-target";
export type RecycleResult = { ok: true; save: CampaignSave; received: string } | { ok: false; reason: RecycleRefusal };

// Index each immutable catalog once so bulk recycling doesn't scan it per draw.
const targets = new WeakMap<CardCatalog, Map<string, CatalogCard[]>>();

function rewardPool(catalog: CardCatalog, setCode: string, tier: ReturnType<typeof rarityTier>) {
  let groups = targets.get(catalog);
  if (!groups) {
    groups = new Map<string, CatalogCard[]>();
    for (const card of Object.values(catalog)) {
      const key = `${card.setCode}|${rarityTier(card.rarity)}`;
      const group = groups.get(key) ?? [];
      group.push(card);
      groups.set(key, group);
    }
    for (const group of groups.values()) group.sort((a, b) => a.key.localeCompare(b.key));
    targets.set(catalog, groups);
  }
  return groups.get(`${setCode}|${tier}`) ?? [];
}

/**
 * Picks the reward. With probability {@link RECYCLE_NEW_CARD_CHANCE} the draw is restricted to printings the player owns no copy
 * of (when any are left); otherwise it comes from the whole pool. Deterministic for a given save seed and recycle counter.
 */
function drawReward(save: CampaignSave, candidates: readonly CatalogCard[]): CatalogCard {
  const rng = createRng(hashSeed(`${save.seed}:recycle:${save.counters.recycles}`));
  const roll = nextFloat(rng);
  const missing = candidates.filter((card) => ownedCopies(save.inventory, card.key) === 0);
  const pool = roll.value < RECYCLE_NEW_CARD_CHANCE && missing.length > 0 ? missing : candidates;
  return pickOne(roll.state, pool).value;
}

/** Copies of each printing the decks use (main + sideboard); those are locked. */
export function copiesInDecks(save: CampaignSave): Map<string, number> {
  const used = new Map<string, number>();
  for (const deck of save.decks) {
    for (const zone of [deck.main, deck.side]) {
      for (const [key, count] of Object.entries(zone)) used.set(key, (used.get(key) ?? 0) + count);
    }
  }
  return used;
}

/**
 * Turns 10 cards of the same rarity and edition into 1 random card of the
 * next rarity from the same edition. `selection` maps inventory keys (foil
 * suffix allowed) to copies. The result is always non-foil. Free of charge;
 * the random pick depends only on the save's seed and the recycle counter.
 */
export function recycle(
  save: CampaignSave,
  selection: Readonly<Record<string, number>>,
  catalog: CardCatalog,
  now: string,
): RecycleResult {
  const entries = Object.entries(selection).filter(([, n]) => n > 0);
  if (entries.reduce((t, [, n]) => t + n, 0) !== RECYCLE_INPUT_COUNT) return { ok: false, reason: "wrong-count" };

  const chosen = entries.map(([key, n]) => ({ key, base: baseKey(key), n, card: catalog[baseKey(key)] }));
  if (chosen.some((c) => !c.card)) return { ok: false, reason: "unknown-card" };
  const first = chosen[0].card;
  const tier = rarityTier(first.rarity);
  if (chosen.some((c) => c.card.setCode !== first.setCode || rarityTier(c.card.rarity) !== tier)) {
    return { ok: false, reason: "mixed" };
  }
  const target = nextTier(tier);
  if (!target) return { ok: false, reason: "mythic" };
  if (chosen.some((c) => c.n > (save.inventory[c.key] ?? 0))) return { ok: false, reason: "not-owned" };

  const locked = copiesInDecks(save);
  const perPrinting = new Map<string, number>();
  for (const c of chosen) perPrinting.set(c.base, (perPrinting.get(c.base) ?? 0) + c.n);
  for (const [base, n] of perPrinting) {
    if (n > ownedCopies(save.inventory, base) - (locked.get(base) ?? 0)) return { ok: false, reason: "in-deck" };
  }

  const candidates = rewardPool(catalog, first.setCode, target);
  if (candidates.length === 0) return { ok: false, reason: "no-target" };
  const pick = drawReward(save, candidates);

  const inventory: Record<string, number> = { ...save.inventory };
  for (const c of chosen) {
    const left = (inventory[c.key] ?? 0) - c.n;
    if (left > 0) inventory[c.key] = left;
    else delete inventory[c.key];
  }
  return {
    ok: true,
    received: pick.key,
    save: {
      ...save,
      inventory: addCards(inventory, [{ key: pick.key }]),
      counters: { ...save.counters, recycles: save.counters.recycles + 1 },
      updatedAt: now,
    },
  };
}

/** Narrows "Recycle duplicates" to one edition and/or one rarity tier; an omitted field matches all. */
export interface DuplicateScope {
  setCode?: string;
  tier?: WildcardRarity;
}

/**
 * "Recycle duplicates": ready-made selections of 10 taken from copies above
 * {@link RECYCLE_KEEP_COPIES} of a printing (outside decks), grouped by
 * edition and rarity. Non-foil copies go first. Mythics are skipped.
 * `scope` keeps only the printings of that edition and rarity tier.
 */
export function duplicateSelections(
  save: CampaignSave,
  catalog: CardCatalog,
  scope: DuplicateScope = {},
): Record<string, number>[] {
  const locked = copiesInDecks(save);
  const groups = new Map<string, string[]>(); // "SET|tier" -> expanded list of inventory keys
  const bases = [...new Set(Object.keys(save.inventory).map(baseKey))].sort();
  for (const base of bases) {
    const card = catalog[base];
    if (!card) continue;
    const tier = rarityTier(card.rarity);
    if (scope.setCode !== undefined && card.setCode !== scope.setCode) continue;
    if (scope.tier !== undefined && tier !== scope.tier) continue;
    const target = nextTier(tier);
    if (!target) continue;
    const normal = save.inventory[base] ?? 0;
    const foil = save.inventory[foilKey(base)] ?? 0;
    const spare = Math.min(normal + foil - (locked.get(base) ?? 0) - RECYCLE_KEEP_COPIES, normal + foil);
    if (spare <= 0 || !rewardPool(catalog, card.setCode, target).length) continue;
    const fromNormal = Math.min(spare, normal);
    const list = groups.get(`${card.setCode}|${tier}`) ?? [];
    for (let i = 0; i < fromNormal; i += 1) list.push(base);
    for (let i = 0; i < spare - fromNormal; i += 1) list.push(foilKey(base));
    groups.set(`${card.setCode}|${tier}`, list);
  }
  const out: Record<string, number>[] = [];
  for (const list of groups.values()) {
    for (let at = 0; at + RECYCLE_INPUT_COUNT <= list.length; at += RECYCLE_INPUT_COUNT) {
      const selection: Record<string, number> = {};
      for (const key of list.slice(at, at + RECYCLE_INPUT_COUNT)) selection[key] = (selection[key] ?? 0) + 1;
      out.push(selection);
    }
  }
  return out;
}

/** Editions that have at least one full batch of 10 duplicates ready in `tier`, so the automatic recycle can run there. */
export function editionsWithDuplicates(save: CampaignSave, catalog: CardCatalog, tier: WildcardRarity): Set<string> {
  const editions = new Set<string>();
  for (const selection of duplicateSelections(save, catalog, { tier })) {
    const [key] = Object.keys(selection);
    editions.add(catalog[baseKey(key)].setCode);
  }
  return editions;
}
