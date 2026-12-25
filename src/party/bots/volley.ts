import { distance, scale, sub, vec, type RectCollisionWorld, type Vec2 } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { BODY_RADIUS, DT, VOLLEY } from '../sim/tuning';
import { aimAt, rallyPace, orbOf } from '../sim/queries';
import { middleOf } from '../sim/sides';
import type { Body, State } from '../sim/state';
import type { Input, Player, Round, Seat } from '../sim/types';
import { courtOf, forecast, netTop, swatted } from '../sim/volleyball';
import { pointing, turnTo } from './hand';
import { mindOf, roll, wander, type Mind } from './mind';
import { steer } from './moves';
import { callsBack, swat } from './swat';

/** Heights of a standing player, and of a ball resting on their head. */
const standing = (round: Round): number => round.blocks[0].y - BODY_RADIUS;
const bumping = (round: Round): number => standing(round) - VOLLEY.radius - BODY_RADIUS;

const forward = (seat: Seat): number => (seat < 2 ? 1 : -1);
const homeSide = (round: Round, seat: Seat, x: number): boolean => (x < middleOf(round)) === (seat < 2);

const courts = new WeakMap<Round, RectCollisionWorld>();

/** Walls don't move here, so one look per round will do. */
function wallsOf(round: Round): RectCollisionWorld {
  let court = courts.get(round);
  if (!court) courts.set(round, court = courtOf(round));
  return court;
}

const paths = new WeakMap<Round, { tick: number; path: Vec2[] }>();

/** The ball's path from here, worked out once a tick for everyone. */
function pathOf(round: Round): Vec2[] {
  const known = paths.get(round);
  if (known?.tick === round.tick) return known.path;
  const path = forecast(round, round.ball!, wallsOf(round));
  paths.set(round, { tick: round.tick, path });
  return path;
}

/** Where and when the ball comes down to bumping height. */
export interface Drop {
  x: number;
  ticks: number;
}

function dropOf(round: Round): Drop {
  const path = pathOf(round);
  const low = bumping(round);
  const first = path.findIndex(({ y }, i) => i > 0 && y >= low && y > path[i - 1].y);
  const ticks = first < 0 ? path.length - 1 : first;
  return { x: path[ticks].x, ticks: ticks + Math.max(0, round.ball!.servedAt - round.tick) };
}

/** Ticks a player needs to get under a spot, coming down first when in the air. */
const need = (round: Round, { position }: Player, x: number): number =>
  Math.max(0, Math.abs(position.x - x) - 32) / (physicsAt(round, position).move.groundControlSpeed * DT * 0.9) + Math.max(0, standing(round) - position.y) / 9;
const reaches = (round: Round, player: Player, { x, ticks }: Drop): boolean => need(round, player, x) < ticks;

/** Whether this ball is mine. People get first call on what they can reach and go for. */
export function isMine(round: Round, seat: Seat, drop: Drop): boolean {
  const self = round.players[seat];
  const mate = round.players[seat ^ 1];
  const gap = drop.x - mate.position.x;
  if (mate.driver.kind === 'human') {
    // One that comes right down to them is theirs, even if they sleep through it.
    const there = Math.abs(gap) < 65;
    const going = mate.velocity.x * gap > 0 && Math.abs(mate.velocity.x) > 60;
    const mine = need(round, self, drop.x);
    const theirs = need(round, mate, drop.x);
    // Step in immediately if we're clearly closer and they aren't running for it; otherwise give them room while there's time.
    return !(there || reaches(round, mate, drop) && (going || theirs <= mine + 6 && drop.ticks > mine + 16));
  }
  const mine = need(round, self, drop.x);
  const theirs = need(round, mate, drop.x);
  return mine === theirs ? Math.abs(drop.x - self.position.x) < Math.abs(gap) || seat < mate.seat && self.position.x === mate.position.x : mine < theirs;
}

