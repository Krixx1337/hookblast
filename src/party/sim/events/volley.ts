import {
  add, clamp, clampLength, distance, dot, length, movingCircleContact, normalizeOrZero, scale, sub, vec,
  type Vec2,
} from '@hookblast/physics';
import { emit, random, teamOf, type Body, type State } from '../state';
import { blastFalloff } from '../combat';
import { dropHook, passes } from '../hooks';
import { stagger, type Sweep } from '../motion';
import { physicsAt } from '../physics';
import { rallyPace } from '../queries';
import { BALL_BLAST, BODY_RADIUS, COUNTDOWN_TICKS, DT, TICK_RATE, VOLLEY } from '../tuning';
import { WIDTH, type Team, type WeaponId } from '../types';
import { courtOf, fly, isFloor, rebound, swatted, thrown } from '../volleyball';
import type { GameEvent, Push } from '.';

/** Which way a team attacks. */
const forward = (team: Team): number => team ? -1 : 1;

export const volley: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.clock = VOLLEY.seconds * TICK_RATE;
    serve(round, random(round) < 0.5 ? 0 : 1, round.startsAt + 10);
  },
  prepare(round) {
    round.rally.starts = round.players.map(({ position }) => ({ ...position }));
  },
  epilogue: playBall,
  push,
  judge(round) {
    if (round.tick <= round.startsAt) return;
    if (round.clock) round.clock -= 1;
    else round.rally.overtime += 1;
    if (round.tick >= round.ball!.servedAt) playBall(round);
    if (!round.over && round.rally.overtime >= VOLLEY.overtime * TICK_RATE) finish(round);
  },
};

function serve(round: State, team: Team, at: number): void {
  const { x, y } = VOLLEY.serve;
  letGo(round);
  round.ball = {
    position: { x, y }, radius: VOLLEY.radius, spin: 0, servedAt: at,
    velocity: vec(-forward(team) * (200 + random(round) * 130), -300 - random(round) * 80),
  };
  round.rally = { ...round.rally, touches: 0, last: undefined, side: undefined, stillAt: { x, y }, stillTicks: 0 };
  round.shots = [];
  emit(round, { type: 'serve', team });
}

export function finish(round: State): void {
  round.over = true;
  const lead = round.score[0] - round.score[1];
  round.winners = lead ? round.players.map(({ seat }) => seat).filter(seat => teamOf(seat) === (lead > 0 ? 0 : 1)) : [];
  emit(round, { type: 'over' });
}

function playBall(round: State): void {
  const ball = round.ball!;
  const r = ball.radius;
  const { rally } = round;
  // Players and floor share one timeline: running in after the ball has landed saves nothing.
  const { move, speedAt } = fly(round, ball);
  const path = { start: ball.position, end: add(ball.position, move) };
  const wall = courtOf(round).castSegment(path.start, path.end);
  let first = wall?.fraction ?? Infinity;
  let receiver: Body | undefined;
  // A ball on a rope bounces off nobody.
  const holder = holderOf(round);
  for (const player of round.over || holder ? [] : round.players) {
    if (passes(round, player.haulAgainAt)) continue;
    const contact = movingCircleContact(path, { start: rally.starts[player.seat], end: player.position }, r + BODY_RADIUS);
    if (contact !== undefined && contact < first) [first, receiver] = [contact, player];
  }
  const fraction = Math.min(1, first);
  ball.position = add(path.start, scale(move, fraction));
  ball.velocity = speedAt(fraction);
  ball.spin += move.x / r;
  if (holder) holder.hook.position = { ...ball.position };

  if (!round.over && ball.position.y > (round.water ?? Infinity)) return land(round);
  if (receiver) bump(round, receiver, fraction);
  else if (wall) {
    if (!round.over && isFloor(round, wall)) return land(round);
    const power = Math.abs(dot(wall.normal, ball.velocity));
    ball.position = add(ball.position, scale(wall.normal, 0.01));
    ball.velocity = rebound(round, ball.velocity, wall);
    if (power > 40) emit(round, { type: 'ball-bounce', position: { ...ball.position }, power });
  }

  if (round.over) return;
  // A ball resting on the net would stop the game.
  if (distance(rally.stillAt, ball.position) > r) {
    rally.stillAt = { ...ball.position };
    rally.stillTicks = 0;
  } else if (++rally.stillTicks >= 120) serve(round, random(round) < 0.5 ? 0 : 1, round.tick + VOLLEY.pause);
}

function bump(round: State, player: Body, fraction: number): void {
  const ball = round.ball!;
  const start = round.rally.starts[player.seat];
  const contact = add(start, scale(sub(player.position, start), fraction));
  const normal = normalizeOrZero(sub(ball.position, contact));
  const incoming = ball.velocity;
  const team = teamOf(player.seat);
  // Taking a smash on the chest: it stays in play, but it knocks you over.
  const last = round.rally.last;
  const stung = length(incoming) > VOLLEY.sting && last !== undefined && teamOf(last) !== team;
  if (stung) {
    player.velocity = add(player.velocity, vec(incoming.x * 0.55, -160));
    stagger(player, 520);
  }
  // Coming down on top of the ball spikes it.
  if (normal.y > 0.35) {
    const { x, y, more, full } = VOLLEY.spike;
    const force = 1 + more * clamp(player.velocity.y / full, 0, 1);
    return touch(round, player.seat, vec(forward(team) * x * force + player.velocity.x * 0.4, y * force), true);
  }
  const { lift, usual, live, least, most } = VOLLEY.bump;
  touch(round, player.seat, vec(
    // Where you stand and run decides whether it is a pass or a return.
    (forward(team) * 330 + normal.x * 340 + player.velocity.x * 0.45) * (stung ? 0.6 : 1),
    -clamp(lift + live * (length(incoming) - usual) - player.velocity.y * 0.35, least, most),
  ), false);
}

