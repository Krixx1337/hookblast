import type { Arena, Layout } from './arena';
import { both, box, hold, mass, on, over, pick, slab } from './grid';

/** Canopy and walls all round, so every throw has something to bank off. Only the water is open. */
const SHELL = [box('solid', 0, 0, 60, 1), ...both([box('solid', 0, 1, 2, 33)])];

const GROVES: (() => Layout)[] = [
  // The thicket: three floors below, two above and a bough over the middle, with a trunk down from it.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        slab(2, 27, 14), box('bumper', 2, 25, 2, 2), ...mass(12, 23, 1, 4),
        slab(8, 19, 11), ...mass(17, 15, 1, 4), box('bumper', 2, 9, 2, 2), hold(16, 8), slab(20, 27, 10),
      ]),
      box('solid', 29, 23, 2, 4),
      slab(24, 13, 12), box('solid', 29, 15, 2, 5),
    ],
    spawns: [on(7, 27), on(52, 27), on(11, 19), on(48, 19)],
    crates: over(9, 24, 35, 50),
  }),
  // The clearing: one long floor between two tall trunks, a ledge on either wall and a hut in the middle.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        box('solid', 18, 21, 2, 6), slab(2, 16, 9), box('bumper', 2, 14, 2, 2), ...mass(25, 13, 1, 4), hold(16, 9),
      ]),
      slab(7, 27, 46), slab(23, 17, 14),
    ],
    spawns: [on(12, 27), on(47, 27), on(7, 16), on(52, 16)],
    crates: over(12, 26, 33, 47),
  }),
];

/** Made for boomerangs: walls to bank off, trunks to curve around, foam to cut through, and floor to lose one on. */
export const grove: Arena = {
  id: 'grove',
  name: 'Bamboo Grove',
  event: 'dry',
  alone: true,
  water: 1040,
  tideAfter: 40,
  build: roll => pick(GROVES, roll),
};
