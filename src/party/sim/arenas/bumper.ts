import type { Arena, Layout, Place } from './arena';
import { box, gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const pin = (col: number, row: number, cols = 3, rows = 3): Place => box('bumper', col, row, cols, rows);
/** Tall bouncy walls with a way out above and below, and pads at the waterline as a second chance. */
const RAILS = both([pin(1, 11, 1, 14), pin(3, 30, 4, 1)]);

const TABLES: (() => Layout)[] = [
  // The classic: two long decks whose lips crumble into the drain, three pins and an arch over them.
  () => ({
    blocks: [
      ...RAILS, pin(28, 30, 4, 1), pin(28, 17, 4),
      ...both([slab(6, 23, 15), ...mass(21, 23, 5, 2), slab(8, 14, 9), pin(21, 12), slab(22, 6, 5), hold(17, 5)]),
      ...mass(27, 6, 6, 2),
    ],
    spawns: [on(10, 23), on(17, 23), on(42, 23), on(49, 23), on(12, 14), on(47, 14)],
    crates: over(12, 19, 40, 47),
  }),
  // The mushroom: an island with a bouncy cap, and a drain on either side.
  () => ({
    blocks: [
      ...RAILS,
      ...both([
        slab(5, 22, 8), ...mass(13, 22, 4, 2), slab(22, 25, 5, 3), slab(8, 13, 10), pin(18, 30, 4, 1), hold(20, 18), hold(5, 8),
      ]),
      ...mass(27, 25, 6, 3), pin(23, 14, 14, 2), pin(28, 5, 4),
    ],
    spawns: [on(24, 25), on(35, 25), on(9, 22), on(50, 22), on(12, 13), on(47, 13)],
    crates: over(9, 24, 35, 50),
  }),
];

/** A pinball table: bodies and grenades keep coming back at you. */
export const bumper: Arena = {
  id: 'bumper',
  name: 'Bumper Pool',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 21,
  build: roll => pick(TABLES, roll),
};
