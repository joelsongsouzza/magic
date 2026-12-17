import { describe, expect, it } from "vitest";

import { addCard, createDeck, deckIssues, type CampaignDeck, type CardCatalog } from "../core/deck";
import {
  addCategory,
  deckColumns,
  deleteCategory,
  editOrganization,
  emptyOrganization,
  isValidOrganization,
  MAX_CATEGORIES,
  moveCategory,
  nudgeCard,
  organizationOf,
  placeCards,
  promoteUnsorted,
  pruneOrganization,
  renameCategory,
  sortCategories,
  UNSORTED_ID,
  type DeckOrganization,
} from "../core/deckOrganization";
import { deckStats, totalManaValue } from "../core/deckStats";
import { assertValidSave, createCampaignSave } from "../core/save";

const catalog: CardCatalog = {
  "TST:1": { key: "TST:1", setCode: "TST", name: "Bolt", rarity: "common" },
  "TST:2": { key: "TST:2", setCode: "TST", name: "Bear", rarity: "common" },
  "TST:3": { key: "TST:3", setCode: "TST", name: "Swamp Hut", rarity: "common" },
};
const byName = (a: string, b: string) => catalog[a].name.localeCompare(catalog[b].name);

function deckWith(main: Record<string, number>): CampaignDeck {
  return { ...createDeck("d", "Deck")!, main };
}
function org(...ids: string[]): DeckOrganization {
  return ids.reduce((o, id) => addCategory(o, id, id.toUpperCase())!, emptyOrganization());
}

describe("categories", () => {
  it("adds, renames and refuses blank, duplicate and over-limit names", () => {
    let o = addCategory(emptyOrganization(), "a", "  Removal  ")!;
    expect(o.categories[0].name).toBe("Removal");
    expect(addCategory(o, "b", "   ")).toBeNull();
    expect(addCategory(o, "b", "removal")).toBeNull();
    expect(addCategory(o, UNSORTED_ID, "X")).toBeNull();
    expect(renameCategory(o, "a", "Burn")!.categories[0].name).toBe("Burn");
    expect(renameCategory(o, "nope", "Burn")).toBeNull();
    for (let i = 1; i < MAX_CATEGORIES; i++) o = addCategory(o, `c${i}`, `Cat ${i}`)!;
    expect(addCategory(o, "extra", "One more")).toBeNull();
  });

  it("reorders columns, clamping to the ends", () => {
    const o = org("a", "b", "c");
    expect(moveCategory(o, "a", 2).categories.map((c) => c.id)).toEqual(["b", "c", "a"]);
    expect(moveCategory(o, "c", -5).categories.map((c) => c.id)).toEqual(["c", "a", "b"]);
    expect(moveCategory(o, "b", 1)).toBe(o);
  });

  it("deleting a category keeps its cards: they go to the chosen category or become uncategorized", () => {
    const o = placeCards(placeCards(org("a", "b"), ["TST:1", "TST:2"], "a"), ["TST:3"], "b");
    const toB = deleteCategory(o, "a", "b");
    expect(toB.categories.map((c) => c.id)).toEqual(["b"]);
    expect(toB.categories[0].cards).toEqual(["TST:3", "TST:1", "TST:2"]);
    const loose = deleteCategory(o, "a");
    expect(loose.categories[0].cards).toEqual(["TST:3"]);
    const deck = { ...deckWith({ "TST:1": 4, "TST:2": 1, "TST:3": 2 }), organization: loose };
    // Every card is still in the deck: the two from the deleted category are now uncategorized.
    expect(deckColumns(deck, byName)[0]).toMatchObject({ id: UNSORTED_ID, keys: ["TST:2", "TST:1"], copies: 5 });
  });
});

