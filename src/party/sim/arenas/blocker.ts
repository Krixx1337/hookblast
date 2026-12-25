import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena, Layout } from './arena';
import { gridOf, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/**
 * DDNet Blocker-inspired layouts built for hammer + hook blocking:
 * sunken freeze basins trap rivals stuck in frost, ceiling freeze strips punish upward hits/hooks
 * with a quick drop-freeze, and open drop chutes and outer edges drop to water.
 */
const COURTS: (() => Layout)[] = [
  // Blossom Courtyard: high top ceiling with ceiling freeze only, big open central room, side terraces, twin sunken freeze pits, and a 4-tile central drop chute.
  () => ({
    blocks: [
      slab(14, 1, 32, 2),
      slab(5, 13, 12, 2),
      slab(43, 13, 12, 2),
      slab(4, 23, 10, 2),
      slab(12, 25, 2, 4),
      slab(14, 27, 8, 2),
      slab(22, 25, 2, 4),
      slab(22, 23, 6, 2),
      slab(32, 23, 6, 2),
      slab(36, 25, 2, 4),
      slab(38, 27, 8, 2),
      slab(46, 25, 2, 4),
      slab(46, 23, 10, 2),
    ],
    frost: [
      // Quick-freeze strip on the high top ceiling only.
      frost(16, 3, 28, 1),
      // Sunken freeze pits (trap rivals stuck frozen).
      frost(14, 25, 8, 2),
      frost(38, 25, 8, 2),
    ],
    spawns: [on(8, 23), on(25, 23), on(10, 13), on(34, 23), on(51, 23), on(49, 13)],
    crates: over(9, 25, 34, 50),
  }),
  // Freeze Wells: high top ceiling with ceiling freeze only, huge open central hall, twin side galleries, deep sunken freeze wells, and a 6-tile central drop shaft.
  () => ({
    blocks: [
      slab(12, 1, 36, 2),
      ...both([
        slab(3, 13, 11, 2),
        slab(3, 23, 9, 2),
        slab(10, 25, 2, 4),
        slab(12, 27, 8, 2),
        slab(20, 25, 2, 4),
        slab(20, 23, 7, 2),
      ]),
    ],
    frost: [
      // Quick-freeze strip on the high top ceiling only.
      frost(14, 3, 32, 1),
      // Deep sunken freeze wells.
      frost(12, 24, 8, 3),
      frost(40, 24, 8, 3),
    ],
    spawns: [on(7, 23), on(23, 23), on(8, 13), on(52, 23), on(36, 23), on(51, 13)],
    crates: over(8, 24, 35, 51),
  }),
];

/** Twilight cherry-blossom blocking chamber. */
export const blocker: Arena = {
  id: 'blocker',
  name: 'Blossom Block',
  event: 'dry',
  alone: true,
  size: SIZE,
  water: 1030,
  tideAfter: 18,
  build: roll => pick(COURTS, roll),
};
