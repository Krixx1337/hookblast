import type { Arena, Layout } from './arena';
import { gridOf, hold, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, lane, pick } = gridOf(SIZE);

/** The stream picks up as the round goes on, never in jumps. */
const RUSH = { rush: { gain: 2, most: 50 } };

const STREAMS: (() => Layout)[] = [
  // The aqueduct: a long bridge and two banks over two lanes.
  () => ({
    blocks: [
      ...lane(27, 10, 60, RUSH), ...lane(19, 3, -70, RUSH),
      slab(20, 10, 20), ...both([slab(3, 12, 10), hold(15, 5), hold(24, 4)]),
    ],
    spawns: [on(14, 27), on(29, 27), on(22, 19), on(37, 19), on(23, 10), on(36, 10)],
    crates: over(23, 29, 36),
  }),
  // The rock: a long island with a lane above and below.
  () => ({
    blocks: [
      ...lane(27, 7, 65, RUSH), ...lane(11, 10, -65, RUSH),
      slab(18, 19, 24), ...both([slab(3, 19, 9), hold(15, 5), hold(24, 4)]),
    ],
    spawns: [on(22, 19), on(37, 19), on(26, 27), on(41, 27), on(8, 19), on(51, 19)],
    crates: over(22, 27, 32, 37),
  }),
];

/**
 * Lanes flow opposite ways and off the screen, so standing still is losing. Go against the stream, or
 * change lanes. Rafts come back whole.
 */
export const river: Arena = {
  id: 'river',
  name: 'Lazy River',
  event: 'dry',
  size: SIZE,
  water: 1008,
  tideAfter: 16,
  build: roll => pick(STREAMS, roll),
};
