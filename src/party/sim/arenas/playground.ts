import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena } from './arena';
import { belt, box, gridOf, hanging, hold, hung, line, mass, on, slab, spring, standing, tough } from './grid';

const SIZE = { cols: 180, rows: 51 };
const { bamboo } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/**
 * Six places on one wide map, with open water between them. You start on the hill in the middle.
 * Out along the ground, back over the roofs, with a spring at either end to get up there. No roof is more than 17 rows
 * above the ground under it, or you wouldn't see it from there.
 */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  size: SIZE,
  water: 1590,
  build: () => ({
    blocks: [
      box('solid', -1, -20, 1, 71), box('solid', 180, -20, 1, 71),

      // Spring Works, from column 0. The spring by the wall lifts you to the belt, and the belt runs you into the next one, off to the Lagoon.
      // It leans a little, so that nobody left on it bounces there forever.
      spring(0, 44, 3, 1, { x: 0.1, y: -1 }), slab(0, 45, 3, 6), slab(3, 44, 23, 7),
      // Whoever comes down beside the belt goes up again.
      box('bumper', 5, 42, 2, 2),
      belt(8, 30, 12), slab(8, 31, 12, 2),
      spring(20, 30, 3, 1, { x: 0.8, y: -1 }), slab(20, 31, 3, 2),
      ...mass(13, 41, 5, 3), ...tough(mass(14, 39, 3, 2)),

      // Lagoon, from column 27. Rings over the gaps, foam up high.
      slab(29, 44, 10, 7), slab(45, 44, 8, 7), slab(59, 44, 10, 7),
      hold(41, 35), hold(55, 35),
      slab(33, 28, 6, 2), ...mass(43, 28, 10), slab(57, 28, 7, 2),

      // Picnic Hill, from column 70. Hook up to the deck, or break the cake and get wet.
      slab(72, 42, 8, 9), slab(80, 40, 7, 11), ...mass(87, 40, 4, 2), slab(91, 40, 9, 11),
      slab(82, 29, 12, 2), hold(73, 26),

      // Bell Temple, from column 101. Both stems have to go before the bell falls.
      slab(103, 40, 24, 11),
      slab(103, 30, 4, 2), slab(123, 30, 4, 2),
      slab(108, 23, 14, 2),
      ...bamboo(hanging(114, 25, 3), 1), ...bamboo(hanging(115, 25, 3), 1),
      ...hung(1, tough(mass(112, 28, 6, 3))),
      ...bamboo(standing(107, 37, 3)), ...bamboo(standing(122, 37, 3)),

      // Hot Quarry, from column 128. Take the geyser over the lot, or dig through the wall.
      slab(130, 44, 23, 7),
      slab(144, 34, 9, 2),
      ...mass(145, 36, 2, 8), ...tough(mass(147, 36, 2, 8)), ...mass(149, 36, 2, 8),

      // Ice Vault, from column 154. A closed room for lasers, and a spring back up to the roofs.
      slab(156, 44, 18, 7),
      slab(157, 28, 17, 2), slab(157, 30, 2, 9), slab(172, 30, 2, 9),
      ...mass(162, 39, 7, 2),
      spring(174, 44, 6, 1, { x: -0.1, y: -1 }), slab(174, 45, 6, 6),
    ],
    // Two on either side of the middle, for teams.
    spawns: [on(82, 40), on(85, 40), on(93, 40), on(96, 40)],
    returns: [
      on(9, 44), on(22, 44), on(31, 44), on(36, 44), on(49, 44), on(63, 44), on(75, 42), on(84, 40), on(95, 40),
      on(110, 40), on(119, 40), on(136, 44), on(152, 44), on(160, 44), on(170, 44),
    ],
    crates: [line(24), line(49), line(84), line(110), line(137), line(162)],
    frost: [frost(163, 30, 5, 2)],
    geysers: [{ x: line(131), y: 44 * TILE, height: 640, width: 64 }],
    // Swings between the geyser and the wall.
    weights: [{ pivot: { x: line(138), y: 27 * TILE }, length: 320, angle: 0.48, size: 64 }],
  }),
};
