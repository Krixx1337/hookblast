import {
  add, clamp, clampLength, distance, dot, length, movingCircleContact, normalizeOrZero, RectCollisionWorld, scale, sub, vec,
  type Vec2,
} from '@hookblast/physics';
import { emit, random, type Body, type State } from '../state';
import { blastFalloff } from '../combat';
import { BODY_RADIUS, COUNTDOWN_TICKS, DT, TICK_RATE, VOLLEY } from '../tuning';
import type { Team } from '../types';
import type { GameEvent } from '.';

export const teamOf = (seat: number): Team => seat < 2 ? 0 : 1;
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
  judge(round) {
    keepSides(round);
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
  round.rally = { ...round.rally, touches: 0, last: undefined, stillAt: { x, y }, stillTicks: 0 };
  round.shots = [];
  emit(round, { type: 'serve', team });
}

function finish(round: State): void {
  round.over = true;
  const lead = round.score[0] - round.score[1];
  round.winners = lead ? round.players.map(({ seat }) => seat).filter(seat => teamOf(seat) === (lead > 0 ? 0 : 1)) : [];
  emit(round, { type: 'over' });
}

function keepSides(round: State): void {
  const net = round.blocks.find(({ kind }) => kind === 'net')!;
  for (const { seat, position, velocity } of round.players) {
    const x = teamOf(seat) ? Math.max(position.x, net.x + net.width + BODY_RADIUS) : Math.min(position.x, net.x - BODY_RADIUS);
    if (x === position.x) continue;
    position.x = x;
    velocity.x = 0;
  }
}

function playBall(round: State): void {
  const ball = round.ball!;
  const r = ball.radius;
  const { rally } = round;
  // The centre against walls grown by the ball's radius.
  const court = new RectCollisionWorld(round.blocks.map(({ x, y, width, height }) => ({
    x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
  })));
  // Players and floor share one timeline: running in after the ball has landed saves nothing.
  const gravity = VOLLEY.gravity * DT;
  const speed = length(ball.velocity);
  // Smashes start fast and lose the excess, so there is a chance to answer.
  ball.velocity = clampLength(ball.velocity, Math.min(VOLLEY.fastest, Math.max(speed * 0.992, Math.min(speed, 900))));
  const move = scale(add(ball.velocity, vec(0, gravity / 2)), DT);
  const path = { start: ball.position, end: add(ball.position, move) };
  const wall = court.castSegment(path.start, path.end);
  let first = wall?.fraction ?? Infinity;
  let receiver: Body | undefined;
  for (const player of round.players) {
    const contact = movingCircleContact(path, { start: rally.starts[player.seat], end: player.position }, r + BODY_RADIUS);
    if (contact !== undefined && contact < first) [first, receiver] = [contact, player];
  }
  const fraction = Math.min(1, first);
  ball.position = add(path.start, scale(move, fraction));
  ball.velocity.y += gravity * fraction;
  ball.spin += ball.velocity.x / r * DT;

  if (receiver) bump(round, receiver, fraction);
  else if (wall) {
    const floor = round.blocks[0];
    if (ball.position.y >= floor.y - r - 0.01) return land(round);
    const power = Math.abs(dot(wall.normal, ball.velocity));
    ball.position = add(ball.position, scale(wall.normal, 0.01));
    ball.velocity = sub(ball.velocity, scale(wall.normal, 1.8 * dot(wall.normal, ball.velocity)));
    if (power > 40) emit(round, { type: 'ball-bounce', position: { ...ball.position }, power });
  }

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
  // Long rallies speed up until somebody misses.
  const heat = 1 + clamp((round.rally.touches - 5) * 0.03, 0, 0.35);
  ball.velocity = vec(
    (forward(teamOf(player.seat)) * 335 + normal.x * 190 + player.velocity.x * 0.3) * heat,
    clamp(-685 + player.velocity.y * 0.35, -845, -510),
  );
  touch(round, player.seat, false);
}

function touch(round: State, seat: number, smash: boolean): void {
  const { position, velocity } = round.ball!;
  round.rally.touches += 1;
  round.rally.last = seat;
  emit(round, { type: 'touch', seat, position: { ...position }, power: length(velocity), smash });
}

/** A blast takes over the ball's flight: it goes where the blast sends it. */
export function smashBall(round: State, center: Vec2, owner: number): void {
  const { ball } = round;
  if (!ball || round.tick < ball.servedAt) return;
  const offset = sub(ball.position, center);
  const strength = blastFalloff(length(offset) - ball.radius / 2);
  if (!strength) return;
  const direction = length(offset) ? normalizeOrZero(offset) : vec(0, -1);
  // A little lift carries a level hit over the net. From above it stays a spike.
  const aimed = normalizeOrZero(vec(direction.x, direction.y - 0.22 * Math.abs(direction.x)));
  ball.velocity = add(scale(ball.velocity, 1 - 0.75 * strength), scale(aimed, VOLLEY.smash * strength));
  touch(round, owner, strength > 0.5);
}

function land(round: State): void {
  const position = { ...round.ball!.position };
  const loser: Team = position.x < 640 ? 0 : 1;
  const team: Team = loser ? 0 : 1;
  const { last } = round.rally;
  round.score[team] += 1;
  emit(round, { type: 'point', team, seat: last !== undefined && teamOf(last) === team ? last : undefined, position });
  const level = round.score[0] === round.score[1];
  if (round.score[team] === VOLLEY.points || !round.clock && !level) finish(round);
  else serve(round, loser, round.tick + VOLLEY.pause);
}
