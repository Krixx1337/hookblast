import type { Vec2 } from '@hookblast/physics';
import { TILE } from '../tuning';
import type { Block } from '../types';
import { block, mirror, type Layout, type Place, type Tiles } from './arena';

/** Arenas are built on a grid. Everything here is counted in tiles, from the top left. */

/** One block, however many tiles it covers. */
export const box = (kind: Block['kind'], col: number, row: number, cols: number, rows: number): Place =>
  block(kind, col * TILE, row * TILE, cols * TILE, rows * TILE);

/** Breakable mass, one block per tile. Pieces may overlap. */
export const mass = (col: number, row: number, cols: number, rows = 1): Place[] =>
  Array.from({ length: cols * rows }, (_, i) => box('brittle', col + i % cols, row + Math.floor(i / cols), 1, 1));

/** Two hits instead of one. */
export const tough = (places: readonly Place[]): Place[] => places.map(place => ({ ...place, tough: true }));

/** Something that comes down once every bamboo ending in this number is cut. */
export const hung = (load: number, places: readonly Place[]): Place[] => places.map(place => ({ ...place, load }));

/** From here on, stems and loads are the tiles of a bamboo, each held by the one before. */
export const TRUNK = 1000;

/** Bamboo growing down from what is above it. */
export const hanging = (col: number, row: number, rows: number): Place[] => mass(col, row, 1, rows);

/** Bamboo growing up from the floor under it. `row` is its top. */
export const standing = (col: number, row: number, rows: number): Place[] => mass(col, row, 1, rows).reverse();

/** Floor that never breaks. Two tiles thick unless told otherwise. */
export const slab = (col: number, row: number, cols: number, rows = 2): Place => box('solid', col, row, cols, rows);

/** Something to hook in open air. */
export const hold = (col: number, row: number): Place => box('anchor', col, row, 1, 1);

/** Standing in the middle of a tile's top edge. */
export const on = (col: number, row: number): Vec2 => ({ x: (col + 0.5) * TILE, y: row * TILE - 15 });

/** The middle of each column, for crates. */
export const over = (...cols: number[]): number[] => cols.map(col => (col + 0.5) * TILE);

/** The line before a column: where weights hang and jets rise. */
export const line = (col: number): number => col * TILE;

/** What depends on how wide the map is. */
export function gridOf(size: Tiles) {
  /** The same again on the other side. */
  const both = (places: readonly Place[]): Place[] => [...places, ...mirror({ blocks: [...places], spawns: [] }, size).blocks];

  /**
   * One bamboo, given from the end that is fixed. Cut it anywhere and the rest of it comes down, with what it holds.
   * `load` is what that is, and `on` the load it is fixed to, if not to the frame. Both below `TRUNK`: past that every tile has a number of its own.
   */
  function bamboo(places: readonly Place[], load?: number, on?: number): Place[] {
    const own = ({ x, y }: Place) => TRUNK + (y / TILE) * size.cols + x / TILE;
    return places.map((place, i) => {
      const [stem, above] = [i < places.length - 1 ? own(place) : load, i ? own(places[i - 1]) : on];
      return { ...place, ...(stem && { stem }), ...(above && { load: above }) };
    });
  }

  /** One of these layouts, either way round, with its tiles in reading order and none twice. */
  function pick(layouts: readonly (() => Layout)[], roll: () => number): Layout {
    const chosen = layouts[Math.floor(roll() * layouts.length)]();
    const layout = roll() < 0.5 ? chosen : mirror(chosen, size);
    const blocks = new Map(layout.blocks.map(place => [`${place.x},${place.y}`, place]));
    return { ...layout, blocks: [...blocks.values()].sort((a, b) => a.y - b.y || a.x - b.x) };
  }

  return { both, bamboo, pick };
}
