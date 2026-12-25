import { distance, length, sub, vec, type Vec2 } from '@hookblast/physics';
import { blasted, goalFor, goalOf, rollBall, swatted, wallsOf, type Flying } from '../sim/beachball';
import { inSight } from '../sim/beam';
import { physicsAt, type Physics } from '../sim/physics';
import { aimAt } from '../sim/queries';
import { flyShot, grenadeFrom } from '../sim/shots';
import { middleOf } from '../sim/sides';
import type { Body, State } from '../sim/state';
import { BODY_RADIUS, DT, FOOTBALL } from '../sim/tuning';
import type { Input, Player, Round, Seat } from '../sim/types';
import { pointing, turnTo } from './hand';
import { reelsIn } from './loot';
import { mindOf, roll, wander, type Mind } from './mind';
import { wantedCrate } from './fight';
import { steer } from './moves';
import { orb } from './orb';
import { swat } from './swat';
import { toss } from './toss';

const REACH = FOOTBALL.radius + BODY_RADIUS;
/** How far ahead a bot pictures the ball, and what comes of a shot. */
const AHEAD = 75;
const AFTER = 70;

const forward = (seat: Seat): number => (seat < 2 ? 1 : -1);

interface Memory { tick: number; seen: Flying[]; paths: Map<number, Flying[]> }
const memories = new WeakMap<Round, Memory>();

/** Where the ball goes from here, one entry per tick, for someone who saw its last touch `late` ticks late. */
function pathOf(round: Round, late: number): Flying[] {
  let memory = memories.get(round);
  if (!memory) memories.set(round, memory = { tick: -1, seen: [], paths: new Map() });
  if (memory.tick !== round.tick) {
    const { position, velocity } = round.ball!;
    memory.tick = round.tick;
    memory.paths.clear();
    memory.seen.unshift({ position: { ...position }, velocity: { ...velocity } });
    memory.seen.length = Math.min(memory.seen.length, 40);
  }
  let path = memory.paths.get(late);
  if (!path) {
    const delay = Math.min(late, memory.seen.length - 1);
    path = foresee(round, memory.seen[delay], delay + AHEAD).slice(delay);
    memory.paths.set(late, path);
  }
  return path;
}

function foresee(round: Round, from: Flying, ticks: number): Flying[] {
  const walls = wallsOf(round);
  const ball = { ...from };
  const path = [{ ...ball }];
  for (let i = 0; i < ticks; i++) {
    rollBall(ball, walls);
    path.push({ ...ball });
  }
  return path;
}

/** What a goal is worth on top of getting all the way there. */
const GOAL = 4000;

/** How good a flight is for a team: a goal beats everything, else how far it gets. */
function worth(round: Round, path: readonly Flying[], way: number): number {
  const { size } = round;
  for (let i = 0; i < path.length; i++) {
    const team = goalFor(path[i].position, size.width);
    if (team !== undefined) return (team ? -1 : 1) * way * (GOAL + size.width - i * 8);
  }
  const { position, velocity } = path[path.length - 1];
  // Near the far goal, a ball in the air is worth more than one on the floor.
  return position.x * way + velocity.x * way * 0.25 + (goalOf(round).bottom - position.y) * 0.25;
}

/** A person's ball is theirs while they are on their way to it. */
function leaves(round: Round, mind: Mind, self: Player, mate: Player, at: Vec2, way: number): boolean {
  const cost = ({ position: { x, y } }: Player) => Math.abs(at.x - way * 50 - x) + ((x - at.x) * way > 0 ? 220 : 0) + Math.abs(at.y - y) * 0.4;
  const mine = cost(self);
  const theirs = cost(mate);
  if (mate.driver.kind === 'human') {
    const going = (at.x - mate.position.x) * mate.velocity.x > 0 && Math.abs(mate.velocity.x) > 60;
    return theirs < 130 || going && theirs < mine + 260 || going && theirs < 420;
  }
  // Swap only for a clear advantage, or both would dither.
  const rival = mindOf(round, mate.seat);
  if (mind.chasing === undefined) return mine === theirs ? self.seat > mate.seat : mine > theirs;
  if (mind.chasing === rival.chasing) return mine === theirs ? self.seat > mate.seat : mine > theirs;
  return mind.chasing ? mine > theirs + 110 : mine > theirs - 110;
}

