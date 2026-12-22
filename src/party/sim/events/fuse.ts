import {
  add, clamp, clampLength, dot, length, movingCircleContact, normalizeOrZero, RectCollisionWorld, scale, sub, vec,
} from '@hookblast/physics';
import { emit, random, type Body, type State } from '../state';
import { stagger } from '../motion';
import { BODY_RADIUS, COUNTDOWN_TICKS, DT, FUSE, TICK_RATE, VOLLEY } from '../tuning';
import { WIDTH, type Team } from '../types';
import type { GameEvent } from '.';
import { teamOf } from './volley';

/** Which way a team attacks. */
const forward = (team: Team): number => (team ? -1 : 1);

export const fuse: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.clock = FUSE.seconds * TICK_RATE;
    serve(round, random(round) < 0.5 ? 0 : 1, round.startsAt + 10);
  },
  prepare(round) {
    round.rally.starts = round.players.map(({ position }) => ({ ...position }));
  },
  epilogue(round) {
    keepSides(round);
    playBomb(round);
  },
  judge(round) {
    keepSides(round);
    if (round.tick <= round.startsAt) return;
    if (round.clock) round.clock -= 1;
    else round.rally.overtime += 1;
    const ball = round.ball!;
    if (round.tick >= ball.servedAt) {
      playBomb(round);
      if (ball.fuse !== undefined) {
        ball.fuse -= 1;
        if (ball.fuse <= 0) detonate(round);
      }
    }
    if (!round.over && round.rally.overtime >= FUSE.overtime * TICK_RATE) finish(round);
  },
};

function serve(round: State, team: Team, at: number): void {
  const { x, y } = VOLLEY.serve;
  const fuseMax = FUSE.minFuse + Math.floor(random(round) * (FUSE.maxFuse - FUSE.minFuse));
  round.ball = {
    position: { x, y },
    radius: VOLLEY.radius,
    spin: 0,
    servedAt: at,
    velocity: vec(-forward(team) * (180 + random(round) * 110), -260 - random(round) * 70),
    fuse: fuseMax,
    fuseMax,
  };
  round.rally = { ...round.rally, touches: 0, last: undefined, tugged: undefined, stillAt: { x, y }, stillTicks: 0 };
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

function playBomb(round: State): void {
  const ball = round.ball!;
  const r = ball.radius;
  const { rally } = round;
  const court = new RectCollisionWorld(round.blocks.filter(({ kind }) => kind !== 'anchor').map(({ x, y, width, height }) => ({
    x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
  })));
  const gravity = VOLLEY.gravity * DT;
  const speed = length(ball.velocity);
  ball.velocity = clampLength(ball.velocity, Math.min(VOLLEY.fastest, Math.max(speed * 0.992, Math.min(speed, VOLLEY.cruise))));
  const move = scale(add(ball.velocity, vec(0, gravity / 2)), DT);
  const path = { start: ball.position, end: add(ball.position, move) };
  const wall = court.castSegment(path.start, path.end);
  let first = wall?.fraction ?? Infinity;
  let receiver: Body | undefined;
  for (const player of round.over ? [] : round.players) {
    const contact = movingCircleContact(path, { start: rally.starts[player.seat], end: player.position }, r + BODY_RADIUS);
    if (contact !== undefined && contact < first) [first, receiver] = [contact, player];
  }
  const fraction = Math.min(1, first);
  ball.position = add(path.start, scale(move, fraction));
  ball.velocity.y += gravity * fraction;
  ball.spin += ball.velocity.x / r * DT;

  if (receiver) bump(round, receiver, fraction);
  else if (wall) {
    const power = Math.abs(dot(wall.normal, ball.velocity));
    ball.position = add(ball.position, scale(wall.normal, 0.01));
    ball.velocity = sub(ball.velocity, scale(wall.normal, (1 + FUSE.bounce) * dot(wall.normal, ball.velocity)));
    if (power > 40) emit(round, { type: 'ball-bounce', position: { ...ball.position }, power });
  }
}

function bump(round: State, player: Body, fraction: number): void {
  const ball = round.ball!;
  const start = round.rally.starts[player.seat];
  const contact = add(start, scale(sub(player.position, start), fraction));
  const normal = normalizeOrZero(sub(ball.position, contact));
  const incoming = ball.velocity;
  const team = teamOf(player.seat);
  const last = round.rally.last;
  const stung = length(incoming) > VOLLEY.sting && last !== undefined && teamOf(last) !== team;
  if (stung) {
    player.velocity = add(player.velocity, vec(incoming.x * 0.55, -160));
    stagger(player, 520);
  }
  if (normal.y > 0.35) {
    ball.velocity = vec(forward(team) * 1200 + player.velocity.x * 0.4, 520);
    return touch(round, player.seat, true);
  }
  const heat = 1 + clamp((round.rally.touches - 2) * 0.05, 0, 0.6);
  ball.velocity = vec(
    (forward(team) * 330 + normal.x * 340 + player.velocity.x * 0.45) * heat * (stung ? 0.6 : 1),
    clamp(-1000 + player.velocity.y * 0.35, -1180, -800),
  );
  touch(round, player.seat, false);
}

function touch(round: State, seat: number, smash: boolean): void {
  const { position, velocity } = round.ball!;
  round.rally.touches += 1;
  round.rally.last = seat;
  emit(round, { type: 'touch', seat, position: { ...position }, power: length(velocity), smash });
}

function detonate(round: State): void {
  const ball = round.ball!;
  const position = { ...ball.position };
  const owner = round.rally.last ?? 0;
  emit(round, { type: 'blast', position, radius: 220, weapon: 'grenade', owner });
  const loser: Team = position.x < WIDTH / 2 ? 0 : 1;
  const winner: Team = loser ? 0 : 1;
  const { last } = round.rally;
  round.score[winner] += 1;
  emit(round, {
    type: 'point',
    team: winner,
    seat: last !== undefined && teamOf(last) === winner ? last : undefined,
    position,
  });
  const level = round.score[0] === round.score[1];
  if (round.score[winner] === FUSE.points || !round.clock && !level) {
    ball.velocity.y = Math.min(ball.velocity.y, -420);
    finish(round);
  } else {
    serve(round, loser, round.tick + VOLLEY.pause);
  }
}
