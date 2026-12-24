import {
  add, clamp, clampLength, distance, dot, length, movingCircleContact, normalizeOrZero, scale, sub, vec, type Vec2,
} from '@hookblast/physics';
import { blasted, goalFor, rollBall, swatted, wallsOf } from '../beachball';
import { blastFalloff } from '../combat';
import { detach, dropBall, dropHook } from '../hooks';
import { stagger, type Sweep } from '../motion';
import { physicsAt } from '../physics';
import { alive, emit, teamOf, type Body, type State } from '../state';
import { terrainOf } from '../terrain';
import { BODY_HALF, BODY_RADIUS, COUNTDOWN_TICKS, DT, FOOTBALL, HAUL_REST_TICKS, HIT_LIFT, HOLD_TICKS, TICK_RATE } from '../tuning';
import { WIDTH, type Ball, type Team, type WeaponId } from '../types';
import { arm } from '../weapons';
import { finish } from './volley';
import type { GameEvent, Push } from '.';

const TOUCHING = FOOTBALL.radius + BODY_RADIUS;
/** A thrown ball passes its thrower for this long, or it would bounce straight off them. */
const PASS_TICKS = 14;
/** A ball this fast is worth a shout. */
const SMASH = 1050;
/** How long a shot still counts for whoever took it when a defender gets a toe on it. */
const CREDIT_TICKS = 4 * TICK_RATE;

/** Hook Football: get the ball into the other net. First to three, or whoever leads when time is up. */
export const football: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    if (!round.rules.practice) round.clock = FOOTBALL.seconds * TICK_RATE;
    round.pitch = {
      starts: [], touches: [], stillAt: vec(), stillTicks: 0, golden: 0,
    };
    drop(round, 0, round.startsAt);
  },
  prepare(round) {
    round.pitch!.starts = round.players.map(({ position }) => ({ ...position }));
  },
  again(round) {
    round.pitch!.kickoffAt = undefined;
    drop(round, 0, round.tick + FOOTBALL.drop);
  },
  epilogue: celebrate,
  push,
  judge(round) {
    const pitch = round.pitch!;
    for (const event of round.events) {
      if (event.type === 'hit' && event.by !== event.seat && round.players[event.seat].hauling !== undefined) dropHook(round, round.players[event.seat]);
    }
    // Hits push, and always the same: nobody can be knocked out here.
    for (const player of round.players) player.wobble = 0;
    if (round.tick <= round.startsAt) return;
    if (pitch.kickoffAt !== undefined) {
      celebrate(round);
      if (round.tick >= pitch.kickoffAt) kickOff(round);
      return;
    }
    const ball = round.ball!;
    if (round.tick < ball.servedAt) return;
    play(round);
    if (ball.position.y > (round.water ?? Infinity)) return drop(round, ball.position.x < WIDTH / 2 ? 0 : 1, round.tick + FOOTBALL.drop);
    const team = goalFor(ball.position, WIDTH);
    if (team !== undefined) return score(round, team);
    if (round.clock) round.clock -= 1;
    else if (!round.rules.practice) pitch.golden += 1;
    if (!round.clock && round.score[0] !== round.score[1] || pitch.golden >= FOOTBALL.golden * TICK_RATE) return finish(round);
    if (distance(pitch.stillAt, ball.position) > ball.radius) {
      pitch.stillAt = { ...ball.position };
      pitch.stillTicks = 0;
    } else if (++pitch.stillTicks >= FOOTBALL.stuck) drop(round, ball.position.x < WIDTH / 2 ? 0 : 1, round.tick + FOOTBALL.drop);
  },
};

/** Hang a new ball over the middle. */
function drop(round: State, team: Team, servedAt: number): void {
  for (const player of round.players) if (player.hauling !== undefined) dropHook(round, player);
  round.ball = { position: { ...FOOTBALL.serve }, velocity: vec(), radius: FOOTBALL.radius, spin: 0, servedAt };
  Object.assign(round.pitch!, { touches: [], stillAt: { ...FOOTBALL.serve }, stillTicks: 0 });
  emit(round, { type: 'serve', team });
}

function kickOff(round: State): void {
  const pitch = round.pitch!;
  pitch.kickoffAt = undefined;
  round.shots = [];
  for (const player of round.players) detach(round, player);
  for (const player of round.players) {
    Object.assign(player, { position: { ...round.spawns[player.seat] }, velocity: vec(), tumble: 0, cooldown: 0, influences: [], haulAgainAt: undefined, ice: undefined });
    player.hook.position = { ...player.position };
    // The last throw from a crate was still out there, and is gone now.
    if (player.ammo <= 0) arm(round, player);
  }
  drop(round, teamOf(round.players.length - 1), round.tick + FOOTBALL.drop);
}

