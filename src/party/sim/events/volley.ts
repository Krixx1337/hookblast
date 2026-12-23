import {
  add, clamp, clampLength, distance, dot, length, movingCircleContact, normalizeOrZero, RectCollisionWorld, scale, sub, vec,
  type Vec2,
} from '@hookblast/physics';
import { COURT_FLOOR_ROW } from '../arenas/court';
import { ballOff, rallyPace } from '../queries';
import { emit, random, type Body, type State } from '../state';
import { blastFalloff } from '../combat';
import { stagger, type Sweep } from '../motion';
import { blockDistance, breakBlocks, refreshTerrain } from '../terrain';
import { BODY_RADIUS, COUNTDOWN_TICKS, DT, HAMMER, TICK_RATE, TILE, VOLLEY } from '../tuning';
import { WIDTH, type Team } from '../types';
import { equip } from '../weapons';
import type { GameEvent } from '.';

export const teamOf = (seat: number): Team => seat < 2 ? 0 : 1;
/** Which way a team attacks. */
const forward = (team: Team): number => team ? -1 : 1;

export const volley: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    if (round.setup.twist === 'unstable') makeUnstable(round);
    for (const player of round.players) {
      equip(player, 'hammer');
      player.ammo = Infinity;
    }
    round.clock = VOLLEY.seconds * TICK_RATE;
    serve(round, random(round) < 0.5 ? 0 : 1, round.startsAt + 10);
  },
  prepare(round) {
    round.rally.starts = round.players.map(({ position }) => ({ ...position }));
  },
  epilogue(round) {
    keepSides(round);
    playBall(round);
  },
  judge(round) {
    keepSides(round);
    for (const player of round.players) {
      const powered = player.powerUntil !== undefined && round.tick < player.powerUntil;
      if (!powered) {
        player.powerUntil = undefined;
        if (player.weapon !== 'hammer') equip(player, 'hammer');
        player.ammo = Infinity;
      }
    }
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

/** Only the ball gets past the net. Whoever flies into the curtain above it bounces off. */
function keepSides(round: State): void {
  const net = round.blocks.find(({ kind }) => kind === 'net')!;
  for (const { seat, position, velocity } of round.players) {
    const x = teamOf(seat) ? Math.max(position.x, net.x + net.width + BODY_RADIUS) : Math.min(position.x, net.x - BODY_RADIUS);
    if (x === position.x) continue;
    const into = (position.x - x) * velocity.x > 0 ? Math.abs(velocity.x) : 0;
    const way = Math.sign(x - position.x);
    position.x = x;
    velocity.x = 0;
    if (position.y > net.y || into < VOLLEY.curtain.least) continue;
    velocity.x = way * into * VOLLEY.curtain.back;
    emit(round, { type: 'bounce', block: net.id, position: { x: x - way * BODY_RADIUS, y: position.y }, strength: into });
  }
}

function playBall(round: State): void {
  const ball = round.ball!;
  const r = ball.radius;
  const { rally } = round;
  // The centre against walls grown by the ball's radius. Like bodies, it passes anchors.
  const court = new RectCollisionWorld(round.blocks.filter(({ kind, broken }) => !broken && kind !== 'anchor').map(({ x, y, width, height }) => ({
    x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
  })));
  // Players and floor share one timeline: running in after the ball has landed saves nothing.
  const time = DT * rallyPace(round);
  const gravity = VOLLEY.gravity * time;
  const speed = length(ball.velocity);
  // Smashes start fast and lose the excess, so there is a chance to answer.
  ball.velocity = clampLength(ball.velocity, Math.min(VOLLEY.fastest, Math.max(speed * 0.992, Math.min(speed, VOLLEY.cruise))));
  const move = scale(add(ball.velocity, vec(0, gravity / 2)), time);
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
  ball.spin += ball.velocity.x / r * time;

  if (receiver) bump(round, receiver, fraction);
  else if (wall) {
    const floorY = round.setup.twist === 'unstable' ? COURT_FLOOR_ROW * TILE : round.blocks[0].y;
    if (!round.over && wall.normal.y < -0.5 && ball.position.y >= floorY - r - 0.01) return land(round);
    const power = Math.abs(dot(wall.normal, ball.velocity));
    ball.position = add(ball.position, scale(wall.normal, 0.01));
    const off = ballOff(round, ball.position, ball.velocity, wall.normal);
    ball.velocity = off.velocity;
    if (off.bumper) emit(round, { type: 'bounce', block: off.bumper.id, position: { ...ball.position }, strength: length(off.velocity) });
    else if (power > 40) emit(round, { type: 'ball-bounce', position: { ...ball.position }, power });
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
    ball.velocity = vec(forward(team) * 1200 + player.velocity.x * 0.4, 520);
    return touch(round, player.seat, true);
  }
  ball.velocity = vec(
    // Where you stand and run decides whether it is a pass or a return.
    (forward(team) * 330 + normal.x * 340 + player.velocity.x * 0.45) * (stung ? 0.6 : 1),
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
    ball.velocity = vec(pull.x, Math.min(pull.y, 0) - 560);
    player.hookedTo = undefined;
    player.hook.phase = 'retracting';
    rally.tugged = team;
    touch(round, player.seat, false);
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
  ball.velocity = scale(aimed, VOLLEY.smash);
  touch(round, player.seat, true);
  return true;
}

/** A blast takes over the ball's flight: it goes where the blast sends it. */
export function smashBall(round: State, center: Vec2, owner: number): void {
  const { ball } = round;
  if (round.setup.event !== 'volley' || !ball || round.over || round.tick < ball.servedAt) return;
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
  const { ball } = round;
  const position = { ...ball!.position };
  // It bounces on after the last point.
  ball!.position.y -= 0.01;
  ball!.velocity.y *= -0.7;
  const loser: Team = position.x < WIDTH / 2 ? 0 : 1;
  const team: Team = loser ? 0 : 1;
  const { last } = round.rally;
  round.score[team] += 1;
  if (round.setup.twist === 'unstable') {
    const crater = round.blocks.filter((b) => !b.broken && b.kind === 'brittle' && blockDistance(b, position) < TILE * 2.5);
    breakBlocks(round, crater, position);
  }
  emit(round, { type: 'point', team, seat: last !== undefined && teamOf(last) === team ? last : undefined, position });
  const level = round.score[0] === round.score[1];
  if (round.score[team] === VOLLEY.points || !round.clock && !level) finish(round);
  else serve(round, loser, round.tick + VOLLEY.pause);
}

/** Replace the court's top floor layers with breakable brittle tiles above a solid safety floor. */
function makeUnstable(round: State): void {
  const floor = round.blocks[0];
  const [from, to] = [floor.x / TILE, (floor.x + floor.width) / TILE];
  floor.y = (COURT_FLOOR_ROW + 3) * TILE;
  floor.height = TILE;
  round.blocks.push({ id: round.nextId++, kind: 'solid', broken: false, x: 29 * TILE, y: COURT_FLOOR_ROW * TILE, width: 2 * TILE, height: 3 * TILE });
  for (let row = COURT_FLOOR_ROW; row < COURT_FLOOR_ROW + 3; row += 1) {
    for (let col = from; col < to; col += 1) {
      if (col === 29 || col === 30) continue;
      round.blocks.push({ id: round.nextId++, kind: 'brittle', broken: false, x: col * TILE, y: row * TILE, width: TILE, height: TILE });
    }
  }
  refreshTerrain(round);
}
