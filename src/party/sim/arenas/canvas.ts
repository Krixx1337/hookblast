import type { Arena } from './arena';
import { box, gridOf, on, over } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both } = gridOf(SIZE);

/** A closed room, all of it permanent. Its corners are far apart by foot and close by hook. */
export const canvas: Arena = {
  id: 'canvas',
  name: 'The Canvas',
  event: 'paint',
  size: SIZE,
  build: () => ({
    blocks: [
      box('solid', 0, 31, 60, 3),
      // Thick, so the clock and the shares hang in front of it and not of the game.
      box('solid', 0, 0, 60, 3),
      box('solid', 0, 3, 1, 28),
      box('solid', 59, 3, 1, 28),
      // Two pillars split the room without closing it, one from above and one from the middle floor.
      box('solid', 29, 3, 2, 5),
      box('solid', 22, 18, 16, 2),
      box('solid', 29, 20, 2, 6),
      ...both([box('solid', 8, 24, 14, 2), box('solid', 1, 15, 9, 2), box('solid', 16, 10, 10, 2)]),
    ],
    spawns: [on(14, 24), on(45, 24), on(20, 31), on(39, 31)],
    crates: over(5, 13, 46, 54),
  }),
};
