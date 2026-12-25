import { LOW_GRAVITY, TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { box, gridOf, hold, line, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed room matching `canvas.ts`: thick top bar for HUD clearance, solid floor and walls. */
const ROOM = [
  box('solid', 0, 31, 60, 3),
  box('solid', 0, 0, 60, 3),
  box('solid', 0, 3, 1, 28),
  box('solid', 59, 3, 1, 28),
];

const GALLERIES: (() => Layout)[] = [
  // Atrium: two lower corner bumpers, three paintable lanes, a central '+' sculpture in low gravity, and four upper anchors.
  () => ({
    blocks: [
      ...ROOM,
      ...both([
        box('bumper', 1, 28, 3, 3),
        box('solid', 17, 7, 2, 9),
        box('solid', 17, 20, 2, 7),
        box('solid', 5, 13, 8, 2),
        box('solid', 6, 23, 8, 2),
        hold(11, 7), hold(23, 8),
      ]),
      box('solid', 24, 15, 12, 2),
      box('solid', 29, 10, 2, 5),
      box('solid', 29, 17, 2, 6),
    ],
    spawns: [on(9, 23), on(50, 23), on(23, 31), on(36, 31)],
    crates: over(9, 25, 34, 50),
    areas: [{ x: line(30), y: 16 * TILE, radius: 220, change: LOW_GRAVITY }],
  }),
  // Spring Gallery: open vertical launch shafts, tall paintable columns, stepped balconies, and four anchors.
  () => ({
    blocks: [
      ...ROOM,
      ...both([
        box('solid', 1, 24, 9, 2),
        box('solid', 1, 11, 9, 2),
        box('solid', 17, 13, 2, 13),
        box('solid', 19, 18, 6, 2),
        spring(12, 30, 3, 1, { x: 0, y: -1 }),
        hold(18, 7), hold(24, 24),
      ]),
      box('solid', 23, 10, 14, 2),
      box('solid', 28, 23, 4, 8),
    ],
    spawns: [on(5, 24), on(54, 24), on(22, 31), on(37, 31)],
    crates: over(5, 21, 38, 54),
  }),
];

/** Enclosed paint studio packed with paintable faces: an atrium with a low-G centerpiece or a spring-fed gallery. */
export const gallery: Arena = {
  id: 'gallery',
  name: 'The Studio',
  event: 'paint',
  size: SIZE,
  build: roll => pick(GALLERIES, roll),
};
