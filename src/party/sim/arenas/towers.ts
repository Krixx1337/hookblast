import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const TOWERS: (() => Layout)[] = [
  // The twins: three storeys each, walled on the outside. The middle balconies reach out over the gap.
  () => ({
    blocks: both([
      slab(0, 25, 17, 3), ...mass(17, 25, 4, 3), slab(0, 19, 2, 6), slab(0, 17, 19), ...mass(19, 17, 6, 2), slab(8, 9, 11), hold(26, 6), hold(27, 16), hold(24, 22),
    ]),
    spawns: [on(9, 25), on(14, 25), on(45, 25), on(50, 25), on(12, 17), on(47, 17)],
    crates: over(9, 15, 44, 50),
  }),
  // The cranes: a broad foot, a tall back and a long arm over the gap.
  () => ({
    blocks: both([
      slab(0, 23, 18, 3), ...mass(18, 23, 5, 3), slab(0, 14, 24), slab(0, 16, 2, 7), hold(12, 7), hold(28, 12), hold(25, 19),
    ]),
    spawns: [on(8, 23), on(15, 23), on(44, 23), on(51, 23), on(15, 14), on(44, 14)],
    crates: over(8, 15, 44, 51),
  }),
];

/** Two big structures and a wide gap. Hook the lamps to get across. */
export const towers: Arena = {
  id: 'towers',
  name: 'Twin Towers',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 21,
  build: roll => pick(TOWERS, roll),
};
