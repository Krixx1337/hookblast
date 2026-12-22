import type { Arena, Layout, Place } from './arena';
import { both, box, hold, mass, on, over, pick } from './grid';

const pin = (col: number, row: number, cols = 3, rows = 3): Place => box('bumper', col, row, cols, rows);
/** Tall bouncy walls with a way out above and below, and pads at the waterline as a second chance. */
const RAILS = both([pin(1, 11, 1, 14), pin(3, 30, 4, 1)]);

const TABLES: (() => Layout)[] = [
  // The classic: wedges down to the drain, three pins and a big arch over them.
  () => ({
    blocks: [
      ...RAILS, pin(28, 30, 4, 1),
      ...both([
        ...mass(7, 21, 6, 6), ...mass(13, 23, 6, 4), ...mass(19, 25, 6, 2),
        ...mass(18, 5, 12, 2), ...mass(17, 6, 3, 5), ...mass(8, 13, 6), ...mass(8, 9, 2, 4), hold(14, 6),
      ]),
      pin(28, 17, 4), pin(23, 11), pin(34, 11),
    ],
    spawns: [on(15, 23), on(21, 25), on(38, 25), on(44, 23), on(10, 21), on(49, 21)],
    crates: over(16, 22, 37, 43),
  }),
  // The mushroom: an island with a bouncy cap, and a drain on either side.
  () => ({
    blocks: [
      ...RAILS,
      ...mass(24, 24, 12, 4), ...mass(28, 15, 4, 5), pin(23, 13, 14, 2), pin(28, 5, 4),
      ...both([
        ...mass(6, 23, 11, 2), ...mass(6, 25, 7, 3), ...mass(9, 14, 9, 2), ...mass(16, 10, 2, 4), pin(8, 7), pin(18, 30, 4, 1),
        ...mass(21, 6, 4), hold(20, 18),
      ]),
    ],
    spawns: [on(26, 24), on(33, 24), on(14, 23), on(45, 23), on(12, 14), on(47, 14)],
    crates: over(13, 25, 34, 46),
  }),
  // The chute: ledges back and forth all the way down, with a pin at every turn.
  () => ({
    blocks: [
      ...RAILS, pin(28, 30, 4, 1),
      ...mass(6, 7, 17, 2), ...mass(30, 12, 23, 2), ...mass(7, 17, 24, 2), ...mass(31, 24, 21, 3), ...mass(8, 25, 11, 2),
      ...mass(6, 5, 2, 2), ...mass(51, 10, 2, 2), ...mass(7, 15, 2, 2), ...mass(50, 22, 2, 2), ...mass(24, 19, 2, 2),
      pin(26, 7), pin(35, 18), pin(22, 24), hold(41, 6), hold(56, 8), hold(39, 20), hold(4, 22),
    ],
    spawns: [on(36, 24), on(44, 24), on(13, 25), on(15, 17), on(25, 17), on(40, 12)],
    crates: over(14, 34, 40, 46),
  }),
];

/** A pinball table: bodies and grenades keep coming back at you. */
export const bumper: Arena = {
  id: 'bumper',
  name: 'Bumper Pool',
  event: 'dry',
  water: 1008,
  tideAfter: 16,
  build: roll => pick(TABLES, roll),
};
