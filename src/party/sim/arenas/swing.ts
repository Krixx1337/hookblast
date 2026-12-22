import type { Arena, Layout } from './arena';
import { both, box, hold, line, mass, on, over, pick } from './grid';

/** What weights hang from. Hooks hold, feet go through. */
const beam = (col: number, row: number, cols: number) => box('anchor', col, row, cols, 1);

const RIGS: (() => Layout)[] = [
  // The gantry: two great pendulums between three towers.
  () => ({
    blocks: [
      beam(12, 1, 13), beam(35, 1, 13),
      ...both([
        ...mass(3, 23, 9, 2), ...mass(4, 25, 4, 6), ...mass(3, 12, 7, 2), ...mass(3, 14, 2, 4), ...mass(24, 25, 6, 2), ...mass(27, 27, 3, 4),
        ...mass(26, 11, 4), ...mass(28, 12, 2, 4),
      ]),
    ],
    spawns: [on(9, 23), on(25, 25), on(34, 25), on(50, 23), on(27, 25), on(32, 25)],
    crates: over(7, 26, 33, 52),
    weights: [
      { pivot: { x: line(18.5), y: 48 }, length: 570, angle: 0.45, size: 96 },
      { pivot: { x: line(41.5), y: 48 }, length: 570, angle: 0.45, size: 96 },
    ],
  }),
  // The wrecking yard: a ball swinging between two gutted buildings.
  () => ({
    blocks: [
      beam(24, 1, 12),
      ...both([
        ...mass(4, 24, 12, 2), ...mass(4, 26, 9, 5), ...mass(4, 17, 11), ...mass(4, 10, 9), ...mass(4, 10, 2, 11), ...mass(12, 18, 2, 2),
        ...mass(10, 6, 2, 4), hold(19, 8), hold(22, 15),
      ]),
      ...mass(26, 28, 8, 2),
    ],
    spawns: [on(9, 24), on(14, 24), on(45, 24), on(50, 24), on(28, 28), on(31, 28)],
    crates: over(14, 29, 45),
    weights: [{ pivot: { x: line(30), y: 48 }, length: 640, angle: 0.55, size: 128 }],
  }),
  // The monkey bars: a row of small ones over pillars of every height.
  () => ({
    blocks: [
      beam(11, 3, 8), beam(26, 1, 8), beam(41, 3, 8),
      ...mass(3, 20, 8, 2), ...mass(5, 22, 4, 9), ...mass(18, 25, 8, 2), ...mass(20, 27, 4, 4), ...mass(33, 23, 8, 2), ...mass(35, 25, 4, 6),
      ...mass(49, 19, 8, 2), ...mass(51, 21, 4, 10), ...mass(26, 15, 8, 2), ...mass(3, 10, 5), ...mass(52, 9, 5),
      hold(21, 9), hold(38, 9),
    ],
    spawns: [on(20, 25), on(24, 25), on(35, 23), on(39, 23), on(9, 20), on(50, 19)],
    crates: over(7, 21, 30, 37, 52),
    weights: [
      { pivot: { x: line(15), y: 112 }, length: 400, angle: 0.55, size: 64 },
      { pivot: { x: line(30), y: 48 }, length: 270, angle: 0.8, size: 64 },
      { pivot: { x: line(45), y: 112 }, length: 400, angle: -0.55, size: 64 },
    ],
  }),
];

/** Towers with chasms between. Ride the weights, or blast them into somebody. */
export const swing: Arena = {
  id: 'swing',
  name: 'Swing Set',
  event: 'dry',
  water: 1008,
  tideAfter: 18,
  build: roll => pick(RIGS, roll),
};
