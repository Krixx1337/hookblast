import type { Arena, Layout } from './arena';
import { belt, box, gridOf, hold, mass, on, over, slab, spring, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LINES: (() => Layout)[] = [
  // Assembly Line: outward-pushing conveyor decks flanking a tough center bridge, outer edge springs, and an upper catwalk.
  () => ({
    blocks: [
      ...both([
        slab(3, 25, 3, 1), slab(6, 24, 6), slab(12, 25, 10, 1), slab(5, 15, 9),
        belt(12, 24, 10, -260),
        spring(3, 24, 3, 1, { x: 0.45, y: -1 }),
        hold(2, 19), hold(3, 11), hold(16, 9),
      ]),
      slab(18, 14, 24),
      ...tough(mass(22, 24, 16, 2)),
      hold(29, 7),
    ],
    spawns: [on(8, 24), on(51, 24), on(9, 15), on(50, 15), on(24, 14), on(35, 14)],
    crates: over(9, 25, 34, 50),
  }),
  // Pinball Foundry: central opposing conveyor platforms, four launch springs, corner bumpers, and an upper brittle loft.
  () => ({
    blocks: [
      ...both([
        slab(3, 25, 3, 1), slab(6, 24, 8), slab(14, 25, 2, 1), slab(20, 23, 8, 1), slab(8, 13, 10),
        belt(20, 22, 8, 260),
        spring(3, 24, 3, 1, { x: 0.55, y: -1 }),
        spring(14, 24, 2, 1, { x: 0.15, y: -1 }),
        box('bumper', 2, 10, 2, 4),
        hold(2, 19), hold(18, 19), hold(20, 7),
      ]),
      box('bumper', 28, 28, 4, 1),
      ...tough(mass(22, 12, 16, 2)),
      hold(29, 6), hold(29, 20),
    ],
    spawns: [on(8, 24), on(12, 24), on(47, 24), on(51, 24), on(12, 13), on(47, 13)],
    crates: over(12, 26, 33, 47),
  }),
];

/** Conveyors, springs and bumpers: ride the belts, bounce off the edges, and launch into the rafters. */
export const factory: Arena = {
  id: 'factory',
  name: 'Spring Works',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(LINES, roll),
};
