import type { Arena } from './arena';
import { box, gridOf, on, over } from './grid';

const SIZE = { cols: 60, rows: 21.75 };
const { both } = gridOf(SIZE);

/** One big room with a net in either side wall, four tiles up. Nothing breaks, nobody can fall out. The roof is low enough to hook, so there are no rings. */
export const pitch: Arena = {
  id: 'pitch',
  name: 'The Pitch',
  event: 'football',
  size: SIZE,
  build: () => ({
    blocks: [
      box('solid', 0, 19, 60, 3), box('solid', 0, 0, 60, 1),
      ...both([
        // Above the crossbar, behind the net, and the wall below it. FOOTBALL.goal has the same numbers, from the floor.
        box('solid', 0, 1, 5, 6), box('solid', 0, 7, 1, 8), box('solid', 0, 15, 5, 4),
        box('solid', 14, 11, 11, 1),
      ]),
    ],
    // By seat: one up front and one at the back on either side.
    spawns: [on(20, 19), on(10, 19), on(39, 19), on(49, 19)],
    crates: over(8, 19, 40, 51),
  }),
};
