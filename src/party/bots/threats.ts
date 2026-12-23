import { add, distance, dot, length, lengthSquared, scale, sub, type Vec2 } from '@hookblast/physics';
import { inSight } from '../sim/beam';
import type { Disc } from '../sim/boomerangs';
import { SHOTS } from '../sim/shots';
import { supportOf } from '../sim/terrain';
import { CRUMBLE_TICKS, DT, TUNING } from '../sim/tuning';
import type { Player, Round } from '../sim/types';
import { roll, type Mind } from './mind';
import { tilesOf } from './scene';
import { gripOn } from './survey';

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
  const disc = discAt(round, mind);
  if (disc) return disc;

  for (const shot of round.shots) {
    if (shot.owner === seat || shot.kind === 'boomerang' || shot.age < skill.reaction || judged.get(shot.id) === false) continue;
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

/** Ticks ahead that a boomerang on its way here worries anyone. */
const AHEAD = 34;

/** Somebody's boomerang on its way here. Thrown and coming back are two chances to notice it. */
export function discAt(round: Round, mind: Mind): Threat | undefined {
  const { seat, skill, judged } = mind;
  const { position } = round.players[seat];
  for (const shot of round.shots) {
    if (shot.kind !== 'boomerang' || shot.owner === seat || shot.resting) continue;
    const { id, velocity, age, turnAt, returning } = shot as Disc;
    const key = returning ? -id : id;
    if (judged.has(key) || (returning ? age - turnAt : age) < skill.reaction) continue;
    const ticks = dot(sub(position, shot.position), velocity) / (lengthSquared(velocity) || 1) / DT;
    if (ticks < 1 || ticks > AHEAD) continue;
    const pass = add(shot.position, scale(velocity, ticks * DT));
    if (distance(pass, position) > 60) continue;
    judged.set(key, false);
    if (roll(mind) > 0.25 + skill.tricks * 0.7) return undefined;
    // Out of the line of a steep one; over a level one, and towards it to be past it sooner. Not up into a high one.
    if (Math.abs(velocity.y) > Math.abs(velocity.x) * 1.5) return { way: Math.sign(position.x - pass.x) || 1, jump: false };
    if (ticks > 12 && roll(mind) < skill.tricks * 0.3) mind.ropeUntil = round.tick + 24;
    return { way: -Math.sign(velocity.x) || 1, jump: pass.y > position.y - 16 };
  }
  // Somebody close is winding up and looking this way: don't stand there.
  for (const { seat: other, charge = 0, position: from, aim, out } of round.players) {
    const offset = sub(position, from);
    if (other === seat || out || charge < 0.2 || length(offset) > 600 || dot(aim, offset) < length(offset) * 0.985 || !inSight(round, from, position)) continue;
    if (roll(mind) < skill.tricks * 0.08) return { way: roll(mind) < 0.5 ? 1 : -1, jump: true };
  }
  return undefined;
}

/** Something overhead to swing up on. */
export function gripFor(round: Round, { position }: Player): Vec2 | undefined {
  return round.blocks.filter(({ kind }) => kind !== 'net').map(block => gripOn(block, position))
    .filter(spot => spot.y < position.y - 90 && distance(spot, position) < TUNING.hookLength - 40)
    .sort((a, b) => distance(a, position) - distance(b, position))[0];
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
