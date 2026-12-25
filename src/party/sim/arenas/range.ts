import type { Arena } from './arena';
import { box, on, over } from './grid';

/**
 * A closed hall of long sightlines, each cut once by something big. Every stand can be seen from at
 * least two others, and the bare walls and roof are there to bounce beams off.
 */
export const range: Arena = {
  id: 'range',
  name: 'The Range',
  event: 'catch',
  size: { cols: 60, rows: 33.75 },
  build: () => ({
    blocks: [
      box('solid', 0, 31, 60, 3), box('solid', 0, 0, 60, 1), box('solid', 0, 1, 1, 30), box('solid', 59, 1, 1, 30),
      // A bunker splits the long floor, a wall on the bridge splits the top.
      box('solid', 27, 27, 6, 4),
      box('solid', 21, 16, 18, 2), box('solid', 29, 10, 2, 6),
      box('solid', 6, 23, 13, 2), box('solid', 41, 23, 13, 2),
      // Free-hanging walls keep the sides from watching the bridge.
      box('solid', 10, 8, 2, 10), box('solid', 48, 8, 2, 10),
    ],
    spawns: [on(3, 31), on(56, 31), on(25, 16), on(34, 16)],
    crates: over(14, 24, 35, 45),
  }),
};
