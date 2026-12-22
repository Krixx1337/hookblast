import type { Random } from '../random';
import { BLOCK, type Canvas } from './canvas';
import { PITCH_X, PITCH_Y, SOLID_ART } from './chunks';
import type { Layout } from './layout';
import { pick } from './pick';

/** Steel grown into upper corners, as widths per row. Floors stay flat for running. */
const CORNERS: readonly (readonly number[])[] = [[4, 2, 1], [6, 5, 2], [3, 3, 2, 1], [2, 2, 2, 1, 1], [5, 3], [1, 1, 1, 1], [8, 4, 2, 1]];
/** Steel hung from ceilings, as widths per row. All even, so they taper evenly. */
const KEELS: readonly (readonly number[])[] = [[6, 4], [4, 4, 2], [2, 2], [8, 6], [2, 2, 2]];
/** Open rows left under anything grown. */
const HEADROOM = 3;

/** Breaks up straight walls and ceilings, so rooms read as hollows in a mass instead of a floor plan. */
export function growMasonry(random: Random, canvas: Canvas, layout: Layout): void {
  for (const { chunk, column, row } of layout.rooms) {
    if (chunk.role === 'core') continue;
    const left = 1 + column * PITCH_X;
    const right = left + chunk.width * PITCH_X - 2;
    const top = 1 + row * PITCH_Y;
    for (const side of [1, -1]) {
      if (random.next() < 0.75) growCorner(canvas, side === 1 ? left : right, top, side, pick(random, CORNERS));
    }
    for (let count = 0; count < chunk.width; count++) {
      growKeel(canvas, left + 2 + Math.floor(random.next() * (chunk.width * PITCH_X - 10)), top, pick(random, KEELS));
    }
  }
}

function growCorner(canvas: Canvas, x: number, y: number, side: number, widths: readonly number[]): void {
  const spans = widths.map(width => [side === 1 ? x : x - width + 1, width] as const);
  const backed = widths.every((_, row) => canvas.get(x - side, y + row) === '#');
  if (backed) grow(canvas, y, spans);
}

function growKeel(canvas: Canvas, x: number, y: number, widths: readonly number[]): void {
  grow(canvas, y, widths.map(width => [x + (widths[0] - width) / 2, width] as const));
}

/** Only under an unbroken ceiling, and only into empty space. */
function grow(canvas: Canvas, y: number, spans: readonly (readonly [x: number, width: number])[]): void {
  const [first, width] = spans[0];
  for (let column = first; column < first + width; column++) if (canvas.get(column, y - 1) !== '#') return;
  for (let row = y; row < y + spans.length + HEADROOM; row++) {
    for (let column = first - 2; column < first + width + 2; column++) {
      const isBeside = column < first || column >= first + width;
      const char = canvas.get(column, row);
      if (char !== '.' && !(isBeside && char === '#')) return;
    }
  }
  const crossesMark = canvas.marks.some(({ position }) => position.x >= (first - 1) * BLOCK && position.x < (first + width + 1) * BLOCK
    && position.y >= y * BLOCK && position.y < (y + spans.length + 1) * BLOCK);
  if (crossesMark) return;
  spans.forEach(([x, wide], row) => canvas.fill(x, y + row, wide, 1, '#'));
}

/** Openings can leave slivers of the ledges they cut. A single one only gets in the way. */
export function sweepSlivers(canvas: Canvas): void {
  canvas.cells.forEach((char, index) => {
    if (char !== '#' && char !== '=') return;
    if (canvas.pieceAt(index % canvas.columns, Math.floor(index / canvas.columns), SOLID_ART, 1)) canvas.cells[index] = '.';
  });
}
