import { TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { belt, box, gridOf, line, on, over } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed waterless box: nobody can fall off, keeping chases fast and continuous. */
const SHELL = [
  box('solid', 0, 31, 60, 3),
  box('solid', 0, 0, 60, 1),
  box('solid', 0, 1, 1, 30),
  box('solid', 59, 1, 1, 30),
];

const FLOOR_Y = 31 * TILE;
/** Upward air elevator rising from the floor to `top` row. */
const lift = (col: number, top: number, tiles = 3) => ({ x: line(col), y: FLOOR_Y, height: FLOOR_Y - top * TILE, width: tiles * TILE });

const TRACKS: (() => Layout)[] = [
  // Conveyor Loop: opposing horizontal belt decks and outer-wall geyser elevators under a hookable roof.
  () => ({
    blocks: [
      ...SHELL,
      belt(10, 13, 40, 280),
      belt(10, 22, 40, -280),
    ],
    geysers: [lift(5, 9), lift(55, 9)],
    spawns: [on(14, 31), on(24, 31), on(35, 31), on(45, 31)],
    crates: over(16, 25, 34, 43),
  }),
  // Chase Circuit: pure solid figure-8 chase geometry with staggered 2-tile decks, 5-tile vertical gaps, and open side lanes.
  () => ({
    blocks: [
      ...SHELL,
      box('solid', 19, 17, 22, 2),
      ...both([
        box('solid', 7, 10, 16, 2),
        box('solid', 7, 24, 16, 2),
      ]),
    ],
    spawns: [on(10, 31), on(26, 31), on(33, 31), on(49, 31)],
    crates: over(11, 25, 34, 48),
  }),
];

/** High-tempo Bomb Tag box: a focused conveyor-and-geyser loop, or a pure solid figure-8 chase circuit. */
export const ratrace: Arena = {
  id: 'ratrace',
  name: 'Conveyor Box',
  event: 'fuse',
  size: SIZE,
  build: roll => pick(TRACKS, roll),
};
