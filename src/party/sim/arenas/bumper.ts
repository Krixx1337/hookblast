import type { Arena, Layout } from './arena';
import { box, gridOf, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const TABLES: (() => Layout)[] = [
  // The boardwalk: three-tier sunset pier with a brittle central drain and one centerpiece bumper.
  () => ({
    blocks: [
      box('bumper', 28, 17, 4, 2),
      ...both([slab(4, 24, 17), ...mass(21, 24, 5, 2), slab(7, 14, 10), slab(21, 6, 6)]),
      ...mass(27, 6, 6, 2),
    ],
    spawns: [on(9, 24), on(17, 24), on(42, 24), on(50, 24), on(11, 14), on(48, 14)],
    crates: over(11, 18, 41, 48),
  }),
  // The mushroom: split boardwalk decks and side balconies framing one central bouncy cap.
  () => ({
    blocks: [
      ...both([
        slab(4, 22, 9), ...mass(13, 22, 4, 2), slab(22, 25, 5, 3), slab(7, 13, 10),
      ]),
      ...mass(27, 25, 6, 3),
      box('bumper', 25, 15, 10, 2),
    ],
    spawns: [on(24, 25), on(35, 25), on(8, 22), on(51, 22), on(11, 13), on(48, 13)],
    crates: over(8, 24, 35, 51),
  }),
];

/** Sunset boardwalk pier with a single centerpiece bumper. */
export const bumper: Arena = {
  id: 'bumper',
  name: 'Bumper Pool',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(TABLES, roll),
};