/** Hook Football, for one tick. */
export function playFootball(round: Round, mind: Mind): Input {
  const { seat, skill } = mind;
  const self = round.players[seat] as Body;
  const mate = round.players[seat ^ 1];
  const ball = round.ball!;
  const way = forward(seat);
  const own = way > 0 ? FOOTBALL.goal.depth : round.size.width - FOOTBALL.goal.depth;
  const input: Input = { move: 0, jump: false, hook: false, fire: false, aim: self.aim };
  const waiting = round.tick < ball.servedAt;
  const path = waiting ? [{ position: ball.position, velocity: ball.velocity }] : pathOf(round, skill.reaction);
  const at = path[Math.min(path.length - 1, 12)].position;

  mind.chasing = !mate || !leaves(round, mind, self, mate, at, way);
  if (waiting) {
    turnTo(mind, sub(ball.position, self.position), skill.turn);
    return { ...input, move: steer(self, mind.chasing ? middleOf(round) - way * 190 : own + way * 260), aim: pointing(mind) };
  }
  // In the own net, or for the right side also flying at it hard.
  const danger = worth(round, path, way) < -80 - round.size.width;
  const close = Math.abs(at.x - self.position.x) < 230 && (at.x - self.position.x) * way > 0 && (at.x - own) * way < 520;
  const run = mind.chasing || danger || close && mate.driver.kind !== 'human' ? pursue(round, self, mind, path, way) : guard(round, self, at, own, way);
  return { ...input, ...run, jump: run.jump && !self.previousJump, ...hands(round, mind, self, path, way, danger) };
}

/** The ball has blown up. Back to the own half for the next kick-off, hopping if it was theirs. */
export function walkBack(round: Round, { seat, last }: Mind): Input {
  const self = round.players[seat] as Body;
  const { spawns, pitch } = round as State;
  const happy = pitch?.cheering === (seat < 2 ? 0 : 1);
  const jump = happy && self.grounded && !self.previousJump && (round.tick + seat * 9) % 24 < 3;
  return { move: steer(self, spawns[seat].x), jump, hook: false, fire: false, aim: last.aim };
}

type Feet = Pick<Input, 'move' | 'jump'>;

/** Between the ball and the own net, further out the further away the ball is. */
function guard(round: Round, self: Player, at: Vec2, own: number, way: number): Feet {
  const away = Math.abs(at.x - own);
  const to = own + way * Math.min(620, Math.max(70, away * 0.42));
  // Up on the sill when the ball comes over high.
  const high = at.y < goalOf(round).bottom - 84 && away < 700 && self.position.y > at.y + 120;
  return { move: steer(self, to), jump: high && self.grounded };
}

/** Ticks until a jump gets this high. Two jumps usually reach about 300 pixels. */
function rise(height: number, { gravity, groundJumpImpulse, airJumpImpulse }: Physics['move']): number {
  const top = groundJumpImpulse ** 2 / 2 / gravity;
  const climb = (impulse: number, up: number) => (impulse - Math.sqrt(Math.max(0, impulse ** 2 - 2 * gravity * up))) / gravity / DT;
  if (height <= 0) return 0;
  return height < top ? climb(groundJumpImpulse, height) : groundJumpImpulse / gravity / DT + climb(airJumpImpulse, height - top);
}

/** Meet the ball from the side of the own net, and run through it. */
function pursue(round: Round, self: Player, mind: Mind, path: readonly Flying[], way: number): Feet {
  const { x, y } = self.position;
  const { move } = physicsAt(round, self.position);
  /** Pixels a runner covers in a tick. */
  const pace = move.groundControlSpeed * DT * 0.92;
  const reading = (tick: number) => mind.misread * Math.min(1, tick / 50);
  let tick = path.findIndex(({ position }, i) => {
    const up = y - position.y - 24;
    return up < 290 && Math.max(Math.abs(position.x + reading(i) - way * 45 - x) / pace, rise(up, move)) <= i + 1;
  });
  if (tick < 0) tick = path.length - 1;
  const meet = path[tick].position;
  const spot = meet.x + reading(tick);
  const now = path[0].position;
  if ((x - now.x) * way > -12) {
    // On the wrong side. Go round it, over the top if it lies in the way.
    const blocked = Math.abs(x - now.x) < 130 && Math.abs(y - now.y) < 90;
    return { move: steer(self, now.x - way * 130), jump: blocked && (self.grounded || self.velocity.y > 0) };
  }
  const up = y - meet.y - 24;
  const near = Math.abs(spot - x) < 170;
  const lift = up > 34 && near && (self.grounded ? tick <= rise(up, move) + 3 : !self.airJumpsUsed && self.velocity.y > -120);
  const early = tick > 14 && near && up > 60;
  return { move: steer(self, early ? spot - way * 70 : spot + way * 40), jump: lift };
}

