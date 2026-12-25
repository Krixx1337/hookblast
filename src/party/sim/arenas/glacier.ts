import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const WATER = 1030;
const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });
/** A jet around a line between columns, reaching up to a row. */
const jet = (col: number, top: number, tiles = 2) => ({ x: line(col), y: WATER, height: WATER - top * TILE, width: tiles * TILE });

/** Frost stays inside inner channels below floor level, paired with geysers for dramatic escapes. Outer sides stay clear. */
const VENTS: (() => Layout)[] = [
  // Twin Channels: three solid icebergs separated by two inner frost-and-geyser channels capped by tough ice bridges.
  () => ({
    blocks: [
      ...both([
        slab(4, 24, 10), slab(6, 15, 8),
        ...tough(mass(14, 24, 10, 2)),
        hold(2, 20), hold(4, 11), hold(19, 12),
      ]),
      slab(24, 24, 12), slab(25, 14, 10),
      hold(29, 7),
    ],
    frost: [frost(15, 28, 5, 2), frost(40, 28, 5, 2)],
    geysers: [jet(22, 8), jet(38, 8)],
    spawns: [on(8, 24), on(12, 24), on(27, 24), on(32, 24), on(47, 24), on(51, 24)],
    crates: over(9, 27, 32, 50),
  }),
  // Frozen Bowl: two raised outer ledges framing a sunken central frost basin with a central geyser escape and high brittle bridge.
  () => ({
    blocks: [
      ...both([
        slab(4, 19, 12), slab(15, 24, 8), slab(6, 11, 9),
        hold(2, 15), hold(3, 8), hold(19, 17), hold(20, 7),
      ]),
      ...tough(mass(22, 13, 16, 2)),
    ],
    frost: [frost(23, 28, 5, 2), frost(32, 28, 5, 2)],
    geysers: [jet(30, 6)],
    spawns: [on(8, 19), on(13, 19), on(19, 24), on(40, 24), on(46, 19), on(51, 19)],
    crates: over(10, 27, 32, 49),
  }),
];

/** Icebergs, frost pockets and steam vents: knock rivals into the chill or ride the jet out. */
export const glacier: Arena = {
  id: 'glacier',
  name: 'Frost Vent',
  event: 'dry',
  size: SIZE,
  water: WATER,
  tideAfter: 16,
  build: roll => pick(VENTS, roll),
};
