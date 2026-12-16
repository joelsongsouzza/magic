import { basicsCount, mainSize, type CampaignDeck, type CardCatalog } from "./deck";
import type { CardFactsOf } from "./deckFilter";

/** Composition of the main deck, from the cards it actually holds (never from how they are organized). */
export interface DeckStats {
  /** Cards in the main deck, basic lands included. */
  total: number;
  creatures: number;
  /** Lands, basic lands included. */
  lands: number;
  /** Mana value of every non-land card copy, one entry per copy. */
  manaValues: number[];
  /** Copies of cards that have each color (a multicolor card counts for each of its colors). */
  colors: Record<"W" | "U" | "B" | "R" | "G", number>;
  /** Copies whose card data was unavailable, so creatures/lands/curve/colors do not include them. */
  unknown: number;
}

export function deckStats(deck: CampaignDeck, catalog: CardCatalog, factsOf: CardFactsOf | null): DeckStats {
  const stats: DeckStats = { total: mainSize(deck), creatures: 0, lands: basicsCount(deck), manaValues: [], colors: { W: 0, U: 0, B: 0, R: 0, G: 0 }, unknown: 0 };
  for (const [key, copies] of Object.entries(deck.main)) {
    const name = catalog[key]?.name;
    const facts = name && factsOf ? factsOf(name) : null;
    if (!facts) {
      stats.unknown += copies;
      continue;
    }
    // CR 205.2a: a card's types are the words of its type line.
    if (/\bCreature\b/.test(facts.typeLine)) stats.creatures += copies;
    if (/\bLand\b/.test(facts.typeLine)) stats.lands += copies;
    else for (let i = 0; i < copies; i++) stats.manaValues.push(facts.manaValue);
    for (const color of facts.colors) if (color in stats.colors) stats.colors[color as keyof DeckStats["colors"]] += copies;
  }
  return stats;
}

/** Sum of the mana values of the cards in a column; `null` while card data is missing for any of them. */
export function totalManaValue(keys: readonly string[], deck: CampaignDeck, catalog: CardCatalog, factsOf: CardFactsOf | null): number | null {
  if (!factsOf) return null;
  let total = 0;
  for (const key of keys) {
    const name = catalog[key]?.name;
    const facts = name ? factsOf(name) : null;
    if (!facts) return null;
    if (!/\bLand\b/.test(facts.typeLine)) total += facts.manaValue * (deck.main[key] ?? 0);
  }
  return total;
}
