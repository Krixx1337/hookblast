import { BELT } from '../tuning';
import type { Arena, Layout } from './arena';
import { belt, box, gridOf, hold, on, over, spring } from './grid';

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
    // Upper corner bumpers above the crossbar so high shots ricochet back into play without staggering goalkeepers.
    box('bumper', 5, 1, 3, 3),
  ]),
];

const STADIUMS: (() => Layout)[] = [
  // Conveyor Pitch: central elevated split-lane deck, inward floor belts feeding fast breaks, and four aerial anchors.
  () => ({
    blocks: [
      ...SHELL,
      box('solid', 23, 22, 14, 1),
      ...both([
        belt(13, 30, 6, BELT.speed),
        hold(13, 15), hold(24, 12),
      ]),
    ],
    spawns: [on(22, 31), on(9, 31), on(37, 31), on(50, 31)],
    crates: over(9, 22, 37, 50),
  }),
  // Spring Stadium: upper corner bumpers, inward floor launch pads with open airspace overhead, side crossbar ledges, and four anchors.
  () => ({
    blocks: [
      ...SHELL,
      ...both([
        spring(16, 30, 3, 1, { x: 0.35, y: -1 }),
        box('solid', 8, 21, 6, 1),
        hold(11, 13), hold(24, 15),
      ]),
    ],
    spawns: [on(23, 31), on(10, 31), on(36, 31), on(49, 31)],
    crates: over(10, 23, 36, 49),
  }),
];

/** Enclosed bumper stadium with recessed goals: central split-lane conveyors, or open-air spring launches. */
export const pinpitch: Arena = {
  id: 'pinpitch',
  name: 'Bumper Stadium',
  event: 'football',
  size: SIZE,
  build: roll => pick(STADIUMS, roll),
};
