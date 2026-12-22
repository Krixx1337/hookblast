import type { Random } from '../random';
import { Canvas } from './canvas';
import { CELL_HEIGHT, CELL_WIDTH, PITCH_X, PITCH_Y } from './chunks';
import type { Layout, Opening } from './layout';
import { pick } from './pick';

/** Openings in side walls are flush with the floor, so you can run and fly straight through. */
const DOORWAY = { top: 5, height: 5 };
const TALL_DOORWAY = { top: 1, height: 9 };
const HATCH_WIDTH = 6;
const WIDE_HATCH = 9;
/** How deep an opening is kept free inside the rooms on both sides. */
const MOUTH = 2;
/** Characters. Anything bigger is a wall or a landmark, and just gets a hole. */
const LARGEST_BLOCK = 16;

export interface Shortcut {
  /** Characters: middle of the brittle part. */
  readonly x: number;
  readonly y: number;
  readonly vertical: boolean;
}

export interface Carving {
  readonly canvas: Canvas;
  readonly shortcuts: readonly Shortcut[];
}

/** Draws the rooms of a layout into solid steel and opens the ways between them. */
export function carve(random: Random, layout: Layout, withTnt: boolean): Carving {
  const canvas = new Canvas(layout.columns * PITCH_X + 1, layout.rows * PITCH_Y + 1, '#');
  for (const { chunk, column, row, mirrored } of layout.rooms) {
    canvas.stamp(1 + column * PITCH_X, 1 + row * PITCH_Y, chunk.art, mirrored);
  }
  const shortcuts: Shortcut[] = [];
  // Brittle ones last, so an open way next to one can't cut into it.
  const ordered = [...layout.openings].sort((a, b) => Number(a.kind === 'brittle') - Number(b.kind === 'brittle'));
  for (const opening of ordered) {
    const shortcut = opening.vertical ? carveHatch(random, canvas, opening) : carveDoorway(random, canvas, opening, withTnt);
    if (opening.kind === 'brittle') shortcuts.push(shortcut);
  }
  return { canvas, shortcuts };
}

function carveDoorway(random: Random, canvas: Canvas, { column, row, kind }: Opening, withTnt: boolean): Shortcut {
  const wall = (column + 1) * PITCH_X;
  const cellTop = 1 + row * PITCH_Y;
  const { top, height } = kind === 'open' && random.next() < 0.4 ? TALL_DOORWAY : DOORWAY;
  clear(canvas, wall - MOUTH, cellTop + top, MOUTH * 2 + 1, height);
  // Sills over nothing get a porch to land on, level with the floor next door.
  for (const [x, side] of [[wall - 2, -1], [wall + 1, 1]] as const) {
    const floor = cellTop + CELL_HEIGHT;
    const isHanging = canvas.get(x, floor) !== '#' && canvas.get(x + 1, floor) !== '#';
    if (isHanging && canvas.get(x + side, floor + 1) === '.') canvas.fill(x, floor, 2, 1, '=');
  }
  if (kind === 'brittle') {
    canvas.fill(wall, cellTop + top, 1, height, 'b');
    // A charge set into the frame: light it and the wall goes.
    if (withTnt && random.next() < 0.6) canvas.fill(wall, cellTop + top - 1, 1, 1, 't');
  }
  return { x: wall, y: cellTop + top + (height - 1) / 2, vertical: false };
}

function carveHatch(random: Random, canvas: Canvas, { column, row, kind }: Opening): Shortcut {
  const wall = (row + 1) * PITCH_Y;
  const width = kind === 'open' && random.next() < 0.4 ? WIDE_HATCH : HATCH_WIDTH;
  const left = 1 + column * PITCH_X + pick(random, [1, Math.floor((CELL_WIDTH - width) / 2), CELL_WIDTH - width - 1]);
  clear(canvas, left, wall - MOUTH, width, MOUTH * 2 + 1);
  if (kind === 'brittle') canvas.fill(left, wall, width, 1, 'b');
  return { x: left + (width - 1) / 2, y: wall, vertical: true };
}

/** Also takes away floating steel it cuts into: half a block looks broken and snags. */
function clear(canvas: Canvas, x: number, y: number, width: number, height: number): void {
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      if (canvas.get(column, row) !== '#') continue;
      const block = canvas.pieceAt(column, row, '#', LARGEST_BLOCK);
      if (block !== undefined) for (const cell of block) canvas.cells[cell] = '.';
    }
  }
  canvas.fill(x, y, width, height, '.');
}
