import type { Arena, Layout } from './arena';
import { box, gridOf, hanging, hold, hung, mass, on, over, slab, standing, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { bamboo, both, pick } = gridOf(SIZE);

/** Enclosed pagoda roof and side walls over open water so every boomerang has walls to bank off. */
const SHELL = [box('solid', 0, 0, 60, 1), ...both([box('solid', 0, 1, 2, 33)])];

/**
 * Central pagoda spire and hanging bell tower built for boomerangs: solid stone to fight on, bamboo curtains to slice,
 * and 1-hit-stem lanterns and bells to drop on rivals. Nothing hangs over a spawn.
 */
const PAGODAS: (() => Layout)[] = [
  // Pagoda Spire: narrow central multi-tier stone spire flanked by wide open side shafts, brittle side bridges, 1-hit-stem hanging lanterns, and wall bumpers.
  () => ({
    blocks: [
      ...SHELL,
      slab(24, 26, 12),
      slab(24, 18, 12),
      slab(24, 10, 12),
      ...both([
        ...mass(2, 26, 22, 1),
        ...hung(1, tough(mass(10, 11, 6, 2))),
        ...bamboo(hanging(12, 1, 10), 1),
        box('bumper', 2, 24, 2, 2),
        box('bumper', 2, 12, 2, 3),
        hold(7, 19),
        hold(19, 13),
        ...bamboo(standing(18, 22, 4)),
        ...bamboo(standing(29, 6, 4)),
      ]),
    ],
    spawns: [on(26, 26), on(33, 26), on(26, 18), on(33, 18)],
    crates: over(10, 27, 32, 49),
  }),
  // Bell Tower: two flanking temple balconies, a massive central bell hung by 1-hit twin stems over a brittle bridge, and corner bumpers for trick banks.
  () => ({
    blocks: [
      ...SHELL,
      ...mass(19, 26, 22, 2),
      ...hung(1, tough(mass(25, 11, 10, 3))),
      ...bamboo(hanging(27, 1, 10), 1),
      ...bamboo(hanging(32, 1, 10), 1),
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
