import { add, distance, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { aimAt, floorUnder, orbOf, traceShot } from '../sim/queries';
import { canHurt } from '../sim/rules';
import { DT } from '../sim/tuning';
import type { Input, Round, Shot } from '../sim/types';
import { expect } from './fight';
import { pointing, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';

/** The Yank Orb in the hands of a bot. */

/** Pulled in, somebody flies about this far. */
const FLIGHT = 170;

/** Whether an orb that goes off now would pull somebody off their floor. */
function dropsSomebody(round: Round, { seat, skill, last }: Mind, { position, age }: Shot): boolean {
  if (last.fire || age < skill.reaction) return false;
  const { reach } = physicsAt(round, position).yank;
  return round.players.some(rival => canHurt(round, seat, rival.seat) && !rival.out && !rival.caught && distance(rival.position, position) < reach * 0.85
    && !!floorUnder(round, rival.position) && !floorUnder(round, add(rival.position, scale(normalizeOrZero(sub(position, rival.position)), FLIGHT))));
}

/** Shoot at a rival or right next to them, and set it off early when that throws somebody off. Otherwise it does that by itself. */
export function orb(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { seat, skill, style, target, sights } = mind;
  const self = round.players[seat];
  const sight = sights[0][target!];
  const { speed, reload, reach } = physicsAt(round, self.position).yank;
  const spot = expect(round, sight, sights.length - 1 + distance(self.position, sight.position) / speed / DT, mind.lead);
  const wanted = aimAt(round, self.position, spot, 'yank') ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const hold = { aim: pointing(mind), fire: false, hook: false };
  const mine = orbOf(round, seat);
  if (mine) return { ...hold, fire: dropsSomebody(round, mind, mine) };
  if (off > 0.05 || self.cooldown || round.tick < mind.fireAt) return hold;
  const { hits, position } = traceShot(round, seat, wanted, 'yank');
  if (hits === undefined && distance(position, spot) > reach * 0.6) {
    mind.fireAt = round.tick + 5;
    return hold;
  }
  mind.fireAt = round.tick + reload + Math.round(skill.rest * style.rest * (0.4 + roll(mind) * 0.8));
  mind.miss = wander(mind) * skill.error;
  mind.lead = 1 + wander(mind) * skill.misjudge;
  return { ...hold, fire: true };
}
