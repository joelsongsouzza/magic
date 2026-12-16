import type { OwnedCard } from "./collection";
import type { Rarity } from "./limitedPool";

/**
 * Filters and sorting for the cards offered by the deck builder, modeled on the most used Scryfall search
 * keys: name, subtype/keyword text (`t:`/`kw:`), color (`c:`), type (`t:`), rarity (`r:`), mana value (`mv:`), power (`pow:`)
 * and toughness (`tou:`). Pure functions over card facts — no React, no storage.
 */

/** What the deck builder needs to know about a card beyond what the campaign catalog stores. */
export interface CardFilterFacts {
  manaCost: string;
  manaValue: number;
  typeLine: string;
  /** Subset of `W U B R G`; empty for colorless cards (lands included). */
  colors: readonly string[];
  /** Keyword abilities, e.g. `Flying`. */
  keywords: readonly string[];
  /** As printed ("3", "*", "1+*"); `null` when the card has none. */
  power: string | null;
  toughness: string | null;
}

export type CardFactsOf = (cardName: string) => CardFilterFacts | null;

export const FILTER_COLORS = ["W", "U", "B", "R", "G"] as const;
export type FilterColor = (typeof FILTER_COLORS)[number];
/** A color button: one of the five colors, colorless (`C`) or multicolor (`M`). */
export type ColorChoice = FilterColor | "C" | "M";
export const COLOR_CHOICES: readonly ColorChoice[] = [...FILTER_COLORS, "C", "M"];

/** `any`: matches at least one chosen color. `exact`: the card's colors are exactly the chosen ones (Scryfall `c=`). */
export type ColorMatch = "any" | "exact";

export const CARD_TYPES = ["creature", "instant", "sorcery", "enchantment", "artifact", "land", "planeswalker", "battle"] as const;
export type CardTypeName = (typeof CARD_TYPES)[number];

/** Mana value buttons: 0 to 6, and 7 means "7 or more". */
export const MANA_VALUE_BUCKETS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export const MANA_VALUE_CAP = 7;

export interface NumberRange {
  /** Empty string means "no limit"; kept as text so the input can be edited freely. */
  min: string;
  max: string;
}

