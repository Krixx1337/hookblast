import {
  add, clamp, distance, dot, length, movingCircleContact, normalizeOrZero, scale, sub, vec,
  type Vec2,
} from '@hookblast/physics';
import { emit, random, teamOf, type Body, type State } from '../state';
import { blastFalloff } from '../combat';
import { stagger, type Sweep } from '../motion';
import { BALL_BLAST, BODY_RADIUS, COUNTDOWN_TICKS, HAMMER, TICK_RATE, VOLLEY } from '../tuning';
import { WIDTH, type Team } from '../types';
import { courtOf, fly, isFloor, rebound } from '../volleyball';
import type { GameEvent } from '.';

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
  round.ball = {
    position: { x, y }, radius: VOLLEY.radius, spin: 0, servedAt: at,
    velocity: vec(-forward(team) * (200 + random(round) * 130), -300 - random(round) * 80),
  };
  round.rally = { ...round.rally, touches: 0, last: undefined, tugged: undefined, stillAt: { x, y }, stillTicks: 0 };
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
  for (const player of round.over ? [] : round.players) {
    const contact = movingCircleContact(path, { start: rally.starts[player.seat], end: player.position }, r + BODY_RADIUS);
    if (contact !== undefined && contact < first) [first, receiver] = [contact, player];
  }
  const fraction = Math.min(1, first);
  ball.position = add(path.start, scale(move, fraction));
  ball.velocity = speedAt(fraction);
  ball.spin += move.x / r;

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
function touch(round: State, seat: number, { x, y }: Vec2, smash: boolean): void {
  const ball = round.ball!;
  const velocity = ball.velocity = vec(x, Math.max(y, -VOLLEY.rise));
  ball.smashed = smash;
  const { position } = ball;
  round.rally.touches += 1;
  round.rally.last = seat;
  emit(round, { type: 'touch', seat, position: { ...position }, power: length(velocity), smash });
}

/**
 * Hook the ball on your own side to yank it back towards you: the last-second save. Each side gets one
 * until the ball crosses the net, or a lead could be kept by yanking the ball forever.
 */
export function tugBall(round: State, sweeps: readonly Sweep[]): void {
  const { ball } = round;
  if (round.setup.event !== 'volley' || !ball || round.over || round.tick < ball.servedAt) return;
  const { rally } = round;
  if (rally.tugged !== undefined && (ball.position.x - WIDTH / 2) * forward(rally.tugged) > 0) rally.tugged = undefined;
  for (const { player, from, to } of sweeps) {
    const team = teamOf(player.seat);
    if (rally.tugged === team || (ball.position.x - WIDTH / 2) * forward(team) > 0) continue;
    const still = { start: ball.position, end: ball.position };
    if (movingCircleContact({ start: from, end: to }, still, ball.radius + 8) === undefined) continue;
    const pull = scale(normalizeOrZero(sub(player.position, ball.position)), 480);
    player.hookedTo = undefined;
    player.hook.phase = 'retracting';
    rally.tugged = team;
    touch(round, player.seat, vec(pull.x, Math.min(pull.y, 0) - 560), false);
  }
}

/** A hammer bonk spikes the beach ball straight where you aim (Mario Party style!). */
export function spikeBall(round: State, player: Body): boolean {
  const { ball } = round;
  if (!ball || round.over || round.tick < ball.servedAt) return false;
  const team = teamOf(player.seat);
  if ((ball.position.x - WIDTH / 2) * forward(team) > ball.radius + 16) return false;
  const offset = sub(ball.position, player.position);
  const dist = length(offset);
  if (dist > HAMMER.range + ball.radius + 16) return false;
  const spread = HAMMER.halfAngle + Math.atan2(ball.radius, Math.max(1, dist));
  const facing = dist < ball.radius + BODY_RADIUS * 2 || dot(normalizeOrZero(offset), player.aim) >= Math.cos(spread);
  if (!facing) return false;
  const high = ball.position.y < 640;
  const lift = high && player.aim.y > 0.15 ? 0 : -0.28 * Math.abs(player.aim.x);
  const aimed = normalizeOrZero(vec(player.aim.x, player.aim.y + lift));
  touch(round, player.seat, scale(aimed, VOLLEY.smash), true);
  return true;
}

/** A blast takes over the ball's flight: it goes where the blast sends it. */
export function smashBall(round: State, center: Vec2, owner: number): void {
  const { ball } = round;
  if (round.setup.event !== 'volley' || !ball || round.over || round.tick < ball.servedAt) return;
  const offset = sub(ball.position, center);
  const strength = blastFalloff(length(offset) - ball.radius / 2, BALL_BLAST);
  if (!strength) return;
  const direction = length(offset) ? normalizeOrZero(offset) : vec(0, -1);
  // A little lift carries a level hit over the net. From above it stays a spike.
  const aimed = normalizeOrZero(vec(direction.x, direction.y - 0.22 * Math.abs(direction.x)));
  touch(round, owner, add(scale(ball.velocity, 1 - 0.75 * strength), scale(aimed, VOLLEY.smash * strength)), strength > 0.5);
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
