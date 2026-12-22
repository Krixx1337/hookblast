import { DT } from '../tuning';
import { direction, forwardSpeed, scale } from '../vector';
import type { Vec2 } from '../types';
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
  tileDamage: 30,
  /** A jump-boosted shell must land within this many ticks. */
  boostFlightTicks: 10,
  /** cos and sin of the 9 degrees between extra grenades. */
  fan: [0.98768834, 0.15643447],
  /** Cluster blasts: how far out, how big, and ticks between them. */
  clusterReach: 85,
  clusterRadius: 80,
  clusterDamage: 22,
  clusterTicks: 4,
} as const;

export const grenade: WeaponDefinition = {
  id: 'grenade',
  name: 'Grenade',
  reloadTicks: 21,
  fire(context) {
    const { aim, velocity } = context.player;
    const shoot = (heading: Vec2, middle: boolean): void => context.spawnShell({
      velocity: scale(heading, GRENADE.shellSpeed + forwardSpeed(velocity, heading)),
      gravity: GRENADE.shellGravity,
      fuse: GRENADE.fuse,
      bounces: context.mods.shellBounces,
      // Jump-then-blast must reach the height of blast-then-jump, though the player is already rising.
      boosted: middle && context.takeJumpBoost(),
      pushless: !middle,
    });
    shoot(aim, true);
    const [cos, sin] = GRENADE.fan;
    let left = aim;
    let right = aim;
    for (let extra = 0; extra < context.mods.extraShells; extra += 1) {
      if (extra % 2 === 0) {
        left = { x: left.x * cos + left.y * sin, y: left.y * cos - left.x * sin };
        shoot(left, false);
      } else {
        right = { x: right.x * cos - right.y * sin, y: right.y * cos + right.x * sin };
        shoot(right, false);
      }
    }
  },
  impact(context, shell) {
    const blast = {
      radius: GRENADE.radius,
      fullRadius: GRENADE.fullRadius,
      bodyImpulse: GRENADE.bodyImpulse,
      bodyDamage: GRENADE.bodyDamage,
      tileDamage: GRENADE.tileDamage,
    };
    context.explode({
      ...blast,
      position: shell.position,
      playerImpulse: shell.pushless ? 0 : GRENADE.selfImpulse,
      playerBoosted: shell.boosted && shell.age < (GRENADE.boostFlightTicks + 0.5) * DT,
    });
    for (let index = 0; index < context.mods.clusterBlasts; index += 1) {
      const away = direction({ x: context.random(-1, 1), y: context.random(-1, 1) }, { x: 0, y: -1 });
      const reach = GRENADE.clusterReach * context.mods.blastRadius;
      context.cluster({
        ...blast,
        position: { x: shell.position.x + away.x * reach, y: shell.position.y + away.y * reach },
        radius: GRENADE.clusterRadius,
        fullRadius: GRENADE.clusterRadius / 2,
        bodyDamage: GRENADE.clusterDamage,
        playerImpulse: 0,
      }, (index + 1) * GRENADE.clusterTicks);
    }
  },
};
