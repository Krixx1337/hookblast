import type { Graphics } from 'pixi.js';
import { BARE, HANGING, RIM, type Stretch } from './floors';

/** Cooled lava, thin enough to break. Plain for now: a seam between tiles and a light top. */
export function crust(g: Graphics, { cells, from, to, r, main }: Stretch): void {
  const { height: h, width: w } = cells[0].block;
  cells.forEach(({ state }, i) => {
    const [top, bottom] = [state & BARE ? RIM : 0, state & HANGING ? h - RIM : h];
    const [x, end] = [i ? i * w + 3 : from + r, i < cells.length - 1 ? (i + 1) * w - 3 : to - r];
    if (state & BARE && end - x > 4) g.rect(x, top + 1.5, end - x, 3).fill({ color: main.light, alpha: 0.8 });
    if (i) g.moveTo(i * w, top + 1).lineTo(i * w, bottom - 1).stroke({ color: main.edge, width: 2, alpha: 0.6 });
  });
}
