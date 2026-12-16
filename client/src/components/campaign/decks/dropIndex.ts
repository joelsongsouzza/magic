/** Vertical extent of one card tile in a column. */
export interface TileBox {
  top: number;
  height: number;
}

/**
 * Where a card dropped at pointer height `y` lands among the tiles of a column: before the first tile whose
 * middle is below the pointer, or at the end. `tiles` are in display order.
 */
export function dropIndexAt(tiles: readonly TileBox[], y: number): number {
  const at = tiles.findIndex((tile) => y < tile.top + tile.height / 2);
  return at === -1 ? tiles.length : at;
}
