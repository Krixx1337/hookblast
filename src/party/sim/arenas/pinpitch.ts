import type { Arena, Layout } from './arena';
import { box, gridOf, on, over } from './grid';

const SIZE = { cols: 60, rows: 21.75 };
const { both, pick } = gridOf(SIZE);

/** Enclosed pitch shell with recessed goals matching `FOOTBALL.goal` from the row 19 floor. The roof is low enough to hook, so there are no rings. */
const SHELL = [
  box('solid', 0, 19, 60, 3),
  box('solid', 0, 0, 60, 1),
  ...both([
    box('solid', 0, 1, 5, 6),
    box('solid', 0, 7, 1, 8),
    box('solid', 0, 15, 5, 4),
  ]),
];

const STADIUMS: (() => Layout)[] = [
  // Overpass Pitch: central elevated midfield deck.
  () => ({
    blocks: [
      ...SHELL,
      box('solid', 23, 10, 14, 1),
    ],
    spawns: [on(22, 19), on(9, 19), on(37, 19), on(50, 19)],
    crates: over(9, 22, 37, 50),
  }),
  // Open Stadium: nothing but the goals. Anything in front of a mouth stops shots.
  () => ({
    blocks: SHELL,
    spawns: [on(23, 19), on(10, 19), on(36, 19), on(49, 19)],
    crates: over(10, 23, 36, 49),
  }),
];

/** Enclosed stadium with recessed goals: elevated midfield overpass, or a clear floor. */
export const pinpitch: Arena = {
  id: 'pinpitch',
  name: 'Bumper Stadium',
  event: 'football',
  size: SIZE,
  build: roll => pick(STADIUMS, roll),
};
