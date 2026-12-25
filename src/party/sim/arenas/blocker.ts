import type { Arena } from './arena';
import { freezeAround, frost } from './freeze-room';
import { on, over, slab } from './grid';

const SIZE = { cols: 72, rows: 38 };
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
  build: () => {
    const around = freezeAround(SIZE, ROOM);
    return {
      blocks: [
        ...around.blocks,
        slab(15, 28, 18, 1),
        slab(38, 23, 19, 1),
        // The ceiling is the same on both sides, with a bit of wall down from each corner. Below that the sides are open.
        slab(15, 10, 12, 1), slab(32, 10, 8, 1), slab(45, 10, 12, 1),
        slab(15, 11, 1, 4), slab(56, 11, 1, 4),
      ],
      frost: [...around.frost, frost(SHELF.left, SHELF.top, ROOM.right - SHELF.left, ROOM.bottom - SHELF.top)],
      spawns: [on(18, 28), on(23, 28), on(29, 28), on(42, 23), on(48, 23), on(53, 23)],
      crates: over(28, 30, 41, 43),
    };
  },
};
