import { TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const WATER = 1008;
/** A jet around a line between columns, reaching up to a row. */
const jet = (col: number, top: number, tiles = 2) => ({ x: line(col), y: WATER, height: WATER - top * TILE, width: tiles * TILE });

const FIELDS: (() => Layout)[] = [
  // The crater: a thin crust over the middle jet, and a jet outside each rim.
  () => ({
    blocks: [
      ...both([slab(5, 24, 20), slab(8, 16, 8), ...mass(16, 16, 3, 2), slab(20, 8, 7), hold(7, 10), hold(3, 18)]),
      ...mass(25, 24, 10, 2),
    ],
    spawns: [on(10, 24), on(20, 24), on(39, 24), on(49, 24), on(11, 16), on(48, 16)],
    crates: over(9, 21, 38, 50),
    geysers: [jet(30, 6), jet(3, 12), jet(57, 12)],
  }),
  // The basin: an island between two cliffs, with a jet in each channel.
  () => ({
    blocks: [
      ...both([
        slab(0, 21, 12), ...mass(12, 21, 3, 2), slab(22, 25, 5, 3), slab(0, 12, 15), slab(0, 14, 2, 7), hold(20, 8), hold(20, 16),
      ]),
      ...mass(27, 25, 6, 3), slab(24, 14, 12),
    ],
    spawns: [on(9, 21), on(24, 25), on(35, 25), on(50, 21), on(10, 12), on(49, 12)],
    crates: over(9, 24, 35, 50),
    geysers: [jet(18.5, 8), jet(41.5, 8)],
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
