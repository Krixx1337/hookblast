import type { Arena } from './arena';
import { freezeAround } from './freeze-room';
import { gridOf, on, over, slab } from './grid';

const SIZE = { cols: 72, rows: 38 };
const { both } = gridOf(SIZE);
const ROOM = { left: 8.5, right: 63.5, top: 12.5, bottom: 27.5 };

/**
 * A low, wide room for Blocker: three floors in a row with a drop between them. There is only roof at the ends, so a hit upwards
 * freezes too, and it is just high enough that two jumps don't. The walls at the sides have a window to get thrown out of.
 */
export const coldstore: Arena = {
  id: 'coldstore',
  name: 'Cold Storage',
  event: 'dry',
  alone: true,
  size: SIZE,
  build: () => {
    const around = freezeAround(SIZE, ROOM);
    return {
      blocks: [
        ...around.blocks,
        ...both([slab(8, 24, 14, 1), slab(8, 12, 9, 1), slab(8, 21, 1, 3), slab(8, 13, 1, 5)]),
        slab(29, 24, 14, 1),
      ],
      frost: around.frost,
      spawns: [on(12, 24), on(18, 24), on(53, 24), on(59, 24)],
      crates: over(19, 32, 39, 52),
    };
  },
};
