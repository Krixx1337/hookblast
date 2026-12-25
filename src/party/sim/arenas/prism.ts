import type { Arena, Layout } from './arena';
import { box, gridOf, hold, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed solid hall: bare walls, roof and floor built for crisp laser ricochets. */
const SHELL = [
  box('solid', 0, 31, 60, 3),
  box('solid', 0, 0, 60, 1),
  box('solid', 0, 1, 1, 30),
  box('solid', 59, 1, 1, 30),
];

const HALLS: (() => Layout)[] = [
  // Vault: staggered symmetric cover blocks for bank-shot corridors, mid-wall bumpers, and 4 anchors to swing through sightlines.
  () => ({
    blocks: [
      ...SHELL,
      box('solid', 26, 26, 8, 5),
      box('solid', 21, 16, 18, 2),
      box('solid', 29, 1, 2, 8),
      ...both([
        box('solid', 8, 24, 12, 2),
        box('solid', 12, 7, 2, 11),
        box('bumper', 1, 17, 2, 4),
        hold(7, 16),
        hold(17, 11),
      ]),
    ],
    spawns: [on(4, 31), on(55, 31), on(24, 16), on(35, 16)],
    crates: over(13, 25, 34, 46),
  }),
  // Crossroads: central open diamond framed by 4 corner bunker alcoves, 2 upward springs, and 4 high anchors for vertical flanking.
  () => ({
    blocks: [
      ...SHELL,
      box('solid', 25, 9, 10, 2),
      box('solid', 25, 23, 10, 2),
      ...both([
        box('solid', 1, 22, 13, 2),
        box('solid', 12, 24, 2, 3),
        box('solid', 1, 11, 13, 2),
        box('solid', 12, 8, 2, 3),
        box('solid', 18, 16, 4, 2),
        spring(16, 30, 2, 1, { x: 0, y: -1 }),
        hold(16, 6),
        hold(23, 5),
      ]),
    ],
    spawns: [on(6, 31), on(53, 31), on(6, 11), on(53, 11)],
    crates: over(19, 27, 32, 40),
  }),
];

/** Closed mirror hall for laser ricochets and high-speed hook chases across clean sightlines. */
export const prism: Arena = {
  id: 'prism',
  name: 'Hall of Mirrors',
  event: 'catch',
  size: SIZE,
  build: roll => pick(HALLS, roll),
};