/** Everything the aiming hand does: shots, hooks and throws. */
function hands(round: Round, mind: Mind, self: Body, path: readonly Flying[], way: number, danger: boolean): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { skill } = mind;
  const rest = { fire: false, hook: false };
  const { move, grenade } = physicsAt(round, self.position, self.mod);
  const now = path[0];
  const gap = distance(now.position, self.position);
  if (self.hauling !== undefined) {
    turnTo(mind, sub(now.position, self.position), skill.turn);
    // Let go once it comes past, or flies the right way fast.
    const flying = now.velocity.x * way;
    const done = gap < REACH + 45 || flying > 700 && round.tick - self.hauling > 10;
    return { ...rest, hook: !done, aim: pointing(mind) };
  }
  if (self.hook.phase === 'flying' || reelsIn(round, mind, self)) return { ...rest, hook: true, aim: pointing(mind) };
  const gift = mind.chasing || danger ? undefined : wantedCrate(round, mind);
  if (gift) {
    const hook = turnTo(mind, sub(gift, self.position), skill.turn) < 0.05 && !self.previousHook;
    if (hook) mind.crateAt = round.tick + 60;
    return { ...rest, hook, aim: pointing(mind) };
  }

  // From beyond the ball, the rope pulls it away from the own net.
  const wrongSide = (self.position.x - now.position.x) * way > 40;
  const far = way > 0 ? round.size.width : 0;
  const jammed = length(now.velocity) < 60 && (now.position.x - far) * way > -400;
  if ((wrongSide || jammed) && gap > REACH + 30 && gap < move.hookLength && round.tick >= Math.max(mind.grabAt, self.haulAgainAt ?? 0) && self.hook.phase === 'idle') {
    if (mind.grabUntil < mind.grabAt) {
      // Not every bot thinks of it every time.
      mind.grabUntil = round.tick;
      if (roll(mind) > 0.25 + skill.tricks * 0.75 + (danger ? 0.2 : 0)) mind.grabAt = round.tick + skill.think;
    }
    if (round.tick >= mind.grabAt) {
      const lead = path[Math.min(path.length - 1, Math.round(gap / (move.hookFireSpeed * DT)))].position;
      const off = turnTo(mind, turned(sub(lead, self.position), mind.miss), skill.turn);
      const hook = off < 0.07 && !self.previousHook;
      if (hook) mind.grabAt = round.tick + 30 + skill.rest;
      return { ...rest, hook, aim: pointing(mind) };
    }
  }

  if (self.weapon === 'boomerang' || self.weapon === 'laser' || self.weapon === 'spear') {
    const before = worth(round, path.slice(0, AFTER), way);
    const hit = swat(round, mind, path.map(({ position }) => position), (to, tick, strength) => {
      const ball = path[Math.min(path.length - 1, Math.round(tick))];
      return worth(round, foresee(round, { position: ball.position, velocity: swatted(ball, to, strength) }, Math.max(1, AFTER - Math.round(tick))), way) - before > (danger ? 60 : 190);
    });
    if (hit) return hit;
  }
  if (self.weapon === 'laser' || self.weapon === 'spear') return zap(round, mind, self);
  if (self.weapon === 'yank') {
    mind.target = markOf(round, self);
    return orb(round, mind);
  }
  if (self.weapon === 'boomerang') {
    mind.target = markOf(round, self);
    return toss(round, mind);
  }
  const ready = !self.cooldown && round.tick >= mind.fireAt;
  const aim = ready ? carrier(round, self) ?? shotAt(round, self, path, way, danger, skill.tricks) : undefined;
  if (!aim) {
    turnTo(mind, sub(now.position, self.position), skill.turn);
    return { ...rest, aim: pointing(mind) };
  }
  const off = turnTo(mind, turned(aim, mind.miss), skill.turn);
  if (off > 0.05) return { ...rest, aim: pointing(mind) };
  mind.fireAt = round.tick + grenade.reload + Math.round(skill.rest * (0.4 + roll(mind) * 0.8) * (danger ? 0.5 : 1));
  mind.miss = wander(mind) * skill.error;
  mind.misread = wander(mind) * skill.misread * 0.5;
  return { ...rest, fire: true, aim: pointing(mind) };
}

