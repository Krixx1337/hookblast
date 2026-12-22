import { TILE, TILE_CHARS, TILE_SIZE, type Tile } from '../heist-types';
import type { Vec2 } from '../types';
import { MARKS } from './chunks';
import { TileGrid } from './tile-grid';

/** Px per character of art. */
export const BLOCK = TILE_SIZE * 2;

export interface Mark {
  readonly char: string;
  /** Px. */
  readonly position: Vec2;
}

/** A level while it is being drawn, in the same characters as the rooms: one is 2x2 tiles. */
export class Canvas {
  readonly cells: string[];
  marks: Mark[] = [];

  constructor(readonly columns: number, readonly rows: number, fill: string) {
    this.cells = new Array<string>(columns * rows).fill(fill);
  }

  get(x: number, y: number): string {
    return x < 0 || y < 0 || x >= this.columns || y >= this.rows ? '#' : this.cells[y * this.columns + x];
  }

  fill(x: number, y: number, width: number, height: number, char: string): void {
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) this.cells[row * this.columns + column] = char;
    }
  }

  stamp(x: number, y: number, art: readonly string[], mirrored = false): void {
    art.forEach((line, row) => {
      [...line].forEach((char, index) => {
        const column = x + (mirrored ? line.length - 1 - index : index);
        const isMark = MARKS.includes(char);
        this.cells[(y + row) * this.columns + column] = isMark ? '.' : char;
        if (isMark) this.mark(char, column, y + row);
      });
    });
  }

  /** Connected cells made of `chars`, or undefined if there are more than `most`. */
  pieceAt(x: number, y: number, chars: string, most: number): number[] | undefined {
    const piece = [y * this.columns + x];
    for (let next = 0; next < piece.length; next++) {
      if (piece.length > most) return undefined;
      const column = piece[next] % this.columns;
      const row = Math.floor(piece[next] / this.columns);
      for (const [nextColumn, nextRow] of [[column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1]]) {
        const cell = nextRow * this.columns + nextColumn;
        if (this.cells[cell] !== undefined && chars.includes(this.get(nextColumn, nextRow)) && !piece.includes(cell)) piece.push(cell);
      }
    }
    return piece;
  }

  mark(char: string, column: number, row: number): void {
    this.marks.push({ char, position: { x: (column + 0.5) * BLOCK, y: (row + 0.5) * BLOCK } });
  }

  find(char: string): Vec2[] {
    return this.marks.filter(mark => mark.char === char).map(mark => mark.position);
  }

  flip(): void {
    for (let row = 0; row < this.rows; row++) {
      const start = row * this.columns;
      this.cells.splice(start, this.columns, ...this.cells.slice(start, start + this.columns).reverse());
    }
    this.marks = this.marks.map(({ char, position }) => ({ char, position: { x: this.columns * BLOCK - position.x, y: position.y } }));
  }

  /** `swap` replaces what a depth hasn't introduced yet. */
  toTiles(swap: Readonly<Record<string, string>> = {}): TileGrid {
    const grid = new TileGrid(this.columns * 2, this.rows * 2);
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const original = this.cells[row * this.columns + column];
        const char = swap[original] ?? original;
        let [top, bottom] = halves(char);
        // A thin ledge directly over something solid leaves a one-tile gap under it; thicken it.
        if (bottom === TILE.empty && top !== TILE.empty) {
          const below = row + 1 < this.rows ? this.cells[(row + 1) * this.columns + column] : '#';
          const [belowTop] = halves(swap[below] ?? below);
          if (belowTop !== TILE.empty) bottom = top;
        }
        grid.fill(column * 2, row * 2, 2, 1, top);
        grid.fill(column * 2, row * 2 + 1, 2, 1, bottom);
      }
    }
    return grid;
  }
}

function halves(char: string): [top: Tile, bottom: Tile] {
  if (char === '=') return [TILE.steel, TILE.empty];
  if (char === '-') return [TILE.brittle, TILE.empty];
  if (char === '^') return [TILE.empty, TILE.spikes];
  return [TILE_CHARS[char], TILE_CHARS[char]];
}
