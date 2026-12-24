import { add, distance, scale, sub, type Vec2 } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { aimAt, coast, floorUnder, orbOf, traceShot } from '../sim/queries';
import { canHurt } from '../sim/rules';
import { DT } from '../sim/tuning';
import type { Input, Player, Round, Shot } from '../sim/types';
import { pointing, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';
import { expect } from './fight';
import { floorsOf, inside } from './survey';

/** Switcheroo in the hands of a bot. */

type Hands = Pick<Input, 'aim' | 'fire' | 'hook'>;

/** How long it waits for a good deal before it takes any. */
const PATIENCE = 90;
/** An orb that takes longer than this is no help in a fall. */
const HURRY = 45;

const stays = (round: Round, { position, velocity }: Pick<Player, 'position' | 'velocity'>, ticks = 20): boolean =>
  !!floorUnder(round, position) && !!floorUnder(round, { x: coast(round, { position, velocity }, ticks).x, y: position.y });

/** Whether somebody who appears here with this speed comes down on a floor. It takes them about 70 pixels to stop. */
const holds = (round: Round, spot: Vec2, velocity: Vec2): boolean =>
  !!floorUnder(round, spot) && !!floorUnder(round, { x: spot.x + Math.sign(velocity.x) * 70, y: spot.y });

/** Falling, with no way back in sight: trade with somebody on a floor, or with an orb over one. */
export function escape(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire'> | undefined {
  const { seat, skill, last } = mind;
  const self = round.players[seat];
  if (self.weapon !== 'swap' || self.grounded || mind.run && mind.hopeful || stays(round, self)) return undefined;
  const orb = orbOf(round, seat);
  if (orb) return !last.fire && holds(round, orb.position, orb.velocity) ? { aim: self.aim, fire: true } : undefined;
  if (self.cooldown || self.ammo <= 0 || last.fire) return undefined;
  const { speed } = physicsAt(round, self.position).swap;
  const near = (a: Vec2, b: Vec2) => distance(a, self.position) - distance(b, self.position);
  const rivals = round.players.filter(rival => rival !== self && !rival.out && !rival.caught && stays(round, rival)).map(({ position }) => position).sort(near);
  const floors = floorsOf(round).map(floor => ({ x: inside(floor, self.position.x), y: floor.y - 40 })).sort(near).slice(0, 3);
  for (const spot of [...rivals, ...floors]) {
    const aim = distance(spot, self.position) / speed / DT < HURRY ? aimAt(round, self.position, spot, 'swap') : undefined;
    if (!aim) continue;
    const { hits, path } = traceShot(round, seat, aim, 'swap', HURRY);
    if (hits === undefined && !path.some(at => holds(round, at, aim))) continue;
    const off = turnTo(mind, aim, skill.turn);
    return { aim: pointing(mind), fire: off < 0.06 };
  }
  return undefined;
}

/** Whether going to its orb now would blow somebody away, and leave the bot itself on a floor. */
function pounces(round: Round, { seat, skill, last }: Mind, { position, velocity, age }: Shot): boolean {
  if (last.fire || age < skill.reaction || !holds(round, position, velocity)) return false;
  const { radius, core } = physicsAt(round, position).swap.burst;
  return round.players.some(rival => canHurt(round, seat, rival.seat) && !rival.out && !rival.caught && distance(rival.position, position) < (radius + core) / 2);
}

/** With both feet on the ground: shoot when the other one has the better spot, and before long at anybody. */
export function orb(round: Round, mind: Mind): Hands {
  const { seat, skill, style, target, sights } = mind;
  const self = round.players[seat];
  const sight = sights[0][target!];
  const { speed, reload } = physicsAt(round, self.position).swap;
  const spot = expect(round, sight, sights.length - 1 + distance(self.position, sight.position) / speed / DT, mind.lead);
  const wanted = aimAt(round, self.position, spot, 'swap') ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const hold = { aim: pointing(mind), fire: false, hook: false };
  const mine = orbOf(round, seat);
  if (mine) return { ...hold, fire: pounces(round, mind, mine) };
  if (off > 0.05 || self.cooldown || round.tick < mind.fireAt) return hold;
  const { hits, position } = traceShot(round, seat, wanted, 'swap');
  const good = (hits !== undefined || distance(position, spot) < 40) && (round.bomb?.holder === seat || !stays(round, self) || floorUnder(round, spot));
  if (!good) {
    mind.fireAt = round.tick + 5;
    return hold;
  }
  mind.fireAt = round.tick + reload + Math.round((PATIENCE + skill.rest) * style.rest * (0.4 + roll(mind) * 0.8));
  mind.miss = wander(mind) * skill.error;
  mind.lead = 1 + wander(mind) * skill.misjudge;
  return { ...hold, fire: true };
}

/** A body on its way. */
type Moving = Pick<Player, 'position' | 'velocity' | 'grounded'>;

/** Ticks until an orb fired by `from` meets the ball, with where they are by then and how fast they go: that is what the ball gets. */
function orbMeets(round: Round, from: Moving, path: readonly Vec2[]): { ticks: number; from: Pick<Moving, 'position' | 'velocity'> } | undefined {
  const { swap: { speed, life }, move: { gravity } } = physicsAt(round, from.position);
  let ticks = 0;
  for (let i = 0; i < 3; i++) ticks = distance(path[Math.min(path.length - 1, Math.round(ticks))], from.position) / speed / DT;
  if (ticks > Math.min(life, path.length) * 0.8) return undefined;
  const { position, velocity, grounded } = from;
  if (grounded) return { ticks, from: { position: add(position, scale(velocity, ticks * DT)), velocity } };
  return { ticks, from: { position: coast(round, from, ticks), velocity: { x: velocity.x, y: velocity.y + gravity * ticks * DT } } };
}

/**
 * Trade with the ball, where `good` says whether it would be better off where this bot is by then, flying like this bot does.
 * `path` is where it goes, tick by tick.
 */
export function orbAtBall(round: Round, mind: Mind, path: readonly Vec2[], good: (from: Pick<Moving, 'position' | 'velocity'>) => boolean): Hands | undefined {
  const { seat, skill } = mind;
  const self = round.players[seat];
  if (self.cooldown || orbOf(round, seat) || round.tick < mind.fireAt) return undefined;
  const meeting = orbMeets(round, self, path);
  if (!meeting || !good(meeting.from)) return undefined;
  const wanted = sub(path[Math.min(path.length - 1, Math.round(meeting.ticks))], self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const fire = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn) < 0.05;
  if (fire) {
    mind.fireAt = round.tick + PATIENCE + Math.round(skill.rest * roll(mind));
    mind.miss = wander(mind) * skill.error;
  }
  return { aim: pointing(mind), fire, hook: false };
}
