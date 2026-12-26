import type { Arena } from './arena';
import { freezeAround } from './freeze-room';
import { gridOf, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 38 };
const { both } = gridOf(SIZE);
const ROOM = { left: 17.5, right: 42.5, top: 6.5, bottom: 31.5 };

/**
 * A tall room for Blocker: two ledges at the bottom, an island over the well between them, and two ledges at the top.
 * The rising frost takes them one after the other, so everybody has to climb.
 */
export const lanterns: Arena = {
  id: 'lanterns',
  name: 'Lantern Well',
  event: 'dry',
  alone: true,
  size: SIZE,
  build: () => {
    const around = freezeAround(SIZE, ROOM);
    return {
      blocks: [
        ...around.blocks,
        // The roof is open over the island. The walls leave a window at the top, so that the well is the main way out.
        ...both([slab(17, 27, 8, 1), slab(17, 17, 6, 1), slab(17, 6, 10, 1), slab(17, 7, 1, 4), slab(17, 18, 1, 9)]),
        slab(26, 22, 8, 1),
      ],
      frost: around.frost,
      spawns: [on(19, 27), on(23, 27), on(36, 27), on(40, 27), on(20, 17), on(39, 17)],
      crates: over(20, 28, 31, 39),
    };
  },
};
