import { DT, TUNING } from '../tuning';
import { add, clampLength, length, scale, sub } from '../vector';
import type { EnemyDefinition } from './types';

const DRONE = TUNING.drone;

/** Ignores gravity. Launched ones fly straight until they are neutral again. */
export const drone: EnemyDefinition = {
  kind: 'drone',
  radius: 14,
  mass: 0.5,
  health: 50,
  loot: 5,
  floats: true,
  step(body, context) {
    if (body.owned > 0) return;
    if (length(body.velocity) > DRONE.returnSpeed * 1.5) {
      body.velocity = scale(body.velocity, DRONE.brakeKeep);
      return;
    }
    const { memory } = body;
    memory.driftTicks = (memory.driftTicks ?? 0) - 1;
    if (memory.driftTicks <= 0) {
      memory.driftTicks = Math.floor(context.random(DRONE.wanderMinTicks, DRONE.wanderMaxTicks));
      const drift = clampLength({
        x: context.random(-DRONE.driftSpeed, DRONE.driftSpeed),
        y: context.random(-DRONE.driftSpeed, DRONE.driftSpeed),
      }, DRONE.driftSpeed);
      memory.driftX = drift.x;
      memory.driftY = drift.y;
    }
    const homeward = sub(body.home, body.position);
    const away = length(homeward);
    const wanted = away > DRONE.homeRadius ? scale(homeward, DRONE.returnSpeed / away)
      : { x: memory.driftX, y: memory.driftY };
    body.velocity = add(body.velocity, clampLength(sub(wanted, body.velocity), DRONE.acceleration * DT));
  },
};
