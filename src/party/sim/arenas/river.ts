import { loosenHooks } from '../terrain';
import { DT, TICK_RATE } from '../tuning';
import { WIDTH } from '../types';
import { anchor, block, deck, mirror, type Arena, type Layout, type Place } from './arena';

const RAFTS = 5;
const SPACING = 480;
/** A lap from off screen to off screen. */
const LAP = RAFTS * SPACING;
/** Added to every lane's own speed as the round goes on. */
const RUSH = { gain: 3, most: 80 };

/** Rafts with a sturdy middle and breakable ends, evenly spaced along one lane. A minus flows left. */
function lane(y: number, offset: number, speed: number): Place[] {
  return Array.from({ length: RAFTS }, (_, i) => offset + i * SPACING - 380).flatMap(x => [
    block('brittle', x, y, 48), block('brittle', x + 48, y, 48), block('raft', x + 96, y, 96),
    block('brittle', x + 192, y, 48), block('brittle', x + 240, y, 48),
  ]).map(place => ({ ...place, velocity: { x: speed, y: 0 } }));
}

const STREAMS: (() => Layout)[] = [
  // Three lanes, every one against the next.
  () => ({
    blocks: [
      ...lane(850, 240, 65), ...lane(630, 0, -80), ...lane(410, 240, 95),
      anchor(300, 230), anchor(960, 200), anchor(1620, 230),
    ],
    spawns: [{ x: 484, y: 835 }, { x: 964, y: 835 }, { x: 724, y: 615 }, { x: 1204, y: 615 }],
    crates: [760, 960, 1160],
  }),
  // Two lanes around a moored island that stays put until somebody breaks it.
  () => ({
    blocks: [
      ...lane(850, 0, 75), ...lane(400, 240, -75), ...deck(768, 630, 384),
      ...deck(192, 640, 192), ...deck(1536, 640, 192), anchor(540, 220), anchor(960, 180), anchor(1380, 220),
    ],
    spawns: [{ x: 850, y: 615 }, { x: 1070, y: 615 }, { x: 724, y: 835 }, { x: 1204, y: 835 }],
    crates: [820, 960, 1100],
  }),
  // Two fast lanes below, and a high ledge at each bank to land on.
  () => ({
    blocks: [
      ...lane(860, 120, 90), ...lane(650, 360, -110), ...deck(168, 430, 288), ...deck(1464, 430, 288), ...deck(864, 400, 192),
      anchor(660, 260), anchor(1260, 260), anchor(100, 260), anchor(1820, 260),
    ],
    spawns: [{ x: 604, y: 845 }, { x: 1084, y: 845 }, { x: 844, y: 635 }, { x: 1324, y: 635 }],
    crates: [700, 960, 1220],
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
  water: 1010,
  tideAfter: 18,
  build(roll) {
    const layout = STREAMS[Math.floor(roll() * STREAMS.length)]();
    return roll() < 0.5 ? layout : mirror(layout);
  },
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
