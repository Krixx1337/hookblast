import type { Arena, Layout } from './arena';
import { box, gridOf, hanging, hold, hung, mass, on, over, slab, standing, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { bamboo, both, pick } = gridOf(SIZE);

/** Canopy and walls all round, so every throw has something to bank off. Only the water is open. */
const SHELL = [box('solid', 0, 0, 60, 1), ...both([box('solid', 0, 1, 2, 33)])];

/**
 * Stone is all there is left in the end, and it is enough to stand, climb and fight on. The bamboo is cover, and what
 * hangs on it comes down on somebody. Nothing hangs over a start.
 */
const GROVES: (() => Layout)[] = [
  // The thicket: three floors below, two ledges and a bough above, and a deck slung under the bough by a pair of thick bamboos.
  () => ({
    blocks: [
      ...SHELL,
      slab(20, 27, 20), slab(24, 11, 12), ...both([slab(2, 27, 14), slab(8, 19, 11)]),
      ...both([box('bumper', 2, 25, 2, 2), box('bumper', 2, 12, 2, 2), hold(20, 5)]),
      ...hung(1, mass(25, 19, 10)), ...bamboo(tough(hanging(29, 13, 6)), 1), ...bamboo(tough(hanging(30, 13, 6)), 1),
      ...both([
        ...hung(2, tough(mass(12, 7, 5, 2))), ...bamboo(hanging(14, 1, 6), 2),
        ...bamboo(standing(17, 15, 4)), ...mass(13, 21, 1, 6),
        ...bamboo(tough(standing(27, 23, 4))), ...bamboo(standing(27, 7, 4)), ...bamboo(hanging(24, 1, 6)),
      ]),
    ],
    spawns: [on(6, 27), on(53, 27), on(9, 19), on(50, 19)],
    crates: over(10, 30, 49),
  }),
  // The long house: one long floor with a tree at either end, and logs hung over the middle of both storeys.
  () => ({
    blocks: [
      ...SHELL,
      slab(7, 27, 46), slab(22, 15, 16), ...both([slab(2, 17, 9)]),
      ...both([box('bumper', 2, 15, 2, 2), box('bumper', 5, 27, 2, 2), hold(16, 7)]),
      ...hung(1, tough(mass(27, 19, 6, 2))), ...bamboo(hanging(29, 17, 2), 1),
      ...hung(2, tough(mass(27, 5, 6, 2))), ...bamboo(hanging(29, 1, 4), 2),
      ...both([
        ...hung(3, mass(13, 21, 7)), ...bamboo(tough(standing(16, 22, 5)), 3),
        ...bamboo(hanging(19, 1, 8)), ...bamboo(standing(9, 13, 4)), ...bamboo(standing(23, 23, 4)), ...bamboo(standing(24, 11, 4)),
      ]),
    ],
    spawns: [on(9, 27), on(50, 27), on(6, 17), on(53, 17)],
    crates: over(12, 23, 36, 47),
  }),
  // The tree house: a deck under the high bough with logs slung under that again. Cut the deck loose and both go.
  () => ({
    blocks: [
      ...SHELL,
      slab(2, 27, 18), slab(24, 27, 34), slab(10, 19, 12), slab(41, 19, 10), slab(2, 11, 9), slab(24, 10, 11), slab(51, 10, 7),
      box('bumper', 2, 25, 2, 2), box('bumper', 56, 25, 2, 2), box('bumper', 56, 17, 2, 2), hold(16, 6), hold(41, 5),
      ...hung(1, mass(25, 16, 10)), ...bamboo(tough(hanging(29, 12, 4)), 1),
      ...hung(2, tough(mass(27, 20, 5, 2))), ...bamboo(hanging(29, 17, 3), 2, 1),
      ...hung(3, tough(mass(43, 7, 5, 2))), ...bamboo(hanging(45, 1, 6), 3),
      ...hung(4, mass(34, 22, 6)), ...bamboo(tough(standing(36, 23, 4)), 4),
      ...mass(13, 21, 1, 6), ...mass(46, 21, 1, 6),
      ...bamboo(standing(19, 15, 4)), ...bamboo(standing(8, 7, 4)), ...bamboo(standing(25, 6, 4)), ...bamboo(standing(33, 6, 4)),
      ...bamboo(standing(42, 15, 4)), ...bamboo(standing(53, 6, 4)), ...bamboo(standing(26, 23, 4)),
    ],
    spawns: [on(6, 27), on(5, 11), on(49, 19), on(53, 27)],
    crates: over(12, 29, 36, 50),
  }),
];

/** Made for boomerangs: walls to bank off, bamboo to slice through, and logs to drop on whoever stands under them. */
export const grove: Arena = {
  id: 'grove',
  name: 'Bamboo Grove',
  event: 'dry',
  alone: true,
  size: SIZE,
  water: 1040,
  tideAfter: 40,
  build: roll => pick(GROVES, roll),
};
