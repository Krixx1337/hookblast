import { LOW_GRAVITY, TILE } from '../tuning';
import type { Arena } from './arena';
import { box, hold, line, mass, on, slab } from './grid';

/** Three screens to fly around in, one thing at a time and lots of air in between. */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  size: { width: 180 * TILE, height: 51 * TILE },
  water: 1590,
  build: () => ({
    blocks: [
      box('solid', -1, -20, 1, 71), box('solid', 180, -20, 1, 71),
      // Swings, over open water.
      slab(0, 44, 9, 7), slab(18, 44, 5, 7), slab(31, 44, 5, 7), slab(2, 31, 10, 1), slab(34, 29, 10, 1),
      hold(13, 34), hold(27, 34), hold(39, 35), hold(17, 25), hold(23, 21), hold(29, 23),
      // A long run, with a jet to start or end it.
      slab(44, 44, 68, 7), slab(58, 33, 14, 1), hold(52, 32), hold(77, 30),
      // The middle stays empty: this is where everybody starts and tries things out.
      hold(94, 30),
      // Things to break, under a weight.
      ...mass(112, 44, 20), ...mass(116, 45, 12), slab(132, 44, 48, 7), ...mass(136, 37, 3, 7), ...mass(144, 33, 3, 11),
      hold(108, 30), hold(130, 31),
      // Up into the bubble.
      slab(163, 34, 10, 1), slab(150, 23, 14, 1), box('bumper', 174, 43, 4, 1), hold(154, 32), hold(168, 25),
    ],
    spawns: [on(88, 44), on(98, 44), on(78, 44), on(106, 44)],
    returns: [on(4, 44), on(20, 44), on(33, 44), on(47, 44), on(66, 44), on(88, 44), on(109, 44), on(134, 44), on(152, 44), on(171, 44)],
    crates: [line(60), line(92), line(150)],
    geysers: [{ x: line(50), y: 44 * TILE, height: 1000, width: 64 }],
    areas: [{ x: line(157), y: 32 * TILE, radius: 210, change: LOW_GRAVITY }],
    weights: [{ pivot: { x: line(122), y: 22 * TILE }, length: 540, angle: 0.5, size: 64 }],
  }),
};
