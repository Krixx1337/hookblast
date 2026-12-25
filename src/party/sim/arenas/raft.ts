import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const HULLS: (() => Layout)[] = [
  // The galleon: one long deck with a rotten hatch in the middle, a castle at each end and a yard above.
  () => ({
    blocks: [
      ...both([slab(7, 24, 17), slab(5, 16, 10), slab(22, 14, 5), hold(18, 8), hold(3, 22)]),
      ...mass(24, 24, 12, 2), ...mass(27, 14, 6, 2), hold(29, 6),
    ],
    spawns: [on(12, 24), on(20, 24), on(39, 24), on(47, 24), on(9, 16), on(50, 16)],
    crates: over(12, 21, 38, 47),
  }),
  // The wreck: a hull snapped in two, with the mast lying across the gap.
  () => ({
    blocks: [
      ...both([slab(4, 25, 15, 3), ...mass(19, 25, 3, 3), slab(9, 15, 12), hold(4, 11), hold(22, 9)]),
      ...mass(24, 20, 12, 2), slab(26, 10, 8),
    ],
    spawns: [on(8, 25), on(15, 25), on(44, 25), on(51, 25), on(14, 15), on(45, 15)],
    crates: over(8, 16, 43, 51),
  }),
];

/** Ships: a sturdy deck to fight on, a middle that breaks and rigging overhead. */
export const raft: Arena = {
  id: 'raft',
  name: 'The Raft',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 21,
  build: roll => pick(HULLS, roll),
};
