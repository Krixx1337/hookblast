import { DT } from './tuning';

/**
 * The other air control on trial, behind PlayerInput.looseAir. To drop it, delete this file and its
 * use in world.ts. To keep it, make it the only one there instead.
 */
const LOOSE = {
  speed: 300,
  acceleration: 3750,
  /** 0.995 per 1/50 s, above `speed`. */
  fastKeep: 0.9958316,
  /** 0.95 per 1/50 s, below `speed`. */
  slowKeep: 0.9581563,
} as const;

export function looseAirControl(vx: number, moveX: number): number {
  if (moveX === 0) return vx * (Math.abs(vx) > LOOSE.speed ? LOOSE.fastKeep : LOOSE.slowKeep);
  const target = moveX * LOOSE.speed;
  if (vx * moveX > 0 && Math.abs(vx) >= Math.abs(target)) return vx;
  const change = target - vx;
  const most = LOOSE.acceleration * DT;
  return vx + Math.max(-most, Math.min(most, change));
}
