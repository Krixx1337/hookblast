import { clamp, type Vec2 } from '@hookblast/physics';
import { DT } from '../sim/tuning';

/** The aim, turned like a wrist turns: quick at first, easing in, never faster than `turn`. */
export interface Hand {
  angle: number;
}

/** Signed turn from one angle to another, the short way. */
export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  return turn > Math.PI ? turn - 2 * Math.PI : turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

/** Move the hand towards an aim. Returns how far off it still is. */
export function turnTo(hand: Hand, aim: Vec2, turn: number): number {
  const left = turnBetween(hand.angle, Math.atan2(aim.y, aim.x));
  const step = Math.abs(left) < 0.01 ? left : clamp(left * 0.4, -turn * DT, turn * DT);
  hand.angle += step;
  return Math.abs(left - step);
}

export const pointing = ({ angle }: Hand): Vec2 => ({ x: Math.cos(angle), y: Math.sin(angle) });
