import { TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { belt, box, gridOf, hold, line, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed waterless box: nobody can fall off, and belts, jets and bumpers keep chases moving. */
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
  // Conveyor Loop: opposing horizontal belt decks, outer-wall geyser elevators, corner bumpers, and 4 central anchors.
  () => ({
    blocks: [
      ...SHELL,
      belt(10, 13, 40, 280),
      belt(10, 22, 40, -280),
      ...both([
        box('bumper', 1, 28, 2, 3),
        box('bumper', 1, 1, 2, 3),
        hold(20, 7),
        hold(24, 17),
      ]),
    ],
    geysers: [lift(5, 9), lift(55, 9)],
    spawns: [on(14, 31), on(24, 31), on(35, 31), on(45, 31)],
    crates: over(16, 25, 34, 43),
  }),
  // Spring Circuit: central outward-pushing belt bridge, 2 outward-angled floor springs, upper side walkways, corner bumpers, and 4 anchors.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        belt(20, 21, 10, -280),
        box('solid', 5, 13, 12, 1),
        spring(18, 30, 2, 1, { x: -0.45, y: -1 }),
        box('bumper', 1, 28, 3, 3),
        box('bumper', 1, 1, 2, 3),
        hold(22, 8),
        hold(11, 23),
      ]),
    ],
    spawns: [on(10, 31), on(26, 31), on(33, 31), on(49, 31)],
    crates: over(11, 25, 34, 48),
  }),
];

/** High-tempo Bomb Tag box with conveyor loops, spring circuits, and zero camping spots. */
export const ratrace: Arena = {
  id: 'ratrace',
  name: 'Conveyor Box',
  event: 'fuse',
  size: SIZE,
  build: roll => pick(TRACKS, roll),
};
