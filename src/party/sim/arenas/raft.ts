import type { Arena, Layout } from './arena';
import { both, dig, hold, mass, on, over, pick } from './grid';

const HULLS: (() => Layout)[] = [
  // The galleon: a deep hull with a cargo hold, a castle at each end and a mast to climb.
  () => ({
    blocks: [
      ...dig(
        [...mass(9, 24, 42), ...mass(10, 25, 40), ...mass(12, 26, 36), ...mass(15, 27, 30), ...mass(19, 28, 22)],
        22, 25, 16, 2,
      ).filter(({ x, y }) => y !== 24 * 32 || x < 28 * 32 || x >= 32 * 32),
      // Castles: a roof on legs, with the deck running through underneath.
      ...mass(7, 19, 9, 2), ...mass(8, 21, 2, 3), ...mass(45, 20, 7, 2), ...mass(49, 22, 2, 2),
      ...mass(29, 5, 2, 14), ...mass(22, 8, 16), ...mass(19, 14, 22),
      ...mass(2, 28, 4), ...mass(54, 28, 4),
      hold(4, 20), hold(13, 10), hold(46, 10), hold(55, 20),
    ],
    spawns: [on(18, 24), on(24, 24), on(35, 24), on(42, 24), on(21, 14), on(38, 14)],
    crates: over(12, 25, 34, 47),
  }),
  // The wreck: a hull snapped in two, its ends in the air and the mast lying across the gap.
  () => ({
    blocks: [
      ...both([
        ...mass(4, 17, 6, 3), ...mass(6, 20, 7, 3), ...mass(9, 23, 8, 3), ...mass(13, 25, 9, 3),
        ...mass(8, 9, 8), ...mass(11, 10, 2, 3), ...mass(2, 28, 4), hold(20, 11), hold(2, 12),
      ]),
      ...mass(21, 18, 18), ...mass(21, 17, 2), ...mass(37, 17, 2), ...mass(28, 12, 4, 6), ...mass(27, 28, 6, 2), hold(29, 6), hold(30, 6),
    ],
    spawns: [on(15, 23), on(19, 25), on(40, 25), on(44, 23), on(25, 18), on(34, 18)],
    crates: over(17, 25, 34, 42),
  }),
  // The barge: containers stacked at one end, a crane reaching over to the other.
  () => ({
    blocks: [
      ...mass(6, 25, 30, 2), ...mass(9, 27, 24), ...mass(7, 21, 6, 4), ...mass(8, 17, 5, 4), ...mass(15, 22, 5, 3),
      ...mass(41, 26, 13, 2), ...mass(43, 28, 9),
      ...dig(mass(30, 8, 4, 17), 30, 20, 4, 5), ...mass(21, 8, 28, 2), ...mass(44, 15, 10, 2), ...mass(48, 17, 2, 3),
      hold(17, 14), hold(24, 14), hold(39, 15), hold(57, 18), hold(3, 14),
    ],
    spawns: [on(22, 25), on(27, 25), on(33, 25), on(43, 26), on(17, 22), on(50, 26)],
    crates: over(17, 24, 45, 50),
  }),
];

/** Ships: one broad deck to fight on, a deep hull to dig into and rigging overhead. */
export const raft: Arena = {
  id: 'raft',
  name: 'The Raft',
  event: 'dry',
  water: 1008,
  tideAfter: 18,
  build: roll => pick(HULLS, roll),
};
