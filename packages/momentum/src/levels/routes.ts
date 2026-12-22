import { TILE, TILE_SIZE, type Tile } from '../heist-types';
import type { TileGrid } from './tile-grid';

/**
 * Finding a way through a level. Everything here moves a 3x3 tile box around by its middle tile,
 * far roomier than the player, so what it accepts is comfortable to fly through.
 */

export interface Route {
  /** Tile indices from start to goal. */
  readonly path: readonly number[];
  /** Px. */
  readonly length: number;
}

export type Passable = Uint8Array;

const isBreakable = (tile: Tile): boolean => tile === TILE.brittle || tile === TILE.safe || tile === TILE.tnt;

/** Tiles the box fits on. `smashing` also goes through anything breakable. Spikes are kept a tile further away. */
export function passableTiles(grid: TileGrid, smashing = false): Passable {
  const { columns, rows, tiles } = grid;
  const passable = new Uint8Array(tiles.length).fill(1);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const tile = tiles[row * columns + column] as Tile;
      const isBorder = row === 0 || column === 0 || row === rows - 1 || column === columns - 1;
      if (!isBorder && (tile === TILE.empty || smashing && isBreakable(tile))) continue;
      const reach = tile === TILE.spikes ? 2 : 1;
      for (let y = Math.max(0, row - reach); y <= Math.min(rows - 1, row + reach); y++) {
        passable.fill(0, y * columns + Math.max(0, column - reach), y * columns + Math.min(columns - 1, column + reach) + 1);
      }
    }
  }
  return passable;
}

export class RouteMap {
  /** Px from the start to every tile, Infinity where it can't go. */
  readonly distance: Float64Array;
  private readonly previous: Int32Array;

  constructor(grid: TileGrid, start: number, passable: Passable) {
    this.distance = new Float64Array(passable.length).fill(Infinity);
    this.previous = new Int32Array(passable.length).fill(-1);
    const { columns } = grid;
    const straight = TILE_SIZE;
    const diagonal = TILE_SIZE * Math.SQRT2;
    const steps = [
      [1, straight], [-1, straight], [columns, straight], [-columns, straight],
      [columns + 1, diagonal], [columns - 1, diagonal], [1 - columns, diagonal], [-1 - columns, diagonal],
    ] as const;
    // Steps differ by less than two widths, so a ring of buckets one straight step wide stays sorted enough:
    // a tile improved within its own bucket is simply looked at again.
    const buckets: number[][] = [[start]];
    this.distance[start] = 0;
    for (let level = 0; level < buckets.length; level++) {
      const bucket = buckets[level] ?? [];
      for (let next = 0; next < bucket.length; next++) {
        const from = bucket[next];
        const reached = this.distance[from];
        if (Math.floor(reached / straight) !== level) continue;
        for (const [offset, cost] of steps) {
          const to = from + offset;
          if (!passable[to] || reached + cost >= this.distance[to] - 1e-6) continue;
          this.distance[to] = reached + cost;
          this.previous[to] = from;
          (buckets[Math.floor((reached + cost) / straight)] ??= []).push(to);
        }
      }
    }
  }

  to(goal: number): Route | undefined {
    if (this.distance[goal] === Infinity) return undefined;
    const path = [goal];
    while (this.previous[path[path.length - 1]] >= 0) path.push(this.previous[path[path.length - 1]]);
    return { path: path.reverse(), length: this.distance[goal] };
  }
}

/** Height in tiles a double jump covers from standing, a little under the real 9.9. */
export const JUMP_LIMIT = 9.7;
/** Moving sideways uses up the jump too. */
const SIDEWAYS_COST = 0.3;

/** Tiles where the box stands on something harmless. */
export function isFooting(grid: TileGrid, tile: number): boolean {
  const column = tile % grid.columns;
  const row = Math.floor(tile / grid.columns) + 2;
  for (let x = column - 1; x <= column + 1; x++) {
    const below = grid.at(x, row);
    if (below !== TILE.empty && below !== TILE.spikes) return true;
  }
  return false;
}

/**
 * How much of a double jump is used up on reaching each tile, Infinity where jumping alone can't
 * go. Hook and weapons are ignored, so a level that passes can't strand anyone.
 */
export function jumpReach(grid: TileGrid, start: number, passable: Passable, limit = JUMP_LIMIT): Float64Array {
  const used = new Float64Array(passable.length).fill(Infinity);
  used[start] = 0;
  const queue = [start];
  const { columns } = grid;
  const steps = [[-columns, 1], [1, SIDEWAYS_COST], [-1, SIDEWAYS_COST], [columns, 0]] as const;
  for (let next = 0; next < queue.length; next++) {
    const from = queue[next];
    for (const [offset, cost] of steps) {
      const to = from + offset;
      if (!passable[to] || used[to] === 0) continue;
      let after = used[from] + cost;
      if (after > limit) continue;
      if (isFooting(grid, to)) after = 0;
      if (after >= used[to] - 1e-6) continue;
      used[to] = after;
      queue.push(to);
    }
  }
  return used;
}
