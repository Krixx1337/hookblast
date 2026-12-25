import { Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import type { Block, Size } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { pastOf } from './camera/past';
import { ROUND, rounded } from './floors';
import { gradient, TEAMS, WHITE } from './style';

/** How far light from above and shade from below reach in. More than half of a thin floor, so there they run into each other. */
const SHADE = 24;
/** A weld on every third tile line of the world, so they line up from one block to the next. */
const WELD = TILE * 3;

export type Box = Pick<Block, 'x' | 'y' | 'width' | 'height'>;
interface Point { x: number; y: number }
/** One straight side with air on it. It goes clockwise round the shape. `from` and `to` say whether those corners stick out. */
export interface Side { a: Point; b: Point; from: boolean; to: boolean }
/** One closed line round a shape, or round a hole in it. */
export interface Loop { sides: Side[]; hole: boolean }

/** Everything the boxes cover, cut along their own edges and the tile lines. Boxes may touch or overlap. */
export class Cover {
  readonly xs: number[];
  readonly ys: number[];
  private readonly full: boolean[];

  constructor(boxes: readonly Box[]) {
    this.xs = cuts(boxes.map(({ x, width }) => [x, x + width]));
    this.ys = cuts(boxes.map(({ y, height }) => [y, y + height]));
    this.full = new Array<boolean>(this.xs.length * this.ys.length).fill(false);
    for (const { x, y, width, height } of boxes) {
      for (let row = this.ys.indexOf(y); this.ys[row] < y + height; row++) {
        for (let col = this.xs.indexOf(x); this.xs[col] < x + width; col++) this.full[row * this.xs.length + col] = true;
      }
    }
  }

  has(col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col < this.xs.length && row < this.ys.length && this.full[row * this.xs.length + col];
  }

  /** Whether the shape is longer than it is high here. Those parts are welded top to bottom, the others side to side. */
  wide(col: number, row: number, floor: number): boolean {
    let [left, right, top, bottom] = [col, col + 1, row, row + 1];
    while (this.has(left - 1, row)) left--;
    while (this.has(right, row)) right++;
    while (this.has(col, top - 1)) top--;
    while (this.has(col, bottom)) bottom++;
    return this.xs[right] - this.xs[left] >= Math.min(floor, this.ys[bottom]) - this.ys[top];
  }
}

function cuts(spans: readonly (readonly [number, number])[]): number[] {
  const found = new Set(spans.flat());
  const [low, high] = [Math.min(...found), Math.max(...found)];
  for (let at = Math.ceil(low / TILE) * TILE; at < high; at += TILE) found.add(at);
  return [...found].sort((a, b) => a - b);
}

/** The outlines of whatever these boxes make together. Shapes that only meet at a corner stay apart. */
export const outlines = (boxes: readonly Box[]): Loop[] => boxes.length ? trace(new Cover(boxes)) : [];

const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

function trace(cover: Cover): Loop[] {
  const { xs, ys } = cover;
  // One step along each bare cell side, with the shape on its right. By where it starts, and which way it goes.
  const steps = new Set<number>();
  const key = (col: number, row: number, way: number) => (row * xs.length + col) * 4 + way;
  for (let row = 0; row < ys.length; row++) {
    for (let col = 0; col < xs.length; col++) {
      if (!cover.has(col, row)) continue;
      if (!cover.has(col, row - 1)) steps.add(key(col, row, 0));
      if (!cover.has(col + 1, row)) steps.add(key(col + 1, row, 1));
      if (!cover.has(col, row + 1)) steps.add(key(col + 1, row + 1, 2));
      if (!cover.has(col - 1, row)) steps.add(key(col, row + 1, 3));
    }
  }
  const loops: Loop[] = [];
  for (const first of steps) {
    const corners: (Point & { out: boolean })[] = [];
    let way = first % 4;
    let [col, row] = [(first - way) / 4 % xs.length, Math.floor((first - way) / 4 / xs.length)];
    while (steps.delete(key(col, row, way))) {
      col += STEPS[way][0];
      row += STEPS[way][1];
      // Right before straight on before left: that keeps two shapes apart where only their corners meet.
      const turn = [1, 0, 3].find(by => steps.has(key(col, row, (way + by) % 4)) || key(col, row, (way + by) % 4) === first);
      if (turn) corners.push({ x: xs[col], y: ys[row], out: turn === 1 });
      way = (way + (turn ?? 0)) % 4;
    }
    const sides = corners.map((a, i): Side => {
      const b = corners[(i + 1) % corners.length];
      return { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, from: a.out, to: b.out };
    });
    loops.push({ sides, hole: sides.reduce((sum, { a, b }) => sum + a.x * b.y - b.x * a.y, 0) < 0 });
  }
  return loops;
}

/** The same colour, seen right through. */
const clear = (color: number) => `#${color.toString(16).padStart(6, '0')}00`;

const long = ({ a, b }: Side) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);

