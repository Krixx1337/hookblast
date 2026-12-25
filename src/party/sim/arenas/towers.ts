import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const TOWERS: (() => Layout)[] = [
  // The twins: three storeys each with open backs and internal stairwells. The middle balconies reach out over the gap.
  () => ({
    blocks: both([
      slab(2, 25, 15, 3), ...mass(17, 25, 4, 3), slab(2, 17, 6), slab(12, 17, 7), ...mass(19, 17, 6, 2), slab(10, 9, 10),
      hold(26, 6), hold(27, 16), hold(24, 22), hold(1, 20),
    ]),
    spawns: [on(7, 25), on(14, 25), on(45, 25), on(52, 25), on(15, 17), on(44, 17)],
    crates: over(6, 15, 44, 53),
  }),
  // The cranes: narrow masts rising from open-backed decks to high overhanging jibs with brittle cargo and counterweights.
  () => ({
    blocks: both([
      slab(3, 24, 14, 3), ...mass(17, 24, 4, 3), slab(3, 16, 5), slab(12, 16, 9), slab(12, 10, 2, 6),
      ...mass(5, 8, 3, 2), slab(8, 8, 14), ...mass(22, 8, 5, 2),
      hold(27, 13), hold(25, 20), hold(2, 19), hold(6, 12),
    ]),
    spawns: [on(7, 24), on(15, 24), on(44, 24), on(52, 24), on(17, 16), on(42, 16)],
    crates: over(6, 16, 43, 53),
  }),
];

/** Two big structures and a wide gap. Hook the lamps to get across. */
export const towers: Arena = {
  id: 'towers',
  name: 'Twin Towers',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 16,
  build: roll => pick(TOWERS, roll),
};
