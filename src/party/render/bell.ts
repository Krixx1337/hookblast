import type { Graphics } from 'pixi.js';
import type { Block } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { isLoad } from './materials';
import { mix, WHITE } from './style';

/** One tile of a bell: how big all of it is, and where in it this one hangs. */
interface Place { x: number; y: number; width: number; height: number }
type Shape = readonly (readonly [x: number, y: number])[];

/** Same as the hoops round logs: whatever wears iron takes two hits. */
const IRON = { edge: 0x2a2f3d, main: 0x8b97ab, light: 0xd3dbe8 };
/** How round the corners of the frame are, and the line round it. */
const CORNER = 10;
const LINE = 4;

/** Worked out while all of it still hangs together. Tiles that broke early stay behind when the rest falls. */
const places = new WeakMap<Block, Place>();

function placeOf(block: Block, blocks: readonly Block[]): Place {
  const known = places.get(block);
  if (known) return known;
  const near = (a: Block, b: Block) => a.x < b.x + b.width + 1.5 && b.x < a.x + a.width + 1.5 && a.y < b.y + b.height + 1.5 && b.y < a.y + a.height + 1.5;
  const all = [block];
  const rest = new Set(blocks.filter(other => other !== block && other.load === block.load && isLoad(other)));
  for (const one of all) for (const other of rest) if (near(one, other) && rest.delete(other)) all.push(other);
  const [left, top] = [Math.min(...all.map(({ x }) => x)), Math.min(...all.map(({ y }) => y))];
  const [right, bottom] = [Math.max(...all.map(({ x, width }) => x + width)), Math.max(...all.map(({ y, height }) => y + height))];
  for (const one of all) places.set(one, { x: one.x - left, y: one.y - top, width: right - left, height: bottom - top });
  return places.get(block)!;
}

/** What two shapes have in common. Both are convex and go clockwise. */
function cut(shape: Shape, by: Shape): Shape {
  let left = shape;
  by.forEach(([ax, ay], i) => {
    const [bx, by_] = by[(i + 1) % by.length];
    const side = ([x, y]: Shape[number]) => (bx - ax) * (y - ay) - (by_ - ay) * (x - ax);
    left = left.flatMap((p, j) => {
      const q = left[(j + 1) % left.length];
      const [here, there] = [side(p), side(q)];
      const kept = here >= 0 ? [p] : [];
      return here * there < 0 ? [...kept, [p[0] + (q[0] - p[0]) * here / (here - there), p[1] + (q[1] - p[1]) * here / (here - there)] as const] : kept;
    });
  });
  return left;
}

const box = (x: number, y: number, w: number, h: number): Shape => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const disc = (x: number, y: number, r: number): Shape => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * Math.PI / 8) * r, y + Math.sin(i * Math.PI / 8) * r] as const);

/** The box they hang in, `inset` further in. */
function outline(w: number, h: number, inset: number): Shape {
  const r = CORNER - inset;
  return [[w - CORNER, CORNER, -1], [w - CORNER, h - CORNER, 0], [CORNER, h - CORNER, 1], [CORNER, CORNER, 2]].flatMap(([x, y, turn]) =>
    Array.from({ length: 6 }, (_, i) => [x + Math.cos((turn + i / 5) * Math.PI / 2) * r, y + Math.sin((turn + i / 5) * Math.PI / 2) * r] as const));
}

/** Half as wide as this, from 0 at the crown to 1 at the lip: round shoulders, straight sides, and out again at the mouth. */
const girth = (t: number) => t < 0.24 ? 0.42 + 0.34 * Math.sqrt(1 - (1 - t / 0.24) ** 2) : 0.76 + 0.24 * Math.max(0, (t - 0.55) / 0.45) ** 2;

/** Which of its sides are open, as nothing of the same load is there: left, right, above, below. */
export const openSides = ({ x, y, width, height, load }: Block, blocks: readonly Block[]): boolean[] =>
  [[-width, 0], [width, 0], [0, -height], [0, height]].map(([dx, dy]) => !blocks.some(other => !other.broken && other.load === load && isLoad(other)
    && Math.abs(other.x - x - dx) < 1.5 && Math.abs(other.y - y - dy) < 1.5));

/**
 * One tile of a row of bronze temple bells under one beam, from its top left corner. Loads are wide and flat, and one
 * bell of that shape is a chest. All of it is laid out as one and each tile cuts out its own part, so a hole in it is just a hole.
 */
