import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, lane, pick } = gridOf(SIZE);

/** The stream picks up as the round goes on, never in jumps. */
const RUSH = { rush: { gain: 2, most: 50 } };

const STREAMS: (() => Layout)[] = [
  // The aqueduct: stone piers linked by a brittle span over two opposing drifting lanes.
  () => ({
    blocks: [
      ...lane(27, 10, 60, RUSH), ...lane(19, 3, -70, RUSH),
      ...mass(25, 10, 10, 1), ...both([slab(19, 10, 6), slab(4, 12, 9), hold(15, 5), hold(24, 4)]),
    ],
    spawns: [on(14, 27), on(29, 27), on(22, 19), on(37, 19), on(22, 10), on(37, 10)],
    crates: over(8, 16, 22, 37, 43, 51),
  }),
  // The rock: a compact center rock with brittle flanks and short side banks between two opposing streams.
  () => ({
    blocks: [
      ...lane(27, 7, 65, RUSH), ...lane(11, 10, -65, RUSH),
      slab(25, 19, 10, 3), ...both([...mass(22, 19, 3, 1), slab(4, 19, 6), hold(15, 5), hold(24, 4)]),
    ],
    spawns: [on(27, 19), on(32, 19), on(26, 27), on(41, 27), on(7, 19), on(52, 19)],
    crates: over(7, 17, 27, 32, 42, 52),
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