describe("placing cards", () => {
  it("moves cards between columns and keeps each card in exactly one", () => {
    let o = placeCards(org("a", "b"), ["TST:1", "TST:2"], "a");
    o = placeCards(o, ["TST:1"], "b");
    expect(o.categories.map((c) => c.cards)).toEqual([["TST:2"], ["TST:1"]]);
  });

  it("inserts at a position and reorders within a column (several cards at once)", () => {
    let o = placeCards(org("a"), ["TST:1", "TST:2", "TST:3"], "a");
    o = placeCards(o, ["TST:3"], "a", 0);
    expect(o.categories[0].cards).toEqual(["TST:3", "TST:1", "TST:2"]);
    o = placeCards(o, ["TST:3", "TST:1"], "a", 1);
    expect(o.categories[0].cards).toEqual(["TST:2", "TST:3", "TST:1"]);
    expect(nudgeCard(o, "TST:2", 1).categories[0].cards).toEqual(["TST:3", "TST:2", "TST:1"]);
    expect(nudgeCard(o, "TST:2", -1)).toBe(o);
  });

  it("moving to uncategorized takes cards out of every column; unknown targets change nothing", () => {
    const o = placeCards(org("a"), ["TST:1"], "a");
    expect(placeCards(o, ["TST:1"], UNSORTED_ID).categories[0].cards).toEqual([]);
    expect(placeCards(o, ["TST:1"], "ghost")).toBe(o);
  });
});

describe("columns shown for a deck", () => {
  it("lists uncategorized cards first, skips stale entries and counts copies, not entries", () => {
    const o = placeCards(org("a"), ["TST:1", "TST:3"], "a"); // TST:3 is not in the deck
    const deck = { ...deckWith({ "TST:1": 4, "TST:2": 2 }), organization: o };
    const cols = deckColumns(deck, byName);
    expect(cols.map((c) => [c.id, c.keys, c.copies])).toEqual([[UNSORTED_ID, ["TST:2"], 2], ["a", ["TST:1"], 4]]);
  });

  it("a deck with no organization (saved before this existed) is all uncategorized", () => {
    const deck = deckWith({ "TST:1": 1 });
    expect(deck.organization).toBeUndefined();
    expect(deckColumns(deck, byName)).toHaveLength(1);
  });

  it("prune drops cards the deck lost and a cover it no longer holds, leaving the deck itself alone", () => {
    const o = { ...placeCards(org("a"), ["TST:1", "TST:2"], "a"), cover: "TST:3" };
    const deck = { ...deckWith({ "TST:1": 1 }), organization: o };
    const pruned = pruneOrganization(deck);
    expect(pruned.organization!.categories[0].cards).toEqual(["TST:1"]);
    expect(pruned.organization!.cover).toBeNull();
    expect(pruned.main).toBe(deck.main);
    expect(pruneOrganization(deckWith({}))).toEqual(deckWith({}));
  });

  it("editOrganization positions are relative to what is on screen", () => {
    const o = placeCards(org("a"), ["TST:3", "TST:1"], "a"); // TST:3 stale
    const deck = { ...deckWith({ "TST:1": 1, "TST:2": 1 }), organization: o };
    const edited = editOrganization(deck, (x) => placeCards(x, ["TST:2"], "a", 0));
    expect(edited.organization!.categories[0].cards).toEqual(["TST:2", "TST:1"]);
  });
});

describe("organization never changes the deck rules", () => {
  it("organizing does not change copies, issues or what can be added", () => {
    const inventory = { "TST:1": 4, "TST:2": 1 };
    let deck = deckWith({});
    for (const key of ["TST:1", "TST:1", "TST:2"]) deck = (addCard(deck, "main", key, inventory, catalog) as { deck: CampaignDeck }).deck;
    const organized = { ...deck, organization: placeCards(org("a", "b"), ["TST:1", "TST:2"], "b") };
    expect(organized.main).toEqual(deck.main);
    expect(deckIssues(organized, inventory, catalog)).toEqual(deckIssues(deck, inventory, catalog));
    const refusal = addCard(organized, "main", "TST:2", inventory, catalog);
    expect(refusal).toEqual(addCard(deck, "main", "TST:2", inventory, catalog));
  });
});

describe("naming the unsorted column", () => {
  it("makes a real category at the start of the board that holds the given cards", () => {
    const o = addCategory(emptyOrganization(), "a", "A")!;
    const next = promoteUnsorted(o, "u", "Everything", ["TST:1", "TST:2"])!;
    expect(next.categories.map((c) => [c.id, c.name, c.cards])).toEqual([["u", "Everything", ["TST:1", "TST:2"]], ["a", "A", []]]);
  });

  it("refuses a blank or taken name", () => {
    const o = addCategory(emptyOrganization(), "a", "A")!;
    expect(promoteUnsorted(o, "u", "  ", ["TST:1"])).toBeNull();
    expect(promoteUnsorted(o, "u", "a", ["TST:1"])).toBeNull();
  });
});