/** Sky Volley, for one tick. */
export function playVolley(round: Round, mind: Mind): Input {
  const { seat, skill, style } = mind;
  const self = round.players[seat];
  const ball = round.ball!;
  const way = forward(seat);
  /** Also how wide a half is. */
  const middle = middleOf(round);
  const input: Input = { move: 0, jump: false, hook: false, fire: false, aim: self.aim };

  // Someone touched it: read the new flight, a little late and a little wrong.
  const ballNow = `${(round as State).rally.touches} ${ball.servedAt}`;
  if (ballNow !== mind.read) {
    mind.read = ballNow;
    mind.startledUntil = round.tick + skill.reaction;
    // Nobody reads a smash as well as a lob, but keep the error bounded so fast shots are still playable.
    mind.misread = wander(mind) * skill.misread * Math.min(1.4, Math.max(0.6, Math.hypot(ball.velocity.x, ball.velocity.y) / 900));
    mind.miss = wander(mind) * skill.error;
    mind.smashing = roll(mind) < skill.tricks * (0.35 + style.blasts * 0.6);
    mind.runUp = roll(mind) < 0.45 + skill.tricks * 0.5;
  }
  if ((self as Body).hauling !== undefined) return { ...input, ...reel(round, mind, self as Body) };
  turnTo(mind, sub(ball.position, self.position), skill.turn);
  if (round.tick < mind.startledUntil) return { ...input, move: mind.last.move, aim: pointing(mind) };

  const drop = dropOf(round);
  const mate = round.players[seat ^ 1];
  // Theirs while it is on their hook. Close by, for whatever comes of it.
  if ((mate as Body).hauling !== undefined) return { ...input, move: steer(self, mate.position.x - way * 150), aim: pointing(mind) };
  // Cover the opposite zone from a human partner; between bots, the careful one stays back.
  const humanFront = Math.abs(mate.position.x - middle) < middle * 0.52;
  const care = mate.driver.kind === 'human' ? 0 : style.caution - mindOf(round, mate.seat).style.caution;
  const front = mate.driver.kind === 'human' ? !humanFront : care < 0 || care === 0 && seat < mate.seat;
  let to = middle - way * middle * (front ? 0.34 : 0.72);
  let jump = false;
  if (homeSide(round, seat, drop.x)) {
    if (isMine(round, seat, drop)) {
      // The misreading shrinks as the ball gets closer, so late touches still connect.
      const sure = Math.min(1, 0.15 + drop.ticks / 70);
      const x = drop.x + mind.misread * sure;
      to = x - way * 16;
      // From deep in the court only a run-up carries the ball over the net.
      if (mind.runUp && Math.abs(x - middle) > 230) to = drop.ticks > 10 ? x - way * 62 : x + way * 60;
      const meet = mind.smashing && !self.cooldown ? spikeAt(round, seat) : undefined;
      if (meet) {
        to = meet.x - way * 95;
        jump = self.grounded ? meet.ticks < 30 : self.airJumpsUsed === 0 && meet.ticks < 13 && self.velocity.y > -250;
      }
    } else if (mate.driver.kind === 'human') {
      // Cover the other half of our court so a deflection or deep lob doesn't land unguarded.
      const coverBack = Math.abs(drop.x - middle) < middle * 0.5;
      to = middle - way * middle * (coverBack ? 0.74 : 0.32);
    } else {
      // Behind another bot for whatever slips through.
      to = drop.x - way * 75;
      if (to < 30 || to > round.size.width - 30) to = drop.x + way * 150;
    }
  }
  return { ...input, move: steer(self, to), jump: jump && !self.previousJump, ...shoot(round, mind, self, drop) };
}

/** With the ball on the hook: get under it so that it bounces off over the net, or let go when it flies there by itself. */
function reel(round: Round, mind: Mind, self: Body): Partial<Input> {
  const path = pathOf(round);
  const over = !homeSide(round, mind.seat, path[path.length - 1].x);
  return { aim: pointing(mind), move: steer(self, round.ball!.position.x - forward(mind.seat) * 16), hook: !(over && round.tick - self.hauling! > 4) };
}

/** Where the ball can be met in the air on this side, high enough to spike it over. */
function spikeAt(round: Round, seat: Seat): Drop | undefined {
  const path = pathOf(round);
  const net = netTop(round);
  const ticks = path.findIndex(({ x, y }, i) => i > 8 && y > net - 150 && y < net - 40 && y > path[i - 1].y && homeSide(round, seat, x));
  return ticks < 0 ? undefined : { x: path[ticks].x, ticks };
}

