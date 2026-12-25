import { random, type State } from '../state';
import { crumbleBlocks } from '../terrain';
import { TICK_RATE, TILE } from '../tuning';
import type { Arena, Layout, Place } from './arena';
import { gridOf, hold, mass, on, over, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Foam and tough by turns, in runs of four. */
const mixed = (col: number, row: number, cols: number): Place[] =>
  mass(col, row, cols).map((place, i) => (i % 8 < 4 ? place : { ...place, tough: true }));

/** Top brittle row of each layout, so `crumbleTop` only eats the highest tier. */
const TOP_ROWS = [5 * TILE, 13 * TILE];

const STANDS: (() => Layout)[] = [
  // Cupcakes: three separate three-tier brittle stacks over water, linked by anchors in the gaps and outer edges.
  () => ({
    blocks: [
      ...both([
        ...mass(7, 13, 10),
        ...mixed(6, 20, 12),
        ...tough(mass(5, 27, 14)),
        hold(3, 16), hold(3, 24),
        hold(20, 10), hold(20, 17), hold(20, 24),
      ]),
      ...mass(24, 13, 12),
      ...mixed(23, 20, 14),
      ...tough(mass(22, 27, 16)),
    ],
    spawns: [on(11, 13), on(26, 13), on(33, 13), on(48, 13)],
    crates: over(11, 26, 33, 48),
  }),
  // Wedding Tower: a tall, narrow five-tier spire in the center with side anchors and small brittle ledges.
  () => ({
    blocks: [
      ...mass(24, 5, 12),
      ...mass(21, 11, 18),
      ...mixed(18, 17, 24),
      ...tough(mass(15, 23, 30)),
      ...tough(mass(12, 29, 36)),
      ...both([
        ...mass(6, 17, 6),
        ...tough(mass(4, 25, 6)),
        hold(16, 8), hold(14, 14), hold(11, 21), hold(3, 19),
      ]),
    ],
    spawns: [on(26, 5), on(33, 5), on(22, 11), on(37, 11)],
    crates: over(9, 25, 34, 50),
  }),
];

/** When the top tier starts to fall apart, and how often another piece goes. */
const CRUMBLE = { after: 15 * TICK_RATE, every: 36 };

/** The top tier doesn't last: piece by piece it comes down, forcing the fight downward. */
function crumbleTop(round: State): void {
  const since = round.tick - round.startsAt - CRUMBLE.after;
  if (round.over || since < 0 || since % CRUMBLE.every) return;
  const left = round.blocks.filter(({ y, broken, crumbleAt }) => TOP_ROWS.includes(y) && !broken && crumbleAt === undefined);
  if (!left.length) return;
  const { x } = left[Math.floor(random(round) * left.length)];
  crumbleBlocks(round, left.filter(block => Math.abs(block.x - x) <= TILE));
}

/** 100% brittle stacks suspended over water: swing between crumbling islands or blast down a five-tier spire. */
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
