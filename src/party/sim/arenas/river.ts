import { loosenHooks } from '../terrain';
import { DT, TICK_RATE, TILE } from '../tuning';
import { WIDTH } from '../types';
import type { Arena, Layout, Place } from './arena';
import { both, box, dig, hold, mass, on, over, pick } from './grid';

const RAFTS = 5;
/** Tiles from one raft to the next: nine of raft and six of water. */
const SPACING = 15;
/** A lap from off screen to off screen. */
const LAP = RAFTS * SPACING * TILE;
/** Added to every lane's own speed as the round goes on. */
const RUSH = { gain: 3, most: 80 };

/** Rafts with a sturdy middle, a keel and some cargo to hide behind, evenly spaced. A minus flows left. */
function lane(row: number, offset: number, speed: number): Place[] {
  return Array.from({ length: RAFTS }, (_, i) => ({ i, col: offset + (i - 1) * SPACING })).flatMap(({ i, col }) => [
    ...mass(col, row, 3), box('raft', col + 3, row, 3, 1), ...mass(col + 6, row, 3), ...mass(col + 2, row + 1, 5),
    ...(i % 2 ? mass(col + 1, row - 1, 2) : mass(col + 7, row - 2, 1, 2)),
  ]).map(place => ({ ...place, velocity: { x: speed, y: 0 } }));
}

const STREAMS: (() => Layout)[] = [
  // The aqueduct: a long bridge on stumps over two lanes.
  () => ({
    blocks: [
      ...lane(27, 10, 70), ...lane(19, 3, -85),
      ...both([
        ...mass(12, 9, 18, 2), ...mass(14, 11, 3, 3), ...mass(27, 11, 3, 3), ...mass(17, 5, 4, 4), ...mass(12, 8, 1),
        ...mass(3, 11, 5, 2), ...mass(20, 23, 3), hold(9, 5), hold(24, 4), hold(4, 22),
      ]),
    ],
    spawns: [on(14, 27), on(29, 27), on(22, 19), on(37, 19), on(23, 9), on(36, 9)],
    crates: over(23, 29, 36),
  }),
  // The rock: an island with a cave right through it, and a lane above and below.
  () => ({
    blocks: [
      ...lane(28, 3, 80), ...lane(9, 10, -80),
      ...dig([...mass(21, 15, 18, 3), ...mass(19, 18, 22, 4), ...mass(22, 22, 16, 2)], 19, 18, 22, 3), ...mass(29, 18, 2),
      ...mass(28, 14, 4), ...both([...mass(4, 17, 8, 2), ...mass(4, 19, 4, 4), ...mass(14, 14, 3), hold(15, 21), hold(24, 4)]),
    ],
    spawns: [on(23, 15), on(36, 15), on(22, 21), on(37, 21), on(10, 17), on(49, 17)],
    crates: over(23, 27, 32, 36),
  }),
  // The locks: two fast lanes between tall banks.
  () => ({
    blocks: [
      ...lane(27, 7, 95), ...lane(20, 11, -110),
      ...both([
        ...mass(4, 12, 12, 2), ...mass(4, 6, 3, 6), ...mass(4, 5, 8), ...mass(13, 14, 3), hold(19, 8), hold(2, 17),
      ]),
      ...mass(26, 11, 8, 3), ...mass(28, 7, 4, 4), ...mass(24, 7, 12),
    ],
    spawns: [on(26, 27), on(41, 27), on(15, 20), on(30, 20), on(14, 12), on(45, 12)],
    crates: over(12, 25, 34, 47),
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
  water: 1008,
  tideAfter: 18,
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
      if (direction > 0 ? next < WIDTH + 80 : next + raft.width > -80) continue;
      raft.x -= direction * LAP;
      raft.broken = false;
      loosenHooks(round, [raft.id]);
    }
  },
};