function score(round: State, team: Team): void {
  const pitch = round.pitch!;
  const ball = round.ball!;
  const [slow, fast] = FOOTBALL.bang.speed;
  ball.fuse = { at: round.tick + FOOTBALL.bang.ticks, force: clamp((length(ball.velocity) - slow) / (fast - slow), 0, 1), team };
  const [ours, theirs] = [pitch.touches[team], pitch.touches[team ? 0 : 1]];
  if (!round.rules.practice) round.score[team] += 1;
  pitch.cheering = team;
  const scorer = ours && (!theirs || ours.tick >= theirs.tick || round.tick - ours.tick < CREDIT_TICKS) ? ours.seat : undefined;
  emit(round, { type: 'point', team, seat: scorer, own: scorer === undefined ? theirs?.seat : undefined, position: { ...ball.position } });
  for (const player of round.players) if (player.hauling !== undefined) dropHook(round, player);
  if (!round.rules.practice && (round.score[team] >= FOOTBALL.goals || !round.clock)) finish(round);
  else pitch.kickoffAt = round.tick + FOOTBALL.celebrate;
}

/** After a goal the net catches the ball, and then it blows up. After a draw it just rolls on. */
function celebrate(round: State): void {
  const { ball } = round;
  if (!ball) return;
  if (!ball.fuse) return play(round);
  ball.velocity = scale(ball.velocity, FOOTBALL.bang.catch);
  play(round);
  if (round.tick >= ball.fuse.at) blowUp(round, ball.position, ball.fuse);
}

/** Throws everybody up and away, whoever scored. It is nobody's hit, so it can't catch, freeze or take out, and counts for nothing. */
function blowUp(round: State, position: Vec2, { force, team }: NonNullable<Ball['fuse']>): void {
  const { reach, push: speeds, core } = FOOTBALL.bang;
  const radius = mix(reach, force);
  const thrown: { seat: number; power: number }[] = [];
  for (const player of alive(round)) {
    const offset = sub(player.position, position);
    const power = mix(speeds, force) * blastFalloff(length(offset), { radius, core: radius * core });
    if (power < 40) continue;
    const { x, y } = length(offset) ? normalizeOrZero(offset) : vec(0, -1);
    player.velocity = add(player.velocity, scale(normalizeOrZero(vec(x, -Math.abs(y) - HIT_LIFT * Math.abs(x))), power));
    player.footing = 0;
    stagger(player, power);
    thrown.push({ seat: player.seat, power });
  }
  round.ball = undefined;
  emit(round, { type: 'bang', team, position: { ...position }, force, thrown });
}

const mix = ([low, high]: readonly number[], share: number): number => low + (high - low) * share;

/** Move the ball through walls and players for a tick. */
function play(round: State): void {
  const ball = round.ball!;
  const { starts } = round.pitch!;
  const walls = wallsOf(round);
  const bodies = round.players.filter(({ seat, haulAgainAt }) => starts[seat] && !passes(round, haulAgainAt));
  const bumped = new Map<Body, number>();
  const power = rollBall(ball, walls, share => {
    // Everyone pushes the same ball, whatever their seat.
    let push = vec();
    let shift = vec();
    for (const player of bodies) {
      const at = add(starts[player.seat], scale(sub(player.position, starts[player.seat]), share));
      const offset = sub(ball.position, at);
      const gap = length(offset);
      if (gap >= TOUCHING) continue;
      const normal = gap ? scale(offset, 1 / gap) : vec(0, -1);
      shift = add(shift, scale(normal, TOUCHING - gap));
      const closing = dot(sub(player.velocity, ball.velocity), normal);
      if (closing <= 0) continue;
      // On your own rope it comes to rest against you.
      push = add(push, scale(normal, closing * (player.hauling === undefined ? FOOTBALL.bump : 1)));
      player.velocity = sub(player.velocity, scale(normal, closing * 0.12));
      bumped.set(player, Math.max(bumped.get(player) ?? 0, closing));
    }
    ball.velocity = add(ball.velocity, push);
    ball.position = add(ball.position, shift);
  });
  ball.spin += ball.velocity.x / ball.radius * DT;
  if (power > 110) emit(round, { type: 'ball-bounce', position: { ...ball.position }, power });
  const terrain = terrainOf(round);
  for (const player of bodies) {
    // Pinned against a wall, the ball holds its ground.
    const offset = sub(player.position, ball.position);
    const depth = TOUCHING - length(offset);
    if (depth > 0.5) player.position = terrain.moveBox(player.position, scale(normalizeOrZero(offset), depth / DT), BODY_HALF, DT).position;
  }
  for (const [player, closing] of bumped) touch(round, player.seat, closing, false);
}

