import type { Arena, Layout } from './arena';
import { box, gridOf, hold, line, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** What weights hang from. Hooks hold, feet go through. */
const beam = (col: number, row: number, cols: number) => box('anchor', col, row, cols, 1);

const RIGS: (() => Layout)[] = [
  // The gantry: two great pendulums sweeping between a raised center deck and lower outer piers.
  () => ({
    blocks: [
      beam(13, 1, 13), beam(34, 1, 13),
      ...both([slab(3, 24, 10), ...mass(13, 24, 3, 2), slab(24, 21, 3), slab(3, 14, 8), hold(2, 19)]),
      ...mass(27, 21, 6, 2), slab(25, 11, 10),
    ],
    spawns: [on(6, 24), on(11, 24), on(48, 24), on(53, 24), on(25, 21), on(34, 21)],
    crates: over(8, 25, 34, 51),
    weights: [
      { pivot: { x: line(20), y: 48 }, length: 550, angle: 0.4, size: 96 },
      { pivot: { x: line(40), y: 48 }, length: 550, angle: 0.4, size: 96 },
    ],
  }),
  // The wrecking yard: one great ball swinging over a low deck, with hatched upper decks and open flanks.
  () => ({
    blocks: [
      beam(24, 1, 12),
      ...both([slab(2, 22, 12), ...mass(14, 22, 4, 2), slab(2, 13, 4), slab(10, 13, 5), slab(21, 27, 6), hold(19, 8), hold(22, 15), hold(1, 18)]),
      ...mass(27, 27, 6, 2),
    ],
    spawns: [on(6, 22), on(12, 22), on(47, 22), on(53, 22), on(24, 27), on(35, 27)],
    crates: over(8, 24, 35, 51),
    weights: [{ pivot: { x: line(30), y: 48 }, length: 640, angle: 0.5, size: 128 }],
  }),
];

/** Decks with chasms between. Ride the weights, or blast them into somebody. */
export const swing: Arena = {
  id: 'swing',
  name: 'Swing Set',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 16,
  build: roll => pick(RIGS, roll),
};
