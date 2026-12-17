import type { CampaignDeck } from "./deck";

/**
 * Visual organization of a deck: user-defined columns ("categories") that hold card entries in a chosen order.
 * It is metadata only — it never changes which cards or how many copies the deck holds, so deck rules
 * (`deckIssues`, `addCard`) and match eligibility ignore it entirely. A card is one entry (one printing key)
 * wherever it is shown: its copy count lives in `deck.main`, its category here.
 *
 * Cards of the main deck that no category holds are shown in the implicit {@link UNSORTED_ID} column.
 */

/** Id of the implicit column for main-deck cards no category holds. Never stored in `categories`. */
export const UNSORTED_ID = "unsorted";

export const MAX_CATEGORIES = 24;
export const MAX_CATEGORY_NAME_LENGTH = 30;

export const DECK_VIEWS = ["categories", "list"] as const;
export type DeckView = (typeof DECK_VIEWS)[number];

/** Views that older saves may still hold; they are read as the default view ("grid" was removed). */
const RETIRED_VIEWS: readonly string[] = ["grid"];

/** Functional groups offered as a quick start; the player may rename or delete any of them. */
export const CATEGORY_PRESETS = ["creatures", "removal", "boardWipes", "cardDraw", "ramp", "protection", "counterspells", "winConditions", "lands"] as const;
export type CategoryPreset = (typeof CATEGORY_PRESETS)[number];

export interface DeckCategory {
  id: string;
  name: string;
  collapsed: boolean;
  /** Printing keys in display order. */
  cards: string[];
}

export interface DeckOrganization {
  view: DeckView;
  /** Column order. */
  categories: DeckCategory[];
  /** Printing key of the card whose art stands for the deck; `null` picks one automatically. */
  cover: string | null;
}

export function emptyOrganization(): DeckOrganization {
  return { view: "categories", categories: [], cover: null };
}

/** A deck's organization, or an empty one for decks that never had any (every deck saved before this existed). */
export function organizationOf(deck: CampaignDeck): DeckOrganization {
  const org = deck.organization;
  if (!org) return emptyOrganization();
  return (DECK_VIEWS as readonly string[]).includes(org.view) ? org : { ...org, view: "categories" };
}

export function cleanCategoryName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MAX_CATEGORY_NAME_LENGTH);
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

function nameTaken(org: DeckOrganization, name: string, exceptId?: string): boolean {
  return org.categories.some((c) => c.id !== exceptId && sameName(c.name, name));
}

/** Adds a column at the end; `null` for a blank or duplicate name, a repeated id, or when the column limit is reached. */
export function addCategory(org: DeckOrganization, id: string, rawName: string): DeckOrganization | null {
  const name = cleanCategoryName(rawName);
  if (!name || id === UNSORTED_ID || org.categories.length >= MAX_CATEGORIES) return null;
  if (nameTaken(org, name) || org.categories.some((c) => c.id === id)) return null;
  return { ...org, categories: [...org.categories, { id, name, collapsed: false, cards: [] }] };
}

/** Renames a column; `null` for a blank or duplicate name or an unknown column. */
export function renameCategory(org: DeckOrganization, id: string, rawName: string): DeckOrganization | null {
  const name = cleanCategoryName(rawName);
  if (!name || !org.categories.some((c) => c.id === id) || nameTaken(org, name, id)) return null;
  return { ...org, categories: org.categories.map((c) => (c.id === id ? { ...c, name } : c)) };
}

/**
 * Gives the implicit unsorted column a name, turning it into a real category that holds `keys` (the cards it showed).
 * The new category takes the unsorted column's place at the start of the board; `null` for a blank or duplicate name,
 * a repeated id, or when the column limit is reached.
 */
export function promoteUnsorted(org: DeckOrganization, id: string, rawName: string, keys: readonly string[]): DeckOrganization | null {
  const added = addCategory(org, id, rawName);
  if (!added) return null;
  const [created] = added.categories.slice(-1);
  return { ...added, categories: [{ ...created, cards: [...keys] }, ...org.categories] };
}

/**
 * Deletes a column without deleting any card: its cards go to the end of `moveTo`, or to the unsorted
 * column when `moveTo` is {@link UNSORTED_ID} or unknown.
 */
export function deleteCategory(org: DeckOrganization, id: string, moveTo: string = UNSORTED_ID): DeckOrganization {
  const doomed = org.categories.find((c) => c.id === id);
  if (!doomed) return org;
  const remaining = org.categories.filter((c) => c.id !== id);
  const destination = remaining.some((c) => c.id === moveTo) ? moveTo : UNSORTED_ID;
  return {
    ...org,
    categories: remaining.map((c) => (c.id === destination ? { ...c, cards: [...c.cards, ...doomed.cards.filter((k) => !c.cards.includes(k))] } : c)),
  };
}

/** Moves a column to a new position (clamped to the valid range). */
export function moveCategory(org: DeckOrganization, id: string, toIndex: number): DeckOrganization {
  const from = org.categories.findIndex((c) => c.id === id);
  if (from < 0) return org;
  const to = Math.max(0, Math.min(org.categories.length - 1, toIndex));
  if (to === from) return org;
  const categories = [...org.categories];
  const [moved] = categories.splice(from, 1);
  categories.splice(to, 0, moved);
  return { ...org, categories };
}

export function setCollapsed(org: DeckOrganization, id: string, collapsed: boolean): DeckOrganization {
  return { ...org, categories: org.categories.map((c) => (c.id === id ? { ...c, collapsed } : c)) };
}

export function setView(org: DeckOrganization, view: DeckView): DeckOrganization {
  return { ...org, view };
}

export function setCover(org: DeckOrganization, key: string | null): DeckOrganization {
  return { ...org, cover: key };
}

