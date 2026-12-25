import type { Arena, Layout } from './arena';
import { box, gridOf, hanging, hold, hung, mass, on, over, slab, standing, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { bamboo, both, pick } = gridOf(SIZE);

/** Enclosed pagoda roof and side walls over open water so every boomerang has walls to bank off. */
const SHELL = [box('solid', 0, 0, 60, 1), ...both([box('solid', 0, 1, 2, 33)])];

/**
 * Tiered pagoda eaves and a hanging bell tower built for boomerangs: solid stone to fight on, bamboo curtains to slice,
 * and suspended chandeliers to drop on rivals. Nothing hangs over a spawn.
 */
const PAGODAS: (() => Layout)[] = [
  // Three Eaves: three staggered symmetric pagoda tiers narrowing upward, tough-stemmed chandeliers over middle/lower decks, bamboo curtains, and anchors.
  () => ({
    blocks: [
      ...SHELL,
      slab(19, 27, 22),
      slab(21, 11, 18),
      ...hung(1, tough(mass(27, 19, 6, 2))),
      ...bamboo(tough(hanging(29, 13, 6)), 1),
      ...bamboo(tough(hanging(30, 13, 6)), 1),
      ...both([
        slab(2, 27, 13),
        slab(9, 19, 14),
        box('bumper', 2, 25, 2, 2),
        hold(5, 13),
        hold(19, 5),
        ...hung(2, tough(mass(13, 7, 5, 2))),
        ...bamboo(tough(hanging(15, 1, 6)), 2),
        ...bamboo(standing(23, 23, 4)),
        ...bamboo(standing(20, 15, 4)),
        ...bamboo(standing(25, 7, 4)),
      ]),
    ],
    spawns: [on(6, 27), on(53, 27), on(10, 19), on(49, 19)],
    crates: over(11, 24, 35, 48),
  }),
  // Bell Tower: two flanking temple balconies, a massive central bell hung by twin stems over a brittle bridge, and corner bumpers for trick banks.
  () => ({
    blocks: [
      ...SHELL,
      ...mass(19, 26, 22, 2),
      ...hung(1, tough(mass(25, 11, 10, 3))),
      ...bamboo(tough(hanging(27, 1, 10)), 1),
      ...bamboo(tough(hanging(32, 1, 10)), 1),
      ...both([
        slab(2, 26, 17),
        slab(2, 16, 15),
        box('bumper', 2, 24, 2, 2),
        box('bumper', 2, 14, 2, 2),
        box('bumper', 2, 1, 2, 2),
        hold(20, 7),
        hold(21, 19),
        ...bamboo(standing(14, 22, 4)),
        ...bamboo(standing(12, 12, 4)),
      ]),
    ],
    spawns: [on(8, 26), on(51, 26), on(7, 16), on(52, 16)],
    crates: over(9, 24, 35, 50),
  }),
];

/** Enclosed hanging pagoda over water: walls to bank boomerangs off, bamboo curtains to cut, and heavy bells to drop. */
export const pagoda: Arena = {
  id: 'pagoda',
  name: 'Hanging Pagoda',
  event: 'dry',
  alone: true,
  size: SIZE,
  water: 1030,
  tideAfter: 40,
  build: roll => pick(PAGODAS, roll),
};
