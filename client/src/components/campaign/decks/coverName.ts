import type { CampaignDeck, CardCatalog } from "../../../campaign/core/deck";

/** The card whose art stands for a deck: the first card of its main deck by name; null while the catalog loads or for an empty deck. */
export function coverNameOf(deck: CampaignDeck, catalog: CardCatalog | null): string | null {
  if (!catalog) return null;
  const names = Object.keys(deck.main).map((key) => catalog[key]?.name).filter((n): n is string => Boolean(n));
  return names.sort((a, b) => a.localeCompare(b))[0] ?? null;
}
