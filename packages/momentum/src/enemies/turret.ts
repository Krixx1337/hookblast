import { enterPhase } from '../bodies';
import type { Vec2 } from '../types';
import { add, clampLength, direction, distance, dot, scale, sub } from '../vector';
import { FIXED, type EnemyDefinition } from './types';

const DEFAULT_NORMAL: Vec2 = { x: 0, y: 1 };

export const TURRET = {
  range: 720,
  loseRange: 820,
  /** Minimum dot product with wall normal so the turret never aims back into its wall. */
  minCos: 0.05,
  turnStep: 0.08,
  returnStep: 0.05,
  trackTicks: 28,
  lockTicks: 12,
  recoilTicks: 16,
  cooldownTicks: 54,
  abortCooldownTicks: 20,
  stunTicks: 60,
  boltSpeed: 640,
  muzzleOffset: 20,
} as const;

function steerAim(current: Vec2, target: Vec2, step: number, normal: Vec2): Vec2 {
  let next = direction(add(current, clampLength(sub(target, current), step)), normal);
  const front = dot(next, normal);
  if (front < TURRET.minCos) {
    next = direction(add(next, scale(normal, TURRET.minCos - front)), normal);
  }
  return next;
}

/** Fixed to walls. Tracks the player with line-of-sight, locks its aim, then fires a slow bolt. */
export const turret: EnemyDefinition = {
  kind: 'turret',
  radius: 14,
  mass: FIXED,
  health: 60,
  loot: 15,
  floats: true,
  step(body, context) {
    const normal = body.normal ?? DEFAULT_NORMAL;
    body.aim ??= { ...normal };
    if (body.cooldownTicks > 0) body.cooldownTicks -= 1;

    if (body.phase === 'charge') {
      body.phaseTicks += 1;
      body.phaseProgress = Math.min(1, body.phaseTicks / TURRET.recoilTicks);
      if (body.phaseTicks >= TURRET.recoilTicks) {
        enterPhase(body, 'idle');
        body.cooldownTicks = Math.max(1, Math.round(TURRET.cooldownTicks * context.reaction));
      }
      return;
    }

    if (body.phase === 'stunned') {
      body.phaseTicks += 1;
      body.phaseProgress = Math.min(1, body.phaseTicks / TURRET.stunTicks);
      if (body.phaseTicks >= TURRET.stunTicks) enterPhase(body, 'idle');
      return;
    }

    const { player } = context;

    if (body.phase === 'windup') {
      const trackTicks = Math.max(1, Math.round(TURRET.trackTicks * context.reaction));
      const lockTicks = Math.max(1, Math.round(TURRET.lockTicks * context.reaction));
      const total = trackTicks + lockTicks;
      body.phaseTicks += 1;
      body.phaseProgress = Math.min(1, body.phaseTicks / total);

      if (body.phaseTicks <= trackTicks) {
        const toPlayer = sub(player.position, body.position);
        const reach = distance(body.position, player.position);
        const heading = direction(toPlayer, normal);
        const visible = player.alive
          && !context.playerProtected
          && reach <= TURRET.loseRange
          && dot(heading, normal) >= TURRET.minCos
          && context.canSee(body.position, player.position);
        if (!visible) {
          enterPhase(body, 'idle');
          body.cooldownTicks = TURRET.abortCooldownTicks;
          return;
        }
        body.aim = steerAim(body.aim, heading, TURRET.turnStep, normal);
        if (body.phaseTicks === trackTicks) {
          context.emit({ type: 'aim-lock', position: { ...body.position }, bodyId: body.id });
        }
      }

      if (body.phaseTicks >= total) {
        const muzzle = add(body.position, scale(body.aim, TURRET.muzzleOffset));
        context.fireBolt(body, muzzle, scale(body.aim, TURRET.boltSpeed));
        enterPhase(body, 'charge');
      }
      return;
    }

    // Idle: gently rest aim toward the wall normal and watch for the player.
    body.aim = steerAim(body.aim, normal, TURRET.returnStep, normal);

    if (body.cooldownTicks > 0 || !player.alive || context.playerProtected) return;
    if (distance(body.position, player.position) > TURRET.range) return;
    const heading = direction(sub(player.position, body.position), normal);
    if (dot(heading, normal) < TURRET.minCos) return;
    if (!context.canSee(body.position, player.position)) return;

    body.aim = heading;
    enterPhase(body, 'windup');
  },
  slammed(body) {
    enterPhase(body, 'stunned');
  },
};
