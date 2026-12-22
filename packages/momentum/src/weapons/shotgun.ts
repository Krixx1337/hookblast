import { add, dot, scale } from '../vector';
import type { WeaponDefinition } from './types';

export const SHOTGUN = {
  range: 300,
  /** cos and sin of each pellet's angle: 0, 4, 8 and 12 degrees either side. */
  pellets: [
    [1, 0],
    [0.9975640503, 0.0697564737], [0.9975640503, -0.0697564737],
    [0.9902680687, 0.139173101], [0.9902680687, -0.139173101],
    [0.9781476007, 0.2079116908], [0.9781476007, -0.2079116908],
  ],
  kick: 600,
  /** Share of the speed going against the kick that is removed first. */
  kickBrake: 0.6,
  pelletImpulse: 95,
  pelletDamage: 5.5,
  tileDamage: 12,
  /** Full strength up to here, fading to `farStrength` at `range`. */
  fullRange: 90,
  farStrength: 0.35,
} as const;

export const shotgun: WeaponDefinition = {
  id: 'shotgun',
  name: 'Shotgun',
  reloadTicks: 45,
  fire(context) {
    const { aim, velocity } = context.player;
    for (const [cos, sin] of SHOTGUN.pellets) {
      const heading = { x: aim.x * cos - aim.y * sin, y: aim.x * sin + aim.y * cos };
      const { body, distance } = context.trace(heading, SHOTGUN.range, SHOTGUN.tileDamage);
      if (!body) continue;
      const faded = Math.max(0, distance - SHOTGUN.fullRange) / (SHOTGUN.range - SHOTGUN.fullRange);
      const strength = 1 - (1 - SHOTGUN.farStrength) * faded;
      context.pushBody(body, scale(heading, SHOTGUN.pelletImpulse * strength));
      context.damageBody(body, SHOTGUN.pelletDamage * strength, 'shot');
    }
    const against = Math.max(0, dot(velocity, aim));
    context.setPlayerVelocity(add(velocity, scale(aim, -against * SHOTGUN.kickBrake - SHOTGUN.kick)));
  },
};
