import {
  add, distance, dot, length, movingCircleContact, normalizeOrZero, scale, sub, vec,
  type Vec2,
} from '@hookblast/physics';
import { middleOf, roofOf } from '../sides';
import { emit, random, teamOf, type Body, type State } from '../state';
import { blastFalloff } from '../combat';
import { dropBall, dropHook, heave, tug, type Pull } from '../hooks';
import { hookPasses, stagger, type Sweep } from '../motion';
import { rallyHeat, rallyPace } from '../queries';
import { BALL_BLAST, BODY_RADIUS, COUNTDOWN_TICKS, HOLD_TICKS, TICK_RATE, VOLLEY } from '../tuning';
import type { Team, WeaponId } from '../types';
import { courtOf, fly, heated, isFloor, launch, netTop, rebound, smashOf, swatted } from '../volleyball';
import type { GameEvent, Push } from '.';

/** Which way a team attacks. */
const forward = (team: Team): number => team ? -1 : 1;

export const volley: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    if (!round.rules.practice) round.clock = VOLLEY.seconds * TICK_RATE;
    serve(round, random(round) < 0.5 ? 0 : 1, round.startsAt + 10);
  },
  prepare(round) {
    round.rally.starts = round.players.map(({ position }) => ({ ...position }));
  },
  again: round => serve(round, 0, round.tick + VOLLEY.pause),
  epilogue: playBall,
  push,
  judge(round) {
    if (round.tick <= round.startsAt) return;
    if (round.clock) round.clock -= 1;
    else if (!round.rules.practice) round.rally.overtime += 1;
    if (round.tick >= round.ball!.servedAt) playBall(round);
    if (!round.over && round.rally.overtime >= VOLLEY.overtime * TICK_RATE) finish(round);
  },
};

