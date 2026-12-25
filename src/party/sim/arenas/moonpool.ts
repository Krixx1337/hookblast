import { LOW_GRAVITY } from '../tuning';
import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LAGOONS: (() => Layout)[] = [
  // Twin Domes: two side islands and a tough center bridge, flanked by twin low-gravity domes for slow-motion hook dogfights.
  () => ({
    blocks: [
      ...both([slab(5, 24, 14), slab(7, 15, 9), hold(3, 20), hold(4, 11), hold(20, 17), hold(21, 9)]),
      ...tough(mass(23, 24, 14, 2)),
      hold(29, 13),
    ],
    areas: [
      { x: line(21), y: line(17), radius: 260, change: LOW_GRAVITY },
      { x: line(39), y: line(17), radius: 260, change: LOW_GRAVITY },
    ],
    spawns: [on(9, 24), on(15, 24), on(44, 24), on(50, 24), on(11, 15), on(48, 15)],
    crates: over(11, 27, 32, 48),
  }),
  // Moon Core: one huge central low-gravity sphere holding a contested high brittle perch above lower solid side decks.
  () => ({
    blocks: [
      ...both([slab(4, 25, 16), slab(6, 16, 10), hold(2, 21), hold(3, 12), hold(21, 19), hold(22, 9)]),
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
