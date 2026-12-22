/**
 * Rooms are drawn as text. One character is 2x2 tiles, so nothing can be a snag or a gap one tile
 * wide. Rows run top to bottom; the walls around a room are not part of its art.
 *
 *   .  open          #  steel            b  brittle         $  safe
 *   =  thin steel platform (top half)    -  thin brittle platform (top half)
 *   t  TNT           o  bouncer          ^  spikes on the floor (bottom half)
 *
 * Marks are open space that says what belongs there:
 *
 *   a  middle of a swing arc of gems     d  a group of fliers     c  crate
 *   w  heavy ground enemy                x  the core              h  prize spot
 */
export const SOLID_ART = '#b$=-to^';
export const MARKS = 'adcwxh';

export type ChunkRole = 'door' | 'room' | 'hall' | 'long-hall' | 'shaft' | 'long-shaft' | 'arena' | 'treasure' | 'core';
export type Side = 'left' | 'right' | 'up' | 'down';

export interface Chunk {
  readonly name: string;
  readonly role: ChunkRole;
  /** Size in layout cells. */
  readonly width: number;
  readonly height: number;
  readonly art: readonly string[];
  /** Depths this room suits. */
  readonly depths: readonly [from: number, to: number];
  /** Sides that can't take an opening without wrecking the room. */
  readonly closed: readonly Side[];
}

/** A cell's inside. Cells sit one character of wall apart, which larger rooms fill in. */
export const CELL_WIDTH = 14;
export const CELL_HEIGHT = 10;
export const PITCH_X = CELL_WIDTH + 1;
export const PITCH_Y = CELL_HEIGHT + 1;

interface ChunkOptions {
  readonly width?: number;
  readonly height?: number;
  readonly depths?: readonly [number, number];
  readonly closed?: readonly Side[];
}

export function chunk(role: ChunkRole, name: string, art: string, options: ChunkOptions = {}): Chunk {
  const { width = 1, height = 1, depths = [0, 5], closed = [] } = options;
  const rows = art.trim().split('\n').map(row => row.trim());
  const columns = width * PITCH_X - 1;
  const lines = height * PITCH_Y - 1;
  if (rows.length !== lines) throw new Error(`${name}: ${rows.length} rows, needs ${lines}`);
  rows.forEach((row, index) => {
    if (row.length !== columns) throw new Error(`${name} row ${index}: ${row.length} wide, needs ${columns}`);
    for (const char of row) {
      if (char !== '.' && !SOLID_ART.includes(char) && !MARKS.includes(char)) throw new Error(`${name} row ${index}: '${char}'`);
    }
  });
  return { name, role, width, height, art: rows, depths, closed };
}

/** Completes a left half. With `centre`, the last column is the middle one and isn't repeated. */
export function symmetrical(half: string, centre = false): string {
  return half.trim().split('\n').map(line => {
    const row = line.trim();
    const mirrored = [...row].reverse().join('');
    return row + (centre ? mirrored.slice(1) : mirrored);
  }).join('\n');
}
