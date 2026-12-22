import { enterPhase } from '../bodies';
import { DT } from '../tuning';
import { add, clampLength, direction, scale, sub } from '../vector';
import type { EnemyDefinition } from './types';

export const HUNTER = {
  speed: 370,
  acceleration: 900,
  brakeKeep: 0.92,
  /** Knockback stays below slam.playerSpeed (850). */
  knockX: 460,
  knockY: 320,
  knockUp: 240,
  reboundSpeed: 240,
} as const;

/** Fast homing chaser. Hurts on touch unless slammed; light enough to catch and throw. */
export const hunter: EnemyDefinition = {
  kind: 'hunter',
  radius: 15,
  mass: 0.7,
  health: 55,
  loot: 15,
  floats: true,
  step(body, context) {
    if (body.owned > 0) return;

    const { player } = context;
    if (!player.alive || context.playerProtected) {
      if (body.phase !== 'idle') enterPhase(body, 'idle');
      body.velocity = scale(body.velocity, HUNTER.brakeKeep);
      return;
    }

    const heading = context.canSee(body.position, player.position)
      ? direction(sub(player.position, body.position), { x: body.facing, y: 0 })
      : context.pathToPlayer(body.position);

    if (!heading) {
      body.velocity = scale(body.velocity, HUNTER.brakeKeep);
      return;
    }

    const wanted = scale(heading, HUNTER.speed);
    body.velocity = add(body.velocity, clampLength(sub(wanted, body.velocity), HUNTER.acceleration * DT));
    if (Math.abs(body.velocity.x) > 10) body.facing = body.velocity.x < 0 ? -1 : 1;
  },
  touched(body, context) {
    const away = direction(sub(context.player.position, body.position), { x: body.facing, y: 0 });
    const knock = {
      x: away.x * HUNTER.knockX,
      y: Math.min(away.y * HUNTER.knockY, -HUNTER.knockUp),
    };
    context.hurtPlayer(body, 'contact', knock);
    body.velocity = scale(away, -HUNTER.reboundSpeed);
    return true;
  },
};
