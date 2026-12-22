import { TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { both, dig, hold, line, mass, on, over, pick } from './grid';

const WATER = 1008;
/** A jet around a line between columns, reaching up to a row. */
const jet = (col: number, top: number, tiles = 2) => ({ x: line(col), y: WATER, height: WATER - top * TILE, width: tiles * TILE });

const FIELDS: (() => Layout)[] = [
  // The volcano: a jet straight up the middle, and a tunnel that leads into it.
  () => ({
    blocks: [
      ...both([
        ...dig([
          ...mass(25, 13, 4, 3), ...mass(23, 16, 6, 3), ...mass(20, 19, 9, 3), ...mass(17, 22, 12, 4), ...mass(19, 26, 10, 2),
        ], 17, 23, 12, 2),
        ...mass(2, 24, 10, 2), ...mass(3, 26, 6, 2), ...mass(3, 15, 9, 2), ...mass(3, 17, 2, 3), ...mass(16, 10, 4), hold(8, 8), hold(22, 6),
      ]),
    ],
    spawns: [on(18, 22), on(41, 22), on(6, 24), on(53, 24), on(24, 16), on(35, 16)],
    crates: over(8, 21, 38, 51),
    geysers: [jet(30, 5), jet(14, 9), jet(46, 9)],
  }),
  // The caves: a cliff to either side with a passage right through, a needle between them.
  () => ({
    blocks: [
      ...both([
        ...mass(3, 11, 13, 2), ...mass(3, 13, 7, 2), ...mass(3, 15, 4, 3), ...mass(3, 22, 15, 3), ...mass(3, 25, 9, 3), ...mass(9, 7, 3, 4),
        hold(21, 9), hold(19, 16), hold(1, 16),
      ]),
      ...mass(25, 26, 10, 3), ...mass(28, 15, 4, 7), ...mass(26, 15, 8, 2),
    ],
    spawns: [on(8, 22), on(14, 22), on(45, 22), on(51, 22), on(29, 26)],
    crates: over(12, 29, 47),
    geysers: [jet(22, 7), jet(38, 7), jet(1, 12), jet(59, 12)],
  }),
  // The terraces: every step up is a jet or a scramble.
  () => ({
    blocks: [
      ...mass(3, 25, 15, 3), ...mass(3, 23, 4, 2), ...mass(22, 20, 14, 2), ...mass(26, 22, 6, 4),
      ...mass(42, 14, 13, 2), ...mass(45, 16, 7, 2), ...mass(47, 18, 3, 3), ...mass(41, 26, 12, 2),
      ...mass(8, 13, 10, 2), ...mass(8, 10, 2, 3), ...mass(27, 9, 7),
      hold(5, 18), hold(22, 9), hold(39, 7), hold(57, 21), hold(48, 7),
    ],
    spawns: [on(12, 25), on(25, 20), on(32, 20), on(46, 26), on(13, 13), on(50, 14)],
    crates: over(12, 25, 33, 47),
    geysers: [jet(20, 8), jet(39, 7), jet(57, 11), jet(8, 17), jet(1, 14)],
  }),
];

/** Rock and spray. A jet is a lift, a rescue or a trap, and goes straight through breakable floor. */
export const geyser: Arena = {
  id: 'geyser',
  name: 'Geyser Grounds',
  event: 'dry',
  water: WATER,
  tideAfter: 18,
  build: roll => pick(FIELDS, roll),
};
