import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena, Layout } from './arena';
import { gridOf, on, over, slab } from './grid';

const SIZE = { cols: 72, rows: 38 };
const { both, pick } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** How far the side pits go on past the picture. Nobody gets knocked further, and a wall out there makes sure. */
const PAST = 60;
const BOTTOM = [slab(-PAST, 36, SIZE.cols + PAST * 2), slab(-PAST - 1, -16, 1, 54), slab(SIZE.cols + PAST, -16, 1, 54)];
/** One bed for all the pits, so that it can rise as one. Its top is far enough down to hook out before touching it. */
const BED = frost(-PAST, 31, SIZE.cols + PAST * 2, 5);
/** It goes up past the sky, or its top would be the one place that frost never reaches. */
const roof = (col: number, cols: number) => slab(col, -16, cols, 19);

/**
 * DDNet Blocker-inspired maps for hammer + hook blocking. There is no water: every gap in the floor is a deep pit with
 * frost at the bottom, the sides are open with a long one each, and whoever lands in one is stuck.
 */
const COURTS: (() => Layout)[] = [
  // Blossom Courtyard: four pillars, with two wide pits and a narrow one in the middle.
  () => ({
    blocks: [...BOTTOM, roof(20, 32), ...both([slab(11, 13, 12), slab(10, 23, 10, 13), slab(28, 23, 6, 13)])],
    frost: [frost(22, 3, 28, 2), BED],
    spawns: [on(14, 23), on(31, 23), on(16, 13), on(40, 23), on(57, 23), on(55, 13)],
    crates: over(15, 31, 40, 56),
  }),
  // Freeze Wells: the same idea around one big pit in the middle.
  () => ({
    blocks: [...BOTTOM, roof(18, 36), ...both([slab(9, 13, 11), slab(10, 23, 8, 13), slab(24, 23, 7, 13)])],
    frost: [frost(20, 3, 32, 2), BED],
    spawns: [on(13, 23), on(27, 23), on(14, 13), on(58, 23), on(44, 23), on(57, 13)],
    crates: over(14, 27, 44, 57),
  }),
];

/** Twilight cherry-blossom blocking chamber. */
export const blocker: Arena = {
  id: 'blocker',
  name: 'Blossom Block',
  event: 'dry',
  alone: true,
  size: SIZE,
  build: roll => pick(COURTS, roll),
};
