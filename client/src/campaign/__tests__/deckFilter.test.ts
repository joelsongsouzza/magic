import { describe, expect, it } from "vitest";

import type { OwnedCard } from "../core/collection";
import { activeFilterCount, compareCards, EMPTY_DECK_FILTER, filterDeckCards, statValue, type CardFilterFacts, type DeckCardFilter } from "../core/deckFilter";

const card = (name: string, rarity: OwnedCard["rarity"] = "common"): OwnedCard => ({ key: `tst:${name}`, setCode: "tst", name, rarity, normal: 1, foil: 0 });
const facts = (over: Partial<CardFilterFacts>): CardFilterFacts => ({ manaCost: "", manaValue: 0, typeLine: "Creature — Elf", colors: [], keywords: [], power: null, toughness: null, ...over });

const DATA: Record<string, CardFilterFacts> = {
  Bear: facts({ manaValue: 2, colors: ["G"], power: "2", toughness: "2", manaCost: "{1}{G}" }),
  Drake: facts({ manaValue: 4, colors: ["U"], typeLine: "Creature — Drake", keywords: ["Flying"], power: "3", toughness: "3" }),
  Bolt: facts({ manaValue: 1, colors: ["R"], typeLine: "Instant" }),
  Gold: facts({ manaValue: 9, colors: ["U", "R"], typeLine: "Sorcery" }),
  Rock: facts({ manaValue: 1, typeLine: "Artifact" }),
  Forest: facts({ typeLine: "Basic Land — Forest" }),
  Wall: facts({ manaValue: 2, colors: ["W"], power: "*", toughness: "5" }),
};
const CARDS = Object.keys(DATA).map((n) => card(n, n === "Gold" ? "mythic" : "common"));
const lookup = (n: string) => DATA[n] ?? null;
const run = (patch: Partial<DeckCardFilter>, free = () => 1) => filterDeckCards(CARDS, { ...EMPTY_DECK_FILTER, ...patch }, lookup, free).map((c) => c.name);

describe("filterDeckCards", () => {
  it("returns everything by name by default", () => {
    expect(run({})).toEqual(["Bear", "Bolt", "Drake", "Forest", "Gold", "Rock", "Wall"]);
  });
  it("filters by name and rarity", () => {
    expect(run({ name: "dr" })).toEqual(["Drake"]);
    expect(run({ rarities: ["mythic"] })).toEqual(["Gold"]);
  });
  it("filters by edition, keeping only the chosen editions' prints", () => {
    const mixed = [{ ...card("Bear"), setCode: "LRW" }, { ...card("Bolt"), setCode: "ECL" }, { ...card("Rock"), setCode: "LRW" }];
    const names = (editions: string[]) => filterDeckCards(mixed, { ...EMPTY_DECK_FILTER, editions }, lookup, () => 1).map((c) => c.name);
    expect(names([])).toEqual(["Bear", "Bolt", "Rock"]);
    expect(names(["LRW"])).toEqual(["Bear", "Rock"]);
    expect(names(["ECL", "LRW"])).toEqual(["Bear", "Bolt", "Rock"]);
    expect(activeFilterCount({ ...EMPTY_DECK_FILTER, editions: ["LRW"] })).toBe(1);
  });
  it("filters by color: any, colorless, multicolor and exact", () => {
    expect(run({ colors: ["U"] })).toEqual(["Drake", "Gold"]);
    expect(run({ colors: ["C"] })).toEqual(["Forest", "Rock"]);
    expect(run({ colors: ["M"] })).toEqual(["Gold"]);
    expect(run({ colors: ["U"], colorMatch: "exact" })).toEqual(["Drake"]);
    expect(run({ colors: ["U", "R"], colorMatch: "exact" })).toEqual(["Gold"]);
  });
  it("filters by type, mana value (7+ bucket), power and toughness", () => {
    expect(run({ types: ["land", "artifact"] })).toEqual(["Forest", "Rock"]);
    expect(run({ manaValues: [7] })).toEqual(["Gold"]);
    expect(run({ manaValues: [1, 2] })).toEqual(["Bear", "Bolt", "Rock", "Wall"]);
    expect(run({ power: { min: "3", max: "" } })).toEqual(["Drake"]);
    expect(run({ toughness: { min: "", max: "3" } })).toEqual(["Bear", "Drake"]);
    expect(run({ power: { min: "0", max: "0" } })).toEqual(["Wall"]);
  });
  it("matches subtypes and keywords", () => {
    expect(run({ phrase: "flying" })).toEqual(["Drake"]);
    expect(run({ phrase: "elf" })).toEqual(["Bear", "Wall"]);
  });
  it("hides cards without free copies on request", () => {
    expect(run({ availableOnly: true }, () => 0)).toEqual([]);
  });
  it("sorts descending with unknown values last", () => {
    expect(run({ sort: "manaValue", direction: "desc" }).slice(0, 2)).toEqual(["Gold", "Drake"]);
    expect(run({ sort: "power", direction: "desc" }).slice(0, 3)).toEqual(["Drake", "Bear", "Wall"]);
    expect(run({ sort: "rarity", direction: "desc" })[0]).toBe("Gold");
  });
  it("only name and rarity filters work without card data", () => {
    const names = filterDeckCards(CARDS, { ...EMPTY_DECK_FILTER, name: "o" }, null, () => 1).map((c) => c.name);
    expect(names).toEqual(["Bolt", "Forest", "Gold", "Rock"]);
    expect(filterDeckCards(CARDS, { ...EMPTY_DECK_FILTER, types: ["land"] }, null, () => 1)).toEqual([]);
  });
});

describe("helpers", () => {
  it("reads printed stats", () => {
    expect(statValue("3")).toBe(3);
    expect(statValue("*")).toBe(0);
    expect(statValue("1+*")).toBe(1);
    expect(statValue(null)).toBeNull();
  });
  it("counts active filters", () => {
    expect(activeFilterCount(EMPTY_DECK_FILTER)).toBe(0);
    expect(activeFilterCount({ ...EMPTY_DECK_FILTER, colors: ["W"], power: { min: "1", max: "" } })).toBe(2);
  });
});

describe("compareCards", () => {
  const sorted = (sort: Parameters<typeof compareCards>[4], direction: "asc" | "desc") =>
    CARDS.slice().sort((a, b) => compareCards(a, lookup(a.name), b, lookup(b.name), sort, direction)).map((c) => c.name);

  it("orders by power and toughness, with cards that have none last in either direction", () => {
    expect(sorted("power", "asc")).toEqual(["Wall", "Bear", "Drake", "Bolt", "Forest", "Gold", "Rock"]);
    expect(sorted("power", "desc")).toEqual(["Drake", "Bear", "Wall", "Bolt", "Forest", "Gold", "Rock"]);
    expect(sorted("toughness", "desc")[0]).toBe("Wall");
  });
  it("orders by mana value and by rarity", () => {
    expect(sorted("manaValue", "desc")[0]).toBe("Gold");
    expect(sorted("rarity", "desc")[0]).toBe("Gold");
  });
});