/** Rounded off where it sticks out. */
function path(g: Graphics, { sides }: Loop): Graphics {
  sides.forEach((side, i) => {
    const next = sides[(i + 1) % sides.length];
    const [all, then] = [long(side), long(next)];
    const start = side.from ? Math.min(ROUND, all / 2, long(sides.at(i - 1)!) / 2) : 0;
    const end = side.to ? Math.min(ROUND, all / 2, then / 2) : 0;
    const on = ({ a, b }: Side, at: number, length: number) => [a.x + (b.x - a.x) * at / length, a.y + (b.y - a.y) * at / length] as const;
    if (!i) g.moveTo(...on(side, start, all));
    g.lineTo(...on(side, all - end, all));
    if (end) g.quadraticCurveTo(side.b.x, side.b.y, ...on(next, end, then));
  });
  return g.closePath();
}

/** Whether a point lies inside a loop. */
function within({ sides }: Loop, { x, y }: Point): boolean {
  let inside = false;
  for (const { a, b } of sides) if (a.x === b.x && a.x > x && (a.y > y) !== (b.y > y)) inside = !inside;
  return inside;
}

/** A wet shine with a drop after it. */
export function gloss(g: Graphics, x: number, y: number, w: number, thick = 5): void {
  if (w < 10) return;
  g.roundRect(x, y, w, thick, thick / 2).fill({ color: WHITE, alpha: 0.88 });
  if (w > 22) g.circle(x + w + thick + 1, y + thick / 2, thick * 0.45).fill({ color: WHITE, alpha: 0.88 });
}

/** Calls back with each stretch between two welds. */
function between(from: number, to: number, draw: (from: number, to: number) => void): void {
  for (let at = from; at < to;) {
    const next = Math.min(to, (Math.floor(at / WELD) + 1) * WELD);
    draw(at, next);
    at = next;
  }
}

function light(g: Graphics, side: Side, look: Vinyl): void {
  const { a, b, from, to } = side;
  const all = long(side);
  const r = Math.min(ROUND, all / 2);
  const [start, end] = [from ? r : 0, to ? r : 0];
  if (a.y === b.y && b.x > a.x) {
    rounded(g, a.x, a.y, all, SHADE, [start, end, 0, 0]).fill(gradient(look.light, clear(look.light)));
    between(a.x, b.x, (x, next) => gloss(g, x + 11, a.y + 6, next - x - 34, 6));
  } else if (a.y === b.y) {
    rounded(g, b.x, b.y - SHADE, all, SHADE, [0, 0, start, end]).fill(gradient(clear(look.dark), look.dark));
    if (all > TILE) g.roundRect(b.x + r, b.y - 11, all - r * 2, 3.5, 1.7).fill({ color: look.light, alpha: 0.5 });
  }
  // Too short to be a wall: just the end of a floor.
  else if (all > TILE * 2 && b.y < a.y) between(b.y, a.y, (y, next) => {
    if (next - y > 40) g.roundRect(a.x + 7, y + 14, 5, next - y - 28, 2.5).fill({ color: WHITE, alpha: 0.7 });
  });
  else if (all > TILE * 2) g.rect(a.x - 9, a.y + ROUND, 9, all - ROUND * 2).fill({ color: look.dark, alpha: 0.35 });
}

