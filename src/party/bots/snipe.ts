import { clamp, distance, sub, type Vec2 } from '@hookblast/physics';
import { inSight, isSafe, traceBeam } from '../sim/beam';
import { catchesOf } from '../sim/queries';
import { physicsAt } from '../sim/physics';
import { TICK_RATE } from '../sim/tuning';
import type { Input, Round } from '../sim/types';
import { expect } from './fight';
import { pointing, turnTo } from './hand';
import { roll, wander, type Mind } from './mind';

/** What a bot keeps in mind about its own aim, and about the sights pointed at it. */
export interface Snipe {
  /** Ticks its sight has been on the target. */
  steady: number;
  /** Hand held still until it fires at this tick: the moment to jump aside. */
  firesAt?: number;
  /** A shot off a wall, and how long it still seems a good idea. */
  bank?: { aim: Vec2; until: number };
  bankAt: number;
  /** Ticks a rival's sight has been on it. */
  marked: number;
}

export const snipeOf = (mind: Mind): Snipe => mind.snipe ??= { steady: 0, bankAt: 0, marked: 0 };

/** Ticks the hand is still before a shot. */
const HOLD = 7;

/** Whoever holds the most first, then whoever is near and in the open. */
export function choosePrey(round: Round, mind: Mind): void {
  const { seat, target, style, skill } = mind;
  const free = (rival: number) => !round.players[rival].caught;
  if (target !== undefined && free(target) && round.tick < mind.targetUntil) return;
  mind.targetUntil = round.tick + 60 + skill.think + Math.floor(roll(mind) * 60);
  const self = round.players[seat];
  let best = -Infinity;
  mind.target = undefined;
  for (const rival of round.players) {
    if (rival === self || !free(rival.seat)) continue;
    const score = catchesOf(round, rival.seat).length * 0.5 + (inSight(round, self.position, rival.position) ? 0.4 : 0)
      + Math.max(0, 1 - distance(self.position, rival.position) / 1200) * 0.5 + style.prey(round, self, rival) * 0.2
      - (isSafe(round, rival.seat) ? 0.6 : 0) + roll(mind) * 0.6;
    if (score > best) [best, mind.target] = [score, rival.seat];
  }
}

/** Laser aim: follow the target, hold still for a moment, fire. */
export function snipe(round: Round, mind: Mind): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const self = round.players[mind.seat];
  const { target, skill, style, sights } = mind;
  const state = snipeOf(mind);
  const wait = { fire: false, hook: false };
  if (state.firesAt !== undefined) {
    if (round.tick < state.firesAt) return { ...wait, aim: pointing(mind) };
    state.firesAt = undefined;
    state.steady = 0;
    state.bank = undefined;
    mind.fireAt = round.tick + physicsAt(round, self.position, self.mod).laser.reload + skill.rest * style.rest * roll(mind) * 0.5;
    mind.miss = wander(mind) * Math.min(skill.error, 0.11);
    mind.lead = 1 + wander(mind) * skill.misjudge * 0.6;
    return { hook: false, fire: true, aim: pointing(mind) };
  }
  if (target === undefined) return { ...wait, aim: self.aim };

  const spot = expect(round, sights[0][target], sights.length + HOLD, mind.lead);
  const open = inSight(round, self.position, spot);
  if (open) state.bank = undefined;
  else if (round.tick >= state.bankAt) {
    state.bankAt = round.tick + 20;
    if (roll(mind) < skill.tricks * 0.6) state.bank = findBank(round, mind);
  }
  const bank = state.bank && round.tick < state.bank.until ? state.bank.aim : undefined;
  const wanted = bank ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn * 0.6);
  const ready = (open || bank) && !self.cooldown && round.tick >= mind.fireAt && !isSafe(round, target);
  state.steady = ready && off < 0.08 ? state.steady + 1 : Math.max(0, state.steady - 2);
  // Slower to notice is slower to settle.
  if (state.steady > 6 + skill.reaction) state.firesAt = round.tick + HOLD;
  return { ...wait, aim: pointing(mind) };
}

/** Look around for a wall that sends a beam into the target. */
function findBank(round: Round, mind: Mind): Snipe['bank'] {
  const from = roll(mind) * Math.PI * 2;
  for (let i = 0; i < 40; i++) {
    const angle = from + i * Math.PI / 20;
    const aim = { x: Math.cos(angle), y: Math.sin(angle) };
    if (traceBeam(round, mind.seat, aim).hit === mind.target) return { aim, until: round.tick + 50 };
  }
  return undefined;
}

/** How good a stand is: in view of the target with a shot ready, behind something while reloading. */
export function vantage(round: Round, mind: Mind, spot: Vec2): number {
  const self = round.players[mind.seat];
  const { target, style } = mind;
  if (target === undefined) return 0;
  const loaded = self.cooldown < 15 && round.tick > mind.fireAt - 30;
  // Two left, or time running out: hiding wins nothing.
  const bold = round.players.filter(({ caught }) => !caught).length === 2 || (round.clock ?? 0) < 35 * TICK_RATE;
  let score = 0;
  for (const { seat, caught, position } of round.players) {
    if (seat === mind.seat || caught) continue;
    const seen = inSight(round, spot, position);
    const away = distance(spot, position);
    if (seat === target) {
      score -= Math.abs(away - clamp(style.range * 1.7, 330, 620)) / 350 * style.drive;
      score += bold ? (seen ? 1.8 : 0) : loaded === seen ? 0.9 : 0;
    } else if (seen) score -= 0.25 + style.caution * 0.3;
    if (away < 220) score -= 0.8;
  }
  return score;
}