/** To this team, or to the other one when nobody plays for it, as in practice. */
function serve(round: State, wanted: Team, at: number): void {
  const team = round.players.some(({ seat }) => teamOf(seat) === wanted) ? wanted : wanted ? 0 : 1;
  const { gap, gravity, radius, toss } = VOLLEY;
  // Low enough that the highest toss stays off the roof.
  const room = radius + gap + (toss.least + toss.more) ** 2 / 2 / gravity;
  const [x, y] = [middleOf(round), Math.max(roofOf(round) + room, netTop(round) - VOLLEY.serve)];
  letGo(round);
  round.ball = {
    position: { x, y }, radius, spin: 0, servedAt: at,
    velocity: vec(-forward(team) * (200 + random(round) * 130), -toss.least - random(round) * toss.more),
  };
  round.rally = { ...round.rally, touches: 0, last: undefined, half: undefined, crossed: 0, pace: 1, stillAt: { x, y }, stillTicks: 0 };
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
  heatUp(round);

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

/** Counts it once the ball is all the way over. The serve starts in the middle, so where that goes is no crossing. */
function heatUp(round: State): void {
  const { ball, rally } = round;
  const over = ball!.position.x - middleOf(round);
  if (round.over || Math.abs(over) < ball!.radius) return;
  const half: Team = over < 0 ? 0 : 1;
  if (rally.half !== undefined && rally.half !== half) rally.crossed += 1;
  rally.half = half;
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
  const { lift, way, side, run } = VOLLEY.bump;
  const ran = player.velocity.x * run;
  // From on top it can't pop up, but it is no smash either.
  if (normal.y > 0.35) return touch(round, player.seat, vec(forward(team) * VOLLEY.nudge.x + ran, VOLLEY.nudge.y), false);
  // Where you stand and run decides whether it is a pass or a return.
  touch(round, player.seat, vec((forward(team) * way + normal.x * side + ran) * (stung ? 0.6 : 1), -lift), false);
}

/** Everything that sends the ball somewhere goes through here, and takes it off any hook. */
function touch(round: State, seat: number, way: Vec2, smash: boolean, weapon?: WeaponId): void {
  const ball = round.ball!;
  letGo(round);
  const { position, velocity } = Object.assign(ball, launch(round, ball, way, smash));
  round.rally.touches += 1;
  round.rally.last = seat;
  round.rally.pace = heated(round, VOLLEY.heat.pace);
  emit(round, { type: 'touch', seat, position: { ...position }, power: length(velocity), smash, heat: rallyHeat(round), ...(weapon && { weapon }) });
}

/** Hook the ball on your own half like a rival: it is pulled in, pulls back a little, and keeps its speed when let go. */
export function hookVolleyball(round: State, sweeps: readonly Sweep[]): void {
  const { ball } = round;
  if (round.setup.event !== 'volley' || !ball) return;
  const ours = ({ seat }: Body): boolean => (ball.position.x - middleOf(round)) * forward(teamOf(seat)) <= 0;
  if (round.over || round.tick < ball.servedAt) return letGo(round);
  for (const sweep of sweeps) {
    const { player } = sweep;
    if (!ours(player) || !hookPasses(sweep, ball.position, ball.radius + 8)) continue;
    touch(round, player.seat, ball.velocity, false);
    player.hauling = round.tick;
    player.hookedTo = undefined;
    player.hook.phase = 'attached';
  }
  // The later in a rally, the faster the ball really is.
  const pace = rallyPace(round);
  const caught = { position: ball.position, velocity: scale(ball.velocity, pace) };
  const pulls: Pull[] = [];
  for (const player of round.players) {
    if (player.hauling === undefined) continue;
    if (player.hook.phase === 'idle') dropBall(round, player);
    else if (!ours(player) || round.tick - player.hauling >= HOLD_TICKS) {
      dropHook(round, player);
      emit(round, { type: 'hook', seat: player.seat, action: 'release', position: { ...ball.position } });
    } else {
      player.hook.position = { ...ball.position };
      pulls.push(...tug(round, player, caught));
    }
  }
  if (!pulls.length) return;
  heave(pulls);
  ball.velocity = scale(caught.velocity, 1 / pace);
}

function letGo(round: State): void {
  for (const player of round.players) if (player.hauling !== undefined) dropHook(round, player);
}

/** A blast takes over the ball's flight: it goes where the blast sends it. A hit goes where it is aimed (Mario Party style!). */
function push(round: State, { by, weapon, ...how }: Push): void {
  const ball = round.ball!;
  if (round.over || round.tick < ball.servedAt) return;
  if ('way' in how) {
    const { way, strength } = how;
    // Nobody reaches over the net.
    if ((ball.position.x - middleOf(round)) * forward(teamOf(by)) > ball.radius + 16) return;
    return touch(round, by, swatted(round, ball, way, strength), strength > 0.5, weapon);
  }
  const offset = sub(ball.position, how.blast);
  const strength = blastFalloff(length(offset) - ball.radius / 2, BALL_BLAST);
  if (!strength) return;
  const direction = length(offset) ? normalizeOrZero(offset) : vec(0, -1);
  // A little lift carries a level hit over the net. From above it stays a spike.
  const aimed = normalizeOrZero(vec(direction.x, direction.y - 0.22 * Math.abs(direction.x)));
  touch(round, by, add(scale(ball.velocity, 1 - 0.75 * strength), scale(aimed, smashOf(round) * strength)), strength > 0.5, weapon);
}

function land(round: State): void {
  const { ball } = round;
  const position = { ...ball!.position };
  // It bounces on after the last point.
  ball!.position.y -= 0.01;
  ball!.velocity.y *= -0.7;
  const loser: Team = position.x < middleOf(round) ? 0 : 1;
  const team: Team = loser ? 0 : 1;
  const { last } = round.rally;
  const { practice } = round.rules;
  if (!practice) round.score[team] += 1;
  emit(round, { type: 'point', team, seat: last !== undefined && teamOf(last) === team ? last : undefined, position });
  const level = round.score[0] === round.score[1];
  if (!practice && (round.score[team] === VOLLEY.points || !round.clock && !level)) finish(round);
  else serve(round, loser, round.tick + VOLLEY.pause);
}
