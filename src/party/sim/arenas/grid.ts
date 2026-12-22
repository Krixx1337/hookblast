import type { Vec2 } from '@hookblast/physics';
import { TILE } from '../tuning';
import type { Block } from '../types';
import { block, mirror, type Layout, type Place } from './arena';

/** Arenas are built on a grid of 60 by 34 tiles. Everything here is counted in tiles, from the top left. */

/** One block, however many tiles it covers. */
export const box = (kind: Block['kind'], col: number, row: number, cols: number, rows: number): Place =>
  block(kind, col * TILE, row * TILE, cols * TILE, rows * TILE);

/** Breakable mass, one block per tile. Pieces may overlap. */
export const mass = (col: number, row: number, cols: number, rows = 1): Place[] =>
  Array.from({ length: cols * rows }, (_, i) => box('brittle', col + i % cols, row + Math.floor(i / cols), 1, 1));

/** Take a room or a tunnel out of it. */
export function dig(places: readonly Place[], col: number, row: number, cols: number, rows: number): Place[] {
  const hole = box('brittle', col, row, cols, rows);
  return places.filter(({ x, y }) => x < hole.x || x >= hole.x + hole.width || y < hole.y || y >= hole.y + hole.height);
}

/** The same again on the other side. */
export const both = (places: readonly Place[]): Place[] => [...places, ...mirror({ blocks: [...places], spawns: [] }).blocks];

/** Something to hook in open air. */
export const hold = (col: number, row: number): Place => box('anchor', col, row, 1, 1);

/** Standing in the middle of a tile's top edge. */
export const on = (col: number, row: number): Vec2 => ({ x: (col + 0.5) * TILE, y: row * TILE - 15 });

/** The middle of each column, for crates. */
export const over = (...cols: number[]): number[] => cols.map(col => (col + 0.5) * TILE);

/** The line before a column: where weights hang and jets rise. */
export const line = (col: number): number => col * TILE;

/** One of these layouts, either way round, with its tiles in reading order and none twice. */
export function pick(layouts: readonly (() => Layout)[], roll: () => number): Layout {
  const chosen = layouts[Math.floor(roll() * layouts.length)]();
  const layout = roll() < 0.5 ? chosen : mirror(chosen);
  const blocks = new Map(layout.blocks.map(place => [`${place.x},${place.y}`, place]));
  return { ...layout, blocks: [...blocks.values()].sort((a, b) => a.y - b.y || a.x - b.x) };
}