export const SORT_KEYS = ["name", "manaValue", "power", "toughness", "rarity", "color"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDirection = "asc" | "desc";

export interface DeckCardFilter {
  name: string;
  /** Free text matched against the type line (subtypes like "Elf") and the keywords ("flying"). */
  phrase: string;
  colors: readonly ColorChoice[];
  colorMatch: ColorMatch;
  types: readonly CardTypeName[];
  rarities: readonly Rarity[];
  /** Edition codes to show; empty means every edition the player owns cards of. */
  editions: readonly string[];
  manaValues: readonly number[];
  power: NumberRange;
  toughness: NumberRange;
  /** Hide cards whose copies are all already in the deck. */
  availableOnly: boolean;
  sort: SortKey;
  direction: SortDirection;
}

export const EMPTY_DECK_FILTER: DeckCardFilter = {
  name: "",
  phrase: "",
  colors: [],
  colorMatch: "any",
  types: [],
  rarities: [],
  editions: [],
  manaValues: [],
  power: { min: "", max: "" },
  toughness: { min: "", max: "" },
  availableOnly: false,
  sort: "name",
  direction: "asc",
};

const RARITY_ORDER: Readonly<Record<Rarity, number>> = { common: 0, uncommon: 1, rare: 2, mythic: 3, special: 4, bonus: 5 };

/** How many filters (not counting the sort) are narrowing the list. */
export function activeFilterCount(filter: DeckCardFilter): number {
  return [
    filter.name.trim() !== "",
    filter.phrase.trim() !== "",
    filter.colors.length > 0,
    filter.types.length > 0,
    filter.rarities.length > 0,
    filter.editions.length > 0,
    filter.manaValues.length > 0,
    rangeActive(filter.power),
    rangeActive(filter.toughness),
    filter.availableOnly,
  ].filter(Boolean).length;
}

/** Power or toughness as a number, the way Scryfall compares them: `*` and `1+*` count as their fixed part. */
export function statValue(printed: string | null): number | null {
  if (printed === null) return null;
  const parsed = Number.parseInt(printed, 10);
  if (Number.isFinite(parsed)) return parsed;
  return printed.includes("*") ? 0 : null;
}

function bound(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function rangeActive(range: NumberRange): boolean {
  return bound(range.min) !== null || bound(range.max) !== null;
}

function inRange(value: number | null, range: NumberRange): boolean {
  if (!rangeActive(range)) return true;
  if (value === null) return false;
  const min = bound(range.min);
  const max = bound(range.max);
  return (min === null || value >= min) && (max === null || value <= max);
}

/** The card types of a type line (the part before the em dash), lowercased. */
function typesOf(typeLine: string): string[] {
  const [main = ""] = typeLine.split("—");
  return main.toLowerCase().split(/\s+/).filter(Boolean);
}

function matchesColors(colors: readonly string[], chosen: readonly ColorChoice[], mode: ColorMatch): boolean {
  if (chosen.length === 0) return true;
  if (mode === "exact") {
    const wanted = chosen.filter((c): c is FilterColor => c !== "C" && c !== "M");
    if (wanted.length === 0) return chosen.includes("C") ? colors.length === 0 : colors.length > 1;
    return colors.length === wanted.length && wanted.every((c) => colors.includes(c));
  }
  return chosen.some((choice) => {
    if (choice === "C") return colors.length === 0;
    if (choice === "M") return colors.length > 1;
    return colors.includes(choice);
  });
}

function matchesFacts(facts: CardFilterFacts, filter: DeckCardFilter): boolean {
  const phrase = filter.phrase.trim().toLowerCase();
  if (phrase && !`${facts.typeLine} ${facts.keywords.join(" ")}`.toLowerCase().includes(phrase)) return false;
  if (!matchesColors(facts.colors, filter.colors, filter.colorMatch)) return false;
  if (filter.types.length > 0) {
    const have = typesOf(facts.typeLine);
    if (!filter.types.some((type) => have.includes(type))) return false;
  }
  if (filter.manaValues.length > 0) {
    const bucket = Math.min(Math.floor(facts.manaValue), MANA_VALUE_CAP);
    if (!filter.manaValues.includes(bucket)) return false;
  }
  return inRange(statValue(facts.power), filter.power) && inRange(statValue(facts.toughness), filter.toughness);
}

function needsFacts(filter: DeckCardFilter): boolean {
  return (
    filter.phrase.trim() !== "" ||
    filter.colors.length > 0 ||
    filter.types.length > 0 ||
    filter.manaValues.length > 0 ||
    rangeActive(filter.power) ||
    rangeActive(filter.toughness)
  );
}

function colorRank(colors: readonly string[]): number {
  if (colors.length === 0) return FILTER_COLORS.length + 1;
  if (colors.length > 1) return FILTER_COLORS.length;
  return FILTER_COLORS.indexOf(colors[0] as FilterColor);
}

/** The part of a card the sort keys read: its printing key, name and rarity. */
export type SortableCard = Pick<OwnedCard, "key" | "name" | "rarity">;

/** The value a card is sorted by; `null` (unknown, or not applicable like power on a spell) always sorts last. */
function sortValue(card: SortableCard, facts: CardFilterFacts | null, key: SortKey): number | string | null {
  switch (key) {
    case "name":
      return card.name;
    case "rarity":
      return RARITY_ORDER[card.rarity];
    case "manaValue":
      return facts ? facts.manaValue : null;
    case "power":
      return facts ? statValue(facts.power) : null;
    case "toughness":
      return facts ? statValue(facts.toughness) : null;
    case "color":
      return facts ? colorRank(facts.colors) : null;
  }
}

/**
 * The owned cards that pass the filter, in the chosen order. `facts` may be `null` (card data unavailable): then only
 * filters that need no card data (name, rarity, availability) can narrow the list.
 */
export function filterDeckCards(
  cards: readonly OwnedCard[],
  filter: DeckCardFilter,
  factsOf: CardFactsOf | null,
  freeCopies: (card: OwnedCard) => number,
): OwnedCard[] {
  const needle = filter.name.trim().toLowerCase();
  const wantsFacts = needsFacts(filter);
  const rows: { card: OwnedCard; facts: CardFilterFacts | null }[] = [];
  for (const card of cards) {
    if (needle && !card.name.toLowerCase().includes(needle)) continue;
    if (filter.rarities.length > 0 && !filter.rarities.includes(card.rarity)) continue;
    if (filter.editions.length > 0 && !filter.editions.includes(card.setCode)) continue;
    if (filter.availableOnly && freeCopies(card) <= 0) continue;
    const facts = factsOf ? factsOf(card.name) : null;
    if (wantsFacts && (!facts || !matchesFacts(facts, filter))) continue;
    rows.push({ card, facts });
  }

  rows.sort((a, b) => compareCards(a.card, a.facts, b.card, b.facts, filter.sort, filter.direction));
  return rows.map((row) => row.card);
}

/** Orders two cards by a sort key; cards without a value for it (power on a spell) go last, ties fall back to the name. */
export function compareCards(
  a: SortableCard,
  aFacts: CardFilterFacts | null,
  b: SortableCard,
  bFacts: CardFilterFacts | null,
  sort: SortKey,
  direction: SortDirection,
): number {
  const left = sortValue(a, aFacts, sort);
  const right = sortValue(b, bFacts, sort);
  if (left === null && right !== null) return 1;
  if (right === null && left !== null) return -1;
  let order = 0;
  if (left !== null && right !== null) {
    order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right);
  }
  return order * (direction === "asc" ? 1 : -1) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
}
