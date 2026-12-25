import { distance, normalizeOrZero, sub, vec, type Vec2 } from '@hookblast/physics';
import { discOf } from '../sim/boomerangs';
import { BOOMERANG, DT, SLASH, SWAT } from '../sim/tuning';
import { physicsAt } from '../sim/physics';
import { aimAt } from '../sim/queries';
import type { Input, Round } from '../sim/types';
import { pointing, turnBetween, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';
import { tossOf } from './toss';
import { reachAt, speedAt, turned } from './tricks';

/** Whether a hit this hard and this way is worth it, on the ball as it is in so many ticks. */
type Sends = (way: Vec2, tick: number, strength: number) => boolean;
type Hands = Pick<Input, 'aim' | 'fire' | 'hook'>;

/** Down over a net, level, and up out of a low spot, for whoever attacks to the right. */
const SLASHES = [vec(0.88, 0.45), vec(0.95, -0.3), vec(0.78, -0.62)];
/** The shortest wind-up that throws, with a tick to spare. */
const WIND = SLASH.tap + 2;

/** Hit the ball itself, with a laser, a spear or a boomerang: `path` is where it goes, tick by tick. Undefined when there is nothing worth trying. */
export function swat(round: Round, mind: Mind, path: readonly Vec2[], sends: Sends): Hands | undefined {
  const self = round.players[mind.seat];
  const { skill } = mind;
  const at = (tick: number) => path[Math.min(path.length - 1, Math.round(tick))];
  const done = () => {
    mind.fireAt = round.tick + Math.round(skill.rest * (0.2 + roll(mind) * 0.4));
    mind.miss = wander(mind) * skill.error;
  };
  const ready = !self.cooldown && round.tick >= mind.fireAt;
  if (self.weapon === 'laser' || self.weapon === 'spear') {
    let tick = 1;
    if (self.weapon === 'spear') for (let i = 0; i < 3; i++) tick = distance(at(tick), self.position) / physicsAt(round, self.position).spear.speed / DT;
    // They only tap it, so it drops on the way and doesn't get far.
    const way = self.weapon === 'spear' ? aimAt(round, self.position, at(tick), 'spear') : normalizeOrZero(sub(at(tick), self.position));
    if (!ready || !way || !sends(way, tick, self.weapon === 'spear' ? SWAT.spear[0] : SWAT.laser)) return undefined;
    const fire = turnTo(mind, turned(way, mind.miss), skill.turn) < 0.05;
    if (fire) done();
    return { aim: pointing(mind), fire, hook: false };
  }
  if (self.weapon !== 'boomerang') return undefined;

  const state = tossOf(mind);
  if (self.charge === undefined) mind.batting = false;
  // Winding up for a rival, or nothing to hit with.
  if (!self.hand || self.charge !== undefined && !mind.batting) return undefined;
  if (self.charge !== undefined && !state.winding) {
    // One tick down, one tick up: that is a slash.
    done();
    return { aim: pointing(mind), fire: false, hook: false };
  }
  if (self.charge === undefined) {
    if (!ready || mind.last.fire) return undefined;
    const ball = sub(at(SLASH.lead + 1), self.position);
    if (Math.hypot(ball.x, ball.y) < SLASH.reach + round.ball!.radius * 0.7) {
      const way = SLASHES.map(({ x, y }) => vec(mind.seat < 2 ? x : -x, y))
        .find(one => Math.abs(turnBetween(Math.atan2(one.y, one.x), Math.atan2(ball.y, ball.x))) < SLASH.arc && sends(one, SLASH.lead + 1, SWAT.slash));
      if (way) {
        mind.batting = turnTo(mind, turned(way, mind.miss), skill.turn) < 0.3;
        state.winding = false;
        return { aim: pointing(mind), fire: mind.batting, hook: false };
      }
    }
  }
  const wound = (self.charge ?? 0) * BOOMERANG.windUp;
  const left = Math.max(0, WIND - wound);
  const charge = Math.max(wound, WIND) / BOOMERANG.windUp;
  let tick = left;
  for (let i = 0; i < 3; i++) tick = left + distance(at(tick), self.position) / speedAt(charge) / DT;
  const way = normalizeOrZero(sub(at(tick), self.position));
  const [least, most] = SWAT.throw;
  const good = distance(at(tick), self.position) < reachAt(charge) * 0.9 && sends(way, tick, least + (most - least) * charge);
  if (self.charge === undefined && !good) return undefined;
  const off = turnTo(mind, turned(way, mind.miss), skill.turn);
  // Held for as long as it can be, it goes anyway.
  const fire = left > 0 || wound < BOOMERANG.windUp && (off > 0.08 || !good);
  mind.batting = state.winding = fire;
  if (!fire) done();
  return { aim: pointing(mind), fire, hook: false };
}

/** Whether to press for a boomerang that lies somewhere. */
export const callsBack = (round: Round, { seat, last }: Mind): boolean => !last.fire && !round.players[seat].hand && !!discOf(round, seat)?.resting;
