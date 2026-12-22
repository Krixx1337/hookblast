import {
  add, clamp, clampLength, createCharacterState, distance, dot, RectCollisionWorld, scale,
  movingCircleContact, normalizeOrZero, sub, vec, type Vec2,
} from '@hookblast/physics';
import { botInput } from './bots';
import { gateRadius, gates, net, platforms, spawn } from './maps';
import { move, RADIUS, type Hit } from './motion';
import type { Input, Mode, Player, Round } from './types';

export const names = ['You', 'Pip', 'Zest', 'Mochi'];
const seconds = { playground: 0, ring: 45, volley: 60, race: 50 };

function playerAt(id: number, position: Vec2, score = 0): Player {
  return {
    ...createCharacterState(position), id, score, aim: vec(id % 2 ? -1 : 1, 0),
    cooldown: 0, respawn: 0, shield: 0, coyote: 0, jumpBuffer: 0,
  };
}

function serve(round: Round, direction = 1): void {
  round.ball = { position: vec(640, 225), velocity: vec(direction * 245, -340), radius: 24 };
  round.still = { position: { ...round.ball.position }, ticks: 0 };
  round.grenades = [];
}

export function createRound(mode: Mode, seed = Math.floor(Math.random() * 65536)): Round {
  const players = Array.from({ length: mode === 'playground' ? 2 : 4 }, (_, id) => playerAt(id, spawn(mode, id)));
  const round: Round = {
    mode, seed, players, tick: 0, remaining: seconds[mode] * 60, over: false, result: '',
    platforms: platforms(mode), gates: gates(mode), hits: [], groundedTicks: players.map(() => 0),
    grenades: [], blasts: [],
  };
  if (mode === 'volley') serve(round);
  return round;
}

function announce(round: Round, text: string): void {
  round.notice = { text, until: round.tick + 90 };
}

function finish(round: Round): void {
  round.over = true;
  if (round.mode === 'volley') {
    const diff = round.players[0].score - round.players[2].score;
    round.result = diff === 0 ? 'Draw' : diff > 0 ? 'Your team wins!' : 'Zest & Mochi win';
    return;
  }
  const score = Math.max(...round.players.map(p => p.score));
  let leaders = round.players.filter(p => p.score === score);
  if (round.mode === 'race' && score < round.gates.length * 2) {
    const toGate = (p: Player) => distance(p.position, round.gates[score % round.gates.length]);
    const nearest = Math.min(...leaders.map(toGate));
    leaders = leaders.filter(p => toGate(p) === nearest);
  }
  const winner = leaders[0].id;
  round.result = leaders.length > 1 ? 'Tie for first' : winner === 0 ? 'You win!' : names[winner] + ' wins';
}

function ring(round: Round, hits: Hit[]): void {
  round.hits = round.hits.filter(hit => round.tick - hit.tick < 180);
  for (const hit of hits) {
    round.hits.push({ ...hit, tick: round.tick });
    round.groundedTicks[hit.victim] = 0;
  }
  for (const p of round.players) {
    const { id, position: { x, y } } = p;
    if (p.respawn) continue;
    const fell = x < 0 || x > 1280 || y > 690;
    round.groundedTicks[id] = p.grounded ? round.groundedTicks[id] + 1 : 0;
    if (fell) {
      const best = round.hits.filter(hit => hit.victim === id).sort((a, b) =>
        b.strength - a.strength || b.tick - a.tick || a.attacker - b.attacker)[0];
      if (best) {
        round.players[best.attacker].score++;
        announce(round, names[best.attacker] + ' +1');
      } else {
        p.score--;
        announce(round, names[id] + ' −1');
      }
      p.respawn = 60;
    }
    if (fell || round.groundedTicks[id] === 30) round.hits = round.hits.filter(hit => hit.victim !== id);
  }
}

