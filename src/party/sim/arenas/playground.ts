import { LOW_GRAVITY, TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena } from './arena';
import { belt, box, gridOf, hanging, hold, hung, line, mass, on, slab, spring, standing, tough } from './grid';

const SIZE = { cols: 180, rows: 51 };
const { bamboo, lane } = gridOf(SIZE);

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** Six interconnected toybox zones with an overhead Sky Ferry return loop. */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  size: SIZE,
  water: 1590,
  build: () => ({
    blocks: [
      box('solid', -1, -20, 1, 71), box('solid', 180, -20, 1, 71),

      // Overhead Return Loop: The Sky Ferry (unobstructed corridor at row 12).
      ...lane(12, 4, -85, { length: 10, gap: 8 }),

      // Zone 1 (cols 0–35): The Slingshot Gauntlet.
      spring(0, 44, 3, 1, { x: 0.75, y: -1 }), slab(0, 45, 3, 6), slab(3, 44, 7, 7),
      box('bumper', 0, 32, 2, 6),
      slab(16, 44, 5, 7), slab(27, 44, 5, 7),
      slab(4, 28, 8, 2), slab(24, 26, 8, 2),
      hold(13, 35), hold(23, 35), hold(34, 34), hold(15, 21), hold(21, 18), hold(30, 19),

      // Zone 2 (cols 36–69): The Velocity Track.
      slab(36, 44, 2, 7),
      belt(38, 44, 12, 320), slab(38, 45, 12, 6),
      spring(50, 44, 3, 1, { x: 0.65, y: -1 }), slab(50, 45, 3, 6),
      slab(53, 44, 17, 7),
      slab(56, 31, 1, 2), belt(57, 31, 10, -280), slab(57, 32, 10, 1), slab(67, 31, 1, 2),
      box('bumper', 60, 43, 3, 1), box('bumper', 66, 36, 2, 4),
      hold(46, 33), hold(62, 22),

      // Zone 3 (cols 70–103): The Sparring Hub & Bamboo Dojo.
      slab(70, 44, 25, 7), ...mass(95, 44, 6, 2), slab(101, 44, 3, 7),
      slab(74, 31, 14, 2), hold(71, 35), hold(91, 35),
      ...bamboo(standing(74, 39, 5)),
      slab(94, 21, 8, 2),
      ...bamboo(hanging(97, 23, 5), 1), ...bamboo(hanging(98, 23, 5), 1),
      ...hung(1, tough(mass(95, 28, 6, 2))),

      // Zone 4 (cols 104–133): The Demolition Yard & Pendulum Chasm.
      ...mass(104, 44, 16, 1), ...tough(mass(108, 45, 8, 1)),
      hold(104, 33), hold(120, 33),
      slab(120, 44, 14, 7),
      ...mass(124, 36, 1, 8), ...tough(mass(125, 36, 1, 8)), ...mass(126, 36, 1, 8), ...tough(mass(127, 36, 1, 8)),
      slab(131, 34, 2, 10),
      slab(122, 27, 10, 2), hold(132, 24),

      // Zone 5 (cols 134–155): The Ricochet Bunker.
      slab(134, 44, 22, 7), slab(136, 24, 18, 2),
      slab(142, 34, 6, 2), ...mass(144, 36, 2, 8),
      box('bumper', 136, 31, 2, 5), box('bumper', 152, 31, 2, 5), box('bumper', 143, 26, 4, 2),
      hold(145, 20),

      // Zone 6 (cols 156–179): The Moon Spire.
      slab(156, 44, 2, 7), slab(158, 45, 3, 6), spring(158, 44, 3, 1, { x: 0.25, y: -1 }), slab(161, 44, 19, 7),
      slab(168, 36, 8, 2), slab(158, 28, 7, 2),
      slab(169, 20, 4, 2), spring(173, 20, 3, 1, { x: -0.9, y: -0.6 }), slab(173, 21, 3, 1), slab(176, 20, 2, 2),
      box('bumper', 178, 36, 2, 6), box('bumper', 178, 24, 2, 6),
      hold(164, 33), hold(166, 23), hold(161, 16),
    ],
    spawns: [on(81, 44), on(86, 44), on(90, 44), on(93, 44)],
    returns: [
      on(6, 44), on(17, 44), on(29, 44), on(37, 44), on(55, 44), on(62, 31),
      on(75, 44), on(80, 31), on(86, 44), on(102, 44), on(122, 44),
      on(139, 44), on(150, 44), on(156, 44), on(164, 44), on(171, 20), on(173, 44),
    ],
    crates: [line(18), line(48), line(84), line(124), line(145), line(168)],
    frost: [frost(11, 40, 4, 2), frost(19, 31, 4, 2)],
    geysers: [{ x: line(54), y: 44 * TILE, height: 960, width: 64 }],
    areas: [{ x: line(168), y: 28 * TILE, radius: 360, change: LOW_GRAVITY }],
    weights: [{ pivot: { x: line(112), y: 21 * TILE }, length: 520, angle: 0.55, size: 64 }],
  }),
};
