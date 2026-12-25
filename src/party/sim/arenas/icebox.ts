import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** Frost only ever fills a gap, below the floor on either side: it takes a push or a bad jump to get into it. The outer sides stay clear. */
const SHELVES: (() => Layout)[] = [
  // Two shelves with one cold gap between them.
  () => ({
    blocks: [
      ...both([slab(4, 24, 10), ...mass(14, 24, 6, 2), slab(20, 24, 6), slab(10, 15, 8), hold(6, 13), hold(23, 13)]),
      hold(29, 10),
    ],
    frost: [frost(26, 27, 8, 2)],
    spawns: [on(7, 24), on(12, 24), on(22, 24), on(37, 24), on(47, 24), on(52, 24)],
    crates: over(9, 23, 36, 50),
  }),
  // One wide shelf, with a cold gap on both sides of it.
  () => ({
    blocks: [
      ...both([slab(4, 24, 9), ...mass(20, 24, 4, 2), slab(24, 24, 12), hold(7, 13), hold(16, 12)]),
      slab(24, 15, 12),
    ],
    frost: [frost(13, 27, 7, 2), frost(40, 27, 7, 2)],
    spawns: [on(6, 24), on(10, 24), on(22, 24), on(37, 24), on(49, 24), on(53, 24)],
    crates: over(8, 22, 37, 51),
  }),
];

/** Somebody left the freezer open. */
export const icebox: Arena = {
  id: 'icebox',
  name: 'The Icebox',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 21,
  build: roll => pick(SHELVES, roll),
};
