import { random, type State } from '../state';
import { crumbleBlocks } from '../terrain';
import { TICK_RATE, TILE } from '../tuning';
import type { Arena, Layout, Place } from './arena';
import { gridOf, mass, on, over, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Foam and tough by turns, in runs of four. */
const mixed = (col: number, row: number, cols: number): Place[] =>
  mass(col, row, cols).map((place, i) => (i % 8 < 4 ? place : { ...place, tough: true }));

/** The row of each tier, the same in both layouts. */
const [TOP, MIDDLE, BOTTOM] = [13, 20, 27];

const STANDS: (() => Layout)[] = [
  // Cupcakes: three separate three-tier brittle stacks over water.
  () => ({
    blocks: [
      ...both([
        ...mass(7, TOP, 10),
        ...mixed(6, MIDDLE, 12),
        ...tough(mass(5, BOTTOM, 14)),
      ]),
      ...mass(24, TOP, 12),
      ...mixed(23, MIDDLE, 14),
      ...tough(mass(22, BOTTOM, 16)),
    ],
    spawns: [on(11, TOP), on(26, TOP), on(33, TOP), on(48, TOP)],
    crates: over(11, 26, 33, 48),
  }),
  // Wedding Tower: one stack in the center, every tier wider than the one above, with a small ledge on each side.
  () => ({
    blocks: [
      ...mixed(22, TOP, 16),
      ...tough(mass(16, MIDDLE, 28)),
      ...tough(mass(10, BOTTOM, 40)),
      ...both(tough(mass(4, MIDDLE, 7))),
    ],
    spawns: [on(25, TOP), on(34, TOP), on(19, MIDDLE), on(40, MIDDLE)],
    crates: over(9, 25, 34, 50),
  }),
];

/** When the top tier starts to fall apart, and how often another piece goes. */
const CRUMBLE = { after: 15 * TICK_RATE, every: 36 };

/** The top tier doesn't last: piece by piece it comes down, forcing the fight downward. */
function crumbleTop(round: State): void {
  const since = round.tick - round.startsAt - CRUMBLE.after;
  if (round.over || since < 0 || since % CRUMBLE.every) return;
  const left = round.blocks.filter(({ y, broken, crumbleAt }) => y === TOP * TILE && !broken && crumbleAt === undefined);
  if (!left.length) return;
  const { x } = left[Math.floor(random(round) * left.length)];
  crumbleBlocks(round, left.filter(block => Math.abs(block.x - x) <= TILE));
}

/** 100% brittle stacks suspended over water: swing between crumbling islands or blast down a three-tier tower. */
export const cupcakes: Arena = {
  id: 'cupcakes',
  name: 'Cupcake Stand',
  event: 'dry',
  alone: true,
  size: SIZE,
  water: 1030,
  tideAfter: 30,
  build: roll => pick(STANDS, roll),
  update: crumbleTop,
};
