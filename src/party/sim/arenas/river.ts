import { loosenHooks, mendBlock } from '../terrain';
import { DT, TICK_RATE, TILE } from '../tuning';
import type { Arena, Layout, Place } from './arena';
import { box, gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

/** Tiles from one raft to the next: ten of raft and five of water. */
const SPACING = 15;
/** Enough to fill the map, and one that is off to the side. */
const RAFTS = Math.ceil(SIZE.cols / SPACING) + 1;
/** A lap from off screen to off screen. */
const LAP = RAFTS * SPACING * TILE;
/** Added to every lane's own speed as the round goes on. */
const RUSH = { gain: 2, most: 50 };

/** Long rafts, evenly spaced. Every other one is made of planks and breaks. A minus flows left. */
function lane(row: number, offset: number, speed: number): Place[] {
  return Array.from({ length: RAFTS }, (_, i) => ({ i, col: offset + (i - 1) * SPACING }))
    .flatMap(({ i, col }) => (i % 2 ? mass(col, row, 10, 2) : [box('raft', col, row, 10, 2)]))
    .map(place => ({ ...place, velocity: { x: speed, y: 0 } }));
}

const STREAMS: (() => Layout)[] = [
  // The aqueduct: a long bridge and two banks over two lanes.
  () => ({
    blocks: [
      ...lane(27, 10, 60), ...lane(19, 3, -70),
      slab(20, 10, 20), ...both([slab(3, 12, 10), hold(15, 5), hold(24, 4)]),
    ],
    spawns: [on(14, 27), on(29, 27), on(22, 19), on(37, 19), on(23, 10), on(36, 10)],
    crates: over(23, 29, 36),
  }),
  // The rock: a long island with a lane above and below.
  () => ({
    blocks: [
      ...lane(27, 7, 65), ...lane(11, 10, -65),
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
  update(round) {
    // The stream picks up as the round goes on, never in jumps.
    const played = Math.max(0, round.tick - round.startsAt) / TICK_RATE;
    const gain = played * RUSH.gain < RUSH.most && round.tick > round.startsAt ? RUSH.gain * DT : 0;
    for (const raft of round.blocks) {
      if (!raft.velocity || raft.kind === 'weight') continue;
      const direction = Math.sign(raft.velocity.x);
      raft.velocity.x += direction * gain;
      const next = raft.x + raft.velocity.x * DT;
      if (direction > 0 ? next < round.size.width + 80 : next + raft.width > -80) continue;
      raft.x -= direction * LAP;
      mendBlock(raft);
      loosenHooks(round, [raft.id]);
    }
  },
};
