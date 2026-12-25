import { LOW_GRAVITY, TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { box, gridOf, hold, line, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed pitch shell with recessed goals matching `FOOTBALL.goal` from the row 31 floor. */
const SHELL = [
  box('solid', 0, 31, 60, 3),
  box('solid', 0, 0, 60, 1),
  ...both([
    box('solid', 0, 1, 5, 18),
    box('solid', 0, 19, 1, 8),
    box('solid', 0, 27, 5, 4),
    // Corner bumpers above the crossbar and below the goal sill so the ball ricochets back into play.
    box('bumper', 5, 1, 3, 3),
    box('bumper', 5, 29, 3, 2),
  ]),
];

const STADIUMS: (() => Layout)[] = [
  // Low-G Midfield: corner bumpers, aerial anchors, and a central low-gravity bubble over midfield.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        box('solid', 13, 23, 9, 1),
        hold(11, 14), hold(23, 11),
      ]),
    ],
    spawns: [on(20, 31), on(11, 31), on(39, 31), on(48, 31)],
    crates: over(10, 20, 39, 49),
    areas: [{ x: line(30), y: 16 * TILE, radius: 220, change: LOW_GRAVITY }],
  }),
  // Spring Stadium: corner bumpers, inward floor launch pads, elevated crossbar ledges, and four anchors.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        spring(12, 30, 3, 1, { x: 0.35, y: -1 }),
        box('solid', 9, 19, 9, 1),
        hold(13, 11), hold(24, 15),
      ]),
    ],
    spawns: [on(21, 31), on(9, 31), on(38, 31), on(50, 31)],
    crates: over(10, 21, 38, 49),
  }),
];

/** Enclosed bumper stadium with recessed goals: ricochet shots off corner pads, low-G midfield, or spring launches. */
export const pinpitch: Arena = {
  id: 'pinpitch',
  name: 'Bumper Stadium',
  event: 'football',
  size: SIZE,
  build: roll => pick(STADIUMS, roll),
};
