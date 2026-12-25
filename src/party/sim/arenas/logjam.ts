import type { Arena, Layout } from './arena';
import { gridOf, hanging, hold, hung, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { bamboo, both, lane, pick } = gridOf(SIZE);

/** The current picks up as the round goes on, never in jumps. */
const RUSH = { rush: { gain: 2, most: 50 } };

const JAMS: (() => Layout)[] = [
  // Timber Dam: fast drifting river below, permanent dam above with two symmetric log loads ready to drop onto the rafts.
  () => ({
    blocks: [
      ...lane(26, 8, 80, RUSH),
      slab(16, 12, 28),
      ...both([
        slab(3, 21, 10), slab(3, 12, 9),
        hold(2, 17), hold(14, 7), hold(24, 6),
        ...hung(1, tough(mass(19, 18, 6, 2))),
        ...bamboo(tough(hanging(21, 14, 4)), 1),
      ]),
    ],
    spawns: [on(7, 21), on(52, 21), on(20, 12), on(39, 12), on(7, 12), on(52, 12)],
    crates: over(7, 23, 36, 52),
  }),
  // Split Mill: two solid side banks flanking a drifting raft channel, with a suspended center log trap and overhead rigging.
  () => ({
    blocks: [
      ...lane(26, 6, -75, RUSH),
      slab(22, 6, 16),
      ...both([
        slab(3, 20, 14), slab(5, 11, 12),
        hold(2, 16), hold(19, 15), hold(19, 6), hold(21, 18),
      ]),
      hold(29, 2),
      ...hung(1, tough(mass(26, 14, 8, 2))),
      ...bamboo(hanging(29, 8, 6), 1),
      ...bamboo(hanging(30, 8, 6), 1),
    ],
    spawns: [on(7, 20), on(13, 20), on(46, 20), on(52, 20), on(10, 11), on(49, 11)],
    crates: over(10, 26, 33, 49),
  }),
];

/** Drifting rafts below and rigged timber overhead: slice a stem to drop logs onto the current. */
export const logjam: Arena = {
  id: 'logjam',
  name: 'Log Jam',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(JAMS, roll),
};
