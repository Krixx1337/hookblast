import { TILE, TILE_SIZE, type Tile } from '../heist-types';
import type { Rect, Vec2 } from '../types';

export class TileGrid {
  readonly tiles: Uint8Array;

  constructor(readonly columns: number, readonly rows: number, tiles?: Uint8Array) {
    this.tiles = tiles ?? new Uint8Array(columns * rows);
  }

  /** Outside counts as steel. */
  at(column: number, row: number): Tile {
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return TILE.steel;
    return this.tiles[row * this.columns + column] as Tile;
  }

  isOpen(column: number, row: number): boolean {
    return this.at(column, row) === TILE.empty;
  }

  fill(column: number, row: number, width: number, height: number, tile: Tile): void {
    for (let y = row; y < row + height; y++) {
      this.tiles.fill(tile, y * this.columns + column, y * this.columns + column + width);
    }
  }

  indexAt(position: Vec2): number {
    return Math.floor(position.y / TILE_SIZE) * this.columns + Math.floor(position.x / TILE_SIZE);
  }

  centre(index: number): Vec2 {
    return { x: (index % this.columns + 0.5) * TILE_SIZE, y: (Math.floor(index / this.columns) + 0.5) * TILE_SIZE };
  }

  /** True if a rectangle in px touches only empty tiles. */
  isClear({ x, y, width, height }: Rect): boolean {
    for (let row = Math.floor(y / TILE_SIZE); row * TILE_SIZE < y + height; row++) {
      for (let column = Math.floor(x / TILE_SIZE); column * TILE_SIZE < x + width; column++) {
        if (!this.isOpen(column, row)) return false;
      }
    }
    return true;
  }

  /** True if a square of this half size around a point is clear. */
  hasRoom({ x, y }: Vec2, half: number): boolean {
    return this.isClear({ x: x - half, y: y - half, width: half * 2, height: half * 2 });
  }

  /** Tiles of open air below a point before something solid. */
  dropBelow(position: Vec2): number {
    const column = Math.floor(position.x / TILE_SIZE);
    const start = Math.floor(position.y / TILE_SIZE);
    let row = start;
    while (this.isOpen(column, row)) row++;
    return row - start - 1;
  }

  /** Puts a body of this radius on the ground below a point. */
  settle(position: Vec2, radius: number): Vec2 {
    const floor = Math.floor(position.y / TILE_SIZE) + this.dropBelow(position) + 1;
    return { x: position.x, y: floor * TILE_SIZE - radius };
  }

  /** Straight line between two points through empty tiles. */
  seesLine(from: Vec2, to: Vec2): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 8);
    for (let step = 1; step < steps; step++) {
      const x = from.x + dx * step / steps;
      const y = from.y + dy * step / steps;
      if (!this.isOpen(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE))) return false;
    }
    return true;
  }
}
