import { direction, forwardSpeed, length, scale } from '../vector';
import type { WeaponDefinition } from './types';

export const BLINK = {
  discSpeed: 1100,
  /** With the speed above, about 500 px: a hook and a short swing. */
  fuse: 0.45,
  bounces: 4,
  lightDamage: 60,
  heavyDamage: 40,
  /** Arriving never leaves the player slower than this, */
  leastSpeed: 550,
  /** adds this much, */
  boost: 180,
  /** and builds speed no further than this. */
  boostedSpeed: 1150,
  /** Most upward speed it can give, so blinking alone can't climb. */
  lift: 300,
} as const;

export const blink: WeaponDefinition = {
  id: 'blink',
  name: 'Blink',
  reloadTicks: 72,
  fire(context) {
    const { aim, velocity } = context.player;
    context.spawnShell({
      velocity: scale(aim, BLINK.discSpeed + forwardSpeed(velocity, aim)),
      gravity: 0,
      fuse: BLINK.fuse,
      bounces: BLINK.bounces,
      cuts: { light: BLINK.lightDamage, heavy: BLINK.heavyDamage },
    });
  },
  press(context) {
    const disc = context.flying();
    if (!disc) return false;
    const { velocity, aim } = context.player;
    const speed = length(velocity);
    const boosted = Math.max(speed, Math.min(BLINK.boostedSpeed, Math.max(BLINK.leastSpeed, speed) + BLINK.boost));
    const along = scale(direction(disc.velocity, aim), boosted);
    const highest = Math.min(velocity.y, -BLINK.lift);
    context.blinkToShell({ x: along.x, y: Math.max(along.y, highest) });
    return true;
  },
};
