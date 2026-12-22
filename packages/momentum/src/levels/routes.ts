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
  const topRows = Math.min(rows, 2);
  passable.fill(0, 0, topRows * columns);
  passable.fill(0, Math.max(0, rows - 2) * columns, rows * columns);
  for (let row = 2; row < rows - 2; row++) {
    const rowStart = row * columns;
    passable[rowStart] = 0;
    if (columns > 1) {
      passable[rowStart + 1] = 0;
      passable[rowStart + columns - 2] = 0;
      passable[rowStart + columns - 1] = 0;
    }
  }
  for (let row = 1; row < rows - 1; row++) {
    const rowStart = row * columns;
    for (let column = 1; column < columns - 1; column++) {
      const tile = tiles[rowStart + column] as Tile;
      if (tile === TILE.empty || (smashing && isBreakable(tile))) continue;
      if (tile !== TILE.spikes) {
        const up = rowStart - columns + column;
        const mid = rowStart + column;
        const down = rowStart + columns + column;
        passable[up - 1] = 0; passable[up] = 0; passable[up + 1] = 0;
        passable[mid - 1] = 0; passable[mid] = 0; passable[mid + 1] = 0;
        passable[down - 1] = 0; passable[down] = 0; passable[down + 1] = 0;
      } else {
        const y0 = Math.max(0, row - 2);
        const y1 = Math.min(rows - 1, row + 2);
        const x0 = Math.max(0, column - 2);
        const x1 = Math.min(columns - 1, column + 2);
        for (let y = y0; y <= y1; y++) {
          const base = y * columns;
          for (let x = x0; x <= x1; x++) passable[base + x] = 0;
        }
      }
    }
  }
  return passable;
}

export class RouteMap {
  /** Px from the start to every tile, Infinity where it can't go. */
  readonly distance: Float64Array;
  private readonly previous: Int32Array;

  constructor(grid: TileGrid, start: number, passable: Passable, stopAt?: number) {
    const distance = new Float64Array(passable.length).fill(Infinity);
    const previous = new Int32Array(passable.length).fill(-1);
    this.distance = distance;
    this.previous = previous;
    const { columns } = grid;
    const straight = TILE_SIZE;
    const diagonal = TILE_SIZE * Math.SQRT2;
    const invStraight = 1 / straight;
    const offsets = [1, -1, columns, -columns, columns + 1, columns - 1, 1 - columns, -1 - columns];
    const costs = [straight, straight, straight, straight, diagonal, diagonal, diagonal, diagonal];
    // Steps differ by less than two widths, so a ring of buckets one straight step wide stays sorted enough:
    // a tile improved within its own bucket is simply looked at again.
    const buckets: number[][] = [[start]];
    distance[start] = 0;
    let stopLevel = Infinity;
    for (let level = 0; level < buckets.length && level <= stopLevel; level++) {
      const bucket = buckets[level];
      if (bucket === undefined) continue;
      for (let next = 0; next < bucket.length; next++) {
        const from = bucket[next];
        const reached = distance[from];
        if (Math.floor(reached * invStraight) !== level) continue;
        for (let dir = 0; dir < 8; dir++) {
          const to = from + offsets[dir];
          if (!passable[to]) continue;
          const candidate = reached + costs[dir];
          if (candidate >= distance[to] - 1e-6) continue;
          distance[to] = candidate;
          previous[to] = from;
          const targetLevel = Math.floor(candidate * invStraight);
          if (to === stopAt && targetLevel < stopLevel) stopLevel = targetLevel;
          (buckets[targetLevel] ??= []).push(to);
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
const JUMP_SCALE = 10;
const UNREACHED = 32767;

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
export function jumpReach(grid: TileGrid, start: number, passable: Passable, limit = JUMP_LIMIT, goal?: number): Float64Array {
  const count = passable.length;
  const used = jumpReachRaw(grid, start, passable, limit, goal);
  const result = new Float64Array(count).fill(Infinity);
  for (let index = 0; index < count; index++) {
    if (used[index] !== UNREACHED) result[index] = used[index] / JUMP_SCALE;
  }
  return result;
}

/** Fast boolean check for whether `goal` is reachable by double jump alone. */
export function canJumpReach(grid: TileGrid, start: number, passable: Passable, goal: number, limit = JUMP_LIMIT): boolean {
  return jumpReachRaw(grid, start, passable, limit, goal)[goal] !== UNREACHED;
}

/** Internal scaled Int16Array reach map (UNREACHED where unreachable). */
export function jumpReachRaw(grid: TileGrid, start: number, passable: Passable, limit = JUMP_LIMIT, goal?: number): Int16Array {
  const count = passable.length;
  const maxCost = Math.floor(limit * JUMP_SCALE + 1e-6);
  const used = new Int16Array(count).fill(UNREACHED);
  const { columns, tiles } = grid;
  const twoRows = columns * 2;
  const offsets = [-columns, 1, -1, columns];
  const costs = [10, 3, 3, 0];

  const buckets: number[][] = new Array<number[]>(maxCost + 1);
  for (let i = 0; i <= maxCost; i++) buckets[i] = [];
  used[start] = 0;
  buckets[0].push(start);
  let level = 0;

  while (level <= maxCost) {
    const bucket = buckets[level];
    if (bucket.length === 0) {
      level++;
      continue;
    }
    const from = bucket.pop()!;
    if (used[from] !== level) continue;
    if (goal !== undefined && from === goal) break;

    for (let dir = 0; dir < 4; dir++) {
      const to = from + offsets[dir];
      if (!passable[to] || used[to] === 0) continue;
      let after = level + costs[dir];
      if (after > maxCost) continue;
      const below = to + twoRows;
      const t0 = tiles[below - 1];
      const t1 = tiles[below];
      const t2 = tiles[below + 1];
      const isGrounded = (t0 !== TILE.empty && t0 !== TILE.spikes)
        || (t1 !== TILE.empty && t1 !== TILE.spikes)
        || (t2 !== TILE.empty && t2 !== TILE.spikes);
      if (isGrounded) {
        after = 0;
      } else if (dir === 3) {
        const fallFloor = maxCost - 45;
        if (after < fallFloor) after = fallFloor;
      }
      if (after >= used[to]) continue;
      used[to] = after;
      buckets[after].push(to);
      if (after < level) level = after;
    }
  }

  return used;
}

export const JUMP_UNREACHED = UNREACHED;

/** Longest straight fall that still leaves time to steer away. */
const BLIND_DROP = 6;

export function dropsOntoSpikes(grid: TileGrid, { path }: Route): boolean {
  let fall = 0;
  for (let index = 1; index < path.length; index++) {
    const isFall = Math.floor(path[index] / grid.columns) > Math.floor(path[index - 1] / grid.columns);
    fall = isFall ? fall + 1 : 0;
    if (fall < BLIND_DROP) continue;
    let below = path[index];
    while (grid.tiles[below] === TILE.empty) below += grid.columns;
    if (grid.tiles[below] === TILE.spikes) return true;
  }
  return false;
}
