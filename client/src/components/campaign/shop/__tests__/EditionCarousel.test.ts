import { describe, expect, it } from "vitest";

import { filterEditions } from "../EditionCarousel";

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
