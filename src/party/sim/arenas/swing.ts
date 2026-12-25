import type { Arena, Layout } from './arena';
import { box, gridOf, hold, line, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** What weights hang from. Hooks hold, feet go through. */
const beam = (col: number, row: number, cols: number) => box('anchor', col, row, cols, 1);

const RIGS: (() => Layout)[] = [
  // The gantry: two great pendulums between three decks.
  () => ({
    blocks: [
      beam(12, 1, 13), beam(35, 1, 13),
      ...both([slab(0, 23, 12), ...mass(12, 23, 4, 2), slab(22, 25, 5), slab(0, 13, 12), slab(0, 15, 2, 8)]),
      ...mass(27, 25, 6, 2), slab(25, 13, 10),
    ],
    spawns: [on(7, 23), on(25, 25), on(34, 25), on(52, 23), on(29, 13)],
    crates: over(7, 25, 34, 52),
    weights: [
      { pivot: { x: line(18.5), y: 48 }, length: 470, angle: 0.4, size: 96 },
      { pivot: { x: line(41.5), y: 48 }, length: 470, angle: 0.4, size: 96 },
    ],
  }),
  // The wrecking yard: one great ball swinging over a low deck.
  () => ({
    blocks: [
      beam(24, 1, 12),
      ...both([slab(0, 22, 14), ...mass(14, 22, 4, 2), slab(0, 13, 15), slab(0, 15, 2, 7), slab(21, 27, 6), hold(19, 8), hold(22, 15)]),
      ...mass(27, 27, 6, 2),
    ],
    spawns: [on(7, 22), on(12, 22), on(47, 22), on(52, 22), on(24, 27), on(35, 27)],
    crates: over(9, 24, 35, 50),
    weights: [{ pivot: { x: line(30), y: 48 }, length: 640, angle: 0.5, size: 128 }],
  }),
];

/** Decks with chasms between, walled at the sides. Ride the weights, or blast them into somebody. */
export const swing: Arena = {
  id: 'swing',
  name: 'Swing Set',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 21,
  build: roll => pick(RIGS, roll),
};
