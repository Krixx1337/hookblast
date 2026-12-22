import { enterPhase } from '../bodies';
import { DT } from '../tuning';
import { add, clampLength, distance, length, scale, sub } from '../vector';
import type { EnemyDefinition } from './types';

export const POPPER = {
  driftSpeed: 35,
  returnSpeed: 75,
  homeRadius: 80,
  acceleration: 130,
  brakeKeep: 0.92,
  wanderMinTicks: 60,
  wanderMaxTicks: 140,
  armRange: 170,
  fuseTicks: 54,
  blastRadius: 170,
  blastDamage: 75,
  blastImpulse: 900,
  blastDelayTicks: 1,
} as const;

/** Floating mine. Arms when the player comes close, blinks through windup, then explodes. */
export const popper: EnemyDefinition = {
  kind: 'popper',
  radius: 16,
  mass: 0.6,
  health: 40,
  loot: 10,
  floats: true,
  step(body, context) {
    if (body.phase === 'windup') {
      body.phaseTicks += 1;
      const total = Math.max(1, Math.round(POPPER.fuseTicks * context.reaction));
      body.phaseProgress = Math.min(1, body.phaseTicks / total);
      if (body.owned <= 0) body.velocity = scale(body.velocity, POPPER.brakeKeep);
      if (body.phaseTicks >= total) context.destroy(body);
      return;
    }

    if (body.owned > 0) return;

    const { player } = context;
    if (
      player.alive
      && !context.playerProtected
      && distance(player.position, body.position) <= POPPER.armRange
      && context.canSee(body.position, player.position)
    ) {
      enterPhase(body, 'windup');
      context.emit({ type: 'popper-armed', position: { ...body.position }, bodyId: body.id });
      return;
    }

    if (length(body.velocity) > POPPER.returnSpeed * 1.5) {
      body.velocity = scale(body.velocity, POPPER.brakeKeep);
      return;
    }

    const { memory } = body;
    memory.driftTicks = (memory.driftTicks ?? 0) - 1;
    if (memory.driftTicks <= 0) {
      memory.driftTicks = Math.floor(context.random(POPPER.wanderMinTicks, POPPER.wanderMaxTicks));
      const drift = clampLength({
        x: context.random(-POPPER.driftSpeed, POPPER.driftSpeed),
        y: context.random(-POPPER.driftSpeed, POPPER.driftSpeed),
      }, POPPER.driftSpeed);
      memory.driftX = drift.x;
      memory.driftY = drift.y;
    }
    const homeward = sub(body.home, body.position);
    const away = length(homeward);
    const wanted = away > POPPER.homeRadius
      ? scale(homeward, POPPER.returnSpeed / away)
      : { x: memory.driftX, y: memory.driftY };
    body.velocity = add(body.velocity, clampLength(sub(wanted, body.velocity), POPPER.acceleration * DT));
  },
  hitWall(body, context) {
    // A thrown popper detonates on wall impact as a free bomb.
    if (body.thrown) context.destroy(body);
  },
  touched(body, context) {
    if (body.phase === 'idle' && !context.playerProtected) {
      enterPhase(body, 'windup');
      context.emit({ type: 'popper-armed', position: { ...body.position }, bodyId: body.id });
    }
    return false;
  },
  died(body, context) {
    context.explode(body, {
      position: { ...body.position },
      radius: POPPER.blastRadius,
      damage: POPPER.blastDamage,
      impulse: POPPER.blastImpulse,
      hurtsPlayer: body.owned <= 0,
      delayTicks: POPPER.blastDelayTicks,
    });
  },
};
