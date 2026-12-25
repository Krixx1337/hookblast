import type { Arena } from './arena';
import { box, gridOf, hold, on, over } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both } = gridOf(SIZE);

/** One big room with a net in either side wall, four tiles up. Nothing breaks, nobody can fall out. */
export const pitch: Arena = {
  id: 'pitch',
  name: 'The Pitch',
  event: 'football',
  size: SIZE,
  build: () => ({
    blocks: [
      box('solid', 0, 31, 60, 3), box('solid', 0, 0, 60, 1),
      ...both([
        // Above the crossbar, behind the net, and the wall below it. FOOTBALL.goal has the same numbers, from the floor.
        box('solid', 0, 1, 5, 18), box('solid', 0, 19, 1, 8), box('solid', 0, 27, 5, 4),
        box('solid', 14, 23, 11, 1),
        hold(10, 15), hold(24, 13),
      ]),
    ],
    // By seat: one up front and one at the back on either side.
    spawns: [on(20, 31), on(10, 31), on(39, 31), on(49, 31)],
    crates: over(8, 19, 40, 51),
  }),
};
