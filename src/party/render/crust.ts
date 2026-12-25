import type { Graphics } from 'pixi.js';
import type { Vinyl } from './arenas/look';
import { BARE, HANGING, RIM, SHAKING, tileOf, type Stretch } from './floors';
import { rollAt } from './stone';
import { gradient, mix, WHITE } from './style';

/** What shows between plates is the light of the pale colour: lava on one map, mineral on another. */
const seamOf = ({ cells, pale, main }: Stretch): number => cells[0].state & SHAKING ? main.light : pale.light;

/** A thin crack downwards that never bends the same way twice. */
function hairline(g: Graphics, roll: () => number, x: number, y: number, long: number, color: number): void {
  g.moveTo(x, y);
  for (let n = 1; n <= 3; n++) g.lineTo(x += (roll() - 0.5) * 8, y + long * n / 3);
  g.stroke({ color, width: 1.4, alpha: 0.5, cap: 'round', join: 'round' });
}

/** Matte plates of rock, one per tile and no two alike, on something brighter underneath. */
export function crust(g: Graphics, stretch: Stretch): void {
  const { cells, from, to, main } = stretch;
  const { height: h, width: w } = cells[0].block;
  const seam = seamOf(stretch);
  // The seam runs crooked, the same way for the plates on both sides of it.
  const bend = (i: number) => {
    const roll = rollAt(cells[i].block.id, 3);
    const way = roll() > 0.5 ? 1 : -1;
    return [way * (1 + roll() * 2), -way * (1.5 + roll() * 2), way * roll() * 2.5];
  };
  // All of it lies under all of the plates, and stays clear of round corners.
  cells.forEach(({ state }, i) => {
    const [x, end] = [i ? i * w : from + 6, i < cells.length - 1 ? (i + 1) * w : to - 6];
    const [top, bottom] = [state & BARE ? RIM : 0, state & HANGING ? h - RIM : h];
    if (end > x) g.rect(x, top, end - x, bottom - top).fill(seam);
  });
  cells.forEach(({ state, block }, i) => {
    const [first, last] = [!i, i === cells.length - 1];
    const [x, end] = [first ? from : i * w, last ? to : (i + 1) * w];
    const [bare, hanging] = [!!(state & BARE), !!(state & HANGING)];
    const [top, bottom] = [bare ? RIM : 1.2, hanging ? h - RIM : h - 1.2];
    const roll = rollAt(block.id, 7);
    const [left, right] = [first ? [0, 0, 0] : bend(i), last ? [0, 0, 0] : bend(i + 1)];
    const [inL, inR] = [first ? 0 : 1.3, last ? 0 : 1.3];
    // Chipped where two plates meet at the surface.
    const chip = (free: boolean) => free ? 4.5 : 3 + roll() * 2;
    const [a, b, c, d] = [chip(first), chip(last), chip(last), chip(first)];
    const [y1, y2] = [h * (0.3 + roll() * 0.1), h * (0.62 + roll() * 0.1)];
    const plate = [
      x + inL + a, top, end - inR - b, top, end - inR + right[0] * 0.4, top + b, end - inR + right[0], y1, end - inR + right[1], y2, end - inR + right[2] * 0.4, bottom - c,
      end - inR - c, bottom, x + inL + d, bottom, x + inL + left[2] * 0.4, bottom - d, x + inL + left[1], y2, x + inL + left[0], y1, x + inL + left[0] * 0.4, top + a,
    ];
    const tint = mix(main.main, roll() > 0.5 ? main.light : main.dark, roll() * 0.28);
    g.poly(plate).fill(gradient(mix(tint, main.light, 0.35), tint, mix(tint, main.dark, 0.7)));
    // A facet that catches the light, and one that doesn't.
    const [middle, wide] = [(x + end) / 2, end - x];
    const [p, q] = [top + 6 + roll() * 3, top + 5 + roll() * 6];
    g.poly([x + inL + a + 1, top, end - inR - b - 1, top, end - inR - 5, p, middle + (roll() - 0.5) * 10, q + 3, x + inL + 5, q]).fill({ color: main.light, alpha: 0.5 });
    if (hanging) g.poly([x + inL + d, bottom, end - inR - c, bottom, end - inR - 4, bottom - 8 - roll() * 4, middle + (roll() - 0.5) * wide * 0.3, bottom - 4]).fill({ color: main.dark, alpha: 0.6 });
    if (roll() > 0.35) hairline(g, roll, x + wide * (0.3 + roll() * 0.4), h * (0.36 + roll() * 0.12), h * 0.4, main.edge);
    const [px, py] = [x + wide * (0.25 + roll() * 0.4), h * (0.5 + roll() * 0.2)];
    g.poly([px, py, px + 3 + roll() * 3, py - 1.5, px + 5, py + 2, px + 1.5, py + 3]).fill({ color: main.dark, alpha: 0.7 });
  });
  // Its light falls on the plates beside it.
  for (let i = 1; i < cells.length; i++) {
    const [p, q, s] = bend(i);
    const both = cells[i].state & cells[i - 1].state;
    g.moveTo(i * w + p * 0.4, both & BARE ? RIM + 3 : 1).lineTo(i * w + p, h * 0.35).lineTo(i * w + q, h * 0.67).lineTo(i * w + s * 0.4, both & HANGING ? h - RIM - 2 : h - 1);
  }
  if (cells.length > 1) g.stroke({ color: seam, width: 8, alpha: 0.18, join: 'round' });
}

