import type { SourcePrinting } from "../../../hooks/useCardImage";
import type { CampaignDeck, CardCatalog } from "../../../campaign/core/deck";
import { organizationOf } from "../../../campaign/core/deckOrganization";

/** The print the player owns, so a picture shows that edition and not another print of the same name. */
export function printingOfKey(card: { setCode: string; key: string }): SourcePrinting {
  return { setCode: card.setCode, collectorNumber: card.key.slice(card.setCode.length + 1) };
}

/** The card whose art stands for a deck: the first card of its main deck by name; null while the catalog loads or for an empty deck. */
export function coverNameOf(deck: CampaignDeck, catalog: CardCatalog | null): string | null {
  if (!catalog) return null;
  const names = Object.keys(deck.main).map((key) => catalog[key]?.name).filter((n): n is string => Boolean(n));
  return names.sort((a, b) => a.localeCompare(b))[0] ?? null;
}

/**
 * The art that stands for a deck: the printing the player picked as its cover while the deck still holds it,
 * otherwise the automatic choice of {@link coverNameOf}.
 */
export function coverOf(deck: CampaignDeck, catalog: CardCatalog | null): { name: string; printing?: SourcePrinting } | null {
  if (!catalog) return null;
  const picked = organizationOf(deck).cover;
  const card = picked ? catalog[picked] : undefined;
  if (card && (deck.main[card.key] ?? 0) + (deck.side[card.key] ?? 0) > 0) return { name: card.name, printing: printingOfKey(card) };
  const name = coverNameOf(deck, catalog);
  return name ? { name } : null;
}