/** Everything that sends the ball somewhere goes through here. */
function touch(round: State, seat: number, { x, y }: Vec2, smash: boolean, weapon?: WeaponId): void {
  const ball = round.ball!;
  letGo(round);
  const velocity = ball.velocity = vec(x, Math.max(y, -VOLLEY.rise));
  ball.smashed = smash;
  const { position } = ball;
  round.rally.touches += 1;
  round.rally.last = seat;
  emit(round, { type: 'touch', seat, position: { ...position }, power: length(velocity), smash, ...(weapon && { weapon }) });
}

/**
 * Hook the ball on your own side to hold it: it floats above you, and letting go throws it the way it moves. A team has
 * `VOLLEY.rope.ticks` of that until the ball changes sides. Then the rope burns through and the ball just drops, so
 * nobody can sit on a lead.
 */
export function ropeBall(round: State, sweeps: readonly Sweep[]): void {
  const { ball, rally } = round;
  if (round.setup.event !== 'volley' || !ball) return;
  if (round.over || round.tick < ball.servedAt) return letGo(round);
  const { ticks, above, pull, speed, calm } = VOLLEY.rope;
  const side: Team = ball.position.x < WIDTH / 2 ? 0 : 1;
  if (rally.side !== side) {
    // Carried over the net, it flies on by itself.
    const holder = holderOf(round);
    if (holder) touch(round, holder.seat, ball.velocity, false);
    rally.side = side;
    ball.roped = 0;
  }
  for (const { player, from, to } of sweeps) {
    if (teamOf(player.seat) !== side || player.hauling !== undefined) continue;
    const still = { start: ball.position, end: ball.position };
    if (movingCircleContact({ start: from, end: to }, still, ball.radius + 8) === undefined) continue;
    player.hookedTo = undefined;
    // Between teammates it goes to whoever hooks last.
    letGo(round);
    if (ball.roped! >= ticks) {
      player.hook.phase = 'retracting';
      emit(round, { type: 'fizzle', seat: player.seat, position: { ...ball.position } });
      continue;
    }
    player.hook.phase = 'attached';
    player.hauling = round.tick;
    ball.smashed = false;
    rally.last = player.seat;
  }
  const holder = holderOf(round);
  if (!holder) return;
  const pace = rallyPace(round);
  const { position } = ball;
  if (holder.hook.phase !== 'attached') return touch(round, holder.seat, thrown(round, ball), false);
  ball.roped! += 1;
  if (ball.roped! >= ticks) {
    touch(round, holder.seat, vec(ball.velocity.x * 0.2, 0), false);
    return emit(round, { type: 'burnt', seat: holder.seat, position: { ...position } });
  }
  if (distance(position, holder.position) > physicsAt(round, holder.position).move.hookLength + 60) return touch(round, holder.seat, ball.velocity, false);
  // A spring to a spot above them, so it swings along when they run and jump.
  const own = sub(scale(ball.velocity, pace), holder.velocity);
  const to = sub(add(holder.position, vec(0, -above)), position);
  ball.velocity = scale(clampLength(add(add(holder.velocity, scale(own, calm)), scale(to, pull)), speed), 1 / pace);
  // The rope carries its weight.
  ball.velocity.y -= VOLLEY.gravity * DT * pace;
}

const holderOf = (round: State): Body | undefined => round.players.find(({ hauling }) => hauling !== undefined);

/** Take the ball off whoever holds it. Even the shortest hold costs some rope. */
function letGo(round: State): void {
  const holder = holderOf(round);
  if (!holder) return;
  const { least, ticks } = VOLLEY.rope;
  const ball = round.ball!;
  ball.roped = Math.min(ticks, (ball.roped ?? 0) + Math.max(0, least - (round.tick - holder.hauling!)));
  dropHook(round, holder);
}

/** A blast takes over the ball's flight: it goes where the blast sends it. A hit goes where it is aimed (Mario Party style!). */
function push(round: State, { by, weapon, ...how }: Push): void {
  const ball = round.ball!;
  if (round.over || round.tick < ball.servedAt) return;
  if ('way' in how) {
    const { way, strength } = how;
    // Nobody reaches over the net.
    if ((ball.position.x - WIDTH / 2) * forward(teamOf(by)) > ball.radius + 16) return;
    return touch(round, by, swatted(ball, way, strength), strength > 0.5, weapon);
  }
  const offset = sub(ball.position, how.blast);
  const strength = blastFalloff(length(offset) - ball.radius / 2, BALL_BLAST);
  if (!strength) return;
  const direction = length(offset) ? normalizeOrZero(offset) : vec(0, -1);
  // A little lift carries a level hit over the net. From above it stays a spike.
  const aimed = normalizeOrZero(vec(direction.x, direction.y - 0.22 * Math.abs(direction.x)));
  touch(round, by, add(scale(ball.velocity, 1 - 0.75 * strength), scale(aimed, VOLLEY.smash * strength)), strength > 0.5, weapon);
}

function land(round: State): void {
  const { ball } = round;
  const position = { ...ball!.position };
  // It bounces on after the last point.
  ball!.position.y -= 0.01;
  ball!.velocity.y *= -0.7;
  const loser: Team = position.x < WIDTH / 2 ? 0 : 1;
  const team: Team = loser ? 0 : 1;
  const { last } = round.rally;
  round.score[team] += 1;
  emit(round, { type: 'point', team, seat: last !== undefined && teamOf(last) === team ? last : undefined, position });
  const level = round.score[0] === round.score[1];
  if (round.score[team] === VOLLEY.points || !round.clock && !level) finish(round);
  else serve(round, loser, round.tick + VOLLEY.pause);
}