/** A thick block of it, cut square, with the seam all the way round. */
export function thickCrust(g: Graphics, stretch: Stretch): void {
  const { main } = stretch;
  const seam = seamOf(stretch);
  // Its light may be the seam's, so the lit sides are made from the rock itself.
  const lit = mix(main.main, WHITE, 0.3);
  stretch.cells.forEach(({ block }, i) => {
    const { x, y, w, h } = tileOf(stretch, i);
    const roll = rollAt(block.id, 11);
    g.rect(x, y, w, h).fill(main.edge);
    g.roundRect(x + 1, y + 1, w - 2, h - 2, 3).stroke({ color: seam, width: 2 });
    const [l, t, r, b] = [x + 3, y + 3, x + w - 3, y + h - 3];
    const cut = 3.5;
    g.poly([l + cut, t, r - cut, t, r, t + cut, r, b - cut, r - cut, b, l + cut, b, l, b - cut, l, t + cut]).fill(main.main);
    const [il, it, ir, ib] = [l + 5 + roll(), t + 5 + roll() * 1.5, r - 5 - roll(), b - 5 - roll()];
    g.poly([l + cut, t, r - cut, t, ir, it, il, it]).fill(lit);
    g.poly([l, t + cut, l + cut, t, il, it, il, ib, l + cut, b, l, b - cut]).fill({ color: lit, alpha: 0.45 });
    g.poly([r - cut, t, r, t + cut, r, b - cut, r - cut, b, ir, ib, ir, it]).fill({ color: main.dark, alpha: 0.7 });
    g.poly([l + cut, b, r - cut, b, ir, ib, il, ib]).fill(main.dark);
    if (roll() > 0.5) hairline(g, roll, il + (ir - il) * (0.15 + roll() * 0.7), it, (ib - it) * 0.75, main.edge);
  });
}

/** Snapped off: blunt steps of rock, paler where it is fresh. */
export function snapped(g: Graphics, rim: Graphics, x: number, h: number, side: number, look: Vinyl): void {
  const at = (points: readonly (readonly [number, number])[]) => points.flatMap(([out, y]) => [x + side * out, y * h]);
  const end = at([[-5, 0.1], [2, 0.1], [4, 0.24], [9, 0.32], [7, 0.5], [2, 0.56], [3, 0.7], [7, 0.76], [5, 0.9], [-5, 0.9]]);
  rim.poly(end).stroke({ color: look.edge, width: 5, join: 'round' });
  g.poly(end).fill(look.dark);
  g.poly(at([[-5, 0.1], [2, 0.1], [4, 0.24], [9, 0.32], [2, 0.38], [-5, 0.3]])).fill(look.main);
  g.poly(at([[-5, 0.56], [2, 0.56], [3, 0.7], [7, 0.76], [0, 0.8], [-5, 0.72]])).fill({ color: look.main, alpha: 0.7 });
}
