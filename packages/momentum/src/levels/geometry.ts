import { TILE_SIZE } from '../heist-types';
import type { Vec2 } from '../types';
import type { TileGrid } from './tile-grid';

/** Every `step` tiles of a path, as points. */
export function samplePath(grid: TileGrid, path: readonly number[], step: number): Vec2[] {
  return path.filter((_, index) => index % step === 0).map(tile => grid.centre(tile));
}

export const isNear = (a: Vec2, b: Vec2, reach: number): boolean =>
  (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) < reach * reach;

/** Px to the closest of some points. */
export function closest(points: readonly Vec2[], to: Vec2): number {
  let best = Infinity;
  for (const { x, y } of points) best = Math.min(best, (x - to.x) * (x - to.x) + (y - to.y) * (y - to.y));
  return Math.sqrt(best);
}

export const tiles = (count: number): number => count * TILE_SIZE;
