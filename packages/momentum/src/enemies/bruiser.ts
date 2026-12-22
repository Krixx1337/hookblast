import { enterPhase, type SimBody } from '../bodies';
import { DT, TUNING } from '../tuning';
import { sub } from '../vector';
import type { EnemyDefinition } from './types';

const BRUISER = TUNING.bruiser;

function accelerate(body: SimBody, speed: number, acceleration: number): void {
  const most = acceleration * DT;
  body.velocity.x += Math.max(-most, Math.min(most, speed - body.velocity.x));
}

/** Patrols, then telegraphs and charges in a straight line, through anything that breaks. */
export const bruiser: EnemyDefinition = {
  kind: 'bruiser',
  radius: 26,
  mass: 3,
  health: 150,
  loot: 20,
  step(body, context) {
    if (body.cooldownTicks > 0) body.cooldownTicks -= 1;

    if (body.phase !== 'idle') {
      body.phaseTicks += 1;
      const total = body.phase === 'windup' ? Math.max(1, Math.round(BRUISER.windupTicks * context.reaction))
        : body.phase === 'charge' ? BRUISER.chargeTicks : BRUISER.stunTicks;
      body.phaseProgress = Math.min(1, body.phaseTicks / total);
      if (body.grounded) {
        if (body.phase === 'charge') accelerate(body, body.facing * BRUISER.chargeSpeed, BRUISER.chargeAcceleration);
        else accelerate(body, 0, BRUISER.walkAcceleration);
      }
      if (body.phaseTicks >= total) {
        if (body.phase === 'windup') enterPhase(body, 'charge');
        else {
          enterPhase(body, 'idle');
          body.cooldownTicks = BRUISER.cooldownTicks;
        }
      }
      return;
    }

    if (!body.grounded) return;
    const { player } = context;
    const offset = sub(player.position, body.position);
    const near = player.alive && !context.playerProtected
      && Math.abs(offset.x) < BRUISER.noticeX && Math.abs(offset.y) < BRUISER.noticeY;
    if (near && body.cooldownTicks <= 0 && body.owned <= 0 && context.canSee(body.position, player.position)) {
      body.facing = offset.x < 0 ? -1 : 1;
      enterPhase(body, 'windup');
      context.emit({ type: 'windup', position: { ...body.position }, bodyId: body.id });
      return;
    }
    const { x, y } = body.position;
    const ahead = x + body.facing * (body.radius + 6);
    const floorAhead = context.cast({ x: ahead, y }, { x: ahead, y: y + body.radius + 8 });
    if (!floorAhead || context.blocked({ x: x + body.facing * 4, y }, body.radius)) body.facing = -body.facing;
    accelerate(body, body.facing * BRUISER.walkSpeed, BRUISER.walkAcceleration);
  },
  smashes: (body) => body.phase === 'charge',
  hitWall(body) {
    if (body.phase !== 'charge') return;
    enterPhase(body, 'stunned');
    body.velocity.x = -body.facing * 120;
  },
  touched(body, context) {
    // A charge passes straight through a protected player.
    if (body.phase !== 'charge') return false;
    context.hurtPlayer(body, 'charge', { x: body.facing * BRUISER.knockX, y: -BRUISER.knockY });
    return true;
  },
  /** Slam it from behind or above, not into its horns. */
  unstoppable: (body, normal) => body.phase === 'charge' && normal.x * body.facing < -0.7,
  slammed: (body) => enterPhase(body, 'stunned'),
};