function race(round: Round): void {
  const { gates } = round;
  for (const p of round.players) {
    if (p.position.y > 690) {
      const start = p.score ? gates[(p.score - 1) % gates.length] : spawn('race', p.id);
      Object.assign(p, playerAt(p.id, start, p.score));
    } else if (distance(p.position, gates[p.score % gates.length]) <= gateRadius) {
      p.score++;
      p.reaction = round.tick;
      if (!p.id && p.score === gates.length) announce(round, 'Final lap!');
    }
  }
  if (round.players.some(p => p.score === gates.length * 2)) finish(round);
}

function volley(round: Round, starts: Vec2[]): void {
  const ball = round.ball!;
  const r = ball.radius;
  for (const player of round.players) {
    const { position, velocity, id } = player;
    const x = id < 2 ? Math.min(position.x, net.x - RADIUS) : Math.max(position.x, net.x + net.width + RADIUS);
    if (x !== position.x) velocity.x = 0;
    position.x = x;
  }

  // Sweep the center against terrain expanded by the ball radius.
  const court = new RectCollisionWorld(round.platforms.map(({ x, y, width, height }) => ({
    x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
  })));
  // Compare player and floor contacts on the same timeline. A player running
  // into range after the ball hits the ground cannot save the point.
  const gravityStep = 800 / 60;
  ball.velocity = clampLength(ball.velocity, 1150);
  const delta = scale(add(ball.velocity, vec(0, gravityStep / 2)), 1 / 60);
  const path = { start: ball.position, end: add(ball.position, delta) };
  const impact = court.castSegment(path.start, path.end);
  let first = impact?.fraction ?? Infinity;
  let receiver: Player | undefined;
  for (const p of round.players) {
    const body = { start: starts[p.id], end: p.position };
    const t = movingCircleContact(path, body, r + RADIUS);
    if (t !== undefined && t < first) {
      first = t;
      receiver = p;
    }
  }
  const fraction = Math.min(1, first);
  ball.position = add(path.start, scale(delta, fraction));
  ball.velocity.y += gravityStep * fraction;
  if (receiver) {
    const p = receiver;
    const start = starts[p.id];
    const contact = add(start, scale(sub(p.position, start), fraction));
    const normal = normalizeOrZero(sub(ball.position, contact));
    const side = p.id < 2 ? 1 : -1;
    const vx = side * 335 + normal.x * 190 + p.velocity.x * 0.3;
    ball.velocity = vec(vx, clamp(-685 + p.velocity.y * 0.35, -845, -510));
  } else if (impact) {
    if (ball.position.y >= net.y + net.height - r - 0.01) {
      const left = ball.position.x > 640;
      for (const p of round.players) if ((p.id < 2) === left) p.score++;
      announce(round, left ? 'Your point!' : 'Point to Zest & Mochi');
      if (!round.remaining || round.players.some(p => p.score === 3)) finish(round);
      else serve(round, left ? 1 : -1);
      return;
    }
    const normal = impact.normal;
    ball.position = add(ball.position, scale(normal, 0.01));
    ball.velocity = sub(ball.velocity, scale(normal, 1.8 * dot(normal, ball.velocity)));
  }

  if (!round.still || distance(round.still.position, ball.position) > r) {
    round.still = { position: { ...ball.position }, ticks: 0 };
  } else if (++round.still.ticks >= 120) {
    if (!round.remaining) finish(round);
    else serve(round, round.tick % 2 ? -1 : 1);
  }
  if (round.tick >= (seconds.volley + 10) * 60) finish(round);
}

export function step(round: Round, input: Input): void {
  if (round.over) return;
  round.tick++;
  if (round.remaining > 0) round.remaining--;
  for (const p of round.players) {
    if (p.respawn && --p.respawn === 0) {
      Object.assign(p, playerAt(p.id, spawn(round.mode, p.id), p.score));
      p.shield = 60;
      round.groundedTicks[p.id] = 0;
    }
  }
  const inputs = round.players.map(p => p.id ? botInput(round, p) : input);
  const starts = round.mode === 'volley' ? round.players.map(p => ({ ...p.position })) : undefined;
  const hits = move(round, inputs);
  if (round.mode === 'playground') return;
  if (starts) return volley(round, starts);
  if (round.mode === 'ring') ring(round, hits);
  else race(round);
  if (!round.remaining) finish(round);
}
