import { distance, dot, normalizeOrZero, sub, type Vec2 } from '@hookblast/physics';
import { inSight, traceBeam } from '../sim/beam';
import { discOf, type Disc } from '../sim/boomerangs';
import { BOOMERANG, DT } from '../sim/tuning';
import type { Input, Player, Round } from '../sim/types';
import { expect } from './fight';
import { pointing, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';
import { gripFor } from './threats';

/** A way to hit somebody who is not in plain sight. */
interface Trick {
  aim: Vec2;
  /** Where to aim once it flies: always this way, or along with it until it has bounced. */
  steer: Vec2 | 'bank';
  until: number;
}

/** What a bot keeps in mind about its boomerang. */
export interface Toss {
  /** How far it means to wind up. */
  charge: number;
  /** Ticks it has had its target lined up. */
  steady: number;
  trick?: Trick;
  /** When to look for another trick. */
  lookAt: number;
  /** Winding up a throw it means to aim. Nothing but its own decision lifts its finger until then. */
  winding: boolean;
  /** Whether it was out a tick ago. */
  out: boolean;
  /** When it calls a dropped one, once it has seen it drop. */
  callAt?: number;
  /** Whether it steers this throw by where that is, not by where it stands itself, and thinks of calling it back early into somebody's back. */
  sly: boolean;
}

/** Everyone finds their feet before the first throw. */
const OPENING = 160;

export const tossOf = (mind: Mind): Toss => mind.toss ??= { charge: 0, steady: 0, lookAt: 0, winding: false, out: false, sly: false };

const speedAt = (charge: number): number => BOOMERANG.slow + (BOOMERANG.fast - BOOMERANG.slow) * charge;
const reachAt = (charge: number): number => speedAt(charge) * (BOOMERANG.near + (BOOMERANG.far - BOOMERANG.near) * charge) * DT;

/** The least wind-up that gets there, and past it a little. */
function chargeFor(reach: number): number {
  let charge = 0;
  while (charge < 1 && reachAt(charge) < reach * 1.15 + 60) charge += 0.05;
  return Math.min(1, charge);
}

const turned = ({ x, y }: Vec2, angle: number): Vec2 =>
  ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });

/** Wind up, aim, let go, steer and call back. */
export function toss(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const self = round.players[mind.seat];
  const { target, skill, style, sights } = mind;
  const state = tossOf(mind);
  const wait = { fire: false, hook: false };
  const disc = discOf(round, mind.seat);
  const aside = swingAside(round, mind, self);
  if (aside) return { ...aside, fire: self.charge !== undefined };
  if (disc) {
    state.out = true;
    return follow(round, mind, disc);
  }
  if (state.out) {
    state.out = false;
    state.callAt = undefined;
    // Back in hand: a breather before the next one.
    mind.fireAt = round.tick + 15 + Math.min(skill.rest, 70) * 0.9 * style.rest * (0.4 + roll(mind) * 1.2);
  }
  if (target === undefined) return { ...wait, aim: self.aim };
  if (!mind.fireAt) mind.fireAt = round.tick + OPENING * (1 + roll(mind) * 0.8);

  const sight = sights[0][target];
  const reach = distance(self.position, sight.position);
  const spot = expect(round, sight, sights.length + reach / speedAt(state.charge) / DT, mind.lead);
  const open = inSight(round, self.position, spot);
  if (open) state.trick = undefined;
  else if (self.charge !== undefined && round.tick >= state.lookAt) {
    state.lookAt = round.tick + 20;
    if (roll(mind) < 0.1 + skill.tricks * 0.6) state.trick = findTrick(round, mind, spot);
  }
  const trick = state.trick && round.tick < state.trick.until ? state.trick : undefined;
  const wanted = trick?.aim ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (self.charge === undefined) {
    if (self.cooldown || round.tick < mind.fireAt) return { ...wait, aim };
    state.charge = Math.min(1, chargeFor(reach) + roll(mind) * 0.3);
    state.steady = 0;
    state.winding = true;
    mind.miss = wander(mind) * (skill.error * 0.8 + 0.07);
    mind.lead = 1 + wander(mind) * skill.misjudge;
    return { hook: false, fire: true, aim };
  }
  state.steady = off < 0.1 && (open || trick) ? state.steady + 1 : 0;
  // Slower to notice is slower to let go.
  if (self.charge < state.charge || off > 0.05 || state.steady < 4 + skill.reaction || reachAt(self.charge) < Math.min(reach, reachAt(1))) {
    // It got further away in the meantime.
    if (self.charge >= state.charge) state.charge = Math.max(state.charge, chargeFor(reach));
    return { hook: false, fire: true, aim };
  }
  state.winding = false;
  state.sly = roll(mind) < skill.tricks * 0.6;
  return { ...wait, aim };
}

