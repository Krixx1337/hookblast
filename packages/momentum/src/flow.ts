import { TILE, TILE_SIZE } from './heist-types';
import type { TileGrid } from './tiles';
import type { Vec2 } from './types';
import { direction, sub } from './vector';

/** Whole-number costs, so tiles can be visited in order from buckets instead of a sorted queue. */
const STRAIGHT = 10;
const DIAGONAL = 14;
const PX_PER_COST = TILE_SIZE / STRAIGHT;
/** How many tiles ahead a guide looks for a point it can point straight at. */
const LOOK_AHEAD = 8;

export interface FloodOptions {
  /** Entering a wall costs this many open tiles. Left out, walls can't be crossed. */
  readonly wallCost?: number;
  /** Stops this far from the source, px. */
  readonly reach?: number;
}

export interface Flow {
  /** Px along the cheapest way from the source to each tile. Infinity where it never got. */
  readonly distance: Float32Array;
  /** Tiles reached, nearest first. */
  readonly order: readonly number[];
}

export function flood(grid: TileGrid, source: number, { wallCost, reach = Infinity }: FloodOptions = {}): Flow {
  const { columns, rows, tiles } = grid;
  const cost = new Int32Array(tiles.length).fill(-1);
  const distance = new Float32Array(tiles.length).fill(Infinity);
  const settled = new Uint8Array(tiles.length);
  const order: number[] = [];
  const wall = wallCost === undefined ? 0 : wallCost * STRAIGHT;
  // No step costs more than the ring is long, so one ring of buckets is enough.
  const buckets: number[][] = Array.from({ length: Math.max(DIAGONAL, wall) + 1 }, () => []);
  let waiting = 1;
  cost[source] = 0;
  buckets[0].push(source);

  const reachTile = (index: number, total: number): void => {
    if (settled[index] || (cost[index] >= 0 && cost[index] <= total)) return;
    cost[index] = total;
    buckets[total % buckets.length].push(index);
    waiting += 1;
  };

  for (let at = 0; waiting > 0 && at * PX_PER_COST <= reach; at += 1) {
    const bucket = buckets[at % buckets.length];
    for (let entry = 0; entry < bucket.length; entry += 1) {
      const index = bucket[entry];
      waiting -= 1;
      if (settled[index] || cost[index] !== at) continue;
      settled[index] = 1;
      distance[index] = at * PX_PER_COST;
      order.push(index);
      const column = index % columns;
      const row = (index - column) / columns;
      const left = column > 0;
      const right = column < columns - 1;
      const up = row > 0;
      const down = row < rows - 1;
      const straight = (neighbour: number): boolean => {
        const open = tiles[neighbour] === TILE.empty;
        if (open) reachTile(neighbour, at + STRAIGHT);
        else if (wall > 0) reachTile(neighbour, at + wall);
        return open;
      };
      const l = left && straight(index - 1);
      const r = right && straight(index + 1);
      const u = up && straight(index - columns);
      const d = down && straight(index + columns);
      // Diagonals only where a body wouldn't clip a corner.
      if (l && u && tiles[index - columns - 1] === TILE.empty) reachTile(index - columns - 1, at + DIAGONAL);
      if (r && u && tiles[index - columns + 1] === TILE.empty) reachTile(index - columns + 1, at + DIAGONAL);
      if (l && d && tiles[index + columns - 1] === TILE.empty) reachTile(index + columns - 1, at + DIAGONAL);
      if (r && d && tiles[index + columns + 1] === TILE.empty) reachTile(index + columns + 1, at + DIAGONAL);
    }
    bucket.length = 0;
  }
  return { distance, order };
}

/** Unit vector from a point towards a flow's source, cutting corners where the way is clear. */
export function descend(grid: TileGrid, { distance }: Flow, from: Vec2, source: Vec2): Vec2 | undefined {
  const { columns, rows } = grid;
  let index = grid.indexAt(from);
  if (index < 0 || distance[index] === Infinity) return undefined;
  if (!grid.castSegment(from, source)) return direction(sub(source, from), { x: 0, y: -1 });
  let ahead: Vec2 | undefined;
  for (let step = 0; step < LOOK_AHEAD && distance[index] > 0; step += 1) {
    const column = index % columns;
    const row = (index - column) / columns;
    let next = index;
    for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y += 1) {
      for (let x = Math.max(0, column - 1); x <= Math.min(columns - 1, column + 1); x += 1) {
        const other = y * columns + x;
        if (distance[other] >= distance[next]) continue;
        const corner = x !== column && y !== row
          && (grid.at(x, row) !== TILE.empty || grid.at(column, y) !== TILE.empty);
        if (!corner) next = other;
      }
    }
    if (next === index) break;
    index = next;
    const centre = grid.centre(index);
    if (ahead && grid.castSegment(from, centre)) break;
    ahead = centre;
  }
  return ahead && direction(sub(ahead, from), { x: 0, y: -1 });
}
