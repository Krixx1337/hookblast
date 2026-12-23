import { clamp, distance, sub, type Vec2 } from '@hookblast/physics';
import { inSight } from '../sim/beam';
import { discOf } from '../sim/boomerangs';
import { canHurt } from '../sim/rules';
import { BODY_RADIUS, BOOMERANG, DT, ORBIT, SLASH } from '../sim/tuning';
import type { Input, Player, Round, Seat } from '../sim/types';
import { expect } from './fight';
import { pointing, turnTo } from './hand';
import { HABITS, odds } from './habits';
import { roll, type Mind } from './mind';
import { canSwing, incoming, parries, readOf, ticksUntil } from './reads';
import { tossOf } from './toss';

/** From how far away a swing gets somebody for sure, and one that knocks away what circles them. */
const CLOSE = SLASH.reach + BODY_RADIUS * 0.7;
const CIRCLED = 160;

/** Slash and parry: what the hands do when something is near enough to swing at. */
export function swordplay(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> | undefined {
  const self = round.players[mind.seat];
  const { skill } = mind;
  const state = tossOf(mind);
  const down = state.tapping;
  const carve = state.carve;
  state.tapping = false;
  if (!canSwing(round, self)) return undefined;
  state.carve = undefined;
  const swing = (at: Vec2, now: boolean, about = 0.6) => {
    const off = turnTo(mind, sub(at, self.position), skill.turn);
    const ready = now && off < about;
    if (self.charge !== undefined) {
      // The finger is down already, so letting go is enough.
      if (ready || down) state.winding = false;
      return { aim: pointing(mind), fire: state.winding, hook: false };
    }
    // One tick down, one tick up.
    return { aim: pointing(mind), fire: state.tapping = ready && !mind.last.fire, hook: false };
  };

  const threat = incoming(round, mind);
  if (threat?.read.answer === 'parry') {
    const { disc, read } = threat;
    const until = ticksUntil(sub(disc.position, self.position), sub(disc.velocity, self.velocity), SLASH.reach + BOOMERANG.radius);
    // Somebody who means to parry doesn't start a throw.
    return swing(disc.position, until <= 4 + read.slip);
  }
  const near = nearest(round, mind);
  if (near === undefined) {
    state.near = undefined;
    // Not with somebody right beside it, before anybody has found their feet.
    const early = round.tick < round.startsAt + HABITS.opening + 60 && round.players.some(({ seat, out, position }) => seat !== mind.seat && !out && distance(position, self.position) < 170);
    if (carve && !early) return swing(carve, true, 0.15);
    // Changed its mind: a swing at nothing.
    return down && self.charge !== undefined ? swing(sub(self.position, { x: -self.aim.x, y: -self.aim.y }), true) : undefined;
  }
  if (state.near !== near) {
    state.near = near;
    state.nerveAt = Math.max(round.tick, round.startsAt + HABITS.opening + 60) + roll(mind) * (HABITS.nerve + skill.reaction * HABITS.nerveReaction) / mind.style.likes.slash;
  }
  return !down && round.tick < state.nerveAt ? undefined : swing(sightOf(round, mind, near), true);
}

/** Where somebody is by the time a swing cuts. */
const sightOf = (round: Round, { sights, lead }: Mind, seat: Seat): Vec2 => expect(round, sights[0][seat], sights.length + SLASH.lead, lead);

/** Whoever is in reach of a swing, the nearest one. */
function nearest(round: Round, mind: Mind): Seat | undefined {
  const { seat, style } = mind;
  if (!style.likes.slash) return undefined;
  const { position, velocity } = round.players[seat];
  const time = SLASH.lead * DT;
  const me = { x: position.x + velocity.x * time, y: position.y + velocity.y * time };
  let best: Seat | undefined;
  let least = Infinity;
  for (const { seat: rival, out, caught, position: there } of round.players) {
    if (out || caught || !canHurt(round, seat, rival) || distance(there, position) > 260) continue;
    const spot = sightOf(round, mind, rival);
    const away = distance(spot, me);
    if (away >= least || away > (circled(round, mind, rival) ? CIRCLED : CLOSE) || !inSight(round, position, spot)) continue;
    [best, least] = [rival, away];
  }
  return best;
}

/** Whether something circles them that this bot means to knock away. */
function circled(round: Round, mind: Mind, rival: Seat): boolean {
  const disc = discOf(round, rival);
  const read = disc?.orbiting && readOf(round, mind, disc);
  if (!read) return false;
  read.answer ??= parries(mind) ? 'parry' : 'let';
  return read.answer === 'parry';
}

/** Where to step when a fight is close: in for a slash, or away with an empty hand. Undefined when neither. */
export function footwork(round: Round, mind: Mind): Pick<Input, 'move' | 'jump'> | undefined {
  const self = round.players[mind.seat];
  if (self.weapon !== 'boomerang' || round.bomb || round.paint) return undefined;
  const state = tossOf(mind);
  const { target, sights } = mind;
  const spinning = !!discOf(round, mind.seat)?.orbiting;
  if (!self.hand && !spinning) {
    state.rushUntil = 0;
    return retreat(round, mind, self);
  }
  if (target === undefined) return undefined;
  const sight = sights[0][target];
  const offset = sub(sight.position, self.position);
  const reach = Math.hypot(offset.x, offset.y);
  if (!state.rushAt) state.rushAt = round.tick + HABITS.opening * (1 + roll(mind) * 0.5);
  if (round.tick >= state.rushAt) decide(round, mind, reach, Math.abs(offset.y) < 170 && inSight(round, self.position, sight.position), spinning);
  // Their hand is full again: too late, unless it is nearly there.
  if (sight.armed && !spinning && reach > 270 && mind.style.likes.throw) state.rushUntil = 0;
  if (round.tick >= state.rushUntil) return retreat(round, mind, self);
  if (Math.abs(offset.y) > 170) return undefined;
  const keep = spinning ? ORBIT.radius * 0.7 : 40;
  return {
    move: Math.abs(offset.x) < keep ? 0 : clamp(offset.x / 30, -1, 1),
    jump: offset.y < -45 && Math.abs(offset.x) < 150 && !self.previousJump,
  };
}

/** Whether to go for it. */
function decide(round: Round, mind: Mind, reach: number, level: boolean, spinning: boolean): void {
  const { skill, style, sights, target } = mind;
  const state = tossOf(mind);
  state.rushAt = round.tick + 30 + roll(mind) * 50;
  state.wary = roll(mind) < odds(HABITS.wary, skill);
  if (!level) return;
  const { armed } = sights[0][target!];
  // Somebody who never throws has no other way.
  const never = !style.likes.throw;
  const nerve = odds(spinning ? HABITS.rushSpinning : armed ? HABITS.rushArmed : HABITS.rushEmpty, skill);
  if (reach > (spinning || !armed || never ? HABITS.rushFrom : HABITS.rushArmedFrom) || roll(mind) > (never ? 1 : nerve * style.likes[spinning ? 'orbit' : 'slash'])) return;
  state.rushUntil = round.tick + (armed && !spinning ? HABITS.rushArmedFor : HABITS.rushFor);
}

/** Somebody with a blade close by, and no mind to fight them there. */
function retreat(round: Round, mind: Mind, self: Player): Pick<Input, 'move' | 'jump'> | undefined {
  const { seat, sights } = mind;
  // Nobody crowds anybody before it starts.
  const early = round.tick < round.startsAt + HABITS.opening + 60;
  if (!tossOf(mind).wary && !early) return undefined;
  // Winding up or waiting for theirs, they want room. With a blade ready less will do.
  const room = self.hand && self.charge === undefined ? HABITS.roomReady : HABITS.room;
  let near: Vec2 | undefined;
  for (const { seat: rival, out, caught } of round.players) {
    if (out || caught || !canHurt(round, rival, seat)) continue;
    const { position, armed } = sights[0][rival];
    // Within reach of a blade that is ready, it is a fight.
    if (!early && self.hand && self.charge === undefined && distance(position, self.position) < 130) return undefined;
    if (!armed || Math.abs(position.y - self.position.y) > 130 || distance(position, self.position) > Math.min(room, near ? distance(near, self.position) : Infinity)) continue;
    if (inSight(round, position, self.position)) near = position;
  }
  if (!near) return undefined;
  const way = Math.sign(self.position.x - near.x) || 1;
  // Up against a wall: over their head.
  const cornered = !inSight(round, self.position, { x: self.position.x + way * 60, y: self.position.y });
  return { move: cornered ? -way : way, jump: (cornered || roll(mind) < 0.03) && !self.previousJump };
}