describe("retired grid view", () => {
  it("is still a valid stored view and is shown as the categories view", () => {
    const stored = { ...emptyOrganization(), view: "grid" } as unknown as DeckOrganization;
    expect(isValidOrganization(stored)).toBe(true);
    expect(organizationOf({ organization: stored } as CampaignDeck).view).toBe("categories");
  });
});

describe("storage", () => {
  it("validates the stored shape", () => {
    expect(isValidOrganization(org("a", "b"))).toBe(true);
    expect(isValidOrganization({ ...org("a"), view: "mosaic" })).toBe(false);
    expect(isValidOrganization({ view: "grid", cover: 3, categories: [] })).toBe(false);
    expect(isValidOrganization({ view: "grid", cover: null, categories: [{ id: "a", name: "A", collapsed: false, cards: [1] }] })).toBe(false);
    const dup = { ...org("a"), categories: [...org("a").categories, ...org("a").categories] };
    expect(isValidOrganization(dup)).toBe(false);
  });

  it("a save round-trips an organized deck and still accepts decks without organization", () => {
    const base = createCampaignSave({ id: "s", name: "S", startEdition: "TST", now: "2026-01-01T00:00:00.000Z", seed: 1 });
    const plain = deckWith({ "TST:1": 1 });
    const organized = { ...deckWith({ "TST:1": 1 }), id: "e", organization: placeCards(org("a"), ["TST:1"], "a") };
    const stored = JSON.parse(JSON.stringify({ ...base, decks: [plain, organized] }));
    expect(() => assertValidSave(stored)).not.toThrow();
    expect(stored.decks[1].organization.categories[0].cards).toEqual(["TST:1"]);
    expect(() => assertValidSave({ ...base, decks: [{ ...plain, organization: { view: "x" } }] })).toThrow();
  });
});

describe("deck stats", () => {
  const facts = (name: string) =>
    ({
      Bolt: { manaCost: "{R}", manaValue: 1, typeLine: "Instant", colors: ["R"], keywords: [], power: null, toughness: null },
      Bear: { manaCost: "{1}{G}", manaValue: 2, typeLine: "Creature — Bear", colors: ["G"], keywords: [], power: "2", toughness: "2" },
      "Swamp Hut": { manaCost: "", manaValue: 0, typeLine: "Land", colors: [], keywords: [], power: null, toughness: null },
    })[name] ?? null;

  it("counts from real card data and ignores the organization", () => {
    const deck = { ...deckWith({ "TST:1": 4, "TST:2": 2, "TST:3": 1 }), basics: { Plains: 0, Island: 0, Swamp: 3, Mountain: 0, Forest: 0 } };
    const stats = deckStats(deck, catalog, facts);
    expect(stats).toMatchObject({ total: 10, creatures: 2, lands: 4, unknown: 0, colors: { R: 4, G: 2, W: 0, U: 0, B: 0 } });
    expect(stats.manaValues.sort()).toEqual([1, 1, 1, 1, 2, 2]);
    const organized = { ...deck, organization: placeCards(org("a"), ["TST:1"], "a") };
    expect(deckStats(organized, catalog, facts)).toEqual(stats);
    expect(totalManaValue(["TST:1", "TST:2", "TST:3"], deck, catalog, facts)).toBe(8);
    expect(totalManaValue(["TST:1"], deck, catalog, null)).toBeNull();
  });

  it("counts cards it has no data for as unknown instead of guessing", () => {
    expect(deckStats(deckWith({ "TST:1": 3 }), catalog, () => null)).toMatchObject({ unknown: 3, creatures: 0 });
  });
});

describe("sortCategories", () => {
  const start = placeCards(placeCards(org("a", "b"), ["TST:1", "TST:2"], "a"), ["TST:3", "TST:1"], "b");
  it("reorders one category or all of them without moving cards between columns", () => {
    const reverse = (x: string, y: string) => byName(y, x);
    expect(start.categories.map((c) => c.cards)).toEqual([["TST:2"], ["TST:3", "TST:1"]]);
    const onlyB = sortCategories(start, byName, "b");
    expect(onlyB.categories.map((c) => c.cards)).toEqual([["TST:2"], ["TST:1", "TST:3"]]);
    const all = sortCategories(start, reverse, null);
    expect(all.categories.map((c) => [...c.cards].sort())).toEqual(start.categories.map((c) => [...c.cards].sort()));
    expect(all.categories[1].cards).toEqual(["TST:3", "TST:1"]);
  });
});
