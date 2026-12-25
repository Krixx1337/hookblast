import type { Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import type { Size } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { ROUND, rounded } from './floors';
import { clear, edge, fill, hash, shapeOf, stripe, type Box, type Cover, type Side } from './solids';
import { gradient, mix, WHITE } from './style';

/** The mower turns round after this much. On the tile lines of the world, so it runs on from one floor to the next. */
const MOWN = TILE * 3;
/** How deep the grass is, without the tufts. */
const GRASS = 13;

/**
 * Packed earth with mown grass on everything you can stand on. Blocks that touch are one lump of it.
 * `light` and `main` are the two stripes of the grass, and `dark` is the earth.
 */
export function turf(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, look.dark);
  earth(g, cover, look);
  for (const { sides } of loops) for (const side of sides) shade(g, side, look);
  for (const { sides } of loops) for (const side of sides) if (side.b.x > side.a.x) grass(g, side, look, thin(cover, side) ? 0.7 : 1);
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** Pebbles and clods, clear of every tile line, so none is cut off and no line shows. */
function earth(g: Graphics, cover: Cover, look: Vinyl): void {
  const { xs, ys } = cover;
  const [clod, pebble, shine] = [mix(look.dark, look.edge, 0.28), mix(look.dark, WHITE, 0.2), mix(look.dark, WHITE, 0.42)];
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      const [x, y, w, h] = [xs[col], ys[row], xs[col + 1] - xs[col], ys[row + 1] - ys[row]];
      const roll = hash(x / TILE, y / TILE);
      if (roll > 0.62 || w < TILE || h < TILE || !cover.has(col, row)) continue;
      const [atX, atY] = [x + 11 + hash(y, x) * (w - 22), y + 12 + hash(x + 3, y) * (h - 23)];
      if (roll < 0.34) g.ellipse(atX, atY, 9, 3.4).fill(clod);
      else g.ellipse(atX, atY, 5.5, 4).fill(pebble).ellipse(atX - 1.2, atY - 1.2, 2.6, 1.5).fill(shine);
    }
  }
}

function shade(g: Graphics, { a, b, from, to }: Side, look: Vinyl): void {
  const [w, h] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
  const r = Math.min(ROUND, (w + h) / 2);
  const deep = mix(look.dark, look.edge, 0.7);
  if (b.x < a.x) rounded(g, b.x, b.y - 12, w, 12, [0, 0, from ? r : 0, to ? r : 0]).fill(gradient(clear(deep), deep));
  // Light falls in from the left.
  else if (b.y < a.y && h > TILE * 2) g.roundRect(a.x + 4, b.y + ROUND, 5, h - ROUND * 2, 2.5).fill({ color: mix(look.dark, WHITE, 0.35), alpha: 0.7 });
  else if (b.y > a.y && h > TILE * 2) g.rect(a.x - 12, a.y + ROUND, 12, h - ROUND * 2).fill({ color: deep, alpha: 0.5 });
}

/** Whether it is one tile thick anywhere, or less. The earth has to show there too. */
function thin(cover: Cover, { a, b }: Side): boolean {
  const row = cover.ys.indexOf(a.y);
  return cover.xs.some((x, col) => x >= a.x && x < b.x && !cover.has(col, row + 1));
}

/** One lip from end to end, in two greens. It never sticks out above what you stand on. */
function grass(g: Graphics, { a, b, from, to }: Side, look: Vinyl, scale: number): void {
  const y = a.y;
  const root = GRASS * scale;
  const r = Math.min(ROUND, (b.x - a.x) / 2);
  const tufts = (x: number, end: number): number[][] => {
    const found: number[][] = [];
    while (x < end) {
      let next = x + 9 + hash(x, y) * 8;
      if (end - next < 8) next = end;
      found.push([x, next, root + (7 + hash(y, x) * 8) * scale]);
      x = next;
    }
    return found;
  };
  const all: number[][] = [];
  for (let x = a.x; x < b.x;) {
    const turn = Math.floor(x / MOWN);
    const end = Math.min(b.x, (turn + 1) * MOWN);
    const blades = tufts(x, end);
    all.push(...blades);
    const [left, right] = [x === a.x && from ? r : 0, end === b.x && to ? r : 0];
    g.moveTo(x, y + left);
    if (left) g.quadraticCurveTo(x, y, x + left, y);
    g.lineTo(end - right, y);
    if (right) g.quadraticCurveTo(end, y, end, y + right);
    g.lineTo(end, y + root);
    for (const [start, stop, deep] of [...blades].reverse()) blade(g, stop, start, y, deep, root);
    g.closePath().fill(turn % 2 ? look.main : look.light);
    x = end;
  }
  // Its own dark line, once for the whole length.
  const [first, last] = [a.x + 1.5, b.x - 1.5];
  g.moveTo(first, y + root);
  for (const [start, stop, deep] of all) blade(g, Math.max(first, start), Math.min(last, stop), y, deep, root);
  g.stroke({ color: look.edge, width: 2.6, alpha: 0.85, join: 'round', cap: 'round' });
  g.roundRect(a.x + r, y + 5, b.x - a.x - r * 2, 3, 1.5).fill({ color: mix(look.light, WHITE, 0.6), alpha: 0.75 });
}

/** A tuft that hangs down between two spots. */
function blade(g: Graphics, from: number, to: number, y: number, deep: number, root: number): void {
  const tip = from + (to - from) * 0.5;
  g.quadraticCurveTo(from + (tip - from) * 0.2, y + deep - 3, tip, y + deep).quadraticCurveTo(to - (to - tip) * 0.2, y + deep - 3, to, y + root);
}
