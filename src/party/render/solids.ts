import { Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import type { Block, Size } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { pastOf } from './camera/past';
import { ROUND, rounded } from './floors';
import { gradient, mix, TEAMS, WHITE } from './style';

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
export const clear = (color: number) => `#${color.toString(16).padStart(6, '0')}00`;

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
export function stripe(g: Graphics, a: Point, b: Point, half: number): void {
  const [w, middle] = [b.x - a.x, half - a.x];
  if (a.y <= 0 || a.y !== b.y || w < half || middle <= 0 || middle >= w) return;
  g.roundRect(a.x, a.y, middle, 13, 6).fill(TEAMS[0]).roundRect(a.x + middle, a.y, w - middle, 13, 6).fill(TEAMS[1]);
  g.rect(a.x, a.y + 2.5, w, 3).fill({ color: WHITE, alpha: 0.6 });
}

/** Deterministic 0..1 hash for surface details so blocks never flicker or differ across redraws. */
export function hash(a: number, b: number): number {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Calls back with each contiguous horizontal span [x0, x1] in each row [y0, y1] of `cover`. */
function spans(cover: Cover, draw: (x0: number, x1: number, y0: number, y1: number, col0: number, col1: number, row: number) => void): void {
  const { xs, ys } = cover;
  for (let row = 0; row < ys.length - 1; row++) {
    const [y0, y1] = [ys[row], ys[row + 1]];
    for (let col = 0; col < xs.length - 1; col++) {
      if (!cover.has(col, row)) continue;
      const col0 = col;
      while (col + 1 < xs.length - 1 && cover.has(col + 1, row)) col++;
      draw(xs[col0], xs[col + 1], y0, y1, col0, col + 1, row);
    }
  }
}

/** Soft top/bottom directional shading along outer sides, without vinyl gloss drops. */
function bevelShade(g: Graphics, loops: readonly Loop[], look: Vinyl, topAlpha = 1, bottomAlpha = 1): void {
  for (const { sides } of loops) {
    for (const side of sides) {
      const { a, b, from, to } = side;
      const all = long(side);
      const r = Math.min(ROUND, all / 2);
      const [start, end] = [from ? r : 0, to ? r : 0];
      if (a.y === b.y && b.x > a.x && topAlpha > 0) {
        rounded(g, a.x, a.y, all, SHADE, [start, end, 0, 0]).fill({ fill: gradient(look.light, clear(look.light)), alpha: topAlpha });
      } else if (a.y === b.y && b.x < a.x && bottomAlpha > 0) {
        rounded(g, b.x, b.y - SHADE, all, SHADE, [0, 0, start, end]).fill({ fill: gradient(clear(look.dark), look.dark), alpha: bottomAlpha });
      }
    }
  }
}

/** Boards are this long, unless the shape ends first. */
const BOARD = TILE * 7;

/**
 * Broad painted boards, a tile across. They lie along floors and stand up in walls, with nails only where two
 * of them meet, so a big one stays calm. Blocks that touch are one structure.
 */
export function wood(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  const { xs, ys } = cover;
  fill(g, loops, look.main);
  const lying = ys.map((_, row) => xs.map((_, col) => cover.has(col, row) && cover.wide(col, row, size.height)));
  const seam = { color: look.edge, width: 2.4, alpha: 0.5 };
  /** One run of boards, end to end, over these cells. */
  const run = (col0: number, row0: number, col1: number, row1: number, flat: boolean) => {
    const [x0, y0, x1, y1] = [xs[col0], ys[row0], xs[col1 + 1], ys[row1 + 1]];
    const [from, to, near, far] = flat ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
    const lane = Math.round(near / TILE);
    const start = hash(lane, flat ? 1 : 2) * BOARD;
    const at = (along: number, across: number) => flat ? [along, across] as const : [across, along] as const;
    /** Round where the shape is. */
    const corner = (col: number, row: number, dx: number, dy: number) => cover.has(col + dx, row) || cover.has(col, row + dy) ? 0 : Math.min(ROUND, (x1 - x0) / 2, (y1 - y0) / 2);
    const corners = [corner(col0, row0, -1, -1), corner(col1, row0, 1, -1), corner(col1, row1, 1, 1), corner(col0, row1, -1, 1)];
    for (let a = from; a < to;) {
      let b = Math.min(to, (Math.floor((a - start) / BOARD + 1e-6) + 1) * BOARD + start);
      // No stubs.
      if (b - a < TILE * 1.5) b = Math.min(to, b + BOARD);
      if (to - b < TILE * 1.5) b = to;
      const roll = hash(lane * 3 + 1, Math.round(a / TILE));
      const [x, y] = at(a, near);
      const [w, h] = flat ? [b - a, far - near] : [far - near, b - a];
      const [first, last] = [a === from, b === to];
      rounded(g, x, y, w, h, flat
        ? [first ? corners[0] : 0, last ? corners[1] : 0, last ? corners[2] : 0, first ? corners[3] : 0]
        : [first ? corners[0] : 0, first ? corners[1] : 0, last ? corners[2] : 0, last ? corners[3] : 0])
        .fill(mix(look.main, roll > 0.5 ? look.light : look.dark, Math.abs(roll - 0.5) * 0.36));
      const [wide, long] = [far - near, b - a];
      if (wide >= 20 && long > 40) {
        // Two lines of grain, and now and then a knot between them.
        for (const [side, inset] of [[0.34, 12 + roll * 26], [0.7, 30 - roll * 18]]) {
          const [p, q, middle] = [at(a + inset, near + wide * side), at(b - inset - 8, near + wide * side), at((a + b) / 2, near + wide * side + 3 - roll * 6)];
          g.moveTo(...p).quadraticCurveTo(...middle, ...q).stroke({ color: look.dark, width: 2, alpha: 0.55, cap: 'round' });
        }
        if (roll > 0.72 && long > TILE * 3) {
          const [kx, ky] = at(a + long * (0.3 + roll * 0.3), near + wide * 0.52);
          g.ellipse(kx, ky, flat ? 6 : 3.4, flat ? 3.4 : 6).fill({ color: look.dark, alpha: 0.8 });
        }
      }
      if (!last) {
        g.moveTo(...at(b, near + 1)).lineTo(...at(b, far - 1)).stroke(seam);
        for (const side of [-7, 7]) for (const part of [0.28, 0.72]) g.circle(...at(b + side, near + wide * part), 2).fill({ color: look.edge, alpha: 0.7 });
      }
      a = b;
    }
  };
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      if (!lying[row][col]) continue;
      const first = col;
      while (lying[row][col + 1]) col++;
      run(first, row, col, row, true);
    }
  }
  const standing = (col: number, row: number) => cover.has(col, row) && !lying[row][col];
  for (let col = 0; col < xs.length - 1; col++) {
    for (let row = 0; row < ys.length - 1; row++) {
      if (!standing(col, row)) continue;
      const first = row;
      while (standing(col, row + 1)) row++;
      run(col, first, col, row, false);
    }
  }
  // Between boards side by side, and where lying ones run into standing ones.
  const joint = (x: number, y: number, toX: number, toY: number) => g.moveTo(x, y).lineTo(toX, toY).stroke(seam);
  /** They stop short of the outline. */
  const short = (col: number, row: number) => cover.has(col, row) ? 0 : 2;
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      if (!cover.has(col, row)) continue;
      const flat = lying[row][col];
      if (cover.has(col, row + 1) && (flat || lying[row + 1][col])) joint(xs[col] + short(col - 1, row), ys[row + 1], xs[col + 1] - short(col + 1, row), ys[row + 1]);
      if (cover.has(col + 1, row) && !(flat && lying[row][col + 1])) joint(xs[col + 1], ys[row] + short(col, row - 1), xs[col + 1], ys[row + 1] - short(col, row + 1));
    }
  }
  bevelShade(g, loops, look, 0.45, 0.8);
  // Fresh varnish.
  for (const { sides } of loops) for (const { a, b } of sides) if (b.x - a.x > ROUND * 3) g.roundRect(a.x + ROUND, a.y + 6, b.x - a.x - ROUND * 2, 3, 1.5).fill({ color: mix(look.light, WHITE, 0.6), alpha: 0.75 });
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** Crisp diagonal specular crystal facet glints and a bright frosted top/left bevel rim. */
export function ice(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, look.main);
  // Diagonal crystal glints strictly clipped inside each occupied horizontal span.
  const step = TILE * 2;
  spans(cover, (x0, x1, y0, y1) => {
    const [left, right, top, bottom] = [x0 + 4, x1 - 4, y0 + 4, y1 - 4];
    if (right - left < 8 || bottom - top < 6) return;
    const slant = (bottom - top) * 0.65;
    const shift = Math.floor(y0 / TILE) * 20;
    const first = Math.floor((left - slant - shift) / step) * step + shift;
    const drawBand = (start: number, width: number, color: number, alpha: number) => {
      const [t0, t1] = [Math.max(left, start), Math.min(right, start + width)];
      const [b0, b1] = [Math.max(left, start - slant), Math.min(right, start + width - slant)];
      if (t1 - t0 < 1.5 || b1 - b0 < 1.5) return;
      g.poly([t0, top, t1, top, b1, bottom, b0, bottom]).fill({ color, alpha });
    };
    for (let sx = first; sx < right + slant; sx += step) {
      drawBand(sx, 14, WHITE, 0.24);
      drawBand(sx + 17, 4.5, WHITE, 0.52);
      drawBand(sx + 28, 12, look.dark, 0.16);
    }
  });
  // Bright frosted top/left bevel rim and cool deep shadow on bottom/right.
  for (const { sides } of loops) {
    for (const side of sides) {
      const { a, b, from, to } = side;
      const all = long(side);
      const r = Math.min(ROUND, all / 2);
      const [start, end] = [from ? r : 0, to ? r : 0];
      if (a.y === b.y && b.x > a.x) {
        rounded(g, a.x, a.y, all, SHADE, [start, end, 0, 0]).fill(gradient(mix(look.light, WHITE, 0.45), clear(look.light)));
        const padL = from ? Math.max(8, r) : 4;
        const padR = to ? Math.max(8, r) : 4;
        if (all - padL - padR > 8) g.roundRect(a.x + padL, a.y + 4, all - padL - padR, 4, 2).fill({ color: WHITE, alpha: 0.88 });
      } else if (a.y === b.y) {
        rounded(g, b.x, b.y - SHADE, all, SHADE, [0, 0, start, end]).fill(gradient(clear(look.dark), look.dark));
      } else if (b.y < a.y) {
        const padT = to ? Math.max(8, r) : 4;
        const padB = from ? Math.max(8, r) : 4;
        if (all - padT - padB > 8) g.roundRect(a.x + 4, b.y + padT, 4, all - padT - padB, 2).fill({ color: WHITE, alpha: 0.65 });
      } else if (all > TILE) {
        const padT = from ? Math.max(8, r) : 4;
        const padB = to ? Math.max(8, r) : 4;
        if (all - padT - padB > 8) g.rect(a.x - 8, a.y + padT, 8, all - padT - padB).fill({ color: look.dark, alpha: 0.35 });
      }
    }
  }
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** Riveted steel deck plates on the TILE * 2 grid with subtle panel seams, corner rivets, and diagonal metallic sheen. */
export function metal(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, look.main);
  const plate = TILE * 2;
  // Diagonal metallic sheen bands clipped inside each span.
  spans(cover, (x0, x1, y0, y1) => {
    const [left, right, top, bottom] = [x0 + 4, x1 - 4, y0 + 4, y1 - 4];
    if (right - left < 8 || bottom - top < 6) return;
    const slant = (bottom - top) * 0.55;
    const shift = Math.floor(y0 / TILE) * 16;
    const first = Math.floor((left - slant - shift) / (plate * 1.5)) * (plate * 1.5) + shift;
    for (let sx = first; sx < right + slant; sx += plate * 1.5) {
      const [t0, t1] = [Math.max(left, sx), Math.min(right, sx + 18)];
      const [b0, b1] = [Math.max(left, sx - slant), Math.min(right, sx + 18 - slant)];
      if (t1 - t0 >= 2 && b1 - b0 >= 2) g.poly([t0, top, t1, top, b1, bottom, b0, bottom]).fill({ color: mix(look.light, WHITE, 0.3), alpha: 0.22 });
    }
  });
  bevelShade(g, loops, look, 0.85, 0.9);
  // Panel seams on the TILE * 2 world grid.
  const { xs, ys } = cover;
  xs.forEach((x, col) => {
    if (x % plate) return;
    for (let row = 0; row < ys.length - 1; row++) {
      if (!cover.has(col - 1, row) || !cover.has(col, row)) continue;
      const from = row;
      while (row + 1 < ys.length - 1 && cover.has(col - 1, row + 1) && cover.has(col, row + 1)) row++;
      const [top, bottom] = [ys[from] + 3, ys[row + 1] - 3];
      if (bottom <= top) continue;
      g.moveTo(x, top).lineTo(x, bottom).stroke({ color: look.edge, width: 2, alpha: 0.55 });
      g.moveTo(x + 1.5, top).lineTo(x + 1.5, bottom).stroke({ color: look.light, width: 1.2, alpha: 0.45 });
    }
  });
  ys.forEach((y, row) => {
    if (y % plate) return;
    for (let col = 0; col < xs.length - 1; col++) {
      if (!cover.has(col, row - 1) || !cover.has(col, row)) continue;
      const from = col;
      while (col + 1 < xs.length - 1 && cover.has(col + 1, row - 1) && cover.has(col + 1, row)) col++;
      const [left, right] = [xs[from] + 3, xs[col + 1] - 3];
      if (right <= left) continue;
      g.moveTo(left, y).lineTo(right, y).stroke({ color: look.edge, width: 2, alpha: 0.55 });
      g.moveTo(left, y + 1.5).lineTo(right, y + 1.5).stroke({ color: look.light, width: 1.2, alpha: 0.45 });
    }
  });
  // Corner rivet dots inside each plate cell.
  const inset = 8;
  for (let row = 0; row < ys.length - 1; row++) {
    const [y0, y1] = [ys[row], ys[row + 1]];
    for (let col = 0; col < xs.length - 1; col++) {
      if (!cover.has(col, row)) continue;
      const [x0, x1] = [xs[col], xs[col + 1]];
      if (x1 - x0 < 20 || y1 - y0 < 20) continue;
      const atLeft = x0 % plate === 0 || !cover.has(col - 1, row);
      const atRight = x1 % plate === 0 || !cover.has(col + 1, row);
      const atTop = y0 % plate === 0 || !cover.has(col, row - 1);
      const atBottom = y1 % plate === 0 || !cover.has(col, row + 1);
      const rxs = [...(atLeft ? [x0 + inset] : []), ...(atRight ? [x1 - inset] : [])];
      const rys = [...(atTop ? [y0 + inset] : []), ...(atBottom ? [y1 - inset] : [])];
      for (const rx of rxs) {
        for (const ry of rys) {
          g.circle(rx, ry, 2.3).fill({ color: look.edge, alpha: 0.62 });
          g.circle(rx - 0.6, ry - 0.6, 1.1).fill({ color: look.light, alpha: 0.8 });
        }
      }
    }
  }
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** Clean ashlar gallery blocks with delicate low-contrast veining and crisp chamfered top highlights. */
export function marble(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, look.main);
  const blockSpan = TILE * 3;
  spans(cover, (x0, x1, y0, y1, col0, col1, row) => {
    const tall = y1 - y0;
    const course = Math.round(y0 / TILE);
    const stagger = (course % 2 ? 1.5 : 0) * TILE;
    const outL = !cover.has(col0 - 1, row);
    const outR = !cover.has(col1, row);
    const outTL = !cover.has(col0, row - 1);
    const outTR = !cover.has(col1 - 1, row - 1);
    const outBL = !cover.has(col0, row + 1);
    const outBR = !cover.has(col1 - 1, row + 1);
    let x = x0;
    while (x < x1 - 0.5) {
      const nextJoint = Math.floor((x - stagger) / blockSpan + 1) * blockSpan + stagger;
      const next = Math.min(x1, nextJoint);
      const w = next - x;
      const h = hash(course, Math.floor((x - stagger) / blockSpan));
      // Ultra-clean gallery variation so Paint Fight splatters pop.
      const tint = h > 0.5 ? mix(look.main, look.light, (h - 0.5) * 0.45) : mix(look.main, look.dark, (0.5 - h) * 0.16);
      if (w > 4 && tall > 4) {
        const rx = x === x0 && outL ? x + 2 : x + 0.5;
        const rx1 = next === x1 && outR ? next - 2 : next - 0.5;
        const ry = y0 + 2;
        const ry1 = y1 - 2;
        const [rw, rh] = [rx1 - rx, ry1 - ry];
        if (rw > 1 && rh > 1) {
          const cr = Math.min(ROUND - 2, rw / 2, rh / 2);
          rounded(g, rx, ry, rw, rh, [
            x === x0 && outL && outTL ? cr : 0,
            next === x1 && outR && outTR ? cr : 0,
            next === x1 && outR && outBR ? cr : 0,
            x === x0 && outL && outBL ? cr : 0,
          ]).fill(tint);
        }
      }
      // Delicate low-contrast diagonal vein inside wider blocks.
      if (w > 34 && tall > 18 && h > 0.35) {
        const vx0 = x + 8 + h * (w * 0.25);
        const vx1 = Math.min(next - 8, vx0 + w * 0.45);
        const vy0 = y0 + 6 + (1 - h) * (tall * 0.25);
        const vy1 = Math.min(y1 - 6, vy0 + tall * 0.45);
        const mx = (vx0 + vx1) * 0.5 + (h - 0.5) * 8;
        const my = (vy0 + vy1) * 0.5 - 3;
        g.moveTo(vx0, vy0).quadraticCurveTo(mx, my, vx1, vy1).stroke({ color: look.dark, width: 1.4, alpha: 0.2, cap: 'round' });
      }
      // Subtle ashlar vertical joint.
      if (next < x1 - 2 && next > x0 + 2) {
        g.moveTo(next, y0 + 2).lineTo(next, y1 - 2).stroke({ color: look.dark, width: 1.5, alpha: 0.35 });
        g.moveTo(next + 1.5, y0 + 3).lineTo(next + 1.5, y1 - 3).stroke({ color: WHITE, width: 1.1, alpha: 0.55 });
      }
      x = next;
    }
  });
  // Subtle horizontal ashlar joints between rows.
  const { xs, ys } = cover;
  for (let row = 1; row < ys.length - 1; row++) {
    const y = ys[row];
    for (let col = 0; col < xs.length - 1; col++) {
      if (!cover.has(col, row - 1) || !cover.has(col, row)) continue;
      const x0 = xs[col];
      while (col + 1 < xs.length - 1 && cover.has(col + 1, row - 1) && cover.has(col + 1, row)) col++;
      g.moveTo(x0 + 3, y).lineTo(xs[col + 1] - 3, y).stroke({ color: look.dark, width: 1.5, alpha: 0.35 });
      g.moveTo(x0 + 3, y + 1.5).lineTo(xs[col + 1] - 3, y + 1.5).stroke({ color: WHITE, width: 1.1, alpha: 0.55 });
    }
  }
  // Crisp chamfered top highlights and soft underside shadow.
  for (const { sides } of loops) {
    for (const side of sides) {
      const { a, b, from, to } = side;
      const all = long(side);
      const r = Math.min(ROUND, all / 2);
      const [start, end] = [from ? r : 0, to ? r : 0];
      if (a.y === b.y && b.x > a.x) {
        rounded(g, a.x, a.y, all, SHADE * 0.7, [start, end, 0, 0]).fill(gradient(look.light, clear(look.light)));
        const padL = from ? Math.max(8, r) : 4;
        const padR = to ? Math.max(8, r) : 4;
        if (all - padL - padR > 8) g.roundRect(a.x + padL, a.y + 4, all - padL - padR, 3.5, 1.75).fill({ color: WHITE, alpha: 0.88 });
      } else if (a.y === b.y) {
        rounded(g, b.x, b.y - SHADE * 0.8, all, SHADE * 0.8, [0, 0, start, end]).fill({ fill: gradient(clear(look.dark), look.dark), alpha: 0.65 });
      }
    }
  }
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}
