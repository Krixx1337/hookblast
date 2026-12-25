import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const DECKS: (() => Layout)[] = [
  // The boardwalk: a wide middle with one awning over it.
  () => ({
    blocks: [
      ...both([slab(5, 24, 12), ...mass(17, 24, 6, 2), slab(23, 24, 7), hold(10, 14), hold(19, 12)]),
      slab(24, 15, 12),
    ],
    spawns: [on(8, 24), on(14, 24), on(26, 24), on(33, 24), on(45, 24), on(51, 24)],
    crates: over(10, 26, 33, 49),
  }),
  // The bathhouses: an awning over each bridge.
  () => ({
    blocks: [
      ...both([slab(4, 24, 9), ...mass(13, 24, 6, 2), slab(19, 24, 11), slab(11, 15, 10), hold(6, 13)]),
      hold(27, 11), hold(32, 11),
    ],
    spawns: [on(7, 24), on(22, 24), on(27, 24), on(32, 24), on(37, 24), on(52, 24)],
    crates: over(8, 23, 36, 51),
  }),
];

/** One long deck over the sea. Two bridges break and leave three islands. */
export const pier: Arena = {
  id: 'pier',
  name: 'The Pier',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 16,
  build: roll => pick(DECKS, roll),
};
