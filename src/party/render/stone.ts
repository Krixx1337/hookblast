import type { Graphics } from 'pixi.js';
import type { Size } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { ROUND } from './floors';
import { edge, fill, shapeOf, stripe, type Box, type Cover, type Side } from './solids';
import { mix, WHITE } from './style';

const MOSS = 0x5d9c72;

/** Chance that only depends on the place, so a wall looks the same every time. */
export const rollAt = (x: number, y: number) => {
  let n = 0;
  return () => { const v = Math.sin(x * 12.9 + y * 4.7 + ++n * 78.2) * 43758.5; return v - Math.floor(v); };
};

/** Whole boulders, mortared together, with moss on top unless the map has none. Nobody would try to cut that. Blocks that touch are one wall, exactly as big as what you collide with. */
export function stone(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false, green: number | false = MOSS): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, mix(look.main, look.dark, 0.6));
  boulders(g, cover, look, green);
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
  if (green === false) return;
  for (const { sides } of loops) for (const side of sides) if (side.a.y === side.b.y && side.b.x - side.a.x >= 50) moss(g, side, green);
}

/** Angular volcanic stone slabs (like stone boulders without moss) with subtle warm/dark crevice lines. */
export function basalt(g: Graphics, blocks: readonly Box[], look: Vinyl, size: Size, court = false): void {
  if (!blocks.length) return;
  const { cover, loops } = shapeOf(blocks, size);
  fill(g, loops, mix(look.dark, look.edge, 0.55));
  slabs(g, cover, look);
  if (court) for (const { sides } of loops) for (const { a, b } of sides) stripe(g, a, b, size.width / 2);
  edge(g, loops, look.edge);
}

/** Angular chamfered basalt slabs in every row of tiles, with subtle volcanic crevice cracks. */
function slabs(g: Graphics, cover: Cover, look: Vinyl): void {
  const { xs, ys } = cover;
  for (let row = 0; row < ys.length - 1; row++) {
    const [y, tall] = [ys[row], ys[row + 1] - ys[row]];
    if (tall <= 6) continue;
    for (let col = 0; col < xs.length; col++) {
      if (!cover.has(col, row)) continue;
      let x = xs[col];
      while (cover.has(col, row)) col++;
      const end = xs[col];
      const roll = rollAt(x, y);
      while (x < end - 1) {
        let wide = 44 + roll() * 44;
        if (end - x - wide < 26) wide = end - x;
        const [x0, y0, x1, y1] = [x + 2.5, y + 2.5, x + wide - 2.5, y + tall - 2.5];
        const [w, h] = [x1 - x0, y1 - y0];
        if (w > 4 && h > 4) {
          const c = Math.min(5, w * 0.16, h * 0.2);
          const tint = mix(look.main, roll() > 0.5 ? look.light : look.dark, 0.15 + roll() * 0.3);
          g.poly([
            x0 + c, y0, x1 - c, y0, x1, y0 + c, x1, y1 - c,
            x1 - c, y1, x0 + c, y1, x0, y1 - c, x0, y0 + c,
          ]).fill(tint);
          if (w > 22) {
            g.moveTo(x0 + c + 2, y0 + 2.5).lineTo(x1 - c - 4, y0 + 2.5)
              .stroke({ color: look.light, width: 2.2, alpha: 0.55, cap: 'round' });
          }
          // Subtle angular crevice crack inside some slabs.
          if (w > 26 && h > 14 && roll() > 0.45) {
            const cx = x0 + w * (0.28 + roll() * 0.42);
            const cy = y0 + h * 0.25;
            const dx = (roll() > 0.5 ? 1 : -1) * Math.min(10, w * 0.2);
            g.moveTo(cx, cy).lineTo(cx + dx * 0.5, cy + h * 0.28).lineTo(cx + dx, cy + h * 0.55)
              .stroke({ color: look.edge, width: 1.6, alpha: 0.58, cap: 'round', join: 'round' });
            g.moveTo(cx + 1.2, cy + 0.8).lineTo(cx + dx * 0.5 + 1.2, cy + h * 0.28 + 0.8).lineTo(cx + dx + 1.2, cy + h * 0.55 + 0.8)
              .stroke({ color: 0xd45b28, width: 1, alpha: 0.22, cap: 'round', join: 'round' });
          }
        }
        x += wide;
      }
    }
  }
}

/** A course in every row of tiles, from one end of the wall to the other. */
function boulders(g: Graphics, cover: Cover, look: Vinyl, green: number | false): void {
  const { xs, ys } = cover;
  for (let row = 0; row < ys.length - 1; row++) {
    const [y, tall] = [ys[row], ys[row + 1] - ys[row]];
    for (let col = 0; col < xs.length; col++) {
      if (!cover.has(col, row)) continue;
      let x = xs[col];
      while (cover.has(col, row)) col++;
      const end = xs[col];
      const roll = rollAt(x, y);
      while (x < end - 1) {
        let wide = 46 + roll() * 40;
        if (end - x - wide < 26) wide = end - x;
        const tint = mix(look.main, roll() > 0.5 ? look.light : look.dark, 0.15 + roll() * 0.3);
        g.roundRect(x + 2.5, y + 2.5, wide - 5, tall - 5, Math.min(11, wide * 0.3)).fill(tint);
        if (wide > 30) g.moveTo(x + 11, y + 7).lineTo(x + wide - 14, y + 7).stroke({ color: look.light, width: 3, alpha: 0.75, cap: 'round' });
        if (roll() > 0.72 && green !== false) g.ellipse(x + wide * 0.55, y + tall * 0.62, 9, 4.5).fill({ color: green, alpha: 0.75 });
        x += wide;
      }
    }
  }
}

/** Hangs over the edge in tufts, and never sticks out above what you stand on. */
function moss(g: Graphics, { a, b, from, to }: Side, green: number): void {
  const roll = rollAt(a.x, a.y);
  const y = a.y;
  if (from) g.moveTo(a.x, y + ROUND).quadraticCurveTo(a.x, y, a.x + ROUND, y);
  else g.moveTo(a.x, y + 7).lineTo(a.x, y);
  if (to) g.lineTo(b.x - ROUND, y).quadraticCurveTo(b.x, y, b.x, y + ROUND);
  else g.lineTo(b.x, y).lineTo(b.x, y + 7);
  for (let x = b.x; x > a.x;) {
    let next = x - 17 - roll() * 20;
    if (next < a.x + 12) next = a.x;
    g.quadraticCurveTo((x + next) / 2, y + 11 + roll() * 13, next, y + (next === a.x && from ? ROUND : 7));
    x = next;
  }
  g.closePath().fill(green).stroke({ color: mix(green, 0x042725, 0.7), width: 2.4, alpha: 0.8, alignment: 1, join: 'round' });
  g.roundRect(a.x + 12, y + 2.8, b.x - a.x - 24, 2.6, 1.3).fill({ color: mix(green, WHITE, 0.5), alpha: 0.8 });
}
