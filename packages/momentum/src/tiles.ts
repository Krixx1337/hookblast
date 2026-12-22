import { RectCollisionWorld, type AabbHalfSize, type SegmentHit } from '@hookblast/physics';
import { TILE, TILE_SIZE, type LevelDefinition, type Tile } from './heist-types';
import type { Vec2 } from './types';

export interface TileHit extends SegmentHit {
  /** Index of the tile that was hit, or -1 outside the grid. */
  readonly tile: number;
}

/** Rays that only brush a tile's edge still count, so the search reaches this much further. */
const EDGE = 1e-6;
const PARALLEL = 1e-7;

export const isBreakable = (tile: Tile): boolean => tile === TILE.brittle || tile === TILE.safe || tile === TILE.tnt;

/**
 * The live tile grid as a collision world. Moves are inherited from the rectangle world, so both share
 * one set of rules; only the two questions they ask are answered from the tiles nearby.
 */
export class TileGrid extends RectCollisionWorld {
  readonly columns: number;
  readonly rows: number;
  readonly tiles: Uint8Array;
  /** Goes up with every change. */
  version = 0;

  constructor(level: Pick<LevelDefinition, 'columns' | 'rows' | 'tiles'>) {
    super([]);
    this.columns = level.columns;
    this.rows = level.rows;
    this.tiles = level.tiles.slice();
  }

  /** Everything outside the grid is steel. */
  at(column: number, row: number): Tile {
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return TILE.steel;
    return this.tiles[row * this.columns + column] as Tile;
  }

  /** -1 outside the grid. */
  indexAt(point: Vec2): number {
    const column = Math.floor(point.x / TILE_SIZE);
    const row = Math.floor(point.y / TILE_SIZE);
    return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? -1 : row * this.columns + column;
  }

  centre(index: number): Vec2 {
    const column = index % this.columns;
    return { x: (column + 0.5) * TILE_SIZE, y: ((index - column) / this.columns + 0.5) * TILE_SIZE };
  }

  clear(index: number): void {
    this.tiles[index] = TILE.empty;
    this.version += 1;
  }

  /** Solid tiles of the grid that a box overlaps. */
  overlapping(position: Vec2, halfSize: AabbHalfSize): number[] {
    const found: number[] = [];
    const left = Math.max(0, Math.floor((position.x - halfSize.x) / TILE_SIZE));
    const right = Math.min(this.columns, Math.ceil((position.x + halfSize.x) / TILE_SIZE));
    const top = Math.max(0, Math.floor((position.y - halfSize.y) / TILE_SIZE));
    const bottom = Math.min(this.rows, Math.ceil((position.y + halfSize.y) / TILE_SIZE));
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        const index = row * this.columns + column;
        if (this.tiles[index] !== TILE.empty) found.push(index);
      }
    }
    return found;
  }

  override overlapsBox(position: Vec2, halfSize: AabbHalfSize): boolean {
    const left = Math.floor((position.x - halfSize.x) / TILE_SIZE);
    const right = Math.ceil((position.x + halfSize.x) / TILE_SIZE);
    const top = Math.floor((position.y - halfSize.y) / TILE_SIZE);
    const bottom = Math.ceil((position.y + halfSize.y) / TILE_SIZE);
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) if (this.at(column, row) !== TILE.empty) return true;
    }
    return false;
  }

  /** Walks the columns the segment crosses, and in each the rows it passes through. */
  override castSegment(from: Vec2, to: Vec2): TileHit | undefined {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const step = dx < 0 ? -1 : 1;
    const first = Math.floor((from.x - step * EDGE) / TILE_SIZE);
    const last = Math.floor((to.x + step * EDGE) / TILE_SIZE);
    let best = Infinity;
    let bestColumn = 0;
    let bestRow = 0;
    let normalX = 0;
    let normalY = 0;

    for (let column = first; step > 0 ? column <= last : column >= last; column += step) {
      // The part of the segment inside this column.
      let enter = 0;
      let exit = 1;
      if (Math.abs(dx) >= PARALLEL) {
        const near = ((step > 0 ? column : column + 1) * TILE_SIZE - from.x) / dx;
        const far = ((step > 0 ? column + 1 : column) * TILE_SIZE - from.x) / dx;
        enter = Math.max(0, near);
        exit = Math.min(1, far);
        if (enter > best) break;
      }
      const a = from.y + dy * enter;
      const b = from.y + dy * exit;
      const top = Math.floor((Math.min(a, b) - EDGE) / TILE_SIZE);
      const bottom = Math.floor((Math.max(a, b) + EDGE) / TILE_SIZE);
      for (let row = top; row <= bottom; row += 1) {
        if (this.at(column, row) === TILE.empty) continue;
        const hit = enterTile(from, dx, dy, column, row);
        if (!hit || hit.fraction > best) continue;
        // Where two tiles meet, the ray may enter the second through the shared face: not a real surface.
        const buried = (hit.x !== 0 || hit.y !== 0) && this.at(column + hit.x, row + hit.y) !== TILE.empty;
        if (hit.fraction === best && buried) continue;
        best = hit.fraction;
        bestColumn = column;
        bestRow = row;
        normalX = hit.x;
        normalY = hit.y;
      }
    }
    if (best === Infinity) return undefined;
    const point = { x: from.x + dx * best, y: from.y + dy * best };
    const outside = bestColumn < 0 || bestRow < 0 || bestColumn >= this.columns || bestRow >= this.rows;
    const reachX = point.x - from.x;
    const reachY = point.y - from.y;
    return {
      point,
      normal: { x: normalX, y: normalY },
      fraction: best,
      distance: Math.sqrt(reachX * reachX + reachY * reachY),
      tile: outside ? -1 : bestRow * this.columns + bestColumn,
    };
  }
}

/** Where a segment enters a tile, with the same arithmetic as the rectangle world. */
function enterTile(
  from: Vec2, dx: number, dy: number, column: number, row: number,
): { fraction: number; x: number; y: number } | undefined {
  let enter = 0;
  let exit = 1;
  let x = 0;
  let y = 0;
  for (let axis = 0; axis < 2; axis += 1) {
    const start = axis === 0 ? from.x : from.y;
    const delta = axis === 0 ? dx : dy;
    const minimum = (axis === 0 ? column : row) * TILE_SIZE;
    const maximum = minimum + TILE_SIZE;
    if (Math.abs(delta) < PARALLEL) {
      if (start < minimum || start > maximum) return undefined;
      continue;
    }
    const inverse = 1 / delta;
    const near = ((inverse > 0 ? minimum : maximum) - start) * inverse;
    const far = ((inverse > 0 ? maximum : minimum) - start) * inverse;
    if (near > enter) {
      enter = near;
      x = axis === 0 ? -Math.sign(delta) : 0;
      y = axis === 0 ? 0 : -Math.sign(delta);
    }
    exit = Math.min(exit, far);
    if (enter > exit) return undefined;
  }
  return enter <= 1 ? { fraction: enter, x, y } : undefined;
}
