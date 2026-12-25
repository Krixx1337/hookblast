import type { Arena, Layout } from './arena';
import { belt, box, gridOf, hold, mass, on, over, slab, spring, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LINES: (() => Layout)[] = [
  // Assembly Line: outward-pushing belts over an open outer gap, outer springs arcing cleanly onto the central catwalk, and a tough brittle center bridge.
  () => ({
    blocks: [
      ...both([
        slab(2, 25, 3, 1), slab(9, 25, 9, 1), slab(18, 24, 5, 2),
        belt(9, 24, 9, -260),
        spring(2, 24, 3, 1, { x: 0.6, y: -1 }),
        hold(1, 18), hold(13, 18), hold(26, 8),
      ]),
      slab(19, 14, 22, 2),
      ...tough(mass(23, 24, 14, 2)),
    ],
    spawns: [on(19, 24), on(21, 24), on(38, 24), on(40, 24), on(24, 14), on(35, 14)],
    crates: over(20, 26, 33, 39),
  }),
  // Pinball Foundry: inward-pushing belt decks feeding a central bumper pit, and unobstructed outer springs arcing onto the upper brittle loft.
  () => ({
    blocks: [
      ...both([
        slab(3, 25, 3, 1), slab(6, 24, 9, 2), slab(19, 23, 8, 1), slab(20, 13, 4, 2),
        belt(19, 22, 8, 260),
        spring(3, 24, 3, 1, { x: 0.65, y: -1 }),
        box('bumper', 1, 12, 2, 4),
        hold(1, 19), hold(17, 18), hold(26, 7), hold(28, 19),
      ]),
      box('bumper', 28, 28, 4, 1),
      ...tough(mass(24, 13, 12, 2)),
    ],
    spawns: [on(8, 24), on(13, 24), on(46, 24), on(51, 24), on(21, 13), on(38, 13)],
    crates: over(10, 22, 37, 49),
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
