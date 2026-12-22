import { loosenHooks } from '../terrain';
import { DT, TICK_RATE } from '../tuning';
import { anchor, block, mirror, type Arena, type Place } from './arena';

const RAFTS = 5;
const SPACING = 360;
/** A lap from off screen to off screen. */
const LAP = RAFTS * SPACING;
const SPEED = { start: 55, most: 120 };

/** Rafts with a sturdy middle and breakable ends, evenly spaced along one lane. */
function lane(y: number, offset: number, direction: number): Place[] {
  return Array.from({ length: RAFTS }, (_, i) => offset + i * SPACING - 380).flatMap(x => [
    block('brittle', x, y, 48), block('brittle', x + 48, y, 48), block('raft', x + 96, y, 84),
    block('brittle', x + 180, y, 48), block('brittle', x + 228, y, 48),
  ]).map(place => ({ ...place, velocity: { x: direction * SPEED.start, y: 0 } }));
}

/**
 * Two lanes flow opposite ways and off the screen, so standing still is losing. Go against the stream,
 * or change lanes. Rafts come back whole.
 */
export const river: Arena = {
  id: 'river',
  name: 'Lazy River',
  event: 'dry',
  water: 672,
  tideAfter: 24,
  build(roll) {
    const layout = {
      blocks: [
        ...lane(545, 200, 1), ...lane(350, 0, -1),
        anchor(250, 170), anchor(640, 130), anchor(1030, 170),
      ],
      spawns: [{ x: 318, y: 530 }, { x: 678, y: 530 }, { x: 478, y: 335 }, { x: 838, y: 335 }],
      crates: [540, 640, 740],
    };
    return roll() < 0.5 ? layout : mirror(layout);
  },
  update(round) {
    // The stream picks up as the round goes on, never in jumps.
    const played = Math.max(0, round.tick - round.startsAt) / TICK_RATE;
    const speed = Math.min(SPEED.most, SPEED.start + played * 2.5);
    for (const raft of round.blocks) {
      if (!raft.velocity || raft.kind === 'weight') continue;
      const direction = Math.sign(raft.velocity.x);
      raft.velocity.x = direction * speed;
      const next = raft.x + raft.velocity.x * DT;
      if (direction > 0 ? next < 1360 : next + raft.width > -80) continue;
      raft.x -= direction * LAP;
      raft.broken = false;
      loosenHooks(round, [raft.id]);
    }
  },
};