/** Whether a hit then would bring the ball down on the other side. */
function carries(round: Round, seat: Seat, way: Vec2, tick: number, strength: number): boolean {
  const path = pathOf(round);
  const i = Math.min(path.length - 2, Math.round(tick));
  if (i < 0 || !homeSide(round, seat, path[i].x)) return false;
  const position = path[i];
  const { x, y } = swatted(round, { position, velocity: scale(sub(path[i + 1], position), 1 / DT / rallyPace(round)) }, way, strength);
  const flight = forecast(round, { position, velocity: vec(x, Math.max(y, -VOLLEY.rise)), smashed: strength > 0.5 }, wallsOf(round));
  return !homeSide(round, seat, flight[flight.length - 1].x);
}

/** Hammer-spike the ball when in reach, or hook a ball nobody can catch. */
function shoot(round: Round, mind: Mind, self: Player, drop: Drop): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { seat, skill } = mind;
  const path = pathOf(round);
  const ball = round.ball!;
  const way = forward(seat);
  const wait = { fire: false, hook: false };
  if (round.tick < ball.servedAt || !homeSide(round, seat, ball.position.x)) return { ...wait, aim: pointing(mind) };
  // Out of everyone's reach: any touch beats none.
  const lost = homeSide(round, seat, drop.x) && ![self, round.players[seat ^ 1]].some(player => reaches(round, player, drop)) && drop.ticks < 42;
  if (lost && skill.tricks > 0.05 && self.hook.phase === 'idle' && distance(ball.position, self.position) < 460) {
    const off = turnTo(mind, sub(path[Math.min(path.length - 1, 5)], self.position), skill.turn);
    return { fire: false, hook: off < 0.08 && !self.previousHook, aim: pointing(mind) };
  }
  if (self.hook.phase === 'flying') return { fire: false, hook: true, aim: pointing(mind) };
  if (self.cooldown || round.tick < mind.fireAt) return { ...wait, aim: pointing(mind) };

  const dist = distance(ball.position, self.position);
  if (self.weapon === 'grenade') {
    if (dist > 650) return { ...wait, aim: pointing(mind) };
    const lead = path[Math.min(path.length - 1, Math.round(dist / physicsAt(round, self.position, self.mod).grenade.speed / DT))];
    const wanted = aimAt(round, self.position, { x: lead.x - way * 22, y: lead.y + 18 });
    if (!wanted) return { ...wait, aim: pointing(mind) };
    const off = turnTo(mind, wanted, skill.turn);
    const aim = pointing(mind);
    if (off > 0.12) return { ...wait, aim };
    return { aim, fire: true, hook: false };
  }
  if (self.weapon === 'yank') {
    // Straight at it, an orb brings the ball here: worth it for one that comes down too far away to run to.
    const meet = path[Math.min(path.length - 1, Math.round(dist / physicsAt(round, self.position).yank.speed / DT))];
    const off = turnTo(mind, sub(meet, self.position), skill.turn);
    const far = homeSide(round, seat, meet.x) && homeSide(round, seat, drop.x) && Math.abs(drop.x - self.position.x) > 160;
    return { ...wait, aim: pointing(mind), fire: far && off < 0.08 && !orbOf(round, seat) };
  }
  if (self.weapon !== 'hammer') {
    const aimed = homeSide(round, seat, drop.x) ? swat(round, mind, path, (hit, tick, strength) => carries(round, seat, hit, tick, strength)) : undefined;
    if (aimed) return aimed;
    turnTo(mind, sub(ball.position, self.position), skill.turn);
    return { aim: pointing(mind), fire: callsBack(round, mind), hook: false };
  }
  if (dist > physicsAt(round, self.position, self.mod).hammer.range + ball.radius) return { ...wait, aim: pointing(mind) };
  // Aim over the net: steep downward spike when high, clean upward arc when low.
  const high = ball.position.y < netTop(round) - 64 && Math.abs(ball.position.x - middleOf(round)) < 380;
  const targetAim = high ? vec(way * 0.88, 0.45) : vec(way * 0.78, -0.62);
  const angle = Math.atan2(targetAim.y, targetAim.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (off > 0.45) return { ...wait, aim };
  mind.fireAt = round.tick + 34;
  return { aim, fire: true, hook: false };
}