/** An arc over or under what is in between, or off a wall. */
function findTrick(round: Round, mind: Mind, spot: Vec2): Trick | undefined {
  const { position } = round.players[mind.seat];
  const until = round.tick + 40;
  const ahead = normalizeOrZero(sub(spot, position));
  const reach = distance(position, spot);
  // Starts this far to one side and bends back across: a piece of a circle with both ends on the line.
  const lean = BOOMERANG.bend * reach / speedAt(1) / 2;
  if (reach < reachAt(1)) {
    for (const side of roll(mind) < 0.5 ? [1, -1] : [-1, 1]) {
      const middle = reach / 2 * Math.tan(lean / 2) * side;
      const top = { x: (position.x + spot.x) / 2 - ahead.y * middle, y: (position.y + spot.y) / 2 + ahead.x * middle };
      if (inSight(round, position, top) && inSight(round, top, spot)) return { aim: turned(ahead, lean * side), steer: turned(ahead, -1.3 * side), until };
    }
  }
  const from = roll(mind) * Math.PI * 2;
  for (let i = 0; i < 40; i++) {
    const angle = from + i * Math.PI / 20;
    const aim = { x: Math.cos(angle), y: Math.sin(angle) };
    const { hit, points: [start, wall, end] } = traceBeam(round, mind.seat, aim);
    if (hit !== mind.target || !end) continue;
    // Not so squarely that it would drop.
    const turn = dot(normalizeOrZero(sub(wall, start)), normalizeOrZero(sub(end, wall)));
    if (turn > -0.55 && distance(start, wall) + distance(wall, end) < reachAt(1) * 0.85) return { aim, steer: 'bank', until };
  }
  return undefined;
}

/** While it is out: steer it, and call it when that helps. */
function follow(round: Round, mind: Mind, disc: Disc): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const self = round.players[mind.seat];
  const { target, skill, sights } = mind;
  const state = tossOf(mind);
  const spot = target === undefined ? undefined : expect(round, sights[0][target], sights.length, 1);
  let wanted = spot ? sub(spot, self.position) : self.aim;
  if (!disc.returning && !disc.resting) {
    const steer = state.trick?.steer;
    if (steer === 'bank' && !disc.bounces) wanted = disc.velocity;
    else if (steer && steer !== 'bank') wanted = steer;
    else if (spot && state.sly) {
      const left = sub(spot, disc.position);
      // Past them there is nothing left to steer for.
      wanted = dot(left, disc.velocity) > 0 ? left : disc.velocity;
    }
  }
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);

  let fire = false;
  const clear = inSight(round, disc.position, self.position);
  if (disc.resting) {
    state.callAt ??= round.tick + skill.reaction + 8 + roll(mind) * 25;
    // If walking doesn't open the way in a while, maybe the disc finds one.
    fire = round.tick >= state.callAt + (clear ? 0 : 200);
    if (fire) state.callAt = round.tick + 60;
  } else if (!disc.returning && state.sly && spot && disc.age > skill.reaction && clear) {
    fire = distance(spot, disc.position) > 60 && offLine(spot, disc.position, self.position) < 45;
  }
  return { aim: pointing(mind), fire, hook: false };
}

/** How far a spot is from the straight way between two others. */
function offLine(spot: Vec2, from: Vec2, to: Vec2): number {
  const way = normalizeOrZero(sub(to, from));
  const along = dot(sub(spot, from), way);
  if (along < 0 || along > distance(from, to)) return Infinity;
  return Math.abs((spot.x - from.x) * way.y - (spot.y - from.y) * way.x);
}

/** Up a rope and out of the way of somebody else's, for those who thought of it. */
function swingAside(round: Round, mind: Mind, self: Player): Pick<Input, 'aim' | 'hook'> | undefined {
  if (!mind.ropeUntil || round.tick >= mind.ropeUntil) return undefined;
  if (self.hook.phase === 'attached') return { aim: pointing(mind), hook: true };
  const spot = gripFor(round, self);
  if (!spot) return undefined;
  const off = turnTo(mind, sub(spot, self.position), mind.skill.turn);
  return { aim: pointing(mind), hook: self.hook.phase === 'flying' || off < 0.1 && !self.previousHook };
}

/** Hooked together there is no missing: a short wind-up and off it goes. Returns what the finger does. */
export function flick(round: Round, mind: Mind, off: number): boolean {
  const { charge, cooldown } = round.players[mind.seat];
  if (cooldown || discOf(round, mind.seat)) return false;
  return tossOf(mind).winding = charge === undefined || charge < 0.15 || off > 0.15;
}

/** How good a stand is: in view with a boomerang in hand, near a dropped one, and out of the way without. */
export function stance(round: Round, mind: Mind, spot: Vec2): number {
  const { seat, target, style } = mind;
  const disc = discOf(round, seat);
  if (disc?.resting && !inSight(round, disc.position, round.players[seat].position)) {
    return (inSight(round, spot, disc.position) ? 2 : 1) - distance(spot, disc.position) / 260;
  }
  let score = 0;
  for (const { seat: other, out, caught, position, charge } of round.players) {
    if (other === seat || out || caught) continue;
    const away = distance(spot, position);
    const seen = inSight(round, spot, position);
    // Up close nobody can dodge, whoever throws first.
    score -= Math.max(0, 340 - away) / 170;
    if (!disc && other === target) {
      const range = Math.min(680, 340 + style.range * 0.7);
      score += (seen ? 1.2 : 0) - Math.abs(away - range) / 300 * style.drive;
    } else if (seen && !discOf(round, other)) score -= (disc ? 0.7 : 0.2 + style.caution * 0.2) + (charge ?? 0) * 0.3;
  }
  return score;
}
