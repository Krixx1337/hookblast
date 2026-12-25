import { LOW_GRAVITY } from '../tuning';
import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LAGOONS: (() => Layout)[] = [
  // Twin Domes: elevated outer launch decks stepping down to a brittle central basin, with twin low-gravity domes centered over the side chasms.
  () => ({
    blocks: [
      ...both([slab(4, 15, 9), slab(6, 22, 9), hold(2, 19), hold(18, 17)]),
      ...tough(mass(23, 26, 14, 2)),
      hold(29, 15),
    ],
    areas: [
      { x: line(17), y: line(17), radius: 210, change: LOW_GRAVITY },
      { x: line(43), y: line(17), radius: 210, change: LOW_GRAVITY },
    ],
    spawns: [on(8, 22), on(13, 22), on(46, 22), on(51, 22), on(8, 15), on(51, 15)],
    crates: over(10, 27, 32, 49),
  }),
  // Moon Core: one huge central low-gravity sphere holding a contested high brittle perch above lower solid side decks.
  () => ({
    blocks: [
      ...both([slab(4, 25, 16), slab(6, 16, 10), hold(2, 20), hold(22, 10)]),
      slab(26, 26, 8),
      ...tough(mass(23, 14, 14, 2)),
      hold(29, 6),
    ],
    areas: [
      { x: line(30), y: line(16), radius: 340, change: LOW_GRAVITY },
    ],
    spawns: [on(8, 25), on(15, 25), on(44, 25), on(51, 25), on(10, 16), on(49, 16)],
    crates: over(10, 29, 30, 49),
  }),
];

/** Low-gravity domes over open water: slingshot off the anchors and fight in slow motion. */
export const moonpool: Arena = {
  id: 'moonpool',
  name: 'Zero-G Lagoon',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(LAGOONS, roll),
};
