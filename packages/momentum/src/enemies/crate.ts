import { TUNING } from '../tuning';
import type { EnemyDefinition } from './types';

export const crate: EnemyDefinition = {
  kind: 'crate',
  radius: 14,
  mass: 0.3,
  health: 40,
  loot: 0,
  ammo: true,
  step(body) {
    if (body.grounded && body.owned <= 0) body.velocity.x *= TUNING.bodies.groundKeep;
  },
};
