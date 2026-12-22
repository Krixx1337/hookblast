import { enterPhase, type SimBody } from '../bodies';
import { DT } from '../tuning';
import { sub } from '../vector';
import type { EnemyDefinition } from './types';

export const WARDEN = {
  walkSpeed: 120,
  walkAcceleration: 950,
  noticeX: 1600,
  noticeY: 900,
  /** Tiered by boss phase (1, 2, 3) based on remaining health thirds. */
  windupTicks: [48, 40, 32] as const,
  chargeSpeed: [680, 780, 880] as const,
  chargeAcceleration: 5400,
  chargeTicks: 85,
  stunTicks: 84,
  cooldownTicks: [54, 40, 28] as const,
  /** Leaps during charge when the player is at least this far above. */
  leapHeight: 140,
  leapSpeed: [560, 620, 680] as const,
  /** Together below slam.playerSpeed (850) so getting hit never starts a slam. */
  knockX: 680,
  knockY: 420,
  wallReboundX: 140,
  smashMargin: 28,
} as const;

function tierIndex(body: SimBody): 0 | 1 | 2 {
  const ratio = body.maxHealth > 0 ? body.health / body.maxHealth : 0;
  return ratio > 2 / 3 ? 0 : ratio > 1 / 3 ? 1 : 2;
}

function accelerate(body: SimBody, speed: number, acceleration: number): void {
  const most = acceleration * DT;
  body.velocity.x += Math.max(-most, Math.min(most, speed - body.velocity.x));
}

/** The boss. A huge bruiser that demolishes brittle walls and its arena to reach the player. */
export const warden: EnemyDefinition = {
  kind: 'warden',
  radius: 76,
  mass: 12,
  health: 1600,
  loot: 100,
  step(body, context) {
    if (body.cooldownTicks > 0) body.cooldownTicks -= 1;
    const tier = tierIndex(body);
    const { player } = context;

    if (body.phase !== 'idle') {
      body.phaseTicks += 1;
      const total = body.phase === 'windup'
        ? Math.max(1, Math.round(WARDEN.windupTicks[tier] * context.reaction))
        : body.phase === 'charge'
          ? WARDEN.chargeTicks
          : WARDEN.stunTicks;
      body.phaseProgress = Math.min(1, body.phaseTicks / total);

      if (body.phase === 'charge') {
        if (body.grounded) {
          if (body.memory.airborne === 1) {
            body.memory.airborne = 0;
            context.breakTiles(body.position, body.radius + WARDEN.smashMargin, { x: 0, y: 1 });
          }
          accelerate(body, body.facing * WARDEN.chargeSpeed[tier], WARDEN.chargeAcceleration);
        } else {
          body.memory.airborne = 1;
          accelerate(body, body.facing * WARDEN.chargeSpeed[tier], WARDEN.chargeAcceleration * 0.45);
        }
        // Tear through brittle terrain around its massive frame while charging.
        context.breakTiles(
          { x: body.position.x + body.facing * 24, y: body.position.y },
          body.radius + 10,
          { x: body.facing, y: 0 },
        );
      } else if (body.grounded) {
        accelerate(body, 0, WARDEN.walkAcceleration);
      }

      if (body.phaseTicks >= total) {
        if (body.phase === 'windup') {
          enterPhase(body, 'charge');
          body.memory.airborne = 0;
          if (body.grounded && player.alive && player.position.y < body.position.y - WARDEN.leapHeight) {
            body.velocity.y = -WARDEN.leapSpeed[tier];
            body.memory.airborne = 1;
          }
        } else {
          enterPhase(body, 'idle');
          body.cooldownTicks = Math.max(1, Math.round(WARDEN.cooldownTicks[tier] * context.reaction));
        }
      }
      return;
    }

    if (!body.grounded) return;
    const offset = sub(player.position, body.position);
    const near = player.alive
      && !context.playerProtected
      && Math.abs(offset.x) < WARDEN.noticeX
      && Math.abs(offset.y) < WARDEN.noticeY;

    if (near && body.cooldownTicks <= 0) {
      body.facing = offset.x < 0 ? -1 : 1;
      enterPhase(body, 'windup');
      context.emit({ type: 'windup', position: { ...body.position }, bodyId: body.id });
      return;
    }

    if (player.alive && Math.abs(offset.x) > body.radius) {
      body.facing = offset.x < 0 ? -1 : 1;
    } else {
      const { x, y } = body.position;
      const ahead = x + body.facing * (body.radius + 8);
      const floorAhead = context.cast({ x: ahead, y }, { x: ahead, y: y + body.radius + 10 });
      if (!floorAhead || context.blocked({ x: x + body.facing * 6, y }, body.radius)) body.facing = -body.facing;
    }
    accelerate(body, body.facing * WARDEN.walkSpeed, WARDEN.walkAcceleration);
  },
  smashes: (body) => body.phase === 'charge',
  hitWall(body, context) {
    if (body.phase !== 'charge') return;
    context.breakTiles(body.position, body.radius + WARDEN.smashMargin, { x: body.facing, y: 0 });
    enterPhase(body, 'stunned');
    body.velocity.x = -body.facing * WARDEN.wallReboundX;
  },
  touched(body, context) {
    if (body.phase !== 'charge') return false;
    context.hurtPlayer(body, 'charge', { x: body.facing * WARDEN.knockX, y: -WARDEN.knockY });
    return true;
  },
  /** Head-on slams lose to a charging warden; slam from behind or above instead. */
  unstoppable: (body, normal) => body.phase === 'charge' && normal.x * body.facing < -0.5,
  slammed(body) {
    if (body.phase === 'charge') enterPhase(body, 'stunned');
  },
};
