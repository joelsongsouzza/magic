import { baseKey, foilKey } from "./cardKey";
import type { CardCatalog, CatalogCard } from "./deck";
import { eligibleCards } from "./eligibility";
import type { Inventory } from "./inventory";
import type { LimitedSetPool, Rarity } from "./limitedPool";
import type { CardFacts } from "../../services/scryfall";

/** Every eligible printing of every edition, by printing key. */
export function buildCatalog(pools: Readonly<Record<string, LimitedSetPool>>): CardCatalog {
  const catalog: Record<string, CatalogCard> = {};
  for (const pool of Object.values(pools)) {
    for (const card of eligibleCards(pool)) catalog[card.key] = { key: card.key, setCode: card.setCode, name: card.name, rarity: card.rarity };
  }
  return catalog;
}

export interface OwnedCard extends CatalogCard {
  /** Non-foil copies. */
  normal: number;
  foil: number;
}

/** Printings in the inventory that the catalog knows, by name. Unknown keys are skipped, not lost. */
export function ownedCards(inventory: Inventory, catalog: CardCatalog): OwnedCard[] {
  const bases = new Set(Object.keys(inventory).map(baseKey));
  const out: OwnedCard[] = [];
  for (const key of bases) {
    const card = catalog[key];
    if (card) out.push({ ...card, normal: inventory[key] ?? 0, foil: inventory[foilKey(key)] ?? 0 });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}

export type OwnershipFilter = "all" | "owned" | "missing";

/** Card colors by their Scryfall letter, plus `C` for colorless. */
export const COLOR_FILTERS = ["W", "U", "B", "R", "G", "C"] as const;
export type ColorFilter = (typeof COLOR_FILTERS)[number];

/** Card types the filter offers; a card matches when its type line holds the word (CR 205.2a). */
export const TYPE_FILTERS = ["Creature", "Instant", "Sorcery", "Enchantment", "Artifact", "Land", "Planeswalker", "Battle"] as const;
export type TypeFilter = (typeof TYPE_FILTERS)[number];

/** Mana values the filter offers; `7` stands for "7 or more". */
export const MANA_VALUE_FILTERS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export type ManaValueFilter = (typeof MANA_VALUE_FILTERS)[number];

export type SortKey = "number" | "name" | "manaValue" | "power" | "toughness";
export type SortDirection = "asc" | "desc";

export interface CollectionFilter {
  ownership: OwnershipFilter;
  rarity: Rarity | "all";
  /** Case-insensitive substring of the card name. */
  text: string;
  /** A card matches when it has at least one of these colors; empty means any. */
  colors: readonly ColorFilter[];
  type: TypeFilter | "all";
  /** A card matches when its mana value is one of these; empty means any. */
  manaValues: readonly ManaValueFilter[];
  sort: SortKey;
  direction: SortDirection;
}

export const DEFAULT_COLLECTION_FILTER: CollectionFilter = {
  ownership: "all",
  rarity: "all",
  text: "",
  colors: [],
  type: "all",
  manaValues: [],
  sort: "number",
  direction: "asc",
};

export interface CollectionRow {
  key: string;
  name: string;
  collectorNumber: string;
  rarity: Rarity;
  normal: number;
  foil: number;
}

/** Looks a card up by name; null when its facts are not known (yet). */
export type FactsLookup = (name: string) => CardFacts | null;

function matchesColors(facts: CardFacts, wanted: readonly ColorFilter[]): boolean {
  if (facts.colors.length === 0) return wanted.includes("C");
  return facts.colors.some((color) => (wanted as readonly string[]).includes(color));
}

function matchesManaValue(facts: CardFacts, wanted: readonly ManaValueFilter[]): boolean {
  const bucket = Math.min(Math.max(Math.floor(facts.cmc), 0), 7);
  return (wanted as readonly number[]).includes(bucket);
}

/** Power/toughness as a number; `*` and the like count as 0, as on the battlefield before they are set (CR 208.2). */
function statValue(raw: string | null): number | null {
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortValue(facts: CardFacts | null, key: SortKey): number | null {
  if (!facts) return null;
  if (key === "manaValue") return facts.cmc;
  if (key === "power") return statValue(facts.power);
  if (key === "toughness") return statValue(facts.toughness);
  return null;
}

/** Rows of one edition for the collection screen; cards without the sorted value (a land has no power) go last. */
export function collectionRows(
  pool: LimitedSetPool,
  inventory: Inventory,
  filter: CollectionFilter,
  factsOf: FactsLookup,
): CollectionRow[] {
  const text = filter.text.trim().toLowerCase();
  const needsFacts = filter.colors.length > 0 || filter.type !== "all" || filter.manaValues.length > 0;
  const byNumber = (a: CollectionRow, b: CollectionRow) =>
    a.collectorNumber.localeCompare(b.collectorNumber, undefined, { numeric: true });
  const rows = eligibleCards(pool)
    .map((card) => ({
      key: card.key,
      name: card.name,
      collectorNumber: card.collectorNumber,
      rarity: card.rarity,
      normal: inventory[card.key] ?? 0,
      foil: inventory[foilKey(card.key)] ?? 0,
    }))
    .filter((row) => {
      const have = row.normal + row.foil > 0;
      if (filter.ownership === "owned" && !have) return false;
      if (filter.ownership === "missing" && have) return false;
      if (filter.rarity !== "all" && row.rarity !== filter.rarity) return false;
      if (text !== "" && !row.name.toLowerCase().includes(text)) return false;
      if (!needsFacts) return true;
      const facts = factsOf(row.name);
      if (!facts) return false;
      if (filter.colors.length > 0 && !matchesColors(facts, filter.colors)) return false;
      if (filter.type !== "all" && !facts.type_line.split(/[\s—-]+/).includes(filter.type)) return false;
      return filter.manaValues.length === 0 || matchesManaValue(facts, filter.manaValues);
    });
  const sign = filter.direction === "asc" ? 1 : -1;
  return rows.sort((a, b) => {
    if (filter.sort === "number") return sign * byNumber(a, b);
    if (filter.sort === "name") return sign * a.name.localeCompare(b.name) || byNumber(a, b);
    const left = sortValue(factsOf(a.name), filter.sort);
    const right = sortValue(factsOf(b.name), filter.sort);
    if (left === null || right === null) return left === right ? byNumber(a, b) : left === null ? 1 : -1;
    return sign * (left - right) || a.name.localeCompare(b.name) || byNumber(a, b);
  });
}
