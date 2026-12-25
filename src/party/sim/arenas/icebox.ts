import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** Frost hangs in open gaps, strictly off every floor and clear of the outer sides. */
const SHELVES: (() => Layout)[] = [
  // Suspended Frost: three-tier vertical arena with elevated mid-air frost clouds in the central and lower gaps.
  () => ({
    blocks: [
      ...both([slab(4, 25, 11), slab(14, 18, 9), hold(1, 20), hold(9, 13), hold(20, 10)]),
      ...mass(24, 25, 12, 2),
      slab(24, 11, 12),
    ],
    frost: [frost(26, 17, 8, 2), frost(17, 22, 5, 2), frost(38, 22, 5, 2)],
    spawns: [on(7, 25), on(12, 25), on(47, 25), on(52, 25), on(18, 18), on(41, 18)],
    crates: over(9, 18, 41, 50),
  }),
  // Frozen Bowl: raised outer ledges stepping down to inner ledges around a frosted chasm under a tough brittle bridge.
  () => ({
    blocks: [
      ...both([slab(3, 19, 10), slab(13, 24, 10), hold(1, 15), hold(16, 14), hold(26, 8)]),
      ...tough(mass(21, 13, 18, 2)),
    ],
    frost: [frost(25, 22, 4, 2), frost(31, 22, 4, 2)],
    spawns: [on(6, 19), on(10, 19), on(49, 19), on(53, 19), on(17, 24), on(42, 24)],
    crates: over(8, 25, 34, 51),
  }),
];

/** Somebody left the freezer open. */
export const icebox: Arena = {
  id: 'icebox',
  name: 'The Icebox',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(SHELVES, roll),
};