/**
 * Puts cards in a column, in the given order, at `index` (position among the cards the column keeps after the
 * moved ones are taken out of it; the end when omitted). Cards leave whichever column held them, so this both
 * moves between columns and reorders within one. Moving to {@link UNSORTED_ID} just takes them out of every
 * column. Unknown destinations leave the organization unchanged.
 */
export function placeCards(org: DeckOrganization, keys: readonly string[], categoryId: string, index?: number): DeckOrganization {
  if (categoryId !== UNSORTED_ID && !org.categories.some((c) => c.id === categoryId)) return org;
  const moving = [...new Set(keys)];
  const without = org.categories.map((c) => ({ ...c, cards: c.cards.filter((k) => !moving.includes(k)) }));
  return {
    ...org,
    categories: without.map((c) => {
      if (c.id !== categoryId) return c;
      const at = index === undefined ? c.cards.length : Math.max(0, Math.min(c.cards.length, index));
      return { ...c, cards: [...c.cards.slice(0, at), ...moving, ...c.cards.slice(at)] };
    }),
  };
}

/** Shifts one card one position within its column (keyboard-friendly reorder); unchanged at the ends. */
export function nudgeCard(org: DeckOrganization, key: string, delta: -1 | 1): DeckOrganization {
  const category = org.categories.find((c) => c.cards.includes(key));
  if (!category) return org;
  const from = category.cards.indexOf(key);
  const to = from + delta;
  if (to < 0 || to >= category.cards.length) return org;
  return placeCards(org, [key], category.id, to);
}

/** The id of the column a card is shown in. */
export function categoryOfCard(org: DeckOrganization, key: string): string {
  return org.categories.find((c) => c.cards.includes(key))?.id ?? UNSORTED_ID;
}

export interface DeckColumn {
  id: string;
  name: string | null;
  collapsed: boolean;
  /** Main-deck printing keys shown in this column, in order. */
  keys: string[];
  /** Copies those cards hold in the deck. */
  copies: number;
}

/**
 * The columns to draw for the main deck: the unsorted column first (only when it holds cards), then every
 * category in order. Cards a category lists but the deck no longer holds are skipped; cards the deck holds
 * that no category lists land in the unsorted column ordered by `compare`.
 */
export function deckColumns(deck: CampaignDeck, compare: (a: string, b: string) => number): DeckColumn[] {
  const org = organizationOf(deck);
  const placed = new Set<string>();
  const columns: DeckColumn[] = org.categories.map((c) => {
    const keys = c.cards.filter((k) => (deck.main[k] ?? 0) > 0 && !placed.has(k));
    for (const k of keys) placed.add(k);
    return { id: c.id, name: c.name, collapsed: c.collapsed, keys, copies: keys.reduce((t, k) => t + deck.main[k], 0) };
  });
  const loose = Object.keys(deck.main).filter((k) => !placed.has(k)).sort(compare);
  const unsorted: DeckColumn = { id: UNSORTED_ID, name: null, collapsed: false, keys: loose, copies: loose.reduce((t, k) => t + deck.main[k], 0) };
  return loose.length > 0 ? [unsorted, ...columns] : columns;
}

/**
 * Reorders the cards of one category (`categoryId`) or of every category (`null`) with `compare`.
 * Only the order changes: no card moves between columns, and the unsorted column is ordered by `deckColumns`.
 */
export function sortCategories(org: DeckOrganization, compare: (a: string, b: string) => number, categoryId: string | null): DeckOrganization {
  return { ...org, categories: org.categories.map((c) => (categoryId === null || c.id === categoryId ? { ...c, cards: [...c.cards].sort(compare) } : c)) };
}

/** Drops what the deck no longer holds, so a stored organization never grows stale; the deck itself is untouched. */
export function pruneOrganization(deck: CampaignDeck): CampaignDeck {
  const org = deck.organization;
  if (!org) return deck;
  const seen = new Set<string>();
  const categories = org.categories.map((c) => ({
    ...c,
    cards: c.cards.filter((k) => {
      if ((deck.main[k] ?? 0) === 0 || seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
  }));
  const holds = (k: string) => (deck.main[k] ?? 0) + (deck.side[k] ?? 0) > 0;
  return { ...deck, organization: { ...org, categories, cover: org.cover && holds(org.cover) ? org.cover : null } };
}

/** Structural check for a stored organization (used when a save is loaded or imported). */
export function isValidOrganization(value: unknown): value is DeckOrganization {
  if (typeof value !== "object" || value === null) return false;
  const { view, categories, cover } = value as Record<string, unknown>;
  if (typeof view !== "string" || ![...DECK_VIEWS, ...RETIRED_VIEWS].includes(view)) return false;
  if (cover !== null && typeof cover !== "string") return false;
  if (!Array.isArray(categories) || categories.length > MAX_CATEGORIES) return false;
  const ids = new Set<string>();
  return categories.every((c: unknown) => {
    if (typeof c !== "object" || c === null) return false;
    const { id, name, collapsed, cards } = c as Record<string, unknown>;
    if (typeof id !== "string" || id.length === 0 || id === UNSORTED_ID || ids.has(id)) return false;
    ids.add(id);
    return typeof name === "string" && name.trim().length > 0 && typeof collapsed === "boolean" && Array.isArray(cards) && cards.every((k) => typeof k === "string");
  });
}

/** Applies an organization edit to a deck, first dropping what the deck no longer holds so positions match what is on screen. */
export function editOrganization(deck: CampaignDeck, change: (org: DeckOrganization) => DeckOrganization): CampaignDeck {
  const base = pruneOrganization({ ...deck, organization: organizationOf(deck) });
  return { ...base, organization: change(base.organization ?? emptyOrganization()) };
}