/** Where the vinyl is pinched together, always on a tile line. */
function welds(g: Graphics, cover: Cover, look: Vinyl, floor: number): void {
  const { xs, ys } = cover;
  const line = { color: look.edge, alpha: 0.6, width: 4 };
  const joins = (col: number, row: number, wide: boolean) => cover.has(col, row) && cover.wide(col, row, floor) === wide;
  xs.forEach((x, col) => {
    if (x % WELD) return;
    for (let row = 0; row < ys.length; row++) {
      const from = row;
      while (joins(col - 1, row, true) && joins(col, row, true)) row++;
      if (row === from) continue;
      const [top, bottom] = [ys[from], ys[row]];
      g.moveTo(x, top + 2).quadraticCurveTo(x + 7, (top + bottom) / 2, x, bottom - 2).stroke(line);
      if (!cover.has(col - 1, from - 1) && !cover.has(col, from - 1)) g.poly([x - 7, top, x + 7, top, x + 1, top + 7]).fill({ color: look.edge, alpha: 0.6 });
    }
  });
  ys.forEach((y, row) => {
    if (y % WELD) return;
    for (let col = 0; col < xs.length; col++) {
      const from = col;
      while (joins(col, row - 1, false) && joins(col, row, false)) col++;
      if (col > from) g.moveTo(xs[from] + 2, y).quadraticCurveTo((xs[from] + xs[col]) / 2, y + 7, xs[col] - 2, y).stroke(line);
    }
  });
}

/**
 * Fat, shiny, air-filled floors and walls, exactly as big as what you collide with. Those that touch
 * are one shape with one outline. Give them in world pixels, or the welds miss the tile lines.
 */
export function vinyl(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, look.main);
  for (const { sides } of loops) for (const side of sides) light(g, side, look);
  welds(g, cover, look, size.height);
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** What these blocks make together. Ground at the bottom of the map goes on down as far as anybody can see. */
export function shapeOf(blocks: readonly Box[], size: Size): { cover: Cover; loops: Loop[] } {
  const deep = pastOf(size).y;
  const cover = new Cover(blocks.map(({ x, y, width, height }) => ({ x, y, width, height: y + height >= size.height ? height + deep : height })));
  return { cover, loops: trace(cover) };
}

/** Everything inside these outlines, but not their holes. */
export function fill(g: Graphics, loops: readonly Loop[], color: number): void {
  for (const loop of loops) {
    if (loop.hole) continue;
    path(g, loop).fill(color);
    const holes = loops.filter(other => other.hole && within(loop, inside(other)) && !loops.some(nearer => !nearer.hole && nearer !== loop && within(nearer, inside(other)) && within(loop, inside(nearer))));
    if (holes.length) {
      for (const hole of holes) path(g, hole);
      g.cut();
    }
  }
}

/** The dark line round a shape, all of it on the inside. */
export function edge(g: Graphics, loops: readonly Loop[], color: number): void {
  for (const loop of loops) path(g, loop).stroke({ color, width: 4, alignment: loop.hole ? 0 : 1, join: 'round' });
}

/** A point just on the shape's side of a loop's first corner, clear of every line. */
const inside = ({ sides: [{ a, b }] }: Loop): Point => {
  const [dx, dy] = [Math.sign(b.x - a.x), Math.sign(b.y - a.y)];
  return { x: a.x + (dx - dy) * 0.5, y: a.y + (dy + dx) * 0.5 };
};

/** On a court, whose half of the floor is whose. */
function stripe(g: Graphics, a: Point, b: Point, half: number): void {
  const [w, middle] = [b.x - a.x, half - a.x];
  if (a.y <= 0 || a.y !== b.y || w < half || middle <= 0 || middle >= w) return;
  g.roundRect(a.x, a.y, middle, 13, 6).fill(TEAMS[0]).roundRect(a.x + middle, a.y, w - middle, 13, 6).fill(TEAMS[1]);
  g.rect(a.x, a.y + 2.5, w, 3).fill({ color: WHITE, alpha: 0.6 });
}