export function bell(g: Graphics, block: Block, blocks: readonly Block[], open: readonly boolean[], look: Vinyl): void {
  const { x, y, width: w, height: h } = placeOf(block, blocks);
  const [right, bottom] = [x + block.width, y + block.height];
  // A little into the next tile, or the sky shows through between them.
  const [x0, y0, x1, y1] = [x && x - 0.5, y && y - 0.5, right < w - 1 ? right + 0.5 : w, bottom < h - 1 ? bottom + 0.5 : h];
  const tile = box(x0, y0, x1 - x0, y1 - y0);
  const inner = cut(tile, outline(w, h, LINE));
  const put = (shape: Shape, color: number, alpha = 1, within: Shape = inner) => {
    const mine = cut(shape, within);
    if (mine.length > 2) g.poly(mine.flatMap(([px, py]) => [px - x, py - y])).fill({ color, alpha });
  };

  put(tile, look.edge, 1, outline(w, h, 0));
  // In the shade behind them.
  put(box(0, 0, w, h), mix(look.dark, look.edge, 0.6));

  const beam = Math.min(18, h * 0.22);
  const count = Math.max(1, Math.round(w / h / 0.85));
  for (let i = 0; i < count; i++) {
    // Only those that reach into this tile.
    if (w * (i + 1) / count > x0 && w * i / count < x1) ring(w * (i + 0.5) / count, beam + 1, w / count / 2 - 3, h - beam - LINE - 2);
  }

  // The beam, lit along its top.
  put(box(0, 0, w, beam + 3), look.edge);
  put(box(0, 0, w, beam), look.main);
  put(box(0, beam * 0.62, w, beam * 0.38), look.dark, 0.6);
  put(box(CORNER, LINE + 1.5, w - CORNER * 2, 2.5), mix(look.light, WHITE, 0.5));
  for (let i = 0; i <= count * 2; i++) {
    const at = Math.min(w - 14, Math.max(14, w * i / count / 2));
    if (block.tough) {
      put(box(at - 7, 0, 14, beam + 3), IRON.edge);
      put(box(at - 5, 0, 10, beam + 1), IRON.main);
      put(box(at - 5, 0, 3, beam + 1), IRON.light);
    } else put(disc(at, beam * 0.6 + 1, 3), look.light);
  }

  // Bare where its neighbour is gone.
  const [onLeft, onRight, above, below] = open;
  const { width, height } = block;
  if (x && onLeft) put(box(x - 1, y, LINE + 1, height), look.edge);
  if (right < w - 1 && onRight) put(box(right - LINE, y, LINE + 1, height), look.edge);
  if (y && above) put(box(x, y - 1, width, LINE + 1), look.edge);
  if (bottom < h - 1 && below) put(box(x, bottom - LINE, width, LINE + 1), look.edge);

  /** One bell, hung at `cx`, from `top` down. `r` is half its mouth. */
  function ring(cx: number, top: number, r: number, tall: number): void {
    /** What lies between two heights and two sides of it, -1 to 1. */
    const part = (from: number, to: number, left = -1, side = 1, grow = 0): Shape => {
      const steps = Array.from({ length: 13 }, (_, i) => from + (to - from) * i / 12);
      const at = (t: number, u: number) => [cx + u * (girth(t) * r + grow), top + t * tall] as const;
      return [...steps.map(t => at(t, side)), ...[...steps].reverse().map(t => at(t, left))];
    };
    put(part(0, 1, -1, 1, 3), look.edge);
    put(part(0.03, 0.98), look.main);
    put(part(0.86, 0.98), mix(look.main, look.light, 0.6));
    put(part(0.03, 0.98, 0.42, 1), look.dark, 0.75);
    put(part(0.06, 0.95, -0.76, -0.42), look.light);
    put(part(0.1, 0.8, -0.68, -0.56), WHITE, 0.75);
    // Where it is struck.
    const spot = Math.min(9, tall * 0.13);
    put(disc(cx, top + tall * 0.63, spot + 2), look.edge, 0.7);
    put(disc(cx, top + tall * 0.63, spot), look.light);
    for (const t of [0.42, 0.84]) {
      const half = (block.tough && t < 0.5 ? 4.5 : 1.6) / tall;
      if (block.tough && t < 0.5) {
        put(part(t - half - 2 / tall, t + half + 2 / tall), IRON.edge);
        put(part(t - half, t + half), IRON.main);
        put(part(t - half, t - half + 2.5 / tall), IRON.light);
      } else put(part(t - half, t + half), look.edge, 0.75);
    }
  }
}
