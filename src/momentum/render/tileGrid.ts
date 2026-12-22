import { TILE, TILE_SIZE, type Vec2 } from '@hookblast/momentum';

/** Tiles per chunk side. */
export const CHUNK = 16;

export interface Grid {
  readonly columns: number;
  readonly rows: number;
  readonly tiles: Readonly<Uint8Array>;
}

/** Outside the grid counts as steel, as in the simulation. */
export function tileAt({ columns, rows, tiles }: Grid, column: number, row: number): number {
  return column < 0 || row < 0 || column >= columns || row >= rows ? TILE.steel : tiles[row * columns + column];
}

export const isSolid = (grid: Grid, column: number, row: number): boolean => tileAt(grid, column, row) !== TILE.empty;

export const solidAtPoint = (grid: Grid, x: number, y: number): boolean =>
  isSolid(grid, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));

/**
 * Distance along a ray to the first blocking tile, or `range` if none is hit.
 * Tiles for which `passThrough` returns true (e.g. brittle walls for a charge lane) are ignored.
 */
export function rayTiles(
  grid: Grid,
  origin: Readonly<Vec2>,
  dx: number,
  dy: number,
  range: number,
  passThrough?: (tile: number) => boolean,
): number {
  if (range <= 0) return 0;
  const length = Math.hypot(dx, dy);
  if (length < 1e-9) return 0;
  const ux = dx / length;
  const uy = dy / length;

  let column = Math.floor(origin.x / TILE_SIZE);
  let row = Math.floor(origin.y / TILE_SIZE);
  const blocks = (c: number, r: number) => {
    const tile = tileAt(grid, c, r);
    return tile !== TILE.empty && !(passThrough?.(tile) ?? false);
  };
  if (blocks(column, row)) return 0;

  const stepX = ux > 0 ? 1 : ux < 0 ? -1 : 0;
  const stepY = uy > 0 ? 1 : uy < 0 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? Math.abs(TILE_SIZE / ux) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(TILE_SIZE / uy) : Infinity;

  let tMaxX = stepX > 0
    ? ((column + 1) * TILE_SIZE - origin.x) / ux
    : stepX < 0
      ? (column * TILE_SIZE - origin.x) / ux
      : Infinity;
  let tMaxY = stepY > 0
    ? ((row + 1) * TILE_SIZE - origin.y) / uy
    : stepY < 0
      ? (row * TILE_SIZE - origin.y) / uy
      : Infinity;

  let distance = 0;
  while (distance < range) {
    if (tMaxX < tMaxY) {
      distance = tMaxX;
      tMaxX += tDeltaX;
      column += stepX;
    } else if (tMaxY < tMaxX) {
      distance = tMaxY;
      tMaxY += tDeltaY;
      row += stepY;
    } else {
      distance = tMaxX;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
      column += stepX;
      row += stepY;
    }
    if (distance >= range) return range;
    if (blocks(column, row)) return distance;
  }
  return range;
}

/** A straight piece of the silhouette's edge, in tiles. `side` is where the open space is. */
export interface EdgeRun {
  readonly side: 'top' | 'bottom' | 'left' | 'right';
  readonly column: number;
  readonly row: number;
  readonly length: number;
}

/** Solid next to open space, joined into the longest straight runs, so touching blocks share one outline. */
export function outlineRuns(grid: Grid, left: number, top: number, right: number, bottom: number): EdgeRun[] {
  const runs: EdgeRun[] = [];
  const scan = (side: EdgeRun['side'], dx: number, dy: number) => {
    const horizontal = dy !== 0;
    const lines = horizontal ? [top, bottom] : [left, right];
    const along = horizontal ? [left, right] : [top, bottom];
    for (let line = lines[0]; line < lines[1]; line += 1) {
      let start = -1;
      for (let at = along[0]; at <= along[1]; at += 1) {
        const column = horizontal ? at : line;
        const row = horizontal ? line : at;
        const edge = at < along[1] && isSolid(grid, column, row) && !isSolid(grid, column + dx, row + dy);
        if (edge && start < 0) start = at;
        if (!edge && start >= 0) {
          runs.push({ side, column: horizontal ? start : line, row: horizontal ? line : start, length: at - start });
          start = -1;
        }
      }
    }
  };
  scan('top', 0, -1);
  scan('bottom', 0, 1);
  scan('left', -1, 0);
  scan('right', 1, 0);
  return runs;
}

/** Remembers which chunks need redrawing, and hands them out nearest first. */
export class DirtyChunks {
  readonly across: number;
  readonly down: number;
  private readonly dirty = new Set<number>();

  constructor(private readonly columns: number, rows: number) {
    this.across = Math.ceil(columns / CHUNK);
    this.down = Math.ceil(rows / CHUNK);
  }

  get size(): number { return this.dirty.size; }

  /** Also marks chunks across the border: their outlines depend on this tile. */
  markTile(index: number): void {
    const column = index % this.columns;
    const row = Math.floor(index / this.columns);
    for (const y of new Set([row - 1, row, row + 1].map((value) => Math.floor(value / CHUNK)))) {
      for (const x of new Set([column - 1, column, column + 1].map((value) => Math.floor(value / CHUNK)))) {
        if (x >= 0 && y >= 0 && x < this.across && y < this.down) this.dirty.add(y * this.across + x);
      }
    }
  }

  drop(chunk: number): void { this.dirty.delete(chunk); }

  /** Takes up to `limit` chunks, closest to a world point first. */
  take(limit: number, near: Readonly<Vec2>): number[] {
    if (this.dirty.size === 0) return [];
    const size = CHUNK * TILE_SIZE;
    const distance = (chunk: number) => {
      const dx = ((chunk % this.across) + 0.5) * size - near.x;
      const dy = (Math.floor(chunk / this.across) + 0.5) * size - near.y;
      return dx * dx + dy * dy;
    };
    const chunks = [...this.dirty].sort((a, b) => distance(a) - distance(b)).slice(0, limit);
    for (const chunk of chunks) this.dirty.delete(chunk);
    return chunks;
  }
}
