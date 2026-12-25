import { TILE } from '../tuning';
import type { Frost } from '../types';
import type { Arena } from './arena';
import { on, over, slab } from './grid';

const SIZE = { cols: 72, rows: 38 };

const frost = (col: number, row: number, cols: number, rows: number): Omit<Frost, 'id'> =>
  ({ x: col * TILE, y: row * TILE, width: cols * TILE, height: rows * TILE });

/** The frost around the room goes on this far past the map. Nobody gets knocked further, and walls out there make sure. */
const PAST = 60;
const [TOP, DEPTH] = [-20, 80];
/** Far below the picture, so that whoever drops out of the room sinks out of sight. */
const CATCH = [slab(-PAST, TOP + DEPTH, SIZE.cols + PAST * 2), slab(-PAST - 1, TOP, 1, DEPTH + 2), slab(SIZE.cols + PAST, TOP, 1, DEPTH + 2)];

/**
 * Where the air ends, in tiles. Half a tile in: the edge runs through the middle of the tiles around the room, so there is
 * never a strip without frost behind them, and nobody freezes by touching them from inside.
 */
const ROOM = { left: 15.5, right: 56.5, top: 10.5, bottom: 28.5 };
/** Everything under the shelf is frost too, right from its end. */
const SHELF = { left: 38, top: 23.5 };

/**
 * A room out of a DDNet block map, for hammer + hook blocking: a floor on the left, a shelf on the right and a drop
 * between them, under a ceiling with two gaps. There is no water and nothing around it but frost.
 */
export const blocker: Arena = {
  id: 'blocker',
  name: 'Blossom Block',
  event: 'dry',
  alone: true,
  size: SIZE,
  build: () => ({
    blocks: [
      ...CATCH,
      slab(15, 28, 18, 1),
      slab(38, 23, 19, 1),
      // The ceiling is the same on both sides, with a bit of wall down from each corner. Below that the sides are open.
      slab(15, 10, 12, 1), slab(32, 10, 8, 1), slab(45, 10, 12, 1),
      slab(15, 11, 1, 4), slab(56, 11, 1, 4),
    ],
    frost: [
      frost(-PAST, TOP, PAST + ROOM.left, DEPTH), frost(ROOM.right, TOP, PAST + SIZE.cols - ROOM.right, DEPTH),
      frost(ROOM.left, TOP, ROOM.right - ROOM.left, ROOM.top - TOP), frost(ROOM.left, ROOM.bottom, ROOM.right - ROOM.left, TOP + DEPTH - ROOM.bottom),
      frost(SHELF.left, SHELF.top, ROOM.right - SHELF.left, ROOM.bottom - SHELF.top),
    ],
    spawns: [on(18, 28), on(23, 28), on(29, 28), on(42, 23), on(48, 23), on(53, 23)],
    crates: over(28, 30, 41, 43),
  }),
};
