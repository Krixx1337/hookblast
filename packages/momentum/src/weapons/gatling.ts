import { add, direction, scale } from '../vector';
import type { WeaponDefinition } from './types';

export const GATLING = {
  range: 700,
  /** Sideways wobble per bullet, as a share of forward. */
  spread: 0.035,
  damage: 7,
  bulletImpulse: 12,
  /** Per bullet, 15 a second: 950 px/s2 against 1250 of gravity. */
  thrust: 63.3,
  maxSideSpeed: 900,
} as const;

export const gatling: WeaponDefinition = {
  id: 'gatling',
  name: 'Gatling',
  reloadTicks: 4,
  fire(context) {
    const { aim, velocity } = context.player;
    const wobble = context.random(-GATLING.spread, GATLING.spread);
    const heading = direction(add(aim, { x: -aim.y * wobble, y: aim.x * wobble }), aim);
    const { body } = context.trace(heading, GATLING.range, GATLING.damage);
    if (body) {
      context.pushBody(body, scale(heading, GATLING.bulletImpulse));
      context.damageBody(body, GATLING.damage, 'shot');
    }
    const pushed = add(velocity, scale(aim, -GATLING.thrust));
    // Never builds sideways speed past the cap, and never takes away what is already there.
    const most = Math.max(GATLING.maxSideSpeed, Math.abs(velocity.x));
    context.setPlayerVelocity({ x: Math.max(-most, Math.min(most, pushed.x)), y: pushed.y });
  },
};