const turned = (aim: Vec2, by: number): Vec2 => {
  const angle = Math.atan2(aim.y, aim.x) + by;
  return vec(Math.cos(angle), Math.sin(angle));
};

/** A laser or a spear at a rival, when there is nothing to do with the ball. */
function zap(round: Round, mind: Mind, self: Player): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { skill } = mind;
  const { position } = mind.sights[0][markOf(round, self)];
  // They only tap a spear, so it drops on the way and doesn't get far.
  const way = self.weapon === 'spear' ? aimAt(round, self.position, position, 'spear') : sub(position, self.position);
  const off = turnTo(mind, turned(way ?? sub(position, self.position), mind.miss), skill.turn);
  const fire = !!way && off < 0.05 && !self.cooldown && round.tick >= mind.fireAt && inSight(round, self.position, position);
  if (fire) {
    mind.fireAt = round.tick + Math.round(skill.rest * (0.4 + roll(mind) * 0.8));
    mind.miss = wander(mind) * skill.error;
  }
  return { fire, hook: false, aim: pointing(mind) };
}

/** Whoever has the ball on a rope, or else the nearest rival. */
function markOf(round: Round, self: Player): Seat {
  const cost = ({ position, hauling }: Body) => distance(position, self.position) - (hauling === undefined ? 0 : 1000);
  return (round.players as Body[]).filter(({ seat }) => seat >> 1 !== self.seat >> 1).sort((a, b) => cost(a) - cost(b))[0].seat;
}

/** A hit makes a rival drop the ball. */
function carrier(round: Round, self: Player): Vec2 | undefined {
  const rival = (round.players as Body[]).find(({ seat, hauling }) => hauling !== undefined && seat >> 1 !== self.seat >> 1);
  return rival && distance(rival.position, self.position) < 600 ? aimAt(round, self.position, rival.position) : undefined;
}

/** Where to blast the ball: behind it, or under it to lift it. In its own half a bot takes any clearance. */
function shotAt(round: Round, self: Player, path: readonly Flying[], way: number, danger: boolean, tricks: number): Vec2 | undefined {
  if (distance(path[0].position, self.position) > 800) return undefined;
  const before = worth(round, path.slice(0, AFTER), way);
  const places = [vec(0, 0), vec(-way * 34, 38), ...(tricks > 0.3 ? [vec(-way * 70, 45), vec(-way * 38, 0)] : [])];
  const { speed } = physicsAt(round, self.position, self.mod).grenade;
  let best: Vec2 | undefined;
  let gain = danger ? 60 : 190;
  for (const place of places) {
    let ticks = 0;
    for (let i = 0; i < 3; i++) {
      const spot = path[Math.min(path.length - 1, ticks)].position;
      ticks = Math.round(distance(spot, self.position) / speed / DT);
    }
    const spot = path[Math.min(path.length - 1, ticks)].position;
    const aim = aimAt(round, self.position, { x: spot.x + place.x, y: spot.y + place.y });
    const better = aim ? outcome(round, self, aim, path, way) - before : -Infinity;
    if (better > gain) [best, gain] = [aim, better];
  }
  return best;
}

/** Fire this shot in the mind and follow the ball. */
function outcome(round: Round, self: Player, aim: Vec2, path: readonly Flying[], way: number): number {
  const shot = grenadeFrom(round, self.seat, self.position, aim, self.mod);
  for (let tick = 1; tick < path.length; tick++) {
    const ball = path[tick];
    if (!flyShot(round as State, shot, [{ id: -1, position: ball.position, radius: FOOTBALL.radius }])) continue;
    const { strength, velocity } = blasted(ball, shot.position);
    return strength ? worth(round, foresee(round, { position: ball.position, velocity }, AFTER - Math.min(AFTER, tick)), way) : -Infinity;
  }
  return -Infinity;
}