const passes = (round: State, haulAgainAt = 0): boolean => haulAgainAt - HAUL_REST_TICKS + PASS_TICKS > round.tick;

function touch(round: State, seat: number, power: number, smash: boolean, weapon?: WeaponId): void {
  if (round.over || round.pitch!.kickoffAt !== undefined) return;
  const { touches } = round.pitch!;
  const last = touches[teamOf(seat)];
  touches[teamOf(seat)] = { seat, tick: round.tick };
  // Dribbling is one long touch.
  if (smash || power > 90 && (last?.seat !== seat || round.tick - last.tick > 6)) {
    emit(round, { type: 'touch', seat, position: { ...round.ball!.position }, power, smash, ...(weapon && { weapon }) });
  }
}

const inPlay = (round: State): boolean => !round.over && !!round.ball && round.tick >= round.ball.servedAt && round.pitch!.kickoffAt === undefined;

/** The ball flies away from a blast, and where a hit sends it. */
function push(round: State, { by, weapon, ...how }: Push): void {
  if (!inPlay(round)) return;
  const ball = round.ball!;
  const { velocity, strength } = 'way' in how ? { velocity: swatted(ball, how.way, how.strength), strength: how.strength } : blasted(ball, how.blast);
  if (!strength) return;
  ball.velocity = velocity;
  touch(round, by, length(velocity), strength > 0.7 && length(velocity) > SMASH, weapon);
}

/** Hook the ball to reel it in and let go to throw it, like a rival. Rival hooks can fight over it. */
export function hookBall(round: State, sweeps: readonly Sweep[]): void {
  const { ball } = round;
  if (!round.pitch || !ball) return;
  const live = inPlay(round);
  for (const { player, from, to } of live ? sweeps : []) {
    if (player.reeling !== undefined || round.tick < (player.haulAgainAt ?? 0)) continue;
    const contact = movingCircleContact({ start: from, end: to }, { start: ball.position, end: ball.position }, ball.radius + 10);
    if (contact === undefined || terrainOf(round).hooks.castSegment(from, add(from, scale(sub(to, from), contact * 0.99)))) continue;
    player.hauling = round.tick;
    player.hookedTo = undefined;
    player.hook.phase = 'attached';
    touch(round, player.seat, 200, false);
  }
  const ropes: { player: Body; along: Vec2; force: number }[] = [];
  for (const player of round.players) {
    if (player.hauling === undefined) continue;
    const rope = sub(player.position, ball.position);
    const reach = length(rope);
    if (player.hook.phase === 'idle') {
      dropBall(round, player);
      ball.velocity = clampLength(scale(ball.velocity, FOOTBALL.fling), FOOTBALL.fastest);
      const speed = length(ball.velocity);
      touch(round, player.seat, speed, speed > SMASH);
    } else if (!live || round.tick - player.hauling >= HOLD_TICKS || reach > physicsAt(round, player.position).move.hookLength + 60) {
      dropHook(round, player);
      emit(round, { type: 'hook', seat: player.seat, action: 'release', position: { ...ball.position } });
    } else {
      player.hook.position = { ...ball.position };
      round.pitch.touches[teamOf(player.seat)] = { seat: player.seat, tick: round.tick };
      if (reach > TOUCHING + 6) ropes.push({ player, along: normalizeOrZero(rope), force: FOOTBALL.haul * Math.min(1, reach / 260) });
    }
  }
  const { velocity } = ball;
  for (const { player, along, force } of ropes) {
    // It speeds up towards the hooker and keeps its sideways swing.
    const room = FOOTBALL.haulSpeed - dot(velocity, along);
    if (room > 0) ball.velocity = add(ball.velocity, scale(along, Math.min(force, room)));
    if (dot(player.velocity, along) > -physicsAt(round, player.position).move.hookDragSpeed) player.velocity = sub(player.velocity, scale(along, force * 0.2));
  }
}
