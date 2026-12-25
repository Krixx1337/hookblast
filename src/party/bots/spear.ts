import { distance, normalizeOrZero, sub, type Vec2 } from '@hookblast/physics';
import { layersOf, paceOf, physicsAt } from '../sim/physics';
import { against, aimAt, floorBelow, traceShot } from '../sim/queries';
import { isWeak } from '../sim/terrain';
import { DT } from '../sim/tuning';
import type { Input, Round } from '../sim/types';
import { expect } from './fight';
import { pointing, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';

/** Big throws with a spear. Up close bots tap it, like any other gun: see `fight`. */

/** A throw being wound up. */
export interface Heave {
  winding: boolean;
  /** How far to wind it up, 0 to 1, and since when it does. */
  want: number;
  since: number;
  /** No thoughts about another one before this tick. */
  askAt: number;
}

/** Closer than this there is no time to wind up, and somebody this close is a reason to let go early. */
const TIGHT = 150;
/** Too far to hit anybody who moves. */
const FAR = 850;
/** Whoever gets hit flies about this far. */
const CARRY = 280;
/** Waits this long for a clear throw, then throws anyway. */
const PATIENCE = 60;

/** Whether the bot has its finger on a throw that must not slip out. */
export const heaving = ({ heave }: Mind): boolean => !!heave?.winding;

/** Wind up, keep on target and let go. Undefined when a tap will do, or nothing at all. */
export function heave(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> | undefined {
  const { seat, skill, style } = mind;
  const self = round.players[seat];
  const { charge } = self;
  const state = mind.heave ??= { winding: false, want: 0, since: 0, askAt: 0 };
  if (charge === undefined) state.winding = false;
  const { reload, windUp } = physicsAt(round, self.position).spear;
  if (!state.winding) {
    if (charge !== undefined || self.cooldown || round.tick < Math.max(mind.fireAt, state.askAt) || mind.last.fire) return undefined;
    state.askAt = round.tick + 20;
    const want = choose(round, mind);
    if (want === undefined) return undefined;
    Object.assign(state, { winding: true, want, since: round.tick });
    return { aim: pointing(mind), fire: true, hook: false };
  }

  const { way, spot } = aimed(round, mind, charge!);
  const wanted = way ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  const rushed = nearest(round, mind) < TIGHT && charge! > 0.15;
  const late = round.tick - state.since > state.want * windUp + PATIENCE;
  const clear = (charge! >= state.want || rushed) && !!way && reaches(round, mind, way, spot, charge!);
  if (off > 0.04 || !clear && !late) return { aim, fire: true, hook: false };
  state.winding = false;
  // The next wind-up is a rest already.
  mind.fireAt = round.tick + reload + Math.max(0, Math.round(skill.rest * style.rest * (0.4 + roll(mind) * 1.2)) - windUp);
  mind.miss = wander(mind) * skill.error;
  mind.lead = 1 + wander(mind) * skill.misjudge;
  return { aim, fire: false, hook: false };
}

/** Where they will be once it gets there, and how to aim for that. */
function aimed(round: Round, { seat, target, sights, lead }: Mind, charge: number): { spot: Vec2; way?: Vec2 } {
  const { position } = round.players[seat];
  const sight = sights[0][target!];
  const flight = distance(position, sight.position) / paceOf(physicsAt(round, position).spear, charge) / DT;
  const spot = expect(round, sight, sights.length - 1 + flight, lead);
  return { spot, way: aimAt(round, position, spot, 'spear', charge) };
}

/** How far to wind up for the target, if that is worth it at all. */
function choose(round: Round, mind: Mind): number | undefined {
  const { position } = round.players[mind.seat];
  const reach = distance(position, mind.sights[0][mind.target!].position);
  if (reach < TIGHT || reach > FAR || nearest(round, mind) < TIGHT) return undefined;
  if (roll(mind) > 0.35 + mind.skill.tricks * 0.6) return undefined;
  const { spot, way } = aimed(round, mind, 1);
  if (!way || !reaches(round, mind, way, spot, 1)) return undefined;
  // Everything it has when they end up in the water, or behind something.
  const on = normalizeOrZero(sub(spot, position));
  const wet = !floorBelow(round, { x: spot.x + on.x * CARRY, y: spot.y });
  if (wet || roll(mind) < 0.3) return 1;
  const want = 0.55 + roll(mind) * 0.3;
  const less = aimed(round, mind, want);
  return less.way && reaches(round, mind, less.way, less.spot, want) ? want : 1;
}

/** Whether it gets to them, also through tiles it can smash. */
function reaches(round: Round, { seat, target }: Mind, way: Vec2, spot: Vec2, charge: number): boolean {
  const { position, hits } = traceShot(round, seat, way, 'spear', undefined, charge);
  if (hits !== undefined) return true;
  if (target === undefined || distance(position, spot) < 30) return true;
  const { position: from } = round.players[seat];
  if (distance(from, position) > distance(from, spot)) return false;
  return thickness(round, position, spot) <= layersOf(physicsAt(round, from).spear, charge);
}

/** Layers of tiles on the way from here to there. Infinity when something in between doesn't break. */
function thickness(round: Round, from: Vec2, to: Vec2): number {
  const steps = Math.ceil(distance(from, to) / 8);
  const met = new Set<number>();
  for (let i = 1; i < steps; i++) {
    const [x, y] = [from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps];
    const block = round.blocks.find(({ broken, x: left, y: top, width, height }) => !broken && x > left && x < left + width && y > top && y < top + height);
    if (!block) continue;
    if (block.kind !== 'brittle' || !isWeak(block)) return Infinity;
    met.add(block.id);
  }
  return met.size;
}

const nearest = (round: Round, { seat, sights }: Mind): number =>
  Math.min(...against(round, seat).filter(({ out, caught }) => !out && !caught).map(rival => distance(sights[0][rival.seat].position, round.players[seat].position)));
