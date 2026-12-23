import { distance, type Vec2 } from '@hookblast/physics';
import { SHOTS } from '../sim/shots';
import { supportOf } from '../sim/terrain';
import { CRUMBLE_TICKS, DT } from '../sim/tuning';
import type { Player, Round } from '../sim/types';
import { roll, type Mind } from './mind';
import { tilesOf } from './scene';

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
  const way = offShaking(round, round.players[seat], skill.reaction);
  if (way) return { way, jump: false };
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

/** The way to floor that holds, for somebody who has noticed theirs shaking. 0 when it isn't, or when all of it is. */
function offShaking(round: Round, { position, grounded }: Player, reaction: number): number {
  if (!grounded) return 0;
  const tiles = tilesOf(round);
  const under = supportOf({ ...round, blocks: [...tiles] }, position);
  if (under?.crumbleAt === undefined || under.crumbleAt - round.tick > CRUMBLE_TICKS - reaction) return 0;
  const sound = tiles.filter(({ kind, broken, y, crumbleAt }) => kind !== 'anchor' && kind !== 'weight' && !broken && y === under.y && crumbleAt === undefined);
  const gaps = sound.map(({ x, width }) => (x > position.x ? x - position.x : Math.min(0, x + width - position.x)));
  const nearest = gaps.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  // Too far to make it: better to stay calm and drop.
  return nearest !== undefined && Math.abs(nearest) < 160 ? Math.sign(nearest) : 0;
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
