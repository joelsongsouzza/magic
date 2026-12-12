import { describe, expect, it } from "vitest";

import { filterEditions, showcaseCard } from "../EditionCarousel";

const editions = [
  { code: "TRK", name: "Star Trek", releaseDate: null },
  { code: "NPH", name: "New Phyrexia", releaseDate: null },
];

describe("filterEditions", () => {
  it("keeps every edition for an empty search", () => {
    expect(filterEditions(editions, "  ")).toHaveLength(2);
  });
  it("matches by name or by code, ignoring case", () => {
    expect(filterEditions(editions, "star").map((e) => e.code)).toEqual(["TRK"]);
    expect(filterEditions(editions, "nph").map((e) => e.code)).toEqual(["NPH"]);
  });
});

describe("showcaseCard", () => {
  it("prefers a mythic, then a rare, then any card", () => {
    const print = (name: string, rarity: "common" | "rare" | "mythic") => ({ name, set_code: "X", collector_number: "1", rarity, booster_eligible: true });
    const pool = (prints: ReturnType<typeof print>[]) => ({ prints }) as never;
    expect(showcaseCard(pool([print("A", "common"), print("B", "rare"), print("C", "mythic")]))).toBe("C");
    expect(showcaseCard(pool([print("A", "common"), print("B", "rare")]))).toBe("B");
    expect(showcaseCard(pool([print("A", "common")]))).toBe("A");
    expect(showcaseCard(undefined)).toBeNull();
  });
});
