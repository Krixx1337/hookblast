import { random, type State } from '../state';
import { crumbleBlocks } from '../terrain';
import { TICK_RATE, TILE } from '../tuning';
import type { Arena, Layout, Place } from './arena';
import { gridOf, mass, on, over, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** The row of each floor. Six free tiles between two of them: room to jump, and a double jump back up. */
const [TOP, MIDDLE, BOTTOM] = [13, 20, 27];

/** Foam and tough by turns, in runs of five. */
const mixed = (col: number, row: number, cols: number): Place[] =>
  mass(col, row, cols).map((place, i) => (i % 10 < 5 ? place : { ...place, tough: true }));

const CAKES: (() => Layout)[] = [
  // The whole cake: three floors without a gap. The only way down is a hole somebody made.
  () => ({
    blocks: [
      ...both(mixed(6, TOP, 24)), ...tough(mass(5, MIDDLE, 50)), ...tough(mass(4, BOTTOM, 52)),
    ],
    spawns: [on(12, TOP), on(23, TOP), on(36, TOP), on(47, TOP)],
    crates: over(12, 23, 36, 47),
  }),
  // The cut cake: a slice is missing from all but the last floor, never twice in the same place running: stairs from the start.
  () => ({
    blocks: [
      ...mixed(5, TOP, 33), ...mixed(43, TOP, 12),
      ...tough([...mass(4, MIDDLE, 12), ...mass(21, MIDDLE, 35)]),
      ...tough(mass(4, BOTTOM, 52)),
    ],
    spawns: [on(10, TOP), on(21, TOP), on(32, TOP), on(49, TOP)],
    crates: over(10, 22, 33, 49),
  }),
];

/** When the top floor starts to fall apart, and how often another piece goes. */
const CRUMBLE = { after: 15 * TICK_RATE, every: 36 };

/** The top floor doesn't last: piece by piece it comes down, so nobody sits the round out up there. */
function crumbleTop(round: State): void {
  const since = round.tick - round.startsAt - CRUMBLE.after;
  if (round.over || since < 0 || since % CRUMBLE.every) return;
  const left = round.blocks.filter(({ y, broken, crumbleAt }) => y === TOP * TILE && !broken && crumbleAt === undefined);
  if (!left.length) return;
  const { x } = left[Math.floor(random(round) * left.length)];
  crumbleBlocks(round, left.filter(block => Math.abs(block.x - x) <= TILE));
}

/** Three floors on top of each other. Everyone starts on the top one, and holes lead down. */
export const cake: Arena = {
  id: 'cake',
  name: 'Layer Cake',
  event: 'dry',
  alone: true,
  size: SIZE,
  water: 1040,
  tideAfter: 30,
  build: roll => pick(CAKES, roll),
  update: crumbleTop,
};
