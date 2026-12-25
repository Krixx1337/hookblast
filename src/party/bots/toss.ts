import { add, distance, dot, length, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { inSight } from '../sim/beam';
import { discOf, flyingBombs, type Disc } from '../sim/boomerangs';
import { canHurt } from '../sim/rules';
import { BODY_RADIUS, BOOMERANG, CURVE, DT, ORBIT, POWERS, SLASH } from '../sim/tuning';
import type { Input, Player, Round, Seat } from '../sim/types';
import { swordplay } from './blade';
import { cutsBetween, fell, throughTo } from './carve';
import { expect } from './fight';
import { HABITS, odds } from './habits';
import { pointing, turnBetween, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';
import { menaces } from './reads';
import { gripFor } from './threats';
import { curveTo, findCurve, findTrick, reachAt, speedAt, turned, whipFor, type Trick } from './tricks';

/** What a bot keeps in mind about its boomerang. */
export interface Toss {
  /** How far it means to wind up. */
  charge: number;
  /** Ticks it has had its target lined up. */
  steady: number;
  trick?: Trick;
  /** Letting go of a curveball: ticks left, and how far the aim turns in each. */
  whip?: { left: number; turn: number };
  /** When to look for another trick. */
  lookAt: number;
  /** Winding up a throw it means to aim. Nothing but its own decision lifts its finger until then. */
  winding: boolean;
  /** The finger went down for a slash, and comes up on the next tick. */
  tapping: boolean;
  /** Whoever it could slash, and when it gets round to it. */
  near?: Seat;
  nerveAt: number;
  /** Whose wind-up it has seen, and until when it waits for the throw instead of throwing itself. */
  guard?: { seat: Seat; until: number };
  /** Bamboo in its way, to be cut with a swing. */
  carve?: Vec2;
  /** Stepping in for a slash until then, and when to think about that again. */
  rushUntil: number;
  rushAt: number;
  /** Whether it was out a tick ago. */
  out: boolean;
  /** Keeps its distance this time while its hand is empty. */
  wary: boolean;
  /** Which trip home it has thought about, and whether it holds on to make it circle. */
  trip?: number;
  spinning: boolean;
  /** Whether it calls the one coming by itself, to have it sooner. */
  hurries?: boolean;
  /** Which time round it swung in on a rope with. */
  swooped?: number;
  /** When it lets go of the circling one. */
  flingAt: number;
  /** When it calls a dropped one, once it has seen it drop. */
  callAt?: number;
  /** Whether it steers this throw by where that is, not by where it stands itself, and thinks of calling it back early into somebody's back. */
  sly: boolean;
  /** Where it has been hanging about, and since when. */
  camp?: { spot: Vec2; since: number };
  /** How many were in the round a tick ago. */
  left: number;
  /** Taking a breath until then, after a knockout. */
  calmUntil: number;
  /** When it last had anybody in view. */
  sawAt: number;
}

export const tossOf = (mind: Mind): Toss => mind.toss ??= {
  charge: 0, steady: 0, lookAt: 0, winding: false, tapping: false, nerveAt: 0, rushUntil: 0, rushAt: 0, out: false, wary: false, spinning: false, flingAt: 0, sly: false, left: 0, calmUntil: 0, sawAt: 0,
};

/** The least wind-up that gets there, and past it a little. */
function chargeFor(reach: number): number {
  let charge = 0;
  while (charge < 1 && reachAt(charge) < reach * 1.15 + 60) charge += 0.05;
  return Math.min(1, charge);
}

/** The shortest wind-up that throws, with a tick to spare. */
const THROWS = (SLASH.tap + 2) / BOOMERANG.windUp;

type Hands = Pick<Input, 'aim' | 'fire' | 'hook'>;

/** Everything a hand does with a boomerang: slash, parry, wind up, let go, steer, call back and keep it circling. */
export function toss(round: Round, mind: Mind): Hands {
  const self = round.players[mind.seat];
  const { target, skill, style, sights } = mind;
  const state = tossOf(mind);
  const wait = { fire: false, hook: false };
  const swung = swordplay(round, mind);
  if (swung) return swung;
  const aside = swingAside(round, mind, self);
  if (aside) return { ...aside, fire: self.charge !== undefined };
  const disc = discOf(round, mind.seat);
  if (flyingBombs(round, mind.seat).length) return light(round, mind);
  if (!self.hand) {
    if (!state.out) state.wary = roll(mind) < odds(HABITS.wary, skill);
    state.out = true;
    if (disc) return follow(round, mind, disc);
    state.spinning = false;
    return { ...wait, aim: look(round, mind) };
  }
  state.spinning = false;
  if (state.out) {
    state.out = false;
    state.callAt = undefined;
    // Back in hand: a breather before the next one.
    mind.fireAt = round.tick + HABITS.breather + skill.rest * HABITS.breatherRest * style.rest * (0.4 + roll(mind) * 1.2);
  }
  if (target === undefined) return { ...wait, aim: self.aim };
  if (!mind.fireAt) mind.fireAt = round.tick + HABITS.opening * (1 + roll(mind));

  const sight = sights[0][target];
  const reach = distance(self.position, sight.position);
  const spot = expect(round, sight, sights.length + reach / speedAt(state.charge) / DT, mind.lead);
  const open = inSight(round, self.position, spot);
  if (state.whip) return whip(mind, state);
  if (open && !state.trick?.showy) state.trick = undefined;
  else if (!open && self.charge !== undefined && round.tick >= state.lookAt) {
    state.lookAt = round.tick + 20;
    state.trick = fell(round, mind) ?? throughTo(round, mind, spot);
    if (!state.trick && roll(mind) < odds(HABITS.trick, skill)) state.trick = findTrick(round, mind, spot);
  }
  const carving = !!state.carve && self.charge !== undefined && !open;
  if (carving) {
    // The finger is down already: the bamboo in the way gets the throw.
    const aim = normalizeOrZero(sub(state.carve!, self.position));
    state.trick = { aim, steer: aim, until: round.tick + 2 };
    state.charge = Math.min(state.charge, 0.5);
  }
  state.carve = undefined;
  const trick = state.trick && round.tick < state.trick.until ? state.trick : undefined;
  const wanted = trick ? trick.curve ? turned(trick.aim, -whipFor(trick.curve)) : trick.aim : sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (self.charge === undefined) {
    if (self.cooldown || mind.last.fire || !style.likes.throw || round.tick < Math.max(mind.fireAt, state.rushUntil, state.calmUntil)) return { ...wait, aim };
    const menace = rivalsOf(round, mind.seat).find(({ seat }) => menaces(round, mind, seat))?.seat;
    if (menace === undefined) state.guard = undefined;
    else {
      if (state.guard?.seat !== menace) state.guard = { seat: menace, until: roll(mind) < style.likes.parry * odds(HABITS.parry, skill) ? round.tick + 90 : 0 };
      if (round.tick < state.guard.until) {
        turnTo(mind, sub(sights[0][menace].position, self.position), skill.turn);
        return { ...wait, aim: pointing(mind) };
      }
    }
    if (open && reach < HABITS.tight && roll(mind) < HABITS.stepIn * style.likes.slash) {
      // Too close for that: step in instead.
      state.rushUntil = mind.fireAt = round.tick + 45;
      return { ...wait, aim };
    }
    state.trick = undefined;
    if (open && reach > HABITS.curveFrom && roll(mind) < style.likes.curve * skill.tricks * HABITS.curve) state.trick = findCurve(round, mind, spot);
    else if (open) state.trick = fell(round, mind);
    state.charge = state.trick?.curve ? 1 : Math.min(1, Math.max(THROWS, chargeFor(reach)) + roll(mind) * HABITS.overwind);
    state.steady = 0;
    state.winding = true;
    mind.miss = wander(mind) * (skill.error * HABITS.miss + HABITS.missMore);
    mind.lead = 1 + wander(mind) * skill.misjudge;
    return { hook: false, fire: true, aim };
  }
  state.steady = off < 0.1 && (open || trick) ? state.steady + 1 : 0;
  // No time to be picky, and no way to miss, for those who keep a cool head. Others get flustered.
  const patience = 4 + skill.reaction * (reach < HABITS.tight ? 2 : 1);
  const snap = open && reach < HABITS.tight && roll(mind) < skill.tricks * 0.1 && self.charge * BOOMERANG.windUp >= SLASH.tap + skill.reaction && off < 0.2;
  // Slower to notice is slower to let go.
  if (round.tick < state.calmUntil && !carving || !snap && (self.charge < state.charge || off > 0.05 || state.steady < (carving ? 4 : patience) || !trick && reachAt(self.charge) < Math.min(reach, reachAt(1)))) {
    // It got further away in the meantime.
    if (self.charge >= state.charge) state.charge = Math.max(state.charge, chargeFor(reach));
    return { hook: false, fire: true, aim };
  }
  if (trick?.curve) {
    if (self.charge < 1) return { hook: false, fire: true, aim };
    const final = curveTo(round, mind, spot, trick.curve);
    if (final) {
      state.trick = { ...trick, aim: final, steer: final, until: round.tick + 90 };
      state.whip = { left: CURVE.window, turn: turnBetween(mind.angle, Math.atan2(final.y, final.x) + mind.miss) / CURVE.window };
      return whip(mind, state);
    }
    state.trick = undefined;
    return { hook: false, fire: true, aim };
  }
  release(mind, state);
  return { ...wait, aim };
}

function release(mind: Mind, state: Toss): void {
  state.winding = false;
  state.whip = undefined;
  state.sly = roll(mind) < odds(HABITS.sly, mind.skill);
}

/** Bring the aim round, and let go as it gets there. */
function whip(mind: Mind, state: Toss): Hands {
  mind.angle += state.whip!.turn;
  if (--state.whip!.left <= 0) release(mind, state);
  return { hook: false, fire: state.winding, aim: pointing(mind) };
}

/** Keep an eye on whoever it is after. */
function look(round: Round, mind: Mind): Vec2 {
  const { target, sights, skill, seat } = mind;
  if (target !== undefined) turnTo(mind, sub(sights[0][target].position, round.players[seat].position), skill.turn);
  return pointing(mind);
}

/** Where somebody is by now, judging from how they looked. */
const now = (round: Round, { sights }: Mind, seat: Seat): Vec2 => expect(round, sights[0][seat], sights.length, 1);

const rivalsOf = (round: Round, seat: Seat): Player[] => round.players.filter(({ seat: rival, out, caught }) => !out && !caught && canHurt(round, seat, rival));

/** A bomb is out: steer it, and press when it is as near to somebody as it gets. */
function light(round: Round, mind: Mind): Hands {
  const { seat, skill, last } = mind;
  const [bomb] = flyingBombs(round, seat);
  steerTo(round, mind, bomb);
  const sure = POWERS.blast * (0.45 + skill.tricks * 0.3);
  const caught = bomb.age > skill.reaction / 2 && rivalsOf(round, seat).some(({ seat: rival }) => {
    const offset = sub(now(round, mind, rival), bomb.position);
    const away = Math.hypot(offset.x, offset.y);
    // Either close enough already, or it won't get any closer.
    return away < POWERS.blast * 0.8 && (away < sure * 0.6 || away < sure && dot(offset, bomb.velocity) <= 0)
      && inSight(round, bomb.position, add(bomb.position, offset));
  });
  return { aim: pointing(mind), fire: caught && !last.fire, hook: false };
}

function steerTo(round: Round, mind: Mind, disc: Disc): Vec2 | undefined {
  const self = round.players[mind.seat];
  const { target, skill } = mind;
  const state = tossOf(mind);
  const spot = target === undefined ? undefined : now(round, mind, target);
  let wanted = spot ? sub(spot, self.position) : self.aim;
  if (!disc.returning && !disc.resting && !disc.orbiting) {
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
  state.steady = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn) < 0.08 ? state.steady + 1 : 0;
  return spot;
}

/** While it is out: steer it, call it when that helps, and keep it circling when somebody is close. */
function follow(round: Round, mind: Mind, disc: Disc): Hands {
  const self = round.players[mind.seat];
  const { skill, last } = mind;
  const state = tossOf(mind);
  const spot = steerTo(round, mind, disc);
  const aim = pointing(mind);
  if (disc.orbiting) {
    state.spinning = !flings(round, mind, spot);
    return { aim, fire: state.spinning, hook: false };
  }
  if (disc.returning) {
    if (state.trip !== disc.turnAt) {
      state.trip = disc.turnAt;
      state.spinning = circles(round, mind);
      state.hurries = roll(mind) < odds(HABITS.hurry, skill);
    }
    // A tap makes it come faster. Held on, it would circle.
    if (state.hurries && !disc.called && disc.homing && distance(disc.position, self.position) > ORBIT.enter + 200) return { aim, fire: !last.fire, hook: false };
    return { aim, fire: state.spinning && (last.fire || distance(disc.position, self.position) < ORBIT.enter + 200), hook: false };
  }
  state.spinning = false;
  let fire = false;
  const clear = inSight(round, disc.position, self.position) || disc.resting && cutsBetween(round, disc.position, self.position) <= 3;
  if (disc.resting) {
    state.callAt ??= round.tick + skill.reaction + HABITS.call + roll(mind) * HABITS.callMore;
    // If walking doesn't open the way in a while, maybe the disc finds one.
    fire = round.tick >= state.callAt + (clear ? 0 : 110);
    if (fire) state.callAt = round.tick + 60;
  } else if (state.sly && spot && disc.age > skill.reaction && clear) {
    // Called now, it still flies this much further before it turns round.
    const turn = add(disc.position, scale(disc.velocity, length(disc.velocity) / BOOMERANG.pull / 2));
    fire = distance(spot, turn) > 60 && offLine(spot, turn, self.position) < 45 && inSight(round, disc.position, turn);
  }
  return { aim, fire: fire && !last.fire, hook: false };
}

/** Whether to let the one on its way back circle: somebody is close, or it is flying at them on a rope. */
function circles(round: Round, mind: Mind): boolean {
  const { position, hook } = round.players[mind.seat];
  const near = Math.min(...rivalsOf(round, mind.seat).map(({ seat }) => distance(mind.sights[0][seat].position, position)));
  const swinging = hook.phase === 'attached';
  const share = near < HABITS.nearWithin ? odds(HABITS.circleNear, mind.skill) : near < HABITS.farWithin ? odds(HABITS.circleFar, mind.skill) : 0;
  return roll(mind) < share * mind.style.likes.orbit * (swinging ? 1.5 : 1);
}

/** Whether to let go of the circling one at somebody: out of its reach, in plain view, and lined up. */
function flings(round: Round, mind: Mind, spot: Vec2 | undefined): boolean {
  const self = round.players[mind.seat];
  const state = tossOf(mind);
  const disc = discOf(round, mind.seat)!;
  const age = disc.age - (disc.turnAt - ORBIT.ticks);
  if (age <= 1) state.flingAt = round.tick + SLASH.tap + 6 + roll(mind) * 50;
  if (!spot || round.tick < state.flingAt || state.steady < 5) return false;
  const reach = distance(spot, self.position);
  const near = reach < ORBIT.radius + 150 && round.tick < state.rushUntil && age < ORBIT.ticks - 10;
  return !near && reach > ORBIT.radius + BOOMERANG.reach && reach < reachAt(1) * 0.85 && inSight(round, self.position, spot);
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

/** Hooked together there is no missing: a swing once they are close, or else a short wind-up and off it goes. Returns what the finger does. */
export function flick(round: Round, mind: Mind, off: number): boolean {
  const { charge, cooldown, hand, position, holding, heldBy } = round.players[mind.seat];
  const state = tossOf(mind);
  if (cooldown || !hand || round.tick < round.startsAt + HABITS.opening || charge === undefined && mind.last.fire) return false;
  if (charge === undefined) return state.winding = true;
  const close = distance(round.players[holding ?? heldBy!].position, position) < SLASH.reach && off < 0.8;
  return state.winding = !close && (charge < THROWS || off > 0.15);
}

/** Notice standing about, seeing nobody, and somebody going out: that makes everyone stop for a breath. */
export function restless(round: Round, mind: Mind): void {
  const state = tossOf(mind);
  const { position } = round.players[mind.seat];
  if (!state.camp || distance(state.camp.spot, position) > 90) state.camp = { spot: { ...position }, since: round.tick };
  const left = rivalsOf(round, mind.seat).length;
  if (left < state.left) {
    state.calmUntil = round.tick + HABITS.calm + Math.min(100, mind.skill.rest) * (1 + roll(mind) * 2);
    state.rushAt = Math.max(state.rushAt, state.calmUntil);
    state.rushUntil = 0;
  }
  state.left = left;
  if (round.tick % 10 === mind.seat && rivalsOf(round, mind.seat).some(rival => inSight(round, position, rival.position))) state.sawAt = round.tick;
}

/** How good a stand is: in view with a boomerang in hand, near a dropped one, and out of the way without. */
export function stance(round: Round, mind: Mind, spot: Vec2): number {
  const { seat, target, style } = mind;
  const self = round.players[seat];
  const disc = discOf(round, seat);
  const state = tossOf(mind);
  if (!self.hand && disc?.resting && !inSight(round, disc.position, self.position)) {
    return (inSight(round, spot, disc.position) ? 2 : 1) - distance(spot, disc.position) / 260;
  }
  const armed = !!self.hand || !!disc?.orbiting;
  const rushing = round.tick < state.rushUntil || !style.likes.throw;
  // Nobody in view for a while: go and look for them.
  const eager = Math.min(1, Math.max(0, round.tick - Math.max(state.sawAt, round.startsAt) - 60) / 180);
  let score = 0;
  for (const { seat: other, out, caught, position, charge, hand } of round.players) {
    if (other === seat || out || caught || !canHurt(round, other, seat)) continue;
    const away = distance(spot, position);
    const seen = inSight(round, spot, position);
    if (armed && other === target) {
      const range = rushing ? 60 : Math.min(620, 320 + style.range * 0.7) * (1 - eager * 0.6);
      score += (seen ? 1.2 + eager : 0) - Math.abs(away - range) / 300 * (style.drive + eager);
      if (rushing) continue;
    } else if (seen && hand) score -= (disc ? 0.7 : 0.2 + style.caution * 0.2) + (charge ?? 0) * 0.3;
    // Up close it is all swords, and one that circles its owner reaches further.
    const circling = discOf(round, other)?.orbiting;
    const keep = !armed || circling ? 340 : 400 - style.likes.slash * 60;
    score -= Math.max(0, keep - away) / 110;
  }
  // Long enough in one place.
  const { camp } = state;
  const stale = camp ? Math.min(3, Math.max(0, round.tick - camp.since - 100) / 60) : 0;
  return stale && distance(camp!.spot, spot) < 170 + BODY_RADIUS ? score - stale : score;
}
