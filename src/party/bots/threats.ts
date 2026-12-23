import { add, distance, dot, length, scale, sub, type Vec2 } from '@hookblast/physics';
import { inSight } from '../sim/beam';
import { reachOf } from '../sim/boomerangs';
import { floorBelow } from '../sim/queries';
import { SHOTS } from '../sim/shots';
import { supportOf } from '../sim/terrain';
import { BODY_RADIUS, BOOMERANG, CRUMBLE_TICKS, DT, TUNING } from '../sim/tuning';
import type { Player, Round } from '../sim/types';
import { timberOver } from './carve';
import { roll, type Mind } from './mind';
import { begin, rehearse, type Move } from './moves';
import { incoming } from './reads';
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
  const windUp = aimedAt(round, mind);
  if (windUp) return windUp;
  const timber = timberOver(round, mind);
  if (timber) return timber;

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

/** Get out of the way of a boomerang, whichever way it would miss by most. On the floor, in the air or off a rope. */
export function evade(round: Round, mind: Mind): void {
  const threat = incoming(round, mind);
  if (threat?.read.answer !== 'dodge') return;
  const { disc, read, ticks } = threat;
  read.answer = 'let';
  const self = round.players[mind.seat];
  const { x } = self.position;
  const canJump = self.grounded || self.airJumpsUsed < TUNING.allowedAirJumps;
  const horizon = Math.min(45, Math.ceil(ticks) + 12);
  const enough = reachOf(disc) + BODY_RADIUS + 12;
  const gapOf = (move: Move): number => {
    let gap = Infinity;
    const { end, position } = rehearse(round, mind.seat, begin(move, mind), mind.skill.turn, horizon, (spot, age) => {
      const time = (age + read.slip) * DT;
      gap = Math.min(gap, distance(spot, add(disc.position, scale(disc.velocity, time))));
    });
    return end === 'lost' || !floorBelow(round, position) ? 0 : gap;
  };
  const jumps = canJump ? [[0], [], [8]] : [[]];
  const ways = roll(mind) < 0.5 ? [1, -1] : [-1, 1];
  let best: { move: Move; gap: number } | undefined;
  for (const move of jumps.flatMap(when => ways.map((way): Move => ({ to: x + way * 300, jumps: when })))) {
    const gap = gapOf(move);
    if (!best || gap > best.gap) best = { move, gap };
    if (gap > enough) break;
  }
  if (best!.gap < enough * 0.7) {
    if (ticks > 12 && roll(mind) < mind.skill.tricks * 0.5) mind.ropeUntil = round.tick + 24;
    return;
  }
  const { move } = best!;
  if (self.grounded && !move.jumps.length) {
    mind.dodgeWay = Math.sign(move.to - x);
    mind.dodgeUntil = round.tick + Math.ceil(ticks) + 4;
    mind.run = undefined;
    return;
  }
  mind.run = begin(move, mind);
  mind.hopeful = true;
  mind.saving = false;
  mind.planAt = round.tick + Math.ceil(ticks);
}

/** Somebody winding up at this bot. */
export function aimedAt(round: Round, mind: Mind): Threat | undefined {
  const { seat, skill } = mind;
  const { position } = round.players[seat];
  // Somebody close is winding up and looking this way: don't stand there.
  for (const { seat: other, charge = 0, position: from, aim, out } of round.players) {
    const offset = sub(position, from);
    if (other === seat || out || charge * BOOMERANG.windUp < Math.max(8, skill.reaction) || length(offset) > 600 || dot(aim, offset) < length(offset) * 0.985 || !inSight(round, from, position)) continue;
    if (roll(mind) < skill.tricks * (length(offset) < 330 ? 0.3 : 0.15)) return { way: roll(mind) < 0.5 ? 1 : -1, jump: true };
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
