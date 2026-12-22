import { DT } from '../tuning';
import { forwardSpeed, scale } from '../vector';
import type { WeaponDefinition } from './types';

export const GRENADE = {
  shellSpeed: 1000,
  shellGravity: 1400,
  fuse: 2,
  radius: 135,
  fullRadius: 48,
  selfImpulse: 768,
  bodyImpulse: 900,
  bodyDamage: 30,
  /** A jump-boosted shell must land within this many ticks. */
  boostFlightTicks: 10,
} as const;

export const grenade: WeaponDefinition = {
  id: 'grenade',
  name: 'Grenade',
  reloadTicks: 21,
  fire(context) {
    const { aim, velocity } = context.player;
    context.spawnShell({
      velocity: scale(aim, GRENADE.shellSpeed + forwardSpeed(velocity, aim)),
      gravity: GRENADE.shellGravity,
      fuse: GRENADE.fuse,
      // Jump-then-blast must reach the height of blast-then-jump, though the player is already rising.
      boosted: context.takeJumpBoost(),
    });
  },
  impact(context, shell) {
    context.explode({
      position: shell.position,
      radius: GRENADE.radius,
      fullRadius: GRENADE.fullRadius,
      bodyImpulse: GRENADE.bodyImpulse,
      bodyDamage: GRENADE.bodyDamage,
      playerImpulse: GRENADE.selfImpulse,
      playerBoosted: shell.boosted && shell.age < (GRENADE.boostFlightTicks + 0.5) * DT,
    });
  },
};
