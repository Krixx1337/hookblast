import { length, normalizeOrZero, type Vec2 } from '@hookblast/physics';
import { BELT, DRIFT_FADE, TILE } from '../tuning';
import type { Block, Drift } from '../types';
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

/** Conveyor belt that carries anything resting on its top surface horizontally. */
export const belt = (col: number, row: number, w: number, speed = BELT.speed): Place =>
  ({ ...box('belt', col, row, w, 1), beltSpeed: speed });

/** Directional launch pad that flings players and balls along `dir`. */
export const spring = (col: number, row: number, w = 2, h = 1, dir: Vec2 = { x: 0, y: -1 }): Place => ({
  ...box('spring', col, row, w, h),
  springDir: length(dir) > 1e-6 ? normalizeOrZero(dir) : { x: 0, y: -1 },
});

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

  /**
   * Long rafts in a row, evenly spaced, that drift off one side and come back on the other. Every other one is made of
   * planks and breaks. A minus flows left. One lane to a row, and `length` and `gap` are in tiles.
   */
  function lane(row: number, offset: number, speed: number, { length = 10, gap = 5, rush }: { length?: number; gap?: number; rush?: Drift['rush'] } = {}): Place[] {
    const spacing = length + gap;
    // Enough to fill the map, with room at both ends to be out of sight before they jump.
    const rafts = Math.ceil((size.cols + length + 2 * DRIFT_FADE / TILE) / spacing);
    const lap = rafts * spacing * TILE;
    const whole = { length: length * TILE, lap, past: (lap - (size.cols + length) * TILE) / 2, ...(rush && { rush }) };
    return Array.from({ length: rafts }, (_, i) => {
      const col = offset + (i - 1) * spacing;
      return (i % 2 ? mass(col, row, length, 2) : [box('raft', col, row, length, 2)])
        .map((place): Place => ({ ...place, velocity: { x: speed, y: 0 }, drift: { ...whole, raft: row * 100 + i, at: place.x - col * TILE } }));
    }).flat();
  }

  /** One of these layouts, either way round, with its tiles in reading order and none twice. */
  function pick(layouts: readonly (() => Layout)[], roll: () => number): Layout {
    const chosen = layouts[Math.floor(roll() * layouts.length)]();
    const layout = roll() < 0.5 ? chosen : mirror(chosen, size);
    const blocks = new Map(layout.blocks.map(place => [`${place.x},${place.y}`, place]));
    return { ...layout, blocks: [...blocks.values()].sort((a, b) => a.y - b.y || a.x - b.x) };
  }

  return { both, bamboo, lane, pick };
}
