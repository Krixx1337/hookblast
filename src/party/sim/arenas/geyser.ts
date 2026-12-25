import { TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const WATER = 1008;
/** A jet around a line between columns, reaching up to a row. */
const jet = (col: number, top: number, tiles = 2) => ({ x: line(col), y: WATER, height: WATER - top * TILE, width: tiles * TILE });

const FIELDS: (() => Layout)[] = [
  // The crater: a thin crust over the middle jet, twin inner jets through the decks, and lethal outer edges.
  () => ({
    blocks: [
      ...both([slab(9, 24, 7), slab(19, 24, 6), slab(10, 16, 6), ...mass(16, 16, 3, 2), slab(20, 8, 7), hold(8, 10), hold(5, 19)]),
      ...mass(25, 24, 10, 2),
    ],
    spawns: [on(12, 24), on(21, 24), on(38, 24), on(47, 24), on(13, 16), on(46, 16)],
    crates: over(12, 22, 37, 47),
    geysers: [jet(30, 6), jet(17.5, 10), jet(42.5, 10)],
  }),
  // The basin: open-edge stepped terraces split by twin geyser chimneys.
  () => ({
    blocks: [
      ...both([
        slab(4, 24, 11), ...mass(15, 24, 3, 2), slab(24, 24, 3), slab(10, 17, 8), slab(22, 10, 5), hold(5, 18), hold(18, 12),
      ]),
      ...mass(27, 24, 6, 2), ...mass(27, 10, 6, 2),
    ],
    spawns: [on(8, 24), on(13, 17), on(25, 24), on(34, 24), on(46, 17), on(51, 24)],
    crates: over(9, 25, 34, 50),
    geysers: [jet(21, 6), jet(39, 6)],
  }),
];

/** Rock and spray. A jet is a lift, a rescue or a trap, and goes straight through breakable floor. */
export const geyser: Arena = {
  id: 'geyser',
  name: 'Geyser Grounds',
  event: 'dry',
  size: SIZE,
  water: WATER,
  tideAfter: 16,
  build: roll => pick(FIELDS, roll),
};
