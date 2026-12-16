import { describe, expect, it } from "vitest";

import { dropIndexAt } from "../dropIndex";

const tiles = [{ top: 0, height: 40 }, { top: 44, height: 40 }, { top: 88, height: 40 }];

describe("dropIndexAt", () => {
  it("lands before the first tile whose middle is below the pointer", () => {
    expect(dropIndexAt(tiles, 5)).toBe(0);
    expect(dropIndexAt(tiles, 30)).toBe(1);
    expect(dropIndexAt(tiles, 70)).toBe(2);
  });
  it("lands at the end below the last tile's middle, and at 0 in an empty column", () => {
    expect(dropIndexAt(tiles, 200)).toBe(3);
    expect(dropIndexAt([], 10)).toBe(0);
  });
});
