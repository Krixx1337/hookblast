import { distance, type Vec2 } from '@hookblast/physics';
import { SHOTS } from '../sim/shots';
import { DT } from '../sim/tuning';
import type { Round } from '../sim/types';
import { roll, type Mind } from './mind';

/** Something to get away from, and which way: −1 or 1. `jump` when running alone won't do. */
export interface Threat {
  way: number;
  jump: boolean;
}

/** What a player would notice coming and step away from. */
export function threatTo(round: Round, mind: Mind): Threat | undefined {
  const { seat, skill, judged } = mind;
  const { position } = round.players[seat];
  const from = (x: number) => Math.sign(position.x - x) || (roll(mind) < 0.5 ? 1 : -1);

  for (const shot of round.shots) {
    if (shot.owner === seat || shot.age < skill.reaction || judged.get(shot.id) === false) continue;
    const spot = closest(position, shot.position, shot.velocity, SHOTS[shot.kind].gravity);
    if (!spot) continue;
    // Decided once per shot: sometimes it just isn't quick enough.
    if (!judged.has(shot.id)) judged.set(shot.id, roll(mind) < 0.15 + skill.tricks * 0.65);
    if (judged.get(shot.id)) {
      judged.set(shot.id, false);
      return { way: from(spot.x), jump: true };
    }
  }
  for (const { owner, position: center, radius, openedAt } of round.vortexes) {
    if (owner !== seat && round.tick - openedAt > skill.reaction && distance(center, position) < radius + 30) {
      return { way: from(center.x), jump: true };
    }
  }
  for (const { phase, x, y, width, height, progress } of round.geysers) {
    if (phase === 'idle' || position.y < y - height - 40 || Math.abs(position.x - x) > width / 2 + 30) continue;
    if (phase === 'erupting' || progress * 66 > skill.reaction) return { way: from(x), jump: false };
  }
  for (const { kind, x, y, width, height, velocity } of round.blocks) {
    if (kind !== 'weight' || !velocity) continue;
    const spot = { x: x + width / 2 + velocity.x * 0.25, y: y + height / 2 + velocity.y * 0.25 };
    if (distance(spot, position) < width / 2 + 45) return { way: from(x + width / 2), jump: false };
  }
  return undefined;
}

/** The nearest a flying shot comes within the next third of a second, if that is too near. */
function closest(self: Vec2, position: Vec2, velocity: Vec2, gravity: number): Vec2 | undefined {
  for (let ticks = 3; ticks <= 21; ticks += 3) {
    const time = ticks * DT;
    const spot = { x: position.x + velocity.x * time, y: position.y + velocity.y * time + gravity * time * time / 2 };
    if (distance(spot, self) < 75) return spot;
  }
  return undefined;
}
